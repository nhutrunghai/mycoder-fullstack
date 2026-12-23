import { ObjectId } from 'mongodb'
import { StatusCodes } from 'http-status-codes'
import databaseService from '~/configs/database.config.js'
import { AppError } from '~/errors/app-error.js'
import PolicyDocument, { PolicyDocumentStatus } from '~/models/schema/system/policyDocuments.schema.js'
import policyIngestionService from '~/services/chat/ingestion/policy-ingestion.service.js'
import logger from '~/configs/logger.config.js'
import storage from '~/providers/uploadthing.provider.js'
import { extractPolicyPdf } from './policy-pdf.service.js'

const conflict = () => new AppError({ statusCode: 409, message: 'Trạng thái tài liệu đã thay đổi. Hãy tải lại danh sách.' })
const expired = () => new Date(Date.now() - 15 * 60 * 1000)

async function removeFile(key: string) {
  await storage.deleteFile(key).catch(() => logger.warn({ key }, 'Policy PDF cleanup failed'))
}

type PolicyDocumentInput = {
  title: string
  content: string
  source_url?: string
  version?: string
  status: PolicyDocumentStatus
}

type PolicyDocumentUpdate = Partial<PolicyDocumentInput>

const notFoundError = () =>
  new AppError({
    statusCode: StatusCodes.NOT_FOUND,
    message: 'Không tìm thấy tài liệu chính sách'
  })

class AdminPolicyDocumentService {
  async listDocuments({
    keyword,
    status,
    page,
    limit
  }: {
    keyword?: string
    status?: PolicyDocumentStatus
    page: number
    limit: number
  }) {
    const query: {
      status?: PolicyDocumentStatus
      $or?: Array<Record<string, unknown>>
    } = {}

    if (status) query.status = status
    if (keyword) {
      const escaped = keyword.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
      query.$or = [
        { title: { $regex: escaped, $options: 'i' } },
        { version: { $regex: escaped, $options: 'i' } }
      ]
    }

    const [documents, total] = await Promise.all([
      databaseService.policyDocuments
        .find(query, {
          projection: {
            content: 0
          },
          sort: { updated_at: -1 },
          skip: (page - 1) * limit,
          limit
        })
        .toArray(),
      databaseService.policyDocuments.countDocuments(query)
    ])

    return {
      documents: documents.map(doc => doc.indexing === 'processing' && doc.updated_at < expired()
        ? { ...doc, indexing: 'failed' } : doc),
      pagination: {
        page,
        limit,
        total,
        total_pages: Math.ceil(total / limit)
      }
    }
  }

  async getDocumentById(documentId: ObjectId) {
    const document = await databaseService.policyDocuments.findOne({ _id: documentId })
    if (!document) throw notFoundError()
    return document
  }

  async uploadPdf(bytes: Buffer, filename: string, replaces?: ObjectId) {
    const previous = replaces ? await this.getDocumentById(replaces) : null
    if (previous?.indexing && previous.indexing !== 'ready') throw conflict()
    const { content, pages, title } = await extractPolicyPdf(bytes)
    const name = filename.replace(/[\x00-\x1f/\\]/g, '').replace(/\.pdf$/i, '').trim().slice(0, 180) || 'policy'
    const file = await storage.uploadPolicyPdf(bytes, `${name}.pdf`)
    const id = new ObjectId()
    const document = new PolicyDocument({
      _id: id, title: title || name, content, status: 'archived', source_url: file.url,
      version: String((Number(previous?.version) || (previous ? 1 : 0)) + 1)
    })
    document.pdf = { name: `${name}.pdf`, bytes: bytes.length, key: file.key, pages, chunks: 0, replaces }
    document.indexing = 'processing'
    try {
      await databaseService.policyDocuments.insertOne(document)
    } catch (error) {
      await removeFile(file.key)
      throw error
    }
    return this.publishPdf(id, document)
  }

  async retryPdf(id: ObjectId) {
    const document = await databaseService.policyDocuments.findOneAndUpdate({
      _id: id, pdf: { $exists: true },
      $or: [{ indexing: 'failed' }, { indexing: 'processing', updated_at: { $lt: expired() } }]
    }, { $set: { indexing: 'processing', updated_at: new Date() } }, { returnDocument: 'after' })
    if (!document) throw conflict()
    return this.publishPdf(id, document)
  }

  private async publishPdf(id: ObjectId, document: PolicyDocument) {
    const replaces = document.pdf?.replaces
    try {
      const result = await policyIngestionService.ingestPolicyDocument({ ...document, status: 'active' })
      if (!result.chunks_indexed) throw new Error('Empty index')
      await databaseService.policyDocuments.updateOne({ _id: id }, {
        $set: { 'pdf.chunks': result.chunks_indexed, updated_at: new Date() }
      })
      if (replaces) await this.deleteDocument(replaces)
    } catch {
      await policyIngestionService.removePolicyDocument(String(id)).catch(() => undefined)
      await databaseService.policyDocuments.updateOne({ _id: id }, {
        $set: { indexing: 'failed', updated_at: new Date() }
      })
      throw new AppError({ statusCode: 502, errorCode: 'POLICY_STAGED', message: 'Chưa phát hành được PDF. Chọn Thử lại trong danh sách tài liệu.' })
    }
    return databaseService.policyDocuments.findOneAndUpdate({ _id: id }, {
      $set: { indexing: 'ready', status: 'active', updated_at: new Date() },
      $unset: { 'pdf.replaces': '' }
    }, { returnDocument: 'after' })
  }

