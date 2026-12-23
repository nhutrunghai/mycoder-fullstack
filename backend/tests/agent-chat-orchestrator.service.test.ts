const mockAudit = jest.fn()

jest.mock('../src/configs/logger.config.js', () => ({
  __esModule: true,
  default: {
    warn: jest.fn(),
    fatal: jest.fn()
  }
}))

jest.mock('../src/configs/env.config.js', () => ({
  __esModule: true,
  default: {
    LLM_PROVIDER: 'gemini',
    LLM_MODEL_INTENT: 'intent',
    LLM_MODEL_CHAT: 'chat',
    EMBEDDING_API_URL: 'http://localhost:8000',
    OPENAI_BASE_URL: 'https://api.openai.com/v1',
    OPENAI_EMBEDDING_MODEL: 'embedding',
    RESUME_EMBEDDING_DIMS: 1536,
    GEMINI_API_TIMEOUT_MS: 1000,
    OPENAI_API_TIMEOUT_MS: 1000
  }
}))

jest.mock('../src/configs/database.config.js', () => ({
  __esModule: true,
  default: {
    systemSettings: {
      findOne: jest.fn()
    },
    agentExecutionLogs: {
      insertOne: jest.fn()
    }
  }
}))

import { AgentChatOrchestratorService } from '../src/services/chat/agent/agent-chat-orchestrator.service.js'

const config = {
  enabled: true,
  agentic_enabled: true,
  provider: 'gemini' as const,
  intent_model: 'intent',
  chat_model: 'chat',
  cv_visual_review_model: 'visual',
  job_search_top_k: 5,
  job_explanation_top_k: 5,
  cv_review_top_k: 5,
  answer_context_limit: 3,
  allow_cv_review: true,
  allow_job_qa: true,
  allow_policy_qa: true,
  allow_general_qa: true,
  maintenance_message: null
}

const session = {
  _id: '507f1f77bcf86cd799439012',
  turns: [{ role: 'user', content: 'Tìm việc frontend', created_at: new Date() }]
} as never

const readyPlan = {
  status: 'ready',
  intent: 'job_search',
  confidence: 0.9,
  needs_clarification: false,
  goal: 'Tìm việc frontend',
  clarification_question: null,
  steps: [{ step_id: 'search', tool: 'search_jobs', arguments: { query: 'frontend' } }]
} as never

