import { ShoppingBag } from 'lucide-react'
import { useCart } from '@/lib/cart'
import { formatPrice } from '@/lib/menu'

/** Thumb-reachable order bar on phones once the cart has items. */
export function MobileOrderBar() {
  const { count, pricing, setOpen, open } = useCart()
  if (count === 0 || open) return null
  return (
    <div className="fixed inset-x-0 bottom-0 z-30 border-t border-gold/20 bg-[#121212]/95 p-3 backdrop-blur sm:hidden">
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="flex w-full items-center justify-between rounded-sm bg-gold px-5 py-3.5 text-sm font-bold tracking-wider text-black uppercase"
      >
        <span className="flex items-center gap-2">
          <ShoppingBag className="size-4" /> View Order ({count})
        </span>
        <span className="tabular-nums">{formatPrice(pricing.total)}</span>
      </button>
    </div>
  )
}
