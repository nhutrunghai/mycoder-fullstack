export function searchableText(value) {
  return String(value ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/gi, 'd').toLowerCase()
}

async function createWorkbook() {
  const { default: excel } = await import('exceljs')
  return new excel.Workbook()
}

export async function downloadAdminData(filename, records, format = 'json') {
  const fields = [...new Set(records.flatMap((record) => Object.keys(record)))]
  let content
  let type = 'application/json'
  if (format === 'xlsx') {
    const workbook = await createWorkbook()
    const sheet = workbook.addWorksheet('Records')
    sheet.addRow(fields)
    for (const row of records) sheet.addRow(fields.map((field) => row[field]))
    content = await workbook.xlsx.writeBuffer()
    type = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  } else if (format === 'csv') {
    const { default: papa } = await import('papaparse')
    content = '\uFEFF' + papa.unparse(records, { columns: fields, escapeFormulae: /^\s*[=+\-@\t\r]/ })
    type = 'text/csv;charset=utf-8'
  } else if (format === 'xml') {
    const doc = document.implementation.createDocument(null, 'records')
    for (const record of records) {
      const row = doc.createElement('record')
      for (const [name, value] of Object.entries(record)) {
        const field = doc.createElement('field')
        field.setAttribute('name', name)
        field.textContent = JSON.stringify(value ?? null)
        row.append(field)
      }
      doc.documentElement.append(row)
    }
    content = new XMLSerializer().serializeToString(doc)
    type = 'application/xml'
  } else {
    content = JSON.stringify(records, null, 2)
  }
  const url = URL.createObjectURL(new Blob([content], { type }))
  const link = document.createElement('a')
  link.href = url
  link.download = `${filename}.${format}`
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export const PLAN_FIELDS = ['code', 'name', 'description', 'daily_price', 'currency', 'min_duration_days', 'max_duration_days', 'default_priority', 'sort_order', 'is_active']
export const PLAN_IMPORT_LIMIT = 15

export async function readPlanImport(file) {
  if (file.size > 1024 * 1024) throw new Error('File nhập tối đa 1 MB.')
  const extension = file.name.split('.').pop()?.toLowerCase()
  if (extension === 'json') return JSON.parse(await file.text())
  if (extension === 'xml') {
    const xml = await file.text()
    if (/<!DOCTYPE|<!ENTITY/i.test(xml)) throw new Error('XML không được chứa DTD hoặc khai báo entity.')
    const doc = new DOMParser().parseFromString(xml, 'application/xml')
    if (doc.documentElement.localName !== 'records' || doc.querySelector('parsererror')) throw new Error('XML không đúng cấu trúc từ file xuất của hệ thống.')
    return Array.from(doc.documentElement.children, (record) => {
      if (record.localName !== 'record') throw new Error('XML thiếu phần tử record.')
      const fields = new Map()
      for (const field of record.children) {
        const name = field.getAttribute('name')
        if (field.localName !== 'field' || !name || fields.has(name) || field.children.length) throw new Error('Trường XML không hợp lệ hoặc bị trùng.')
        fields.set(name, JSON.parse(field.textContent))
      }
      return Object.fromEntries(fields)
    })
  }
  if (extension === 'xlsx') {
    const workbook = await createWorkbook()
    await workbook.xlsx.load(await file.arrayBuffer())
    const sheet = workbook.worksheets[0]
    if (!sheet || sheet.rowCount > PLAN_IMPORT_LIMIT + 1 || sheet.columnCount > PLAN_FIELDS.length) throw new Error('Excel vượt giới hạn hoặc không có dữ liệu.')
    const fields = sheet.getRow(1).values.slice(1)
    if (fields.length !== sheet.columnCount || Array.from(fields).some((field) => !PLAN_FIELDS.includes(field)) || new Set(fields).size !== fields.length) throw new Error('Dòng đầu Excel phải là tên trường hợp lệ, không trùng nhau.')
    const rows = []
    sheet.eachRow((row, number) => {
      if (number === 1) return
      rows.push(Object.fromEntries(fields.flatMap((field, index) => {
        const value = row.getCell(index + 1).value
        if (value === null) return []
        if (!['string', 'number', 'boolean'].includes(typeof value)) throw new Error(`Dòng ${number}: chỉ hỗ trợ ô văn bản, số hoặc boolean; không hỗ trợ công thức.`)
        return [[field, value]]
      })))
    })
    return rows
  }
  throw new Error('Chọn file JSON, Excel (.xlsx) hoặc XML.')
}

export function planPayload(record) {
  return Object.fromEntries(PLAN_FIELDS.filter((field) => record[field] !== undefined).map((field) => [field, record[field]]))
}

export function validatePlanImport(value) {
  if (!Array.isArray(value) || !value.length || value.length > PLAN_IMPORT_LIMIT) throw new Error(`File phải chứa từ 1 đến ${PLAN_IMPORT_LIMIT} gói quảng cáo.`)
  const codes = new Set()
  return value.map((record, index) => {
    const fail = (message) => { throw new Error(`Dòng ${index + 1}: ${message}`) }
    if (!record || typeof record !== 'object' || Array.isArray(record)) fail('Dữ liệu không hợp lệ.')
    const row = planPayload(record)
    if (typeof row.code !== 'string' || !/^[a-z0-9-]{2,50}$/.test(row.code)) fail('Mã gói cần 2-50 ký tự thường, số hoặc dấu gạch nối.')
    if (codes.has(row.code)) fail(`Mã ${row.code} bị trùng trong file.`)
    codes.add(row.code)
    if (typeof row.name !== 'string' || row.name.trim().length < 2 || row.name.length > 100) fail('Tên gói cần 2-100 ký tự.')
    if (row.description !== undefined && (typeof row.description !== 'string' || row.description.length > 500)) fail('Mô tả tối đa 500 ký tự.')
    for (const [field, min, max] of [
      ['daily_price', 0, 100000000], ['min_duration_days', 1, 365], ['max_duration_days', 1, 365],
      ['default_priority', 0, 100000], ['sort_order', 0, 100000],
    ]) {
      if (field === 'sort_order' && row[field] === undefined) continue
      if (typeof row[field] !== 'number' || !Number.isInteger(row[field]) || row[field] < min || row[field] > max) fail(`${field} cần là số nguyên từ ${min} đến ${max}.`)
    }
    if (row.min_duration_days > row.max_duration_days) fail('Số ngày tối thiểu không được lớn hơn tối đa.')
    if (row.currency !== undefined && !['VND', 'USD'].includes(row.currency)) fail('Tiền tệ chỉ hỗ trợ VND hoặc USD.')
    if (row.is_active !== undefined && typeof row.is_active !== 'boolean') fail('is_active cần là true hoặc false.')
    return row
  })
}
