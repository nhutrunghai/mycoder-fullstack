import { ObjectId } from 'mongodb'
import { createCompanyValidator, updateCompanyValidator } from '../src/validators/client/company.validator'

const mockUpdate = jest.fn()
const mockUpload = jest.fn()
const mockDelete = jest.fn()
jest.mock('../src/configs/database.config', () => ({ __esModule: true, default: { companies: { findOneAndUpdate: mockUpdate } } }))
jest.mock('../src/providers/uploadthing.provider', () => ({ __esModule: true, default: { uploadCompanyImage: mockUpload, deleteFile: mockDelete } }))
import { companyMediaController } from '../src/controllers/client/company-media.controller'

const owner = { _id: new ObjectId(), user_id: new ObjectId() }
const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAACklEQVR4nGNgAAIAAAUAAXpeqz8AAAAASUVORK5CYII=', 'base64')
const fixture = (kind: string, options = {}, gallery: unknown[] = []) => companyMediaController(
  { method: 'POST', params: { kind }, query: {}, body: png, get: () => 'image/png', ...options } as any,
  { locals: { company: { ...owner, gallery } }, json: jest.fn() } as any
)
beforeEach(() => {
  jest.resetAllMocks()
  mockUpload.mockResolvedValue({ key: 'new', url: 'https://example.org/image' })
  mockDelete.mockResolvedValue({ success: true })
})
test('registration and editing accept the same optional details and reject server-managed media', () => {
  const body = { company_name: 'Công ty thử nghiệm', address: 'Hà Nội', offices: ['Đà Nẵng'], legal_name: 'Công ty TNHH Thử Nghiệm', founded_year: 2020, contact_email: 'hr@example.org', tax_code: '0123456789' }
  for (const schema of [createCompanyValidator, updateCompanyValidator]) {
    expect(schema.safeParse({ body }).success).toBe(true)
    expect(schema.safeParse({ body: { ...body, gallery: [{ key: 'other' }] } }).success).toBe(false)
    expect(schema.safeParse({ body: { ...body, founded_year: 9999 } }).success).toBe(false)
    expect(schema.safeParse({ body: { ...body, offices: Array(6).fill('Hà Nội') } }).success).toBe(false)
  }
})
test('replaces the logo on the owner record and only then cleans up the replaced file', async () => {
  mockUpdate.mockResolvedValue({ ...owner, logo_file_key: 'old' })
  await fixture('logo')
  expect(mockUpdate).toHaveBeenCalledWith(owner, { $set: { logo: 'https://example.org/image', logo_file_key: 'new', updated_at: expect.any(Date) } })
  expect(mockDelete).toHaveBeenCalledWith('old')
})
test('rejects invalid formats and a full gallery before uploading', async () => {
  await expect(fixture('cover', { body: Buffer.from('not an image') })).rejects.toThrow()
  await expect(fixture('gallery', {}, Array(6).fill({}))).rejects.toThrow()
  expect(mockUpload).not.toHaveBeenCalled()
})
test('enforces the six-image limit atomically and removes the unused upload', async () => {
  mockUpdate.mockResolvedValue(null)
  await expect(fixture('gallery')).rejects.toThrow()
  expect(mockUpdate.mock.calls[0][0]).toEqual({ ...owner, 'gallery.5': { $exists: false } })
  expect(mockDelete).toHaveBeenCalledWith('new')
})
test('does not remove a storage object if its key is absent from this company', async () => {
  mockUpdate.mockResolvedValue(null)
  await fixture('gallery', { method: 'DELETE', query: { key: 'not-owned' } })
  expect(mockUpdate.mock.calls[0][0]).toEqual({ ...owner, 'gallery.key': 'not-owned' })
  expect(mockDelete).not.toHaveBeenCalled()
})
