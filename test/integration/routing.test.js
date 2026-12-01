import assert from 'node:assert/strict'
import test from 'node:test'
import { parseShardEnv } from '../../src/config/env.js'
import { createDatabases } from '../../src/db/index.js'
import { shardForCustomer } from '../../src/db/shard-router.js'
import {
  createCustomer,
  findCustomer,
} from '../../src/services/customers.service.js'

const customerA = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1'
const customerB = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa2'

test('customer UUIDs map to fixed shard labels', () => {
  assert.equal(shardForCustomer(customerA), 'A')
  assert.equal(shardForCustomer(customerA.toUpperCase()), 'A')
  assert.equal(shardForCustomer(customerB), 'B')
})

test('customer writes and reads use only the home shard', async () => {
  const { shards, pools, close } = createDatabases(parseShardEnv())
  const inserted = []

  try {
    const generated = await createCustomer(shards)
    inserted.push({
      customerId: generated.customerId,
      home: shardForCustomer(generated.customerId),
    })
    assert.match(
      generated.customerId,
      /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/,
    )
    assert.deepEqual(
      await findCustomer(shards, generated.customerId),
      generated,
    )

    for (const [customerId, home, other] of [
      [customerA, 'A', 'B'],
      [customerB, 'B', 'A'],
    ]) {
      const created = await createCustomer(shards, customerId)
      inserted.push({ customerId, home })

      assert.equal(created.customerId, customerId)
      assert.ok(created.createdAt instanceof Date)
      assert.deepEqual(await findCustomer(shards, customerId), created)

      const query =
        'SELECT customer_id FROM public.customers WHERE customer_id = $1'
      const [onHome, onOther] = await Promise.all([
        pools[home].query(query, [customerId]),
        pools[other].query(query, [customerId]),
      ])

      assert.deepEqual(onHome.rows, [{ customer_id: customerId }])
      assert.equal(onOther.rowCount, 0)
    }
  } finally {
    try {
      await Promise.all(
        inserted.map(({ customerId, home }) =>
          pools[home].query(
            'DELETE FROM public.customers WHERE customer_id = $1',
            [customerId],
          ),
        ),
      )
    } finally {
      await close()
    }
  }
})
