import { Request, Response } from 'express'
import db from '~/configs/database.config'
import logger from '~/configs/logger.config'
import { CompanyLocals } from '~/types/http/response.type'
import { AppError } from '~/errors/app-error'
import provider from '~/providers/uploadthing.provider'

async function dispose(key?: string) {
  if (key) await provider.deleteFile(key).catch(err => logger.warn({ err }, 'Company image cleanup failed'))
}

export function imageFormat(body: Buffer) {
  if (!Buffer.isBuffer(body)) return null
  if (body.subarray(0, 8).equals(Buffer.from('89504e470d0a1a0a', 'hex'))) return ['image/png', 'png']
  if (body.subarray(0, 3).equals(Buffer.from('ffd8ff', 'hex'))) return ['image/jpeg', 'jpg']
  if (body.toString('ascii', 0, 4) === 'RIFF' && body.toString('ascii', 8, 12) === 'WEBP') return ['image/webp', 'webp']
  return null
}

export async function companyMediaController(req: Request, res: Response<unknown, CompanyLocals>) {
  const company = res.locals.company!
  const owner = { _id: company._id, user_id: company.user_id }
  const kind = req.params.kind
  if (!['logo', 'cover', 'gallery'].includes(String(kind))) throw new AppError({ statusCode: 400, message: 'Loại ảnh không hợp lệ.' })
  if (req.method === 'DELETE') {
    const key = String(req.query.key || '')
    const old = kind === 'gallery'
      ? await db.companies.findOneAndUpdate({ ...owner, 'gallery.key': key }, { $pull: { gallery: { key } }, $set: { updated_at: new Date() } })
      : await db.companies.findOneAndUpdate(owner, { $unset: kind === 'logo' ? { logo: '', logo_file_key: '' } : { cover: '' }, $set: { updated_at: new Date() } })
    if (old) await dispose(kind === 'gallery' ? key : kind === 'cover' ? old.cover?.key : old.logo_file_key)
  } else {
    const format = imageFormat(req.body)
    if (!format || req.get('Content-Type') !== format[0]) throw new AppError({ statusCode: 415, message: 'Chỉ nhận ảnh PNG, JPEG hoặc WebP.' })
    if (kind === 'gallery' && (company.gallery?.length || 0) >= 6) throw new AppError({ statusCode: 409, message: 'Thư viện đã đủ 6 ảnh.' })
    const image = await provider.uploadCompanyImage(req.body, format[0], format[1])
    const old = await (kind === 'gallery'
      ? db.companies.findOneAndUpdate({ ...owner, 'gallery.5': { $exists: false } }, { $push: { gallery: image }, $set: { updated_at: new Date() } })
      : db.companies.findOneAndUpdate(owner, { $set: { ...(kind === 'logo' ? { logo: image.url, logo_file_key: image.key } : { cover: image }), updated_at: new Date() } }))
      .catch(async error => { await dispose(image.key); throw error })
    if (!old) {
      await dispose(image.key)
      throw new AppError({ statusCode: 409, message: 'Không lưu được ảnh. Vui lòng tải lại hồ sơ.' })
    }
    await dispose(kind === 'logo' ? old.logo_file_key : kind === 'cover' ? old.cover?.key : undefined)
  }
  return res.json({ status: 'success' })
}
