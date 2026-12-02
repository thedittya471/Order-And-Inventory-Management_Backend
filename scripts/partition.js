import { parseArgs } from 'node:util'
import { sql } from 'drizzle-orm'
import { parseShardEnv } from '../src/config/env.js'
import { createDatabases } from '../src/db/index.js'

function parseMonthRange() {
  const { values } = parseArgs({
    options: { from: { type: 'string' }, months: { type: 'string' } },
  })
  const { from, months } = values
  const count = Number(months)

  if (
    !from ||
    !/^\d{4}-(0[1-9]|1[0-2])$/.test(from) ||
    from.startsWith('0000-') ||
    !months ||
    !/^\d+$/.test(months) ||
    !Number.isSafeInteger(count) ||
    count < 1
  ) {
    throw new Error(
      'Usage: partitions.js --from YYYY-MM --months <positive-integer>',
    )
  }

  const start = new Date(`${from}-01T00:00:00.000Z`)
  const end = new Date(start)
  end.setUTCMonth(end.getUTCMonth() + count)
  if (!Number.isFinite(end.getTime()) || end.getUTCFullYear() > 9999) {
    throw new Error(
      'Partition range exceeds the supported four-digit UTC calendar',
    )
  }

  return { start, end }
}

async function createMonthlyPartitions(db, { start, end }) {
  await db.transaction(async (tx) => {
    // Use the same advisory lock as the shared schema migrator.
    await tx.execute(sql`SELECT pg_advisory_xact_lock(10241, 1)`)

    for (
      let month = new Date(start);
      month < end;
      month.setUTCMonth(month.getUTCMonth() + 1)
    ) {
      const nextMonth = new Date(month)
      nextMonth.setUTCMonth(nextMonth.getUTCMonth() + 1)
      const from = month.toISOString()
      const to = nextMonth.toISOString()
      const name = `orders_${from.slice(0, 7).replace('-', '_')}`

      // Partition bounds are DDL literals built only from normalized Date values.
      await tx.execute(sql`
        CREATE TABLE IF NOT EXISTS public.${sql.identifier(name)}
        PARTITION OF public.orders
        FOR VALUES FROM (${sql.raw(`'${from}'`)}) TO (${sql.raw(`'${to}'`)})
      `)
    }
  })
}

async function main() {
  const range = parseMonthRange()
  const { shards, close } = createDatabases(parseShardEnv())

  try {
    for (const [shard, db] of Object.entries(shards)) {
      try {
        await createMonthlyPartitions(db, range)
        console.log(`Order partitions ready on shard ${shard}`)
      } catch (error) {
        const code = error.cause?.code ?? error.code ?? 'unknown'
        throw new Error(
          `Could not create order partitions on shard ${shard} (${code})`,
        )
      }
    }
  } finally {
    await close()
  }
}

main().catch((error) => {
  console.error(error.message)
  process.exitCode = 1
})
