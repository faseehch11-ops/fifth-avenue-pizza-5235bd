import { menuById } from './menu'

export const PROMO_CODE = 'HTOWNNEWYORK'
export const TAX_RATE = 0.0825 // Houston, TX
export const DELIVERY_FEE = 399
export const ETA = { pickup: '15–20 min', delivery: '35–45 min' } as const

export type Fulfillment = 'pickup' | 'delivery'
export type Reward = 'garlic-knots' | 'cheese-10'
export type CartLine = { itemId: string; size: string; qty: number }

export const rewards: Record<Reward, { label: string; itemId: string; size: string }> = {
  'garlic-knots': { label: 'Garlic Knots (6 pc)', itemId: 'garlic-knots', size: '6pc' },
  'cheese-10': { label: '10" Classic Cheese Pizza', itemId: 'cheese', size: '10' },
}

export function unitPrice(itemId: string, size: string) {
  return menuById.get(itemId)?.sizes.find((s) => s.key === size)?.price
}

/** A large specialty = any 18" pie from the Signature or Wood-Fired Classics menus. */
export function hasQualifyingPizza(lines: CartLine[]) {
  return lines.some((l) => {
    const item = menuById.get(l.itemId)
    return item && (item.category === 'signature' || item.category === 'classics') && l.size === '18'
  })
}

export function priceOrder(input: {
  lines: CartLine[]
  fulfillment: Fulfillment
  promoCode?: string | null
  reward?: Reward | null
}) {
  const subtotal = input.lines.reduce((sum, l) => sum + (unitPrice(l.itemId, l.size) ?? 0) * l.qty, 0)
  const promoValid = input.promoCode?.trim().toUpperCase() === PROMO_CODE
  const promoApplies = promoValid && hasQualifyingPizza(input.lines)
  const reward = promoApplies ? (input.reward ?? 'garlic-knots') : null
  const rewardValue = reward ? (unitPrice(rewards[reward].itemId, rewards[reward].size) ?? 0) : 0
  const deliveryFee = input.fulfillment === 'delivery' && subtotal > 0 ? DELIVERY_FEE : 0
  const tax = Math.round(subtotal * TAX_RATE)
  return {
    subtotal,
    promoValid,
    promoApplies,
    reward,
    rewardValue,
    deliveryFee,
    tax,
    total: subtotal + deliveryFee + tax,
  }
}
