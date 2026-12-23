import { z } from 'zod'
import { JobLevel } from '~/constants/enums'
import env from '~/configs/env.config.js'
import { RagChatRuntimeConfig } from '~/services/admin/system-setting.service.js'
import llmService from '~/services/chat/ai/llm.service.js'
import { AgentPlan, agentPlanJsonSchema, agentPlanSchema } from './schemas/agent-plan.schema.js'
import { getAgentToolDefinition, getAvailableAgentToolDefinitions } from './tools/tool-registry.js'
import { parseAgentToolArguments } from './tools/tool-arguments.schema.js'
import { buildAgentPlannerPrompt } from '../prompts/agent-planner.prompt.js'

export const SESSION_TURN_LIMIT = 20
export const SESSION_TURN_CHAR_LIMIT = 500
const sessionHintLimit = SESSION_TURN_LIMIT * (SESSION_TURN_CHAR_LIMIT + 'assistant: \n'.length)

const plannerContextSchema = z.object({
  session_hint: z.string().trim().max(sessionHintLimit).optional(),
  selected_resume_id: z.string().trim().max(128).optional(),
  active_search_context: z.object({
    context_id: z.string().uuid(),
    label: z.string().trim().min(1).max(80),
    query: z.string().trim().max(2000),
    filters: z.record(z.string(), z.unknown()),
    job_ids: z.array(z.string().regex(/^[a-fA-F0-9]{24}$/)).max(20),
    titles: z.array(z.string().max(160)).max(20).optional(),
    last_positions: z.array(z.number().int().positive()).max(20).optional(),
    page: z.number().int().min(1).max(1000).default(1),
    limit: z.number().int().min(1).max(20).default(10),
    total: z.number().int().min(0).default(0),
    total_pages: z.number().int().min(0).default(0)
  }).strict().optional(),
  pending_agent_request: z.object({
    tool: z.enum(['search_jobs', 'count_jobs']),
    arguments: z.record(z.string(), z.unknown()),
    missing_fields: z.array(z.string()).max(8),
    goal: z.string().trim().min(1).max(240)
  }).strict().optional()
}).strict()

export type AgentPlannerContext = z.infer<typeof plannerContextSchema>

export class AgentPlannerError extends Error {
  readonly code = 'AGENT_PLANNER_ERROR'
  constructor(message: string, options?: { cause?: unknown }) {
    super(message, options)
    this.name = 'AgentPlannerError'
  }
}

function withoutNulls(args: Record<string, unknown>) {
  return Object.fromEntries(Object.entries(args).filter(([, value]) => value !== null))
}

class InvalidPosition extends Error {}

function resolveStep(step: AgentPlan['steps'][number], context: AgentPlannerContext, inherit: boolean, message: string) {
  const active = context.active_search_context
  const args = withoutNulls(step.arguments)
  const evidence = args.level_evidence
  delete args.level_evidence
  const tool = step.tool
  if (tool === 'compare_jobs' || tool === 'get_job_detail' || tool === 'get_job_details') {
    const positions = args.job_positions
    if (!active || !Array.isArray(positions) || !positions.length ||
        positions.some(n => !Number.isInteger(n) || n < 1 || n > active.job_ids.length) ||
        new Set(positions).size !== positions.length || args.job_id || args.job_ids ||
        (tool === 'get_job_detail' && positions.length !== 1) ||
        (tool === 'compare_jobs' && positions.length < 2)) {
      throw new InvalidPosition()
    }
    const ids = positions.map(position => active.job_ids[position - 1])
    delete args.job_positions
    if (tool === 'get_job_detail') args.job_id = ids[0]
    else args.job_ids = ids
  }
  if (tool === 'search_resume_chunks' || tool === 'match_resume_to_jobs' || tool === 'get_selected_resume') {
    if (context.selected_resume_id) args.resume_id = context.selected_resume_id
    else delete args.resume_id
  }
  const defaults = active && inherit && (tool === 'search_jobs' || tool === 'count_jobs')
    ? { ...(active.query ? { query: active.query } : {}), ...active.filters,
        ...(tool === 'search_jobs' ? { limit: active.limit } : {}) }
    : {}
  const merged: Record<string, unknown> = { ...defaults, ...args }
  if (tool === 'count_jobs') {
    delete merged.page
    delete merged.limit
  }
  if (tool === 'search_jobs' || tool === 'count_jobs') {
    if (active && (inherit || Number(args.page) > 1 || tool === 'count_jobs' && args.query === active.query) &&
        (active.filters.level || active.filters.exclude_level) &&
        !(typeof evidence === 'string' && evidence.trim() && message.toLowerCase().includes(evidence.trim().toLowerCase()))) {
      delete args.level
      delete args.exclude_level
      delete merged.level
      delete merged.exclude_level
      if (active.filters.level) merged.level = active.filters.level
      if (active.filters.exclude_level) merged.exclude_level = active.filters.exclude_level
    }
    // A copied prior polarity must not cancel the newly requested one.
    if (args.level && args.level === args.exclude_level) {
      if (active?.filters.exclude_level === args.exclude_level) delete merged.exclude_level
      else if (active?.filters.level === args.level) delete merged.level
      else throw new Error('Conflicting seniority constraints')
    }
    if (args.exclude_level && !args.level) delete merged.level
    if (merged.level) delete merged.exclude_level
    if (active && tool === 'search_jobs' &&
      (merged.level !== active.filters.level || merged.exclude_level !== active.filters.exclude_level)) merged.page = 1
  }
  return { ...step, arguments: parseAgentToolArguments(tool, merged) }
}

