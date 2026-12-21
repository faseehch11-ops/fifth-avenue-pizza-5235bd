import * as React from 'react'
import { menuById } from './menu'
import type { CartLine, Fulfillment, Reward } from './pricing'
import { priceOrder } from './pricing'

type CartState = {
  lines: CartLine[]
  fulfillment: Fulfillment
  promoCode: string
  reward: Reward
}

type CartContextValue = CartState & {
  open: boolean
  setOpen: (open: boolean) => void
  add: (itemId: string, size: string) => void
  setQty: (itemId: string, size: string, qty: number) => void
  clear: () => void
  setFulfillment: (f: Fulfillment) => void
  setPromoCode: (code: string) => void
  setReward: (r: Reward) => void
  count: number
  pricing: ReturnType<typeof priceOrder>
}

const CartContext = React.createContext<CartContextValue | null>(null)
const STORAGE_KEY = 'fap-cart-v1'
const initial: CartState = { lines: [], fulfillment: 'delivery', promoCode: '', reward: 'garlic-knots' }

export function CartProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = React.useState<CartState>(initial)
  const [open, setOpen] = React.useState(false)
  const [loaded, setLoaded] = React.useState(false)

  // localStorage is only available in the browser, so restore after hydration.
  React.useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY)
      if (raw) {
        const saved = JSON.parse(raw) as CartState
        saved.lines = (saved.lines ?? []).filter((l) =>
          menuById.get(l.itemId)?.sizes.some((s) => s.key === l.size),
        )
        // eslint-disable-next-line react-hooks/set-state-in-effect -- Restore browser storage after the SSR snapshot hydrates.
        setState({ ...initial, ...saved })
      }
    } catch {
      /* ignore corrupt storage */
    }
    setLoaded(true)
  }, [])

  React.useEffect(() => {
    if (loaded) localStorage.setItem(STORAGE_KEY, JSON.stringify(state))
  }, [state, loaded])

  const value = React.useMemo<CartContextValue>(() => {
    const setQty = (itemId: string, size: string, qty: number) =>
      setState((s) => ({
        ...s,
        lines:
          qty <= 0
            ? s.lines.filter((l) => !(l.itemId === itemId && l.size === size))
            : s.lines.map((l) => (l.itemId === itemId && l.size === size ? { ...l, qty: Math.min(qty, 50) } : l)),
      }))
    return {
      ...state,
      open,
      setOpen,
      add: (itemId, size) =>
        setState((s) => {
          const existing = s.lines.find((l) => l.itemId === itemId && l.size === size)
          return {
            ...s,
            lines: existing
              ? s.lines.map((l) => (l === existing ? { ...l, qty: Math.min(l.qty + 1, 50) } : l))
              : [...s.lines, { itemId, size, qty: 1 }],
          }
        }),
      setQty,
      clear: () => setState((s) => ({ ...s, lines: [], promoCode: '' })),
      setFulfillment: (fulfillment) => setState((s) => ({ ...s, fulfillment })),
      setPromoCode: (promoCode) => setState((s) => ({ ...s, promoCode })),
      setReward: (reward) => setState((s) => ({ ...s, reward })),
      count: state.lines.reduce((n, l) => n + l.qty, 0),
      pricing: priceOrder(state),
    }
  }, [state, open])

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>
}

export function useCart() {
  const ctx = React.useContext(CartContext)
  if (!ctx) throw new Error('useCart must be used inside CartProvider')
  return ctx
}
