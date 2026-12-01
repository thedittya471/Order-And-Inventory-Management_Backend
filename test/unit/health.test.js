import assert from 'node:assert/strict'
import { once } from 'node:events'
import http from 'node:http'
import test from 'node:test'
import { createApp } from '../../src/app.js'

test('GET /health/live responds with HTTP 200 and an OK status', async (t) => {
  const server = http.createServer(createApp())

  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(() => new Promise((resolve) => server.close(resolve)))

  const { port } = server.address()
  const response = await fetch(`http://127.0.0.1:${port}/health/live`, {
    signal: AbortSignal.timeout(5000),
  })

  assert.equal(response.status, 200)
  assert.deepEqual(await response.json(), { status: 'ok' })
})
