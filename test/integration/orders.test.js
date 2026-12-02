import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { once } from 'node:events'
import { createServer } from 'node:http'
import test from 'node:test'
import { createApp } from '../../src/app.js'
import { parseShardEnv } from '../../src/config/env.js'
import { createDatabases } from '../../src/db/index.js'
import { orders } from '../../src/db/schema/shared/orders.js'
import { shardForCustomer } from '../../src/db/shard-router.js'
import { createCustomer } from '../../src/services/customers.service.js'
import {
  encodeOrderRef,
  findOrder,
  parseOrderRef,
} from '../../src/services/orders.service.js'

async function listen(t, app) {
  const server = createServer(app)
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(() => new Promise((resolve) => server.close(resolve)))
  return `http://127.0.0.1:${server.address().port}`
}

async function requestOrder(baseUrl, orderRef, customerId) {
  const response = await fetch(
    `${baseUrl}/orders/${encodeURIComponent(orderRef)}`,
    {
      headers: { 'x-test-customer-id': customerId },
      signal: AbortSignal.timeout(5000),
    },
  )
  return { status: response.status, body: await response.json() }
}

test('partitioned orders enforce placement, ownership and database constraints', async (t) => {
  const { shards, pools, close } = createDatabases(parseShardEnv())
  const insertedCustomers = []
  const a = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1'
  const b = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa2'
  const otherA = '00000000-0000-4000-8000-000000000004'

  try {
    for (const customerId of [a, b, otherA]) {
      await createCustomer(shards, customerId)
      insertedCustomers.push(customerId)
    }

    const beforeMidnight = new Date('2026-11-30T23:59:59.999Z')
    const atMidnight = new Date('2026-12-01T00:00:00.000Z')
    const orderId = randomUUID()
    const [november, december] = await shards.A.insert(orders)
      .values([
        { orderId, customerId: a, createdAt: beforeMidnight },
        { orderId, customerId: a, createdAt: atMidnight },
      ])
      .returning()
    const [orderOnB] = await shards.B.insert(orders)
      .values({ orderId: randomUUID(), customerId: b, createdAt: atMidnight })
      .returning()

    await t.test(
      'UTC month boundaries select the correct partitions on both shards',
      async () => {
        const query = `
        SELECT tableoid::regclass::text AS partition
        FROM public.orders WHERE order_id = $1 ORDER BY created_at
      `
        const onA = await pools.A.query(query, [orderId])
        const onB = await pools.B.query(query, [orderOnB.orderId])
        assert.deepEqual(
          onA.rows.map((row) => row.partition),
          ['orders_2026_11', 'orders_2026_12'],
        )
        assert.deepEqual(onB.rows, [{ partition: 'orders_2026_12' }])

        for (const order of [november, december, orderOnB]) {
          const ref = parseOrderRef(encodeOrderRef(order))
          assert.deepEqual(ref, {
            orderId: order.orderId,
            createdAt: order.createdAt,
          })
          assert.deepEqual(
            await findOrder(shards, order.customerId, ref),
            order,
          )
        }
      },
    )

    await t.test(
      'HTTP lookup requires a trusted identity and the order owner',
      async (t) => {
        const url = await listen(
          t,
          createApp({
            shards,
            // Only this test app trusts the test header.
            resolveCustomerId: (req) => req.get('x-test-customer-id'),
          }),
        )
        const defaultUrl = await listen(t, createApp({ shards }))
        const ref = encodeOrderRef(november)
        const read = await requestOrder(url, ref, a)
        assert.deepEqual(read, {
          status: 200,
          body: { ...november, createdAt: beforeMidnight.toISOString() },
        })
        assert.equal(
          (await requestOrder(url, encodeOrderRef(orderOnB), b)).status,
          200,
        )
        assert.equal((await requestOrder(url, ref, otherA)).status, 404)
        assert.equal((await requestOrder(url, ref, b)).status, 404)
        assert.equal(
          (await requestOrder(url, ref, 'invalid-customer-id')).status,
          401,
        )
        assert.equal(
          (await requestOrder(url, ref.replace('.999Z', 'Z'), a)).status,
          400,
        )
        assert.equal((await requestOrder(url, 'bad-ref', a)).status, 400)
        assert.equal((await requestOrder(defaultUrl, ref, a)).status, 401)
      },
    )

    await t.test(
      'PostgreSQL enforces the composite key, local customer and immutable timestamp',
      async () => {
        await assert.rejects(
          shards.A.insert(orders).values(november),
          (error) => error.cause?.code === '23505',
        )
        await assert.rejects(
          shards.A.insert(orders).values({
            orderId: randomUUID(),
            customerId: b,
            createdAt: atMidnight,
          }),
          (error) => error.cause?.code === '23503',
        )
        for (const destination of ['2026-11-30T23:59:59.998Z', atMidnight]) {
          await assert.rejects(
            pools.A.query(
              'UPDATE public.orders SET created_at = $1 WHERE order_id = $2 AND created_at = $3',
              [destination, orderId, beforeMidnight],
            ),
            (error) => error.code === '23514',
          )
        }
      },
    )
  } finally {
    try {
      for (const customerId of insertedCustomers) {
        const pool = pools[shardForCustomer(customerId)]
        await pool.query('DELETE FROM public.orders WHERE customer_id = $1', [
          customerId,
        ])
        await pool.query(
          'DELETE FROM public.customers WHERE customer_id = $1',
          [customerId],
        )
      }
    } finally {
      await close()
    }
  }
})
