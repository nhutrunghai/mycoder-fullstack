jest.mock('../src/configs/elasticsearch.config.js', () => ({
  __esModule: true,
  default: {
    getInstance: jest.fn()
  }
}))

jest.mock('../src/configs/env.config.js', () => ({
  __esModule: true,
  default: {
    PUBLIC_JOBS_SEARCH_INDEX: 'public-jobs'
  }
}))

import lexicalJobSearchService from '../src/services/chat/search/lexical-job-search.service.js'
import { buildVietnameseInsensitivePattern } from '../src/services/chat/search/location-pattern.util.js'

describe('public lexical search filters', () => {
  it('builds location, salary-band, and recent-publication filters', () => {
    const filters = lexicalJobSearchService.buildPublicSearchFilters({
      location: 'Ha Noi',
      salary_band: '15-to-25',
      posted_within_days: 7,
      page: 1,
      limit: 10
    })

    expect(filters).toEqual(
      expect.arrayContaining([
        {
          regexp: {
            location: {
              value: expect.stringContaining('.*'),
              case_insensitive: true
            }
          }
        },
        { range: { 'salary.max': { gte: 15000000 } } },
        { range: { 'salary.min': { lte: 25000000 } } },
        {
          range: {
            published_at: {
              gte: expect.any(String)
            }
          }
        }
      ])
    )
  })

  it('matches Vietnamese place names with unaccented search terms', () => {
    const haNoi = new RegExp(buildVietnameseInsensitivePattern('Ha Noi'), 'i')
    const hoChiMinh = new RegExp(buildVietnameseInsensitivePattern('Ho Chi Minh'), 'i')
    expect(haNoi.test('Hà Nội')).toBe(true)
    expect(hoChiMinh.test('TP. Hồ Chí Minh')).toBe(true)
  })
})
