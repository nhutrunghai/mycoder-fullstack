import { StatusCodes } from 'http-status-codes'
import { Request, Response } from 'express'
import { ParamsDictionary } from 'express-serve-static-core'
import _ from 'lodash'
import { ObjectId } from 'mongodb'
import databaseService from '~/configs/database.config'
import { UserRole } from '~/constants/enums'
import UserMessages from '~/constants/messages/index'
import { AppError } from '~/errors/app-error'
import { CompanyLocals } from '~/types/http/response.type'
import Company from '~/models/schema/client/companies.schema'
import companyService from '~/services/client/company.service'

export const createCompanyController = async (req: Request<ParamsDictionary, unknown, Company>, res: Response) => {
  const userId = req.decodeToken?.userId as string
  const objectUserId = new ObjectId(userId)
  const companyPayload = new Company({
    ...req.body,
    user_id: objectUserId
  })
  const result = await companyService.createCompany(companyPayload)
  await databaseService.users.updateOne(
    { _id: objectUserId },
    { $set: { role: UserRole.EMPLOYER, updated_at: new Date() } }
  )

  return res.status(StatusCodes.CREATED).json({
    status: 'success',
    message: UserMessages.COMPANY_PROFILE_CREATED_SUCCESS,
    data: {
      ...companyPayload,
      _id: result.insertedId
    }
  })
}

const companyProfileFields = [
  'legal_name', 'industry', 'company_size', 'founded_year', 'tax_code', 'offices', 'representative',
  'representative_title', 'contact_email', 'contact_phone', 'cover', 'gallery',
  '_id', 'company_name', 'logo', 'website', 'address', 'description', 'verified', 'created_at', 'updated_at'
] as const

export const getCompanyOverviewController = async (_req: Request, res: Response<unknown, CompanyLocals>) => {
  const company = res.locals.company as Company
  const data = await companyService.getOverview(company._id!)
  return res.set('Cache-Control', 'no-store').json({ status: 'success', data })
}

export const getCompanyMeController = async (_req: Request, res: Response<unknown, CompanyLocals>) => {
  return res.set('Cache-Control', 'no-store').json({
    status: 'success',
    data: _.pick(res.locals.company, companyProfileFields)
  })
}

export const updateCompanyController = async (req: Request, res: Response<unknown, CompanyLocals>) => {
  const company = res.locals.company as Company
  const updated = await companyService.updateCompany(company, req.body)
  if (!updated) {
    throw new AppError({ statusCode: StatusCodes.NOT_FOUND, message: UserMessages.COMPANY_PROFILE_NOT_FOUND })
  }

  return res.set('Cache-Control', 'no-store').json({
    status: 'success',
    message: UserMessages.COMPANY_PROFILE_UPDATED_SUCCESS,
    data: _.pick(updated, companyProfileFields)
  })
}