describe('agent chat orchestrator service', () => {
  beforeEach(() => jest.clearAllMocks())

  it('keeps the newest 20 user turns even with long messages and drops the 21st oldest', async () => {
    const createPlan = jest.fn().mockRejectedValue(new Error('stop at planner input'))
    const service = new AgentChatOrchestratorService({ planner: { createPlan } })
    const preference = 'Tôi không làm ca đêm'
    const history = [preference, ...Array(18).fill('x'.repeat(600)), 'newest']
    for (const contents of [history, [...history, 'next']]) {
      await expect(service.respond({
        message: 'Tìm việc backend',
        user_id: '507f1f77bcf86cd799439011',
        config,
        session: { turns: contents.map(content => ({ role: 'user', content })) } as never
      })).rejects.toThrow('stop at planner input')
    }
    expect(createPlan.mock.calls[0][1].session_hint).toContain(preference)
    expect(createPlan.mock.calls[0][1].session_hint.split('\n')).toHaveLength(20)
    expect(createPlan.mock.calls[0][1].session_hint).toContain('x'.repeat(500))
    expect(createPlan.mock.calls[0][1].session_hint).not.toContain('x'.repeat(501))
    expect(createPlan.mock.calls[0][1].session_hint).toMatch(/user: newest$/)
    expect(createPlan.mock.calls[1][1].session_hint).not.toContain(preference)
  })

  it('runs planner, executor and synthesizer then returns legacy-compatible sources', async () => {
    const service = new AgentChatOrchestratorService({
      planner: { createPlan: jest.fn().mockResolvedValue(readyPlan) },
      clarification: { resolve: jest.fn().mockReturnValue({ status: 'ready' }) },
      executor: {
        executePlan: jest.fn().mockResolvedValue({
          status: 'completed',
          plan_status: 'ready',
          steps: [
            {
              step_id: 'search',
              tool: 'search_jobs',
              status: 'completed',
              data: { items: [] },
              sources: [{ type: 'job', id: '507f1f77bcf86cd799439013', title: 'Frontend' }]
            }
          ]
        })
      },
      synthesizer: {
        synthesize: jest.fn().mockResolvedValue({
          answer: 'Đã tìm thấy việc phù hợp.',
          sources: [{ source_id: 'job:507f1f77bcf86cd799439013', type: 'job', id: '507f1f77bcf86cd799439013', title: 'Frontend' }]
        })
      },
      audit: { create: mockAudit }
    })

    await expect(
      service.respond({
        message: 'Tìm việc frontend',
        user_id: '507f1f77bcf86cd799439011',
        session,
        config
      })
    ).resolves.toMatchObject({
      intent: 'job_search',
      answer: 'Đã tìm thấy việc phù hợp.',
      sources: [
        {
          type: 'job',
          job_id: '507f1f77bcf86cd799439013',
          title: 'Frontend',
          company: ''
        }
      ]
    })
    expect(mockAudit).toHaveBeenCalledTimes(1)
  })

  it('does not execute tools for a clarification plan', async () => {
    const plan = {
      ...readyPlan,
      status: 'needs_clarification',
      needs_clarification: true,
      clarification_question: 'Bạn muốn tìm việc ở đâu?',
      steps: []
    } as never
    const executePlan = jest.fn().mockResolvedValue({
      status: 'completed',
      plan_status: 'ready',
      steps: []
    })
    const service = new AgentChatOrchestratorService({
      planner: { createPlan: jest.fn().mockResolvedValue(plan) },
      clarification: { resolve: jest.fn().mockReturnValue({ status: 'clarification', question: 'Bạn muốn tìm việc ở đâu?' }) },
      executor: { executePlan },
      synthesizer: {
        synthesize: jest.fn().mockResolvedValue({ answer: 'Bạn muốn tìm việc ở đâu?', sources: [] })
      },
      audit: { create: mockAudit }
    })

    await service.respond({
      message: 'Tìm việc',
      user_id: '507f1f77bcf86cd799439011',
      session,
      config
    })

    expect(executePlan).not.toHaveBeenCalled()
    expect(mockAudit).toHaveBeenCalledTimes(1)
  })

  it('persists a structured pending request and supplies it to the next turn planner', async () => {
    const clarificationPlan = {
      ...readyPlan,
      status: 'needs_clarification',
      answer_mode: 'clarification',
      needs_clarification: true,
      clarification_question: 'Bạn muốn tìm ở khu vực nào?',
      steps: [],
      pending_request: {
        tool: 'search_jobs',
        arguments: {
          query: 'Backend',
          job_type: 'remote',
          salary: { operator: 'contains_point', value: 30000000, currency: 'VND' }
        },
        missing_fields: ['location'],
        goal: 'Tìm việc Backend từ xa có mức lương 30 triệu'
      }
    } as never
    const readySearchPlan = {
      ...readyPlan,
      answer_mode: 'tool_grounded',
      steps: [
        {
          step_id: 'search',
          tool: 'search_jobs',
          arguments: {
            query: 'Backend',
            location: 'Hà Nội',
            job_type: 'remote',
            salary: { operator: 'contains_point', value: 30000000, currency: 'VND' }
          }
        }
      ],
      pending_request: null
    } as never
    const createPlan = jest.fn().mockResolvedValueOnce(clarificationPlan).mockResolvedValueOnce(readySearchPlan)
    const service = new AgentChatOrchestratorService({
      planner: { createPlan },
      clarification: {
        resolve: jest
          .fn()
          .mockReturnValueOnce({ status: 'clarification', question: 'Bạn muốn tìm ở khu vực nào?' })
          .mockReturnValueOnce({ status: 'ready' })
      },
      executor: {
        executePlan: jest.fn().mockResolvedValue({
          status: 'completed',
          plan_status: 'ready',
          steps: [
            {
              step_id: 'search',
              tool: 'search_jobs',
              status: 'completed',
              data: { items: [], total: 0, page: 1, limit: 10, total_pages: 0 },
              sources: []
            }
          ]
        })
      },
      synthesizer: { synthesize: jest.fn().mockResolvedValue({ answer: 'Đã xử lý.', sources: [] }) },
      audit: { create: mockAudit }
    })

    const first = await service.respond({
      message: 'Có job Backend remote lương 30 triệu không?',
      user_id: '507f1f77bcf86cd799439011',
      session,
      config
    })
    const secondSession = {
      ...session,
      pending_agent_request: first.pending_agent_request
    } as never

    await service.respond({
      message: 'Hà Nội',
      user_id: '507f1f77bcf86cd799439011',
      session: secondSession,
      config
    })

    expect(first.pending_agent_request).toMatchObject({
      created_at: expect.any(Date),
      tool: 'search_jobs',
      missing_fields: ['location'],
      arguments: expect.objectContaining({ query: 'Backend', job_type: 'remote' })
    })
    expect(createPlan.mock.calls[1][1].pending_agent_request).toStrictEqual({
      tool: 'search_jobs',
      arguments: first.pending_agent_request?.arguments,
      missing_fields: ['location'],
      goal: first.pending_agent_request?.goal
    })
  })

  it('passes active filters and pagination into the planner for a next-page request', async () => {
    const createPlan = jest.fn().mockResolvedValue({
      ...readyPlan,
      answer_mode: 'tool_grounded',
      pending_request: null
    })
    const service = new AgentChatOrchestratorService({
      planner: { createPlan },
      clarification: { resolve: jest.fn().mockReturnValue({ status: 'ready' }) },
      executor: { executePlan: jest.fn().mockResolvedValue({ status: 'completed', plan_status: 'ready', steps: [] }) },
      synthesizer: { synthesize: jest.fn().mockResolvedValue({ answer: 'Không có thêm kết quả.', sources: [] }) },
      audit: { create: mockAudit }
    })
    const pagedSession = {
      ...session,
      search_contexts: [
        {
          context_id: 'dec5d21f-6765-413f-b13f-aad9f844f3b3',
          label: 'Tìm việc: Backend',
          query: 'Backend',
          filters: { location: 'Hà Nội', job_type: 'remote' },
          job_ids: ['507f1f77bcf86cd799439013'],
          page: 1,
          limit: 10,
          total: 27,
          total_pages: 3,
          status: 'active',
          created_at: new Date(),
          updated_at: new Date()
        }
      ]
    } as never

    await service.respond({
      message: 'Xem tiếp',
      user_id: '507f1f77bcf86cd799439011',
      session: pagedSession,
      config
    })

    expect(createPlan.mock.calls[0][1]).toMatchObject({
      active_search_context: {
        query: 'Backend',
        filters: { location: 'Hà Nội', job_type: 'remote' },
        page: 1,
        total_pages: 3
      }
    })
  })

  it('blocks disabled general answers without executing tools or triggering fallback', async () => {
    const executePlan = jest.fn()
    const synthesize = jest.fn()
    const service = new AgentChatOrchestratorService({
      planner: { createPlan: jest.fn().mockResolvedValue({
        status: 'ready', intent: 'general', answer_mode: 'model_knowledge', steps: []
      }) },
      executor: { executePlan },
      synthesizer: { synthesize },
      audit: { create: mockAudit }
    })
    await expect(service.respond({
      message: 'What is sales?', session, user_id: '507f1f77bcf86cd799439011',
      config: { ...config, allow_general_qa: false }
    })).resolves.toMatchObject({ intent: 'general_chat', answer: expect.stringContaining('đang tắt'), sources: [] })
    expect(executePlan).not.toHaveBeenCalled()
    expect(synthesize).not.toHaveBeenCalled()
    expect(mockAudit).toHaveBeenCalledTimes(1)
  })

  it('maps model-knowledge general answers to general_chat', async () => {
    const plan = {
      status: 'ready',
      answer_mode: 'model_knowledge',
      intent: 'general',
      confidence: 0.9,
      needs_clarification: false,
      goal: 'Explain a career topic',
      clarification_question: null,
      steps: []
    } as never
    const executePlan = jest.fn().mockResolvedValue({
      status: 'completed',
      plan_status: 'ready',
      steps: []
    })
    const service = new AgentChatOrchestratorService({
      planner: { createPlan: jest.fn().mockResolvedValue(plan) },
      clarification: { resolve: jest.fn().mockReturnValue({ status: 'ready' }) },
      executor: { executePlan },
      synthesizer: {
        synthesize: jest.fn().mockResolvedValue({ answer: 'General answer', sources: [] })
      },
      audit: { create: mockAudit }
    })

    await expect(
      service.respond({
        message: 'What is sales?',
        user_id: '507f1f77bcf86cd799439011',
        session,
        config: { ...config, job_search_top_k: 7, cv_review_top_k: 15, job_explanation_top_k: 3 }
      })
    ).resolves.toMatchObject({
      intent: 'general_chat',
      answer: 'General answer',
      sources: []
    })
    expect(executePlan).toHaveBeenCalledTimes(1)
    expect(executePlan).toHaveBeenCalledWith(plan, expect.objectContaining({
      defaultSearchLimit: 7, cvReviewLimit: 15, jobExplanationLimit: 3
    }))
  })

  it('propagates planner errors so the chat service can use legacy fallback', async () => {
    const service = new AgentChatOrchestratorService({
      planner: { createPlan: jest.fn().mockRejectedValue(new Error('provider unavailable')) }
    })

    await expect(
      service.respond({
        message: 'Tìm việc frontend',
        user_id: '507f1f77bcf86cd799439011',
        session,
        config
      })
    ).rejects.toThrow('provider unavailable')
    expect(mockAudit).not.toHaveBeenCalled()
  })
})
