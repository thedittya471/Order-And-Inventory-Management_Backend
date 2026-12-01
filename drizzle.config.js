import { defineConfig } from 'drizzle-kit'

export default defineConfig({
  dialect: 'postgresql',
  schema: './src/db/schema/shared/*.js',
  out: './db/migrations/shared',
})
