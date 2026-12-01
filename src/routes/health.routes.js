import { Router } from 'express'
import { getLiveness } from '../controllers/health.controller.js'

const router = Router()

router.get('/live', getLiveness)

export default router
