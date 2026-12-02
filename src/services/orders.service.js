import { and, eq, gte, lt } from 'drizzle-orm'
import { z } from 'zod'
import { orders } from '../db/schema/shared/orders.js'
import { shardForCustomer } from '../db/shard-router.js'

const orderRefSchema = z.tuple([z.iso.datetime({ precision: 3 }), z.uuid()])

export function encodeOrderRef({ createdAt, orderId }) {
  return `${createdAt.toISOString()}_${orderId.toLowerCase()}`
}

export function parseOrderRef(value) {
  if (typeof value !== 'string') return null

  const result = orderRefSchema.safeParse(value.split('_'))
  if (!result.success) return null

  const [timestamp, orderId] = result.data
  const createdAt = new Date(timestamp)
  const year = createdAt.getUTCFullYear()
  if (year < 1 || (year === 9999 && createdAt.getUTCMonth() === 11)) {
    return null
  }

  return { createdAt, orderId: orderId.toLowerCase() }
}

export async function findOrder(shards, customerId, { createdAt, orderId }) {
  const monthStart = new Date(createdAt)
  monthStart.setUTCDate(1)
  monthStart.setUTCHours(0, 0, 0, 0)

  const nextMonth = new Date(monthStart)
  nextMonth.setUTCMonth(nextMonth.getUTCMonth() + 1)

  const db = shards[shardForCustomer(customerId)]
  const [order] = await db
    .select()
    .from(orders)
    .where(
      and(
        eq(orders.customerId, customerId),
        eq(orders.orderId, orderId),
        eq(orders.createdAt, createdAt),
        gte(orders.createdAt, monthStart),
        lt(orders.createdAt, nextMonth),
      ),
    )

  return order ?? null
}
