import { Router } from 'express'
import optionalDecodeToken from '~/middlewares/common/optional-auth.middleware.js'
import {
  getHomeRecommendationsController,
  getSimilarRecommendationsController
} from '~/controllers/client/recommendation.controller.js'

const recommendationsRouter = Router()
recommendationsRouter.get('/home', optionalDecodeToken, getHomeRecommendationsController)
recommendationsRouter.get('/similar/:jobId', optionalDecodeToken, getSimilarRecommendationsController)

export default recommendationsRouter
