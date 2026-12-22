import _ from 'lodash'
import { z } from 'zod'
import UserMessages from '~/constants/messages/index'

const companyNameSchema = z
  .string({ message: UserMessages.NAME_NOT_STRING })
  .trim()
  .min(2, { message: UserMessages.NAME_MIN_LENGTH })
  .max(100, { message: UserMessages.NAME_MAX_LENGTH })
  .transform((val) => _.escape(val))

const addressSchema = z
  .string({ message: UserMessages.ADDRESS_NOT_STRING })
  .trim()
  .min(2, { message: UserMessages.ADDRESS_MIN_LENGTH })
  .max(100, { message: UserMessages.ADDRESS_MAX_LENGTH })
  .transform((val) => _.escape(val))

const optionalHttpUrl = (typeMessage: string, invalidMessage: string) => z
  .string({ message: typeMessage })
  .trim()
  .max(2048, { message: invalidMessage })
  .refine((value) => {
    if (!value) return true
    if (!/^https?:\/\//i.test(value)) return false
    try {
      const url = new URL(value)
      return Boolean(url.hostname) && !url.username && !url.password
    } catch {
      return false
    }
  }, { message: invalidMessage })
  .optional()

const websiteSchema = optionalHttpUrl(UserMessages.WEBSITE_NOT_STRING, UserMessages.WEBSITE_INVALID)
const logoSchema = optionalHttpUrl(UserMessages.LOGO_NOT_STRING, UserMessages.LOGO_INVALID)

const descriptionSchema = z
  .string({ message: UserMessages.BIO_NOT_STRING })
  .trim()
  .max(500, { message: UserMessages.COMPANY_DESCRIPTION_MAX_LENGTH })
  .transform((val) => _.escape(val))
  .optional()

const optionalText = (max: number) => z.string().trim().max(max).transform(val => _.escape(val)).optional()
const details = {
  legal_name: optionalText(160),
  industry: optionalText(160),
  company_size: optionalText(60),
  founded_year: z.number().int().min(1800).max(new Date().getFullYear()).nullable().optional(),
  tax_code: z.string().trim().regex(/^(?:\d{10}(?:-\d{3})?)?$/, 'Mã số thuế gồm 10 số hoặc có thêm hậu tố -XXX.').optional(),
  offices: z.array(z.string().trim().min(2).max(200).transform(val => _.escape(val))).max(5).optional(),
  representative: optionalText(100),
  representative_title: optionalText(100),
  contact_email: z.union([z.email(), z.literal('')]).optional(),
  contact_phone: z.string().trim().regex(/^(?:\+?\d[()\d .-]{6,23}\d)?$/, 'Số điện thoại không hợp lệ.').optional()
}

export const createCompanyValidator = z.object({
  body: z.strictObject({
    ...details,
    company_name: companyNameSchema,
    logo: logoSchema,
    website: websiteSchema,
    address: addressSchema,
    description: descriptionSchema
  })
})

export const updateCompanyValidator = z.object({
  body: z
    .strictObject({
      ...details,
      company_name: companyNameSchema.optional(),
      logo: logoSchema,
      website: websiteSchema,
      address: addressSchema.optional(),
      description: descriptionSchema
    })
    .refine((data) => Object.keys(data).length > 0, {
      message: UserMessages.NOT_VALUE_PROFILE
    })
})
