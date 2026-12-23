import { randomUUID } from 'node:crypto'
import logger from '~/configs/logger.config.js'
import { ChatIntent } from '~/constants/chat-intent.js'
import { RagChatRuntimeConfig } from '~/services/admin/system-setting.service.js'
import agentAnswerSynthesizerService, {
  AgentAnswerSource,
  AgentAnswerSynthesizerService
} from '~/services/chat/agent/agent-answer-synthesizer.service.js'
import agentAuditService, { AgentAuditService } from '~/services/chat/agent/agent-audit.service.js'
import agentClarificationService, { AgentClarificationService } from '~/services/chat/agent/agent-clarification.service.js'
import agentPlannerService, {
  AgentPlannerService,
  SESSION_TURN_LIMIT,
  SESSION_TURN_CHAR_LIMIT
} from '~/services/chat/agent/agent-planner.service.js'
import agentToolExecutorService, {
  AgentToolExecutorResult,
  AgentToolExecutorService
} from '~/services/chat/agent/agent-tool-executor.service.js'
import { AgentPlan } from '~/services/chat/agent/schemas/agent-plan.schema.js'
import { parseAgentToolArguments } from '~/services/chat/agent/tools/tool-arguments.schema.js'
import searchContextService from '~/services/chat/context/search-context.service.js'
import { ChatSource, ChatSessionDocument, PendingAgentRequest, SearchContext } from '~/services/chat/types/chat.type.js'

type AgentChatInput = {
  message: string
  user_id: string
  session: ChatSessionDocument
  resume_id?: string
  config: RagChatRuntimeConfig
}

export type AgentChatResult = {
  intent: ChatIntent
  answer: string
  sources: ChatSource[]
  search_contexts?: SearchContext[]
  pending_agent_request?: PendingAgentRequest | null
}

type AgentChatDependencies = {
  planner?: Pick<AgentPlannerService, 'createPlan'>
  clarification?: Pick<AgentClarificationService, 'resolve'>
  executor?: Pick<AgentToolExecutorService, 'executePlan'>
  synthesizer?: Pick<AgentAnswerSynthesizerService, 'synthesize'>
  audit?: Pick<AgentAuditService, 'create'>
}

function toChatIntent(plan: AgentPlan): ChatIntent {
  switch (plan.intent) {
    case 'job_details':
    case 'job_comparison':
      return 'job_explanation'
    case 'resume':
      return 'cv_review'
    case 'policy':
      return 'policy_qa'
    case 'job_search':
      return 'job_search'
    case 'general':
      return 'general_chat'
    default:
      return 'unsupported'
  }
}

function toChatSources(sources: AgentAnswerSource[]): ChatSource[] {
  const normalized = new Map<string, ChatSource>()

  for (const source of sources) {
    if (source.type === 'policy') {
      normalized.set(source.source_id, { type: 'policy', policy_document_id: source.id, title: source.title || 'Chính sách MYCODER' })
    }
    if (source.type === 'job') {
      normalized.set(source.source_id, {
        type: 'job',
        job_id: source.id,
        title: source.title || 'Tin tuy\u1ec3n d\u1ee5ng',
        company: ''
      })
    }

    if (source.type === 'resume') {
      normalized.set(source.source_id, {
        type: 'resume',
        resume_id: source.id,
        title: source.title || 'CV \u0111\u00e3 ch\u1ecdn',
        chunk_index: 0
      })
    }
  }

  return [...normalized.values()]
}

function buildSessionHint(session: ChatSessionDocument) {
  return session.turns
    .slice(-SESSION_TURN_LIMIT)
    .filter((turn) => turn.role === 'user')
    .map((turn) => `${turn.role}: ${turn.content.replace(/\s+/g, ' ').trim().slice(0, SESSION_TURN_CHAR_LIMIT)}`)
    .join('\n')
}

function getActiveSearchContext(session: ChatSessionDocument) {
  const activeContext = searchContextService.list(session.search_contexts, 'active')[0]
  if (!activeContext) {
    return undefined
  }
  const titles = new Map<string, string>()
  let lastPositions: number[] = []
  for (const turn of session.turns.slice(-SESSION_TURN_LIMIT)) {
    const positions: number[] = []
    for (const source of turn.sources || []) {
      if (source.type !== 'job') continue
      const index = activeContext.job_ids.indexOf(source.job_id)
      if (index < 0) continue
      titles.set(source.job_id, source.title.slice(0, 160))
      positions.push(index + 1)
    }
    if (positions.length) lastPositions = positions
  }

  return {
    context_id: activeContext.context_id,
    label: activeContext.label,
    query: activeContext.query,
    filters: activeContext.filters,
    job_ids: activeContext.job_ids,
    titles: activeContext.job_ids.map(id => titles.get(id) || ''),
    last_positions: lastPositions,
    page: activeContext.page || 1,
    limit: activeContext.limit || 10,
    total: activeContext.total ?? activeContext.job_ids.length,
    total_pages: activeContext.total_pages ?? (activeContext.job_ids.length ? 1 : 0)
  }
}

function notExecutable(plan: AgentPlan): AgentToolExecutorResult {
  return {
    status: 'not_executable',
    plan_status: plan.status,
    steps: []
  }
}

