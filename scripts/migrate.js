import { fileURLToPath } from 'node:url'
import { drizzle } from 'drizzle-orm/node-postgres'
import { migrate } from 'drizzle-orm/node-postgres/migrator'
import { parseShardEnv } from '../src/config/env.js'
import { createDatabases } from '../src/db/index.js'

const migrationsFolder = fileURLToPath(
  new URL('../db/migrations/shared/', import.meta.url),
)

async function migrateShard(pool) {
  const client = await pool.connect()

  try {
    await client.query('SELECT pg_advisory_lock(10241, 1)')
    await migrate(drizzle({ client }), { migrationsFolder })
  } finally {
    // Close this dedicated connection to release its session lock, even after a failure.
    client.release(true)
  }
}

async function main() {
  const { pools, close } = createDatabases(parseShardEnv())

  try {
    for (const [shard, pool] of Object.entries(pools)) {
      try {
        await migrateShard(pool)
        console.log(`Shared migrations ready on shard ${shard}`)
      } catch (error) {
        const code = error.cause?.code ?? error.code
        console.error(
          `Shared migrations failed on shard ${shard}${code ? ` (${code})` : ''}`,
        )
        process.exitCode = 1
        break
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
