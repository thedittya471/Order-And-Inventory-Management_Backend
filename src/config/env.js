import {z} from 'zod'

const envSchema = z.object({
    PORT: z.coerce.number().int().min(1).max(65535).default(3000),
})

export function parseEnv(env = process.env){
    const result = envSchema.safeParse(env)

    if(!result.success){
        throw new Error('Invalid PORT. Set it to an integer from 1 to 65535.')
    }

    return result.data
}