function toSearchContexts(plan: AgentPlan, execution: AgentToolExecutorResult, session: ChatSessionDocument): SearchContext[] | undefined {
  const searchStep = plan.steps.find((step) => step.tool === 'search_jobs' || step.tool === 'match_resume_to_jobs')
  const completedStep = execution.steps.find(
    (step) => step.status === 'completed' && step.tool === searchStep?.tool && step.data && typeof step.data === 'object'
  )

  if (!searchStep || !completedStep) {
    return undefined
  }

  const isResumeMatch = searchStep.tool === 'match_resume_to_jobs'
  const parsed = isResumeMatch
    ? parseAgentToolArguments('match_resume_to_jobs', searchStep.arguments)
    : parseAgentToolArguments('search_jobs', searchStep.arguments)
  const data = completedStep.data as {
    items?: Array<{ job_id?: unknown }>
    jobs?: Array<{ job_id?: unknown }>
    page?: number
    limit?: number
    total?: number
    total_pages?: number
  }
  const jobIds = (isResumeMatch ? data.jobs || [] : data.items || [])
    .map((item) => (typeof item.job_id === 'string' ? item.job_id : ''))
    .filter(Boolean)

  const query = parsed.query || (isResumeMatch ? 'CV' : '')
  const filters = Object.fromEntries(
    Object.entries(parsed).filter(([key]) => !['query', 'page', 'limit', 'resume_id'].includes(key))
  )
  return searchContextService.create(session.search_contexts, {
    label: `${isResumeMatch ? 'Việc phù hợp CV' : 'Tìm việc'}: ${query || plan.goal}`.slice(0, 80),
    query,
    filters,
    job_ids: jobIds.slice(0, 20),
    page: data.page || 1,
    limit: data.limit || Math.max(jobIds.length, 1),
    total: data.total ?? jobIds.length,
    total_pages: data.total_pages ?? (jobIds.length ? 1 : 0)
  }).contexts
}

export class AgentChatOrchestratorService {
  private readonly planner: Pick<AgentPlannerService, 'createPlan'>
  private readonly clarification: Pick<AgentClarificationService, 'resolve'>
  private readonly executor: Pick<AgentToolExecutorService, 'executePlan'>
  private readonly synthesizer: Pick<AgentAnswerSynthesizerService, 'synthesize'>
  private readonly audit: Pick<AgentAuditService, 'create'>

  constructor(dependencies: AgentChatDependencies = {}) {
    this.planner = dependencies.planner ?? agentPlannerService
    this.clarification = dependencies.clarification ?? agentClarificationService
    this.executor = dependencies.executor ?? agentToolExecutorService
    this.synthesizer = dependencies.synthesizer ?? agentAnswerSynthesizerService
    this.audit = dependencies.audit ?? agentAuditService
  }

  async respond(input: AgentChatInput): Promise<AgentChatResult> {
    const startedAt = Date.now()
    const correlationId = randomUUID()
    const pending = input.session.pending_agent_request
    const sessionHint = buildSessionHint(input.session)
    const active = getActiveSearchContext(input.session)
    const plan = await this.planner.createPlan(
      input.message,
      {
        session_hint: sessionHint,
        selected_resume_id: input.resume_id,
        active_search_context: active,
        pending_agent_request: pending
          ? {
              tool: pending.tool,
              arguments: pending.arguments,
              missing_fields: pending.missing_fields,
              goal: pending.goal
            }
          : undefined
      },
      input.config
    )
    const generalDisabled = input.config.allow_general_qa === false && plan.status === 'ready' &&
      (plan.intent === 'general' || plan.answer_mode === 'model_knowledge')
    const clarification = this.clarification.resolve(plan)
    const execution =
      !generalDisabled && clarification.status === 'ready'
        ? await this.executor.executePlan(plan, {
            user_id: input.user_id,
            defaultSearchLimit: input.config.job_search_top_k,
            jobExplanationLimit: input.config.job_explanation_top_k,
            cvReviewLimit: input.config.cv_review_top_k
          })
        : notExecutable(plan)
    const result = generalDisabled
      ? { answer: 'Hỏi đáp kiến thức chung hiện đang tắt.', sources: [] }
      : await this.synthesizer.synthesize(
          input.message, plan, execution, input.config,
          plan.answer_mode === 'model_knowledge' ? sessionHint : sessionHint.split('\n').filter(line => line.startsWith('user:')).join('\n'),
          active?.job_ids
        )
    const searchContexts = toSearchContexts(plan, execution, input.session)
    const pendingAgentRequest =
      plan.status === 'needs_clarification' && plan.pending_request
        ? {
            ...plan.pending_request,
            created_at: new Date()
          }
        : null

    await this.writeAudit({
      user_id: input.user_id,
      session_id: String(input.session._id),
      correlation_id: correlationId,
      plan,
      execution,
      total_duration_ms: Date.now() - startedAt
    })

    return {
      intent: toChatIntent(plan),
      answer: result.answer,
      sources: toChatSources(result.sources),
      ...(searchContexts ? { search_contexts: searchContexts } : {}),
      pending_agent_request: pendingAgentRequest
    }
  }

  private async writeAudit(input: Parameters<AgentAuditService['create']>[0]) {
    try {
      await this.audit.create(input)
    } catch (error) {
      logger.warn({ err: error, correlation_id: input.correlation_id }, 'Agent execution audit write failed')
    }
  }
}

const agentChatOrchestratorService = new AgentChatOrchestratorService()
export default agentChatOrchestratorService
