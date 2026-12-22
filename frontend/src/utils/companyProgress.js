export function companyProgress(company) {
  const sections = [
    ['Thông tin cơ bản', ['company_name', 'industry', 'company_size', 'founded_year', 'description', 'website']],
    ['Liên hệ & Trụ sở', ['address', 'contact_email', 'contact_phone', 'representative', 'representative_title']],
    ['Mã số thuế & Pháp lý', ['legal_name', 'tax_code']],
    ['Logo & Ảnh bìa', ['logo', 'cover']],
    ['Hình ảnh văn phòng', ['gallery']],
  ]
  const filled = key => key === 'gallery' ? Boolean(company.gallery?.length) : Boolean(company[key])
  const keys = sections.flatMap(([, fields]) => fields)
  return {
    percent: Math.round(keys.filter(filled).length / keys.length * 100),
    checks: sections.map(([label, fields]) => [label, fields.every(filled)]),
  }
}
