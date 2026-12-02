import { pgTable, primaryKey, timestamp, uuid } from 'drizzle-orm/pg-core'
import { customers } from './customers.js'
import { Table } from 'drizzle-orm'

export const orders = pgTable(
  'orders',
  {
    orderId: uuid('order_id').notNull(),
    customerId: uuid('customer_id')
      .notNull()
      .references(() => customers.customerId),
    createdAt: timestamp('created_at', {
      withTimezone: true,
      precision: 3,
      mode: 'date',
    })
      .defaultNow()
      .notNull(),
  },
  (table) => [primaryKey({ columns: [table.createdAt, table.orderId] })],
)
