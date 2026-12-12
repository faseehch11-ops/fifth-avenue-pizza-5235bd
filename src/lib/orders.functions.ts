import { createServerFn } from '@tanstack/react-start'
import { z } from 'zod'
import { menuById } from './menu'
import { ETA, priceOrder, rewards } from './pricing'

const orderInput = z
  .object({
    customerName: z.string().trim().min(2).max(100),
    phone: z.string().trim().min(7).max(30),
    email: z.string().trim().email().max(200).optional().or(z.literal('')),
    fulfillment: z.enum(['pickup', 'delivery']),
    address: z.string().trim().max(300).optional(),
    notes: z.string().trim().max(500).optional(),
    promoCode: z.string().trim().max(40).optional(),
    reward: z.enum(['garlic-knots', 'cheese-10']).optional(),
    lines: z
      .array(z.object({ itemId: z.string().max(60), size: z.string().max(10), qty: z.number().int().min(1).max(50) }))
      .min(1)
      .max(60),
  })
  .refine((o) => o.fulfillment === 'pickup' || (o.address && o.address.length >= 5), {
    message: 'A delivery address is required',
    path: ['address'],
  })

export const placeOrder = createServerFn({ method: 'POST' })
  .validator(orderInput)
  .handler(async ({ data }) => {
    const { db } = await import('../../db')
    const { orders } = await import('../../db/schema')

    // Reprice on the server from the catalog; never trust client prices.
    const items = data.lines.map((l) => {
      const item = menuById.get(l.itemId)
      const size = item?.sizes.find((s) => s.key === l.size)
      if (!item || !size) throw new Error('One of the items in your order is no longer available.')
      return { itemId: item.id, name: item.name, size: size.label, qty: l.qty, unitCents: size.price }
    })
    const pricing = priceOrder({
      lines: data.lines,
      fulfillment: data.fulfillment,
      promoCode: data.promoCode,
      reward: data.reward,
    })
    if (pricing.reward) {
      const r = rewards[pricing.reward]
      items.push({ itemId: r.itemId, name: `${r.label} — Grand Opening gift`, size: 'Free', qty: 1, unitCents: 0 })
    }

    const [order] = await db
      .insert(orders)
      .values({
        customerName: data.customerName,
        phone: data.phone,
        email: data.email || null,
        fulfillment: data.fulfillment,
        address: data.fulfillment === 'delivery' ? data.address : null,
        notes: data.notes || null,
        items,
        promoCode: pricing.promoApplies ? data.promoCode?.toUpperCase() : null,
        subtotalCents: pricing.subtotal,
        discountCents: pricing.rewardValue,
        deliveryFeeCents: pricing.deliveryFee,
        taxCents: pricing.tax,
        totalCents: pricing.total,
      })
      .returning({ id: orders.id })

    return { orderNumber: 5000 + order.id, total: pricing.total, eta: ETA[data.fulfillment] }
  })

const cateringInput = z.object({
  name: z.string().trim().min(2).max(100),
  email: z.string().trim().email().max(200),
  phone: z.string().trim().min(7).max(30),
  eventDate: z.string().trim().max(40).optional(),
  guests: z.number().int().min(1).max(5000).optional(),
  details: z.string().trim().max(1000).optional(),
})

export const submitCateringInquiry = createServerFn({ method: 'POST' })
  .validator(cateringInput)
  .handler(async ({ data }) => {
    const { db } = await import('../../db')
    const { cateringInquiries } = await import('../../db/schema')
    await db.insert(cateringInquiries).values(data)
    return { ok: true }
  })
