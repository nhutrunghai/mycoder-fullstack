import assert from 'node:assert/strict'
import test from 'node:test'
import ExcelJS from 'exceljs'
import { planPayload, readPlanImport, searchableText, validatePlanImport } from '../src/utils/adminTableData.js'

const plan = { code: 'test-plan', name: 'Test plan', daily_price: 50000, min_duration_days: 1, max_duration_days: 30, default_priority: 100, sort_order: 0, is_active: false }

test('search ignores Vietnamese accents and case', () => {
  assert.equal(searchableText('\u0110\u1ed9 \u01b0u ti\u00ean'), 'do uu tien')
})

test('import only allows writable fields', () => {
  assert.deepEqual(validatePlanImport([{ ...plan, _id: 'private', total_promotions: 10 }]), [plan])
  assert.deepEqual(planPayload({ code: plan.code, secret: 'private' }), { code: plan.code })
})

test('import rejects duplicate codes, invalid bounds and invalid types', () => {
  for (const rows of [
    [], [plan, plan],
    [{ ...plan, daily_price: -1 }],
    [{ ...plan, daily_price: '50000' }],
    [{ ...plan, min_duration_days: 31 }],
    [{ ...plan, is_active: 'false' }],
    [{ ...plan, currency: 'invalid' }],
    Array.from({ length: 16 }, (_, i) => ({ ...plan, code: `test-${i}` })),
  ]) assert.throws(() => validatePlanImport(rows))
})

test('JSON reader and file limits', async () => {
  assert.deepEqual(await readPlanImport({ name: 'plans.json', size: 10, text: async () => JSON.stringify([plan]) }), [plan])
  await assert.rejects(readPlanImport({ name: 'plans.json', size: 1048577 }))
  await assert.rejects(readPlanImport({ name: 'plans.csv', size: 10 }))
})

test('Excel import preserves typed fields and rejects formula cells', async () => {
  const workbook = new ExcelJS.Workbook()
  const sheet = workbook.addWorksheet('Records')
  sheet.addRow(Object.keys(plan))
  sheet.addRow(Object.values(plan))
  const file = async () => {
    const bytes = await workbook.xlsx.writeBuffer()
    return { name: 'plans.xlsx', size: bytes.length, arrayBuffer: async () => bytes }
  }
  assert.deepEqual(validatePlanImport(await readPlanImport(await file())), [plan])
  sheet.getCell('C2').value = { formula: '1+1', result: 2 }
  await assert.rejects(readPlanImport(await file()))
})
