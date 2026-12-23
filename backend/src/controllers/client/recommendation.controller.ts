import { Request, Response } from 'express'
import { ObjectId } from 'mongodb'
import { JobLevel, JobType } from '~/constants/enums.js'
import recsysRecommendationService from '~/services/recsys/recsys-recommendation.service.js'

function params(req: Request) {
  return {
    page: Math.max(Number(req.query.page || 1), 1),
    location: req.query.location as string | undefined,
    job_type: req.query.job_type as JobType | undefined,
    level: req.query.level as JobLevel | undefined,
    category_id: req.query.category_id as string | undefined,
    salary_band: req.query.salary_band as 'under-15' | '15-to-25' | '25-plus' | 'negotiable' | undefined,
    limit: Math.min(Math.max(Number(req.query.limit || 9), 1), 30)
  }
}

export const getHomeRecommendationsController = async (req: Request, res: Response) => {
  const data = await recsysRecommendationService.getHome(req.decodeToken?.userId, params(req))
  return res.json({ status: 'success', data })
}

export const getSimilarRecommendationsController = async (req: Request, res: Response) => {
  const jobId = String(req.params.jobId)
  if (!ObjectId.isValid(jobId)) return res.status(400).json({ status: 'fail', message: 'Job ID không hợp lệ.' })

  const data = await recsysRecommendationService.getSimilar(jobId, params(req))
  return res.json({ status: 'success', data })
}
