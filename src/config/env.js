import { z } from 'zod'

const envSchema = z.object({
  PORT: z.coerce.number().int().min(1).max(65535).default(3000),
})

export function parseEnv(env = process.env) {
  const result = envSchema.safeParse(env)

  if (!result.success) {
    throw new Error('Invalid PORT. Set it to an integer from 1 to 65535.')
  }

  return result.data
}

const databaseUrl = z.url({ protocol: /^postgres(?:ql)?$/ })

const shardEnvSchema = z
  .object({
    SHARD_A_URL: databaseUrl,
    SHARD_B_URL: databaseUrl,
  })
  .refine((env) => env.SHARD_A_URL !== env.SHARD_B_URL, {
    message: 'Configure a distinct URL for each shard',
  })

export function parseShardEnv(env = process.env) {
  const result = shardEnvSchema.safeParse(env)

  if (!result.success) {
    throw new Error(
      'Set SHARD_A_URL and SHARD_B_URL to distinct PostgreSQL URLs.',
    )
  }

  return result.data
}
