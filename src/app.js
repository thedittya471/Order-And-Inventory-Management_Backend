import express from 'express'
import healthRoutes from './routes/health.routes.js'
import { createOrderRoutes } from './routes/order.routes.js'

export function createApp({ shards, resolveCustomerId = () => null } = {}) {
  const app = express()

  app.use('/health', healthRoutes)
  app.use('/orders', createOrderRoutes({ shards, resolveCustomerId }))

  return app
}
