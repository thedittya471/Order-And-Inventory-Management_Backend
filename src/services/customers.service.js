import { randomUUID } from 'node:crypto'
import { eq } from 'drizzle-orm'
import { customers } from '../db/schema/shared/customers.js'
import { shardForCustomer } from '../db/shard-router.js'

export async function createCustomer(shards, customerId = randomUUID()) {
  const db = shards[shardForCustomer(customerId)]

  const [customer] = await db
    .insert(customers)
    .values({ customerId })
    .returning()

  return customer
}

export async function findCustomer(shards, customerId) {
  const db = shards[shardForCustomer(customerId)]

  const [customer] = await db
    .select()
    .from(customers)
    .where(eq(customers.customerId, customerId))

  return customer ?? null
}
