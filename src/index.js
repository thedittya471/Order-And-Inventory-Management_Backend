import http from 'node:http'
import { createApp } from './app.js'
import { parseEnv, parseShardEnv } from './config/env.js'
import { createDatabases } from './db/index.js'

const { PORT } = parseEnv()

const databases = createDatabases(parseShardEnv())
const server = http.createServer(createApp({ shards: databases.shards }))

server.once('close', () => {
  databases.close().catch(() => {
    console.error('Failed to close database pools')
    process.exitCode = 1
  })
})

process.once('SIGINT', () => server.close())
process.once('SIGTERM', () => server.close())

server.listen(PORT, () => {
  console.log(`Server is listening on port ${PORT}`)
})
