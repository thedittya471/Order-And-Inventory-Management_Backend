import { z } from 'zod'
import { findOrder, parseOrderRef } from '../services/orders.service.js'

const customerIdSchema = z.uuid()

export function createOrderController({ shards, resolveCustomerId }) {
  return async function getOrder(req, res) {
    try {
      const identity = customerIdSchema.safeParse(await resolveCustomerId(req))
      if (!identity.success) {
        return res.status(401).json({ error: 'Unauthorized' })
      }

      const orderRef = parseOrderRef(req.params.orderRef)
      if (!orderRef) {
        return res.status(400).json({ error: 'Invalid order reference' })
      }

      const order = await findOrder(shards, identity.data, orderRef)
      if (!order) {
        return res.status(404).json({ error: 'Order not found' })
      }

      return res.json(order)
    } catch (error) {
      console.error(
        'Order lookup failed',
        error.cause?.code ?? error.code ?? 'unknown',
      )
      return res.status(500).json({ error: 'Order lookup failed' })
    }
  }
}
