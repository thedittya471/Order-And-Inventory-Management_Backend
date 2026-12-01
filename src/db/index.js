import pg from 'pg'
import { drizzle } from 'drizzle-orm/node-postgres'

export function createDatabases({ SHARD_A_URL, SHARD_B_URL }) {
  const poolOptions = { connectionTimeoutMillis: 2000 }

  const pools = {
    A: new pg.Pool({ ...poolOptions, connectionString: SHARD_A_URL }),
    B: new pg.Pool({ ...poolOptions, connectionString: SHARD_B_URL }),
  }

  for (const [shard, pool] of Object.entries(pools)) {
    pool.on('error', (error) => {
      console.error(
        `Idle connection error on shard ${shard} (${error.code ?? 'unknown'})`,
      )
    })
  }

  return {
    shards: {
      A: drizzle({ client: pools.A }),
      B: drizzle({ client: pools.B }),
    },
    pools,
    async close() {
      await Promise.all(Object.values(pools).map((pool) => pool.end()))
    },
  }
}
