import { z } from 'zod'
import env from '~/configs/env.config.js'
import { RagChatRuntimeConfig } from '~/services/admin/system-setting.service.js'
import llmService from '~/services/chat/ai/llm.service.js'
import { AgentToolExecutorResult } from './agent-tool-executor.service.js'
import { AgentPlan } from './schemas/agent-plan.schema.js'
import {
  AgentAnswerPromptSource, AgentAnswerPromptStep, buildAgentAnswerSynthesizerPrompt, buildModelKnowledgeAnswerPrompt
} from '../prompts/agent-answer-synthesizer.prompt.js'

const answerSchema = z.object({
  answer: z.string().trim().min(1).max(4000),
  source_ids: z.array(z.string().trim().min(1)).max(40)
}).strict()

export const agentAnswerJsonSchema = {
  type: 'object', additionalProperties: false,
  properties: {
    answer: { type: 'string', minLength: 1, maxLength: 4000 },
    source_ids: { type: 'array', maxItems: 40, items: { type: 'string', minLength: 1 } }
  },
  required: ['answer', 'source_ids']
} as const

export type AgentAnswerSource = AgentAnswerPromptSource
export type AgentAnswerSynthesizerResult = { answer: string; sources: AgentAnswerSource[] }
export type AgentAnswerSynthesizerConfig = Pick<RagChatRuntimeConfig, 'provider' | 'chat_model' | 'answer_context_limit'>
type LlmGenerator = Pick<typeof llmService, 'generateJson' | 'generateText'>

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value)
}

function deduplicateSources(sources: unknown[]): AgentAnswerSource[] {
  const result = new Map<string, AgentAnswerSource>()
  for (const source of sources) {
    if (!isRecord(source) || typeof source.type !== 'string' || typeof source.id !== 'string') continue
    const type = source.type.trim()
    const id = source.id.trim()
    const title = typeof source.title === 'string' ? source.title.trim() : ''
    const source_id = `${type}:${id}`
    if (id && type && !result.has(source_id)) result.set(source_id, { source_id, type, id, ...(title ? { title } : {}) })
  }
  return [...result.values()]
}

function formatSalary(value: unknown) {
  if (typeof value === 'string' && value.trim()) return value
  if (!isRecord(value)) return 'chưa công bố'
  if (value.is_negotiable === true) return 'thỏa thuận'
  const min = typeof value.min === 'number' ? value.min.toLocaleString('vi-VN') : ''
  const max = typeof value.max === 'number' ? value.max.toLocaleString('vi-VN') : ''
  const currency = typeof value.currency === 'string' ? value.currency : 'VND'
  if (min && max) return `${min} - ${max} ${currency}`
  return min ? `từ ${min} ${currency}` : max ? `đến ${max} ${currency}` : 'chưa công bố'
}

function unavailable(step: AgentAnswerPromptStep) {
  const { data, tool } = step
  if (!isRecord(data)) return
  if (tool === 'search_policy_documents' && Array.isArray(data.items) && !data.items.length)
    return 'Hiện chưa có tài liệu chính sách phù hợp để trả lời câu hỏi này.'
  if (tool === 'search_resume_chunks' && (data.status === 'not_ready' || data.status === 'failed'))
    return typeof data.message === 'string' ? data.message : 'CV chưa sẵn sàng để phân tích.'
}

function buildEvidence(steps: AgentAnswerPromptStep[], activeIds: string[], plan: AgentPlan) {
  const facts = new Map<string, string>()
  const summaries: string[] = []
  const details: string[] = []
  const evidence = steps.map(step => {
    const { data, tool } = step
    if (!isRecord(data)) return step
    if ((tool === 'search_jobs' || tool === 'count_jobs') && typeof data.total === 'number') {
      const { total, page, total_pages: pages } = data
      let summary = total === 0 ? 'Không tìm thấy việc phù hợp.' : `Có ${total} công việc phù hợp.`
      const args = plan.steps.find(s => s.step_id === step.step_id)?.arguments
      const level = args?.level || args?.exclude_level
      if (typeof level === 'string' && level) {
        const label = level[0].toUpperCase() + level.slice(1)
        const scope = args?.level ? `cấp ${label}` : `ngoài cấp ${label}`
        summary = total ? `Có ${total} công việc ${scope} phù hợp.` : `Không tìm thấy công việc ${scope} phù hợp.`
      }
      if (total && tool === 'search_jobs' && typeof page === 'number' && typeof pages === 'number') {
        summary = page > pages ? `Không còn kết quả ở trang ${page}. Trang cuối là trang ${pages}.`
          : `${summary} Trang ${page}/${pages}.` + (page < pages ? ' Nhắn “xem tiếp” để chuyển trang.' : '')
      }
      summaries.push(summary)
    }
    const job = (item: unknown) => {
      if (!isRecord(item) || typeof item.job_id !== 'string') return item
      const position = activeIds.indexOf(item.job_id) + 1
      const salary = formatSalary(item.salary)
      const token = `{{salary_${facts.size + 1}}}`
      facts.set(token, salary)
      if (tool !== 'search_jobs' && typeof item.title === 'string') details.push(`${item.title}: ${salary}`)
      return { ...item, ...(position && tool !== 'search_jobs' ? { position } : {}), salary, salary_token: token }
    }
    if (tool === 'get_job_detail') return { ...step, data: job(data) }
    if (Array.isArray(data.items)) return { ...step, data: { ...data, items: data.items.map(job) } }
    if (Array.isArray(data.jobs)) return { ...step, data: { ...data, jobs: data.jobs.map(job) } }
    return step
  })
  return { evidence, facts, summary: summaries.join('\n'), details: details.join('\n') }
}

