import * as React from 'react'
import { Copy, Check } from 'lucide-react'
import { PROMO_CODE } from '@/lib/pricing'
import { useCart } from '@/lib/cart'

export function PromoBanner() {
  const { setPromoCode } = useCart()
  const [copied, setCopied] = React.useState(false)

  const apply = async () => {
    setPromoCode(PROMO_CODE)
    try {
      await navigator.clipboard.writeText(PROMO_CODE)
    } catch {
      /* clipboard unavailable — the code is still applied to the cart */
    }
    setCopied(true)
    setTimeout(() => setCopied(false), 2200)
  }

  return (
    <section aria-label="Grand opening special" className="relative z-10 mx-auto -mt-6 max-w-content px-4 sm:-mt-10 sm:px-6">
      <div className="relative overflow-hidden rounded-md border-2 border-gold bg-gradient-to-r from-[#1d1607] via-[#141414] to-[#2a0d0d] p-5 shadow-[0_20px_60px_-25px_var(--gold)] sm:p-7">
        <div className="pointer-events-none absolute -top-16 -right-16 size-48 rounded-full bg-gold/10 blur-3xl" />
        <div className="flex flex-col gap-5 md:flex-row md:items-center md:justify-between">
          <p className="text-sm leading-relaxed text-foreground sm:text-base">
            <span className="mr-2 font-display text-lg font-bold tracking-wide text-gold uppercase sm:text-xl">🎉 Grand Opening Special:</span>
            Buy Any Large Specialty Pizza &amp; Get a <strong className="text-gold">FREE</strong> Order of Garlic Knots or 10" Cheese Pizza
          </p>
          <button
            type="button"
            onClick={apply}
            className="group inline-flex shrink-0 items-center justify-center gap-3 rounded-sm border border-dashed border-gold bg-black/40 px-5 py-3 text-sm transition-colors hover:bg-gold/10"
            aria-label={`Apply promo code ${PROMO_CODE} to your order`}
          >
            <span className="text-muted-foreground">Use Code:</span>
            <span className="font-mono text-base font-bold tracking-[0.2em] text-gold">{PROMO_CODE}</span>
            {copied ? <Check className="size-4 text-gold" /> : <Copy className="size-4 text-muted-foreground group-hover:text-gold" />}
          </button>
        </div>
        <p className="sr-only" aria-live="polite">{copied ? 'Promo code applied to your cart' : ''}</p>
      </div>
    </section>
  )
}
