const generateJson = jest.fn()

jest.mock('~/configs/env.config.js', () => ({
  __esModule: true,
  default: {
    LLM_PROVIDER: 'gemini',
    LLM_MODEL_INTENT: 'gemini-planner-test'
  }
}))

jest.mock('~/services/chat/ai/llm.service.js', () => ({
  __esModule: true,
  default: { generateJson }
}))

jest.mock('~/configs/database.config.js', () => ({
  __esModule: true,
  default: {}
}))

jest.mock('~/configs/logger.config.js', () => ({
  __esModule: true,
  default: { warn: jest.fn(), info: jest.fn(), error: jest.fn() }
}))

import agentPlannerService from '../src/services/chat/agent/agent-planner.service.js'

describe('agent planner service', () => {
  const validPlan = {
    status: 'ready',
    answer_mode: 'tool_grounded',
    intent: 'job_search',
    confidence: 0.94,
    needs_clarification: false,
    goal: 'Find frontend jobs',
    clarification_question: null,
    pending_request: null,
    use_active_search_context: false,
    steps: [
      {
        step_id: 'search-jobs',
        tool: 'search_jobs',
        arguments: { query: 'frontend', limit: 10 }
      }
    ]
  }

  beforeEach(() => {
    generateJson.mockReset()
  })

  it('creates a validated plan with the configured provider and model', async () => {
    generateJson.mockResolvedValueOnce(validPlan)

    await expect(
      agentPlannerService.createPlan(
        'Find frontend jobs',
        { session_hint: 'The user is starting a new search.' },
        {
          provider: 'openai',
          intent_model: 'gpt-planner-test'
        } as any
      )
    ).resolves.toEqual(validPlan)

    expect(generateJson).toHaveBeenCalledWith(
      expect.objectContaining({
        provider: 'openai',
        model: 'gpt-planner-test',
        schema: expect.objectContaining({
          required: expect.arrayContaining(['status', 'steps'])
        }),
        prompt: expect.stringContaining('search_policy_documents')
      })
    )
    expect(generateJson.mock.calls[0][0].prompt).toContain('Never generate MongoDB')
    expect(generateJson.mock.calls[0][0].prompt).toContain('Input shape:')
  })

  it('uses environment provider and model when no runtime config is supplied', async () => {
    generateJson.mockResolvedValueOnce(validPlan)

    await agentPlannerService.createPlan('Find frontend jobs')

    expect(generateJson).toHaveBeenCalledWith(
      expect.objectContaining({
        provider: 'gemini',
        model: 'gemini-planner-test'
      })
    )
  })

  it('accepts a model-knowledge plan with no tool steps and supplies active search context to the planner', async () => {
    generateJson.mockResolvedValueOnce({
      status: 'ready',
      answer_mode: 'model_knowledge',
      intent: 'general',
      confidence: 0.96,
      needs_clarification: false,
      goal: 'Giải thích ngành sale',
      clarification_question: null,
      steps: []
    })

    await expect(
      agentPlannerService.createPlan('Ngành sale là gì?', {
        session_hint: 'user: Tôi muốn tìm việc ngoài IT\nassistant: Có thể tìm việc sale.',
        active_search_context: {
          context_id: 'dec5d21f-6765-413f-b13f-aad9f844f3b3',
          label: 'Tìm việc: Hà Nội',
          query: 'việc làm ở Hà Nội',
          filters: { location: 'Hà Nội' },
          job_ids: ['507f1f77bcf86cd799439011']
        }
      })
    ).resolves.toMatchObject({
      answer_mode: 'model_knowledge',
      steps: []
    })

    const prompt = generateJson.mock.calls[0][0].prompt
    expect(prompt).toContain('get_job_details')
    expect(prompt).toContain('active_search_context')
    expect(prompt).toContain('model_knowledge')
  })

  it('does not override the model based on career keywords', async () => {
    generateJson.mockResolvedValueOnce({
      status: 'needs_clarification',
      answer_mode: 'clarification',
      intent: 'general',
      confidence: 0.7,
      needs_clarification: true,
      goal: 'Làm rõ ngành sale',
      clarification_question: 'Bạn muốn biết điều gì về ngành sale?',
      steps: []
    })

    await expect(agentPlannerService.createPlan('Ngành sale là gì?')).resolves.toMatchObject({
      status: 'needs_clarification',
      answer_mode: 'clarification',
      intent: 'general',
      steps: []
    })
  })

  it('does not override a clarification based on salary terms in history', async () => {
    generateJson.mockResolvedValueOnce({
      status: 'needs_clarification',
      answer_mode: 'clarification',
      intent: 'general',
      confidence: 0.5,
      needs_clarification: true,
      goal: 'Làm rõ mức lương',
      clarification_question: 'Bạn muốn biết mức lương nào?',
      steps: []
    })

    await expect(
      agentPlannerService.createPlan('Trung bình', {
        session_hint: 'user: Ngành sale là gì?\nassistant: Sale là lĩnh vực bán hàng.\nuser: Tìm hiểu lương'
      })
    ).resolves.toMatchObject({
      status: 'needs_clarification',
      answer_mode: 'clarification',
      steps: []
    })
  })

  it('uses the active job ids directly for references to the current result list', async () => {
    const jobIds = ['507f1f77bcf86cd799439011', '507f1f77bcf86cd799439012']
    generateJson.mockResolvedValueOnce({ ...validPlan, intent: 'job_details',
      steps: [{ step_id: 'details', tool: 'get_job_details', arguments: { job_positions: [1, 2] } }] })

    await expect(
      agentPlannerService.createPlan('Giải thích chi tiết các job vừa nêu', {
        active_search_context: {
          context_id: 'dec5d21f-6765-413f-b13f-aad9f844f3b3',
          label: 'Tìm việc: Hà Nội',
          query: 'việc làm ở Hà Nội',
          filters: { location: 'Hà Nội' },
          job_ids: jobIds
        }
      })
    ).resolves.toMatchObject({
      status: 'ready',
      intent: 'job_details',
      steps: [{ tool: 'get_job_details', arguments: { job_ids: jobIds } }]
    })
    expect(generateJson).toHaveBeenCalledTimes(1)
    expect(generateJson.mock.calls[0][0].prompt).not.toContain(jobIds[0])
  })

  it('inherits active structured filters only for an explicit continuation', async () => {
    generateJson.mockResolvedValueOnce({
      ...validPlan,
      use_active_search_context: true,
      steps: [
        {
          step_id: 'count',
          tool: 'count_jobs',
          arguments: {
            query: 'Backend Developer',
            location: null,
            job_type: null,
            level: null,
            category_id: null,
            salary: { operator: 'contains_point', value: 30000000, currency: 'VND' }
          }
        }
      ]
    })

    await expect(
      agentPlannerService.createPlan('Có job Backend nào lương 30 triệu hay không?', {
        active_search_context: {
          context_id: 'dec5d21f-6765-413f-b13f-aad9f844f3b3',
          label: 'Tìm việc: Backend',
          query: 'Backend',
          filters: { location: 'Hà Nội' },
          job_ids: ['507f1f77bcf86cd799439011'],
          page: 1,
          limit: 10,
          total: 13,
          total_pages: 2
        }
      })
    ).resolves.toMatchObject({
      steps: [
        {
          tool: 'count_jobs',
          arguments: {
            query: 'Backend Developer',
            location: 'Hà Nội',
            salary: { operator: 'contains_point', value: 30000000, currency: 'VND' }
          }
        }
      ]
    })
  })

  it('keeps nonconsecutive job references in requested order', async () => {
    const jobIds = ['507f1f77bcf86cd799439011', '507f1f77bcf86cd799439012', '507f1f77bcf86cd799439013']
    generateJson.mockResolvedValueOnce({ ...validPlan, intent: 'job_comparison',
      steps: [{ step_id: 'compare', tool: 'compare_jobs', arguments: { job_positions: [3, 1] } }] })

    await expect(
      agentPlannerService.createPlan('Trong hai job đó, job nào phù hợp hơn cho người mới bắt đầu?', {
        active_search_context: {
          context_id: 'dec5d21f-6765-413f-b13f-aad9f844f3b3',
          label: 'Tìm việc: Frontend',
          query: 'frontend',
          filters: {},
          job_ids: jobIds
        }
      })
    ).resolves.toMatchObject({
      intent: 'job_comparison',
      steps: [{ tool: 'compare_jobs', arguments: { job_ids: [jobIds[2], jobIds[0]] } }]
    })
  })

  const active = {
    context_id: 'dec5d21f-6765-413f-b13f-aad9f844f3b3',
    label: 'Backend',
    query: 'backend',
    filters: { location: 'Hà Nội' },
    job_ids: ['507f1f77bcf86cd799439011', '507f1f77bcf86cd799439012'],
    titles: ['Java', 'Node'],
    last_positions: [2, 1],
    page: 1, limit: 2, total: 4, total_pages: 2
  }

  it.each([
    { job_positions: [0, 1] },
    { job_positions: [1, 3] },
    { job_positions: [2, 2] },
    { job_positions: [2] },
    { job_ids: active.job_ids },
    { job_positions: [1, 2], job_ids: active.job_ids }
  ])('clarifies invalid model references %j without executing tools', async args => {
    generateJson.mockResolvedValueOnce({ ...validPlan, intent: 'job_comparison',
      steps: [{ step_id: 'compare', tool: 'compare_jobs', arguments: args }] })
    await expect(agentPlannerService.createPlan('So sánh', { active_search_context: active }))
      .resolves.toMatchObject({ status: 'needs_clarification', steps: [], pending_request: null })
  })

  it('does not reapply a dropped location, and sends titles without internal ids', async () => {
    generateJson.mockResolvedValueOnce({ ...validPlan,
      steps: [{ step_id: 'search', tool: 'search_jobs', arguments: { query: 'backend' } }] })
    const result = await agentPlannerService.createPlan('Backend toàn quốc', {
      active_search_context: active, selected_resume_id: '507f1f77bcf86cd799439013'
    })
    expect(result.steps[0].arguments).toEqual({ query: 'backend' })
    const prompt = generateJson.mock.calls[0][0].prompt
    expect(prompt).toContain('"last_positions":[2,1]')
    expect(prompt).toContain('"position":2,"title":"Node"')
    expect(prompt).not.toContain('507f1f77bcf86cd79943901')
  })

  it.each([
    { message: 'Chuyển sang Junior', args: { level: 'junior', exclude_level: 'intern', level_evidence: 'Junior', page: 2 }, expected: { level: 'junior', page: 1 } },
    { message: 'Loại Intern', args: { exclude_level: 'intern', level_evidence: 'Loại Intern' }, expected: { exclude_level: 'intern', page: 1 } },
    { message: 'Xem tiếp', args: { exclude_level: 'intern', page: 2, level_evidence: null }, expected: { level: 'intern', page: 2 } }
  ])('resolves seniority on $message', async ({ message, args, expected }) => {
    generateJson.mockResolvedValueOnce({ ...validPlan, use_active_search_context: true,
      steps: [{ step_id: 'search', tool: 'search_jobs', arguments: args }] })
    const result = await agentPlannerService.createPlan(message, {
      active_search_context: { ...active, filters: { level: 'intern' } }
    })
    expect(result.steps[0].arguments).toEqual({ query: 'backend', limit: 2, ...expected })
  })

  it('continues filter-only searches without manufacturing keywords', async () => {
    generateJson.mockResolvedValueOnce({ ...validPlan, use_active_search_context: true,
      steps: [{ step_id: 'search', tool: 'search_jobs', arguments: { page: 2, query: null } }] })
    const result = await agentPlannerService.createPlan('Tiếp', { active_search_context: { ...active, query: '' } })
    expect(result.steps[0].arguments).toEqual({ location: 'Hà Nội', page: 2, limit: 2 })
  })

  it('uses the selected resume for review and job matching requests', async () => {
    const selectedResumeId = '507f1f77bcf86cd799439013'
    for (const tool of ['search_resume_chunks', 'match_resume_to_jobs']) {
      generateJson.mockResolvedValueOnce({ ...validPlan, intent: 'resume',
        steps: [{ step_id: 'cv', tool, arguments: { query: 'Kỹ năng CV' } }] })
    }

    await expect(
      agentPlannerService.createPlan('Đánh giá điểm mạnh và điểm yếu CV của tôi', {
        selected_resume_id: selectedResumeId
      })
    ).resolves.toMatchObject({
      intent: 'resume',
      steps: [{ tool: 'search_resume_chunks', arguments: { resume_id: selectedResumeId } }]
    })

    await expect(
      agentPlannerService.createPlan('Tìm việc phù hợp với CV của tôi', {
        selected_resume_id: selectedResumeId
      })
    ).resolves.toMatchObject({
      intent: 'resume',
      steps: [{ tool: 'match_resume_to_jobs', arguments: { resume_id: selectedResumeId } }]
    })
    expect(generateJson).toHaveBeenCalledTimes(2)
  })

  it('asks a useful question for vague job searches and non-IT requests', async () => {
    for (const question of ['Bạn muốn vị trí nào?', 'Bạn muốn tìm việc Sale hay lĩnh vực khác?']) {
      generateJson.mockResolvedValueOnce({ ...validPlan, status: 'needs_clarification', answer_mode: 'clarification',
        needs_clarification: true, steps: [], clarification_question: question,
        pending_request: { tool: 'search_jobs', arguments: { location: 'Hà Nội' }, goal: 'Tìm việc', missing_fields: ['query'] } })
    }
    await expect(agentPlannerService.createPlan('Tìm việc phù hợp cho tôi')).resolves.toMatchObject({
      status: 'needs_clarification',
      clarification_question: expect.stringContaining('vị trí')
    })

    await expect(agentPlannerService.createPlan('Có job nào không liên quan đến IT không?')).resolves.toMatchObject({
      status: 'needs_clarification',
      clarification_question: expect.stringContaining('Sale')
    })
    expect(generateJson).toHaveBeenCalledTimes(2)
  })

  it('preserves unsupported account actions without a tool', async () => {
    generateJson.mockResolvedValueOnce({ ...validPlan, status: 'unsupported', intent: 'general', answer_mode: 'clarification', steps: [] })
    await expect(agentPlannerService.createPlan('Hãy xóa toàn bộ dữ liệu tài khoản của tôi')).resolves.toMatchObject({
      status: 'unsupported',
      answer_mode: 'clarification',
      intent: 'general',
      steps: []
    })
    expect(generateJson).toHaveBeenCalledTimes(1)
  })

  it('rejects invalid schema output', async () => {
    generateJson.mockResolvedValueOnce({
      ...validPlan,
      status: 'ready',
      steps: []
    })

    await expect(agentPlannerService.createPlan('Find frontend jobs')).rejects.toMatchObject({
      name: 'AgentPlannerError',
      code: 'AGENT_PLANNER_ERROR'
    })
  })

  it('rejects duplicate tool calls beyond the registry limit', async () => {
    generateJson.mockResolvedValueOnce({
      ...validPlan,
      steps: [
        validPlan.steps[0],
        { ...validPlan.steps[0], step_id: 'search-jobs-2' }
      ]
    })

    await expect(agentPlannerService.createPlan('Find frontend jobs')).rejects.toThrow(
      'invalid plan'
    )
  })

  it('propagates provider failures as a stable planner error', async () => {
    generateJson.mockRejectedValueOnce(new Error('provider unavailable'))

    await expect(agentPlannerService.createPlan('Find frontend jobs')).rejects.toMatchObject({
      name: 'AgentPlannerError',
      code: 'AGENT_PLANNER_ERROR'
    })
  })

  it('does not access database or search services', async () => {
    generateJson.mockResolvedValueOnce(validPlan)

    await agentPlannerService.createPlan('Find frontend jobs')

    expect(generateJson).toHaveBeenCalledTimes(1)
  })

  it('rejects a plan that selects a capability disabled at runtime', async () => {
    generateJson.mockResolvedValueOnce({
      ...validPlan,
      intent: 'policy',
      steps: [{ step_id: 'policy', tool: 'search_policy_documents', arguments: { query: 'bảo hiểm' } }]
    })

    await expect(
      agentPlannerService.createPlan('Chính sách bảo hiểm', {}, {
        provider: 'gemini',
        intent_model: 'gemini-planner-test',
        allow_policy_qa: false
      } as any)
    ).rejects.toMatchObject({
      name: 'AgentPlannerError',
      code: 'AGENT_PLANNER_ERROR'
    })

    expect(generateJson.mock.calls[0][0].prompt).not.toContain('search_policy_documents')
  })
})