function collectEvidenceUrls(value: unknown, urls = new Set<string>()): Set<string> {
  if (typeof value === 'string') {
    for (const match of value.matchAll(/https?:\/\/[^\s"'<>),]+/g)) urls.add(match[0].replace(/[.]+$/, ''))
  } else if (Array.isArray(value)) {
    value.forEach(item => collectEvidenceUrls(item, urls))
  } else if (isRecord(value)) {
    Object.values(value).forEach(item => collectEvidenceUrls(item, urls))
  }
  return urls
}

export class AgentAnswerSynthesizerService {
  constructor(private readonly llm: LlmGenerator = llmService) {}

  async synthesize(
    message: string, plan: AgentPlan, executorResult: AgentToolExecutorResult,
    config?: AgentAnswerSynthesizerConfig, conversationContext?: string, activeIds: string[] = []
  ): Promise<AgentAnswerSynthesizerResult> {
    const plain = (answer: string) => ({ answer, sources: [] })
    if (plan.status === 'needs_clarification') return plain(plan.clarification_question || 'Bạn có thể nói rõ hơn không?')
    if (plan.status === 'unsupported') return plain('Mình không thể thực hiện yêu cầu này trong cuộc trò chuyện.')
    const options = { provider: config?.provider || env.LLM_PROVIDER, model: config?.chat_model || env.LLM_MODEL_CHAT }
    if (plan.answer_mode === 'model_knowledge') {
      try {
        const answer = await this.llm.generateText({
          ...options, prompt: buildModelKnowledgeAnswerPrompt({ message, conversation_context: conversationContext })
        })
        if (answer.trim()) return plain(answer.trim().slice(0, 4000))
      } catch { /* No tool evidence available for a fallback. */ }
      return plain('Tôi chưa thể trả lời đầy đủ yêu cầu này ở thời điểm hiện tại. Vui lòng thử lại.')
    }
    const steps = executorResult.steps
      .filter(step => step.status === 'completed' && step.data != null)
      .map(step => ({
        step_id: step.step_id, tool: step.tool, data: step.data,
        sources: deduplicateSources(step.sources || [])
      }))
    if (!steps.length && executorResult.steps.some(step => step.status === 'failed' &&
      ['search_jobs', 'count_jobs', 'match_resume_to_jobs'].includes(step.tool)))
      return plain('Dịch vụ tìm việc hiện không phản hồi. Bạn vui lòng thử lại sau.')
    if (!steps.length || executorResult.status === 'not_executable' || executorResult.status === 'failed')
      return plain('Hiện tôi chưa có đủ dữ liệu đáng tin cậy để trả lời yêu cầu này.')
    const unavailableMessage = steps.length === 1 && unavailable(steps[0])
    if (unavailableMessage) return plain(unavailableMessage)
    const sources = deduplicateSources(steps.flatMap(step => step.sources))
    const { evidence, facts, summary, details } = buildEvidence(steps, activeIds, plan)
    const evidenceUrls = collectEvidenceUrls(evidence)
    const limit = config?.answer_context_limit
    try {
      const raw = await this.llm.generateJson<unknown>({
        ...options, schema: agentAnswerJsonSchema,
        prompt: buildAgentAnswerSynthesizerPrompt({
          message: message.trim(), goal: plan.goal, history: conversationContext,
          filters: plan.steps.filter(s => ['search_jobs', 'count_jobs'].includes(s.tool)).map(s => s.arguments),
          steps: evidence, sources, summary,
          max_context_characters: limit && limit > 0 ? Math.min(limit * 4000, 24000) : 12000
        })
      })
      const { answer, source_ids } = answerSchema.parse(raw)
      const cited = sources.filter(s => source_ids.includes(s.source_id))
      if (source_ids.length && !cited.length) throw new Error('Unknown sources')
      if ((/www\.|\]\(|\b[a-f0-9]{24}\b/i.test(answer) ||
        [...answer.matchAll(/https?:\/\/[^\s"'<>),]+/g)].some(match => !evidenceUrls.has(match[0].replace(/[.]+$/, '')))))
        throw new Error('Unknown link or ID')
      if (summary && /(?:\d+\s*(?:việc làm|công việc|tin tuyển dụng|jobs?\b|kết quả)|trang\s*\d+)/iu.test(answer))
        throw new Error('Counts and pagination are rendered by the server')
      if (facts.size && /(?:\d[\d.,\s*–-]*(?:triệu|tr\b|VND|VNĐ|đồng|USD|₫|\$)|\$\s*\d)/iu.test(answer))
        throw new Error('Unbound salary')
      const text = answer.replace(/\{\{([^{}]+)\}\}/g, key => {
        const value = facts.get(key)
        if (!value) throw new Error('Unknown fact')
        return value
      })
      // Cards and conversational references must retain the tool's order, not the model's citation order.
      const selected = sources.some(s => s.type === 'job') || !cited.length ? sources : cited
      return { answer: [text, summary].filter(Boolean).join('\n\n'), sources: selected }
    } catch {
      return {
        answer: summary || details || 'Tôi chưa thể tổng hợp câu trả lời đáng tin cậy từ dữ liệu hiện có. Vui lòng thử lại.',
        sources
      }
    }
  }
}

export default new AgentAnswerSynthesizerService()
