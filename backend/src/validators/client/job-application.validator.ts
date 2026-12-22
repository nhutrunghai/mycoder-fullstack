import _ from 'lodash'
import { z } from 'zod'
import { JobApplicationStatus, JobLevel } from '~/constants/enums'
import UserMessages from '~/constants/messages/index'

const applicationStatusValues = Object.values(JobApplicationStatus) as [JobApplicationStatus, ...JobApplicationStatus[]]

export const applyJobValidator = z.object({
  body: z.object({
    cv_id: z
      .string()
      .trim()
      .regex(/^[a-fA-F0-9]{24}$/, {
        message: UserMessages.RESUME_ID_INVALID
      }),
    cover_letter: z
      .string()
      .trim()
      .max(2000, { message: UserMessages.COVER_LETTER_MAX_LENGTH })
      .transform((value) => _.escape(value))
      .optional()
    ,
    full_name: z.string().trim().min(2).max(120).optional(),
    email: z.string().trim().email().optional(),
    phone: z.string().trim().min(6).max(30).optional()
  })
})

export const getCompanyJobApplicationsValidator = z.object({
  query: z.object({
    page: z.coerce.number().int().min(1).optional().default(1),
    limit: z.coerce.number().int().min(1).max(100).optional().default(10),
    status: z.enum(applicationStatusValues).optional()
  })
})

export const getCompanyApplicationDetailValidator = z.object({
  params: z.object({
    applicationId: z
      .string()
      .trim()
      .regex(/^[a-fA-F0-9]{24}$/, {
        message: UserMessages.APPLICATION_ID_INVALID
      })
  })
})

export const updateCompanyApplicationStatusValidator = z.object({
  params: z.object({
    applicationId: z
      .string()
      .trim()
      .regex(/^[a-fA-F0-9]{24}$/, {
        message: UserMessages.APPLICATION_ID_INVALID
      })
  }),
  body: z.object({
    status: z.enum([
      JobApplicationStatus.REVIEWING,
      JobApplicationStatus.SHORTLISTED,
      JobApplicationStatus.INTERVIEWING,
      JobApplicationStatus.REJECTED,
      JobApplicationStatus.HIRED
    ])
  })
})

export const getMyAppliedJobsValidator = z.object({
  query: z.object({
    page: z.coerce.number().int().min(1).optional().default(1),
    limit: z.coerce.number().int().min(1).max(100).optional().default(10),
    status: z.enum(applicationStatusValues).optional(),
    keyword: z.string().trim().max(160).optional(),
    days: z.enum(['30', '90']).optional(),
    salary: z.enum(['negotiable', 'under-20', '20-40', 'above-40']).optional()
  })
})

export const listCompanyApplicationsValidator = getCompanyJobApplicationsValidator.extend({
  query: getCompanyJobApplicationsValidator.shape.query.extend({
    level: z.nativeEnum(JobLevel).optional(),
    status: z.union([z.enum(applicationStatusValues), z.literal('ended')]).optional(),
    keyword: z.string().trim().max(160).optional(),
    job_id: z.string().regex(/^[a-fA-F0-9]{24}$/).optional()
  })
})

export const reviewCompanyApplicationsValidator = z.object({
  body: z.object({
    application_ids: z.array(z.string().regex(/^[a-fA-F0-9]{24}$/)).min(1).max(15)
  })
})
