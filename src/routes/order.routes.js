import { Router } from 'express'
import { createOrderController } from '../controllers/order.controller.js'

export function createOrderRoutes(dependencies) {
  const router = Router()
  router.get('/:orderRef', createOrderController(dependencies))
  return router
}
