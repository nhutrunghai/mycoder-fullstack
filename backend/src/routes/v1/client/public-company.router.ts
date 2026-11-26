import { Router } from 'express'
import { z } from 'zod'
import validate from '~/middlewares/common/validator.middleware'
import publicCompanyService from '~/services/client/public-company.service'

const publicCompanyRouter = Router()

const publicCompanyValidator = z.object({
  query: z.object({
    page: z.coerce.number().int().min(1).optional().default(1),
    limit: z.coerce.number().int().min(1).max(20).optional().default(8),
    q: z.string().trim().max(100).optional(),
    location: z.string().trim().max(200).optional(),
    category_id: z.string().regex(/^[a-fA-F0-9]{24}$/).optional()
  })
})

publicCompanyRouter.get('/showcase', async (_req, res) => {
  return res.json({ status: 'success', data: await publicCompanyService.getShowcase() })
})

publicCompanyRouter.get('/:companyId', validate(publicCompanyValidator), async (req, res) => {
  const profile = await publicCompanyService.getProfile(
    String(req.params.companyId),
    Number(req.query.page || 1),
    Number(req.query.limit || 8),
    {
      q: req.query.q as string | undefined,
      location: req.query.location as string | undefined,
      categoryId: req.query.category_id as string | undefined
    }
  )
  if (!profile) {
    return res.status(404).json({ status: 'fail', message: 'Không tìm thấy công ty.' })
  }
  return res.json({ status: 'success', data: profile })
})

export default publicCompanyRouter
