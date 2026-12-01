import { createHash } from 'node:crypto'

const shardLabels = ['A', 'B']

export function shardForCustomer(customerId) {
  const digest = createHash('sha256')
    .update(customerId.toLowerCase(), 'utf8')
    .digest()

  return shardLabels[digest[0] % shardLabels.length]
}