  async createDocument(input: PolicyDocumentInput) {
    const normalized = this.normalizeInput(input)
    const document = new PolicyDocument({
      title: normalized.title!,
      content: normalized.content!,
      source_url: normalized.source_url,
      version: normalized.version,
      status: normalized.status!
    })
    const result = await databaseService.policyDocuments.insertOne(document)
    const saved = new PolicyDocument({ ...document, _id: result.insertedId })

    try {
      const ingestion = await policyIngestionService.ingestPolicyDocument(saved)
      if (ingestion.status !== 'completed' || ingestion.chunks_indexed < 1) {
        throw new Error('Tài liệu chính sách không có nội dung để lập chỉ mục')
      }
      return this.getDocumentById(result.insertedId)
    } catch (error) {
      await policyIngestionService.removePolicyDocument(String(result.insertedId)).catch(() => undefined)
      await databaseService.policyDocuments.deleteOne({ _id: result.insertedId })
      throw new AppError({
        statusCode: StatusCodes.INTERNAL_SERVER_ERROR,
        message: 'Không thể lập chỉ mục tài liệu chính sách'
      })
    }
  }

  async updateDocument(documentId: ObjectId, input: PolicyDocumentUpdate) {
    const current = await this.getDocumentById(documentId)
    if (current.pdf && (current.indexing !== 'ready' || Object.keys(input).some(key => key !== 'status'))) {
      throw conflict()
    }
    if (current.pdf && input.status === current.status) return current
    const next = new PolicyDocument({
      ...current,
      ...this.normalizeInput(input),
      _id: documentId,
      updated_at: new Date()
    })

    if (next.status === 'archived') {
      await policyIngestionService.removePolicyDocument(String(documentId))
      try {
        await databaseService.policyDocuments.updateOne(
          { _id: documentId },
          { $set: this.toPersistedFields(next) }
        )
      } catch (error) {
        await policyIngestionService.ingestPolicyDocument(current).catch(() => undefined)
        throw error
      }
      return this.getDocumentById(documentId)
    }

    try {
      const ingestion = await policyIngestionService.reindexPolicyDocument(next)
      if (ingestion.status !== 'completed' || ingestion.chunks_indexed < 1) {
        throw new Error('Tài liệu chính sách không có nội dung để lập chỉ mục')
      }
      await databaseService.policyDocuments.updateOne(
        { _id: documentId },
        { $set: this.toPersistedFields(next) }
      )
      return this.getDocumentById(documentId)
    } catch (error) {
      await policyIngestionService.removePolicyDocument(String(documentId)).catch(() => undefined)
      await policyIngestionService.ingestPolicyDocument(current).catch(() => undefined)
      throw new AppError({
        statusCode: StatusCodes.INTERNAL_SERVER_ERROR,
        message: 'Không thể cập nhật và lập chỉ mục tài liệu chính sách'
      })
    }
  }

  async deleteDocument(documentId: ObjectId) {
    const current = await this.getDocumentById(documentId)
    if (current.indexing === 'processing' && current.updated_at >= expired()) throw conflict()
    await policyIngestionService.removePolicyDocument(String(documentId))

    try {
      const result = await databaseService.policyDocuments.deleteOne({ _id: documentId })
      if (!result.deletedCount) throw conflict()
    } catch (error) {
      if (!(error instanceof AppError) && current.status === 'active') {
        await policyIngestionService.ingestPolicyDocument(current).catch(() => undefined)
      }
      throw error
    }

    if (current.pdf) await removeFile(current.pdf.key)
    return current
  }

  private normalizeInput(input: Partial<PolicyDocumentInput>) {
    return {
      ...(input.title !== undefined ? { title: input.title.trim() } : {}),
      ...(input.content !== undefined ? { content: input.content.replaceAll('\0', ' ').trim() } : {}),
      ...(input.source_url !== undefined ? { source_url: input.source_url?.trim() || undefined } : {}),
      ...(input.version !== undefined ? { version: input.version?.trim() || undefined } : {}),
      ...(input.status !== undefined ? { status: input.status } : {})
    }
  }

  private toPersistedFields(document: PolicyDocument) {
    return {
      title: document.title,
      content: document.content,
      source_url: document.source_url,
      version: document.version,
      status: document.status,
      updated_at: document.updated_at
    }
  }
}

const adminPolicyDocumentService = new AdminPolicyDocumentService()
export default adminPolicyDocumentService
