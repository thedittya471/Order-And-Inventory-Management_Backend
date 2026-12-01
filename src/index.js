import http from 'node:http'
import { createApp } from './app.js'
import { parseEnv } from './config/env.js'

const { PORT } = parseEnv()

const server = http.createServer(createApp())

server.listen(PORT, () => {
  console.log(`Server is listening on port ${PORT}`)
})
