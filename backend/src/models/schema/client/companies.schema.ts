import { ObjectId } from 'mongodb'
export interface CompanyDetails {
  legal_name?: string
  industry?: string
  company_size?: string
  founded_year?: number | null
  tax_code?: string
  offices?: string[]
  representative?: string
  representative_title?: string
  contact_email?: string
  contact_phone?: string
}
interface CompanyType extends CompanyDetails {
  _id?: ObjectId
  user_id: ObjectId
  company_name: string
  logo?: string
  logo_file_key?: string
  website?: string
  address: string
  description?: string
  verified?: boolean
  created_at?: Date
  updated_at?: Date
}
interface Company extends CompanyDetails {
  cover?: { url: string; key: string }
  gallery?: { url: string; key: string }[]
}
class Company {
  _id?: ObjectId
  user_id: ObjectId
  company_name: string
  logo?: string
  logo_file_key?: string
  website?: string
  address: string
  description?: string
  verified?: boolean
  created_at?: Date
  updated_at?: Date
  constructor(company: CompanyType) {
    const date = new Date()
    this._id = company._id
    this.user_id = company.user_id
    this.company_name = company.company_name
    this.logo = company.logo
    this.logo_file_key = company.logo_file_key
    this.website = company.website
    this.address = company.address
    this.description = company.description
    const { legal_name, industry, company_size, founded_year, tax_code, offices, representative, representative_title, contact_email, contact_phone } = company
    Object.assign(this, { legal_name, industry, company_size, founded_year, tax_code, offices, representative, representative_title, contact_email, contact_phone })
    this.verified = company.verified || false
    this.created_at = company.created_at || date
    this.updated_at = company.updated_at || date
  }
}
export default Company
