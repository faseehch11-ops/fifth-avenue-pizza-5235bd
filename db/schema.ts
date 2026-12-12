import { integer, jsonb, pgTable, serial, text, timestamp } from 'drizzle-orm/pg-core'

export const orders = pgTable('orders', {
  id: serial().primaryKey(),
  customerName: text('customer_name').notNull(),
  phone: text().notNull(),
  email: text(),
  fulfillment: text().notNull(), // 'pickup' | 'delivery'
  address: text(),
  notes: text(),
  items: jsonb().notNull(),
  promoCode: text('promo_code'),
  subtotalCents: integer('subtotal_cents').notNull(),
  discountCents: integer('discount_cents').notNull().default(0),
  deliveryFeeCents: integer('delivery_fee_cents').notNull().default(0),
  taxCents: integer('tax_cents').notNull(),
  totalCents: integer('total_cents').notNull(),
  status: text().notNull().default('received'),
  createdAt: timestamp('created_at').defaultNow(),
})

export const cateringInquiries = pgTable('catering_inquiries', {
  id: serial().primaryKey(),
  name: text().notNull(),
  email: text().notNull(),
  phone: text().notNull(),
  eventDate: text('event_date'),
  guests: integer(),
  details: text(),
  createdAt: timestamp('created_at').defaultNow(),
})