export class AgentPlannerService {
  async createPlan(message: string, context: AgentPlannerContext = {}, config?: RagChatRuntimeConfig): Promise<AgentPlan> {
    if (!message.trim()) throw new AgentPlannerError('Agent planner message must not be empty.')
    const parsed = plannerContextSchema.safeParse(context)
    if (!parsed.success) throw new AgentPlannerError('Agent planner context is invalid.', { cause: parsed.error })
    const availableTools = getAvailableAgentToolDefinitions(config)
    const prompt = buildAgentPlannerPrompt(message.trim(), parsed.data, availableTools)
    let raw: unknown
    try {
      raw = await llmService.generateJson<unknown>({
        provider: config?.provider || env.LLM_PROVIDER,
        model: config?.intent_model || env.LLM_MODEL_INTENT,
        prompt,
        schema: agentPlanJsonSchema
      })
    } catch (error) {
      throw new AgentPlannerError('Agent planner provider request failed.', { cause: error })
    }
    try {
      const first = agentPlanSchema.safeParse(raw)
      if (!first.success && parsed.data.active_search_context) {
        const fields = first.error.issues.map(issue => issue.path.join('.')).join(', ')
        raw = await llmService.generateJson<unknown>({
          provider: config?.provider || env.LLM_PROVIDER,
          model: config?.intent_model || env.LLM_MODEL_INTENT,
          prompt: `${prompt}\nRebuild the plan once. Invalid fields: ${fields}. Ready tool plans need steps and null pending_request. For total of current results use count_jobs with active filters, no page or limit. A job_search clarification must include pending_request.`,
          schema: agentPlanJsonSchema
        })
      }
      const plan = first.success ? first.data : agentPlanSchema.parse(raw)
      const active = parsed.data.active_search_context
      const exclusion = plan.steps.find(s => s.tool === 'search_jobs')?.arguments.exclude_level
      const lastTurn = parsed.data.session_hint?.trim().split('\n').at(-1) || ''
      if (active && !active.filters.level && !active.filters.exclude_level &&
          !parsed.data.pending_agent_request && lastTurn.includes('?') &&
          typeof exclusion === 'string' && Object.values(JobLevel).includes(exclusion as JobLevel)) {
        const label = exclusion[0].toUpperCase() + exclusion.slice(1)
        return { ...plan, intent: 'job_search', status: 'needs_clarification', answer_mode: 'clarification',
          needs_clarification: true, steps: [], clarification_question: `Bạn muốn chỉ xem việc ${label} hay loại ${label} khỏi kết quả?`,
          pending_request: { tool: 'search_jobs', arguments: { ...active.filters, query: active.query || null },
            missing_fields: ['level'], goal: plan.goal } }
      }
      const calls = new Map<string, number>()
      for (const step of plan.steps) {
        if (!availableTools.some(tool => tool.name === step.tool)) {
          throw new Error(`Tool ${step.tool} is disabled by runtime configuration.`)
        }
        const count = (calls.get(step.tool) || 0) + 1
        calls.set(step.tool, count)
        if (count > getAgentToolDefinition(step.tool).max_calls_per_plan) {
          throw new Error(`Tool ${step.tool} exceeds its planner call limit.`)
        }
      }
      if (plan.pending_request) plan.pending_request.arguments = withoutNulls(plan.pending_request.arguments)
      try {
        plan.steps = plan.steps.map(step => resolveStep(step, parsed.data, plan.use_active_search_context, message))
      } catch (error) {
        if (!(error instanceof InvalidPosition)) throw error
        return {
          ...plan, intent: plan.steps.some(step => step.tool === 'compare_jobs') ? 'job_comparison' : 'job_details',
          status: 'needs_clarification', answer_mode: 'clarification', needs_clarification: true,
          steps: [], pending_request: null,
          clarification_question: 'Bạn muốn xem vị trí nào trong danh sách hiện tại? Hãy chọn lại số thứ tự của tin.'
        }
      }
      return plan
    } catch (error) {
      throw new AgentPlannerError('Agent planner returned an invalid plan.', { cause: error })
    }
  }
}

export default new AgentPlannerService()
