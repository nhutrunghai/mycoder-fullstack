import { ObjectId } from 'mongodb'
import { updateCompanyValidator } from '../src/validators/client/company.validator'

const mockUpdateCompany = jest.fn()

jest.mock('../src/configs/database.config', () => ({
  __esModule: true,
  default: {
    companies: { findOneAndUpdate: mockUpdateCompany }
  }
}))
jest.mock('../src/providers/uploadthing.provider', () => ({ __esModule: true, default: {} }))

import companyService from '../src/services/client/company.service'

describe('employer profile edits', () => {
  it('limits company edits to profile fields and safe URLs, including removal', () => {
    expect(updateCompanyValidator.safeParse({ body: { website: '', logo: '' } }).success).toBe(true)
    expect(updateCompanyValidator.safeParse({ body: { website: 'https://example.org' } }).success).toBe(true)
    for (const body of [
      { website: 'javascript:alert(1)' }, { logo: 'file:///image.jpg' }, { company_name: 'X' },
      { description: 'x'.repeat(501) }, { verified: true }, { user_id: 'someone' }, { logo_file_key: 'other' }
    ]) {
      expect(updateCompanyValidator.safeParse({ body }).success).toBe(false)
    }
  })

  it('matches company and owner together and leaves the logo key alone unless the logo changes', async () => {
    const company = { _id: new ObjectId(), user_id: new ObjectId(), company_name: 'Studio', address: 'HN' }
    await companyService.updateCompany(company, { description: 'New' })
    expect(mockUpdateCompany).toHaveBeenCalledWith(
      { _id: company._id, user_id: company.user_id },
      { $set: { description: 'New', updated_at: expect.any(Date) } },
      { returnDocument: 'after' }
    )
    await companyService.updateCompany(company, { logo: 'https://example.org/logo.png' })
    expect(mockUpdateCompany.mock.lastCall[1].$unset).toEqual({ logo_file_key: '' })
  })
})
