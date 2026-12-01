import { pgTable, timestamp, uuid } from 'drizzle-orm/pg-core'

export const customers = pgTable('customers', {
  customerId: uuid('customer_id').primaryKey(),
  createdAt: timestamp('created_at', {
    withTimezone: true,
    precision: 3,
  })
    .defaultNow()
    .notNull(),
})
