import * as React from 'react'
import { ArrowLeft, Bike, Check, Clock, Gift, Loader2, Minus, Plus, ShoppingBag, Store, Tag, Trash2 } from 'lucide-react'
import { Sheet, SheetContent, SheetDescription, SheetTitle } from '@/components/ui/sheet'
import { useCart } from '@/lib/cart'
import { formatPrice, menuById } from '@/lib/menu'
import { ETA, PROMO_CODE, rewards, unitPrice, type Reward } from '@/lib/pricing'
import { placeOrder } from '@/lib/orders.functions'

type Step = 'cart' | 'checkout' | 'done'

const inputCls =
  'w-full rounded-sm border border-input bg-black/40 px-3.5 py-3 text-sm text-foreground placeholder:text-muted-foreground/70 focus:border-gold focus:outline-none focus:ring-1 focus:ring-gold'

export function CartDrawer() {
  const cart = useCart()
  const [step, setStep] = React.useState<Step>('cart')
  const [confirmation, setConfirmation] = React.useState<{ orderNumber: number; total: number; eta: string } | null>(null)

  const onOpenChange = (open: boolean) => {
    cart.setOpen(open)
    if (!open && step === 'done') setStep('cart')
  }

  return (
    <Sheet open={cart.open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="w-full gap-0 border-gold/20 bg-[#141414] p-0 sm:max-w-md">
        <div className="flex items-center gap-3 border-b border-white/10 px-5 py-4 pr-12">
          {step === 'checkout' && (
            <button type="button" onClick={() => setStep('cart')} className="grid size-8 place-items-center rounded-full hover:bg-white/5" aria-label="Back to cart">
              <ArrowLeft className="size-4" />
            </button>
          )}
          <div>
            <SheetTitle className="font-display text-xl text-foreground">
              {step === 'done' ? 'Order Confirmed' : step === 'checkout' ? 'Checkout' : 'Your Order'}
            </SheetTitle>
            <SheetDescription className="text-xs">Fifth Avenue Pizza · 7676 Hillmont St #315</SheetDescription>
          </div>
        </div>

        {step === 'done' && confirmation ? (
          <Confirmation {...confirmation} fulfillment={cart.fulfillment} onClose={() => onOpenChange(false)} />
        ) : cart.lines.length === 0 ? (
          <EmptyCart onBrowse={() => cart.setOpen(false)} />
        ) : step === 'checkout' ? (
          <CheckoutForm
            onPlaced={(c) => {
              setConfirmation(c)
              setStep('done')
              cart.clear()
            }}
          />
        ) : (
          <CartView onCheckout={() => setStep('checkout')} />
        )}
      </SheetContent>
    </Sheet>
  )
}

function FulfillmentToggle() {
  const { fulfillment, setFulfillment } = useCart()
  const opts = [
    { key: 'delivery' as const, label: 'Delivery', icon: Bike },
    { key: 'pickup' as const, label: 'Pickup', icon: Store },
  ]
  return (
    <div>
      <div role="radiogroup" aria-label="Pickup or delivery" className="grid grid-cols-2 gap-1 rounded-md border border-white/10 bg-black/40 p-1">
        {opts.map((o) => {
          const active = fulfillment === o.key
          return (
            <button
              key={o.key}
              type="button"
              role="radio"
              aria-checked={active}
              onClick={() => setFulfillment(o.key)}
              className={`flex items-center justify-center gap-2 rounded-sm py-2.5 text-sm font-semibold transition-colors ${
                active ? 'bg-gold text-black' : 'text-foreground/70 hover:text-foreground'
              }`}
            >
              <o.icon className="size-4" /> {o.label}
            </button>
          )
        })}
      </div>
      <p className="mt-2 flex items-center gap-2 text-xs text-muted-foreground">
        <Clock className="size-3.5 text-gold" />
        {fulfillment === 'delivery' ? 'Estimated delivery' : 'Ready for pickup in'}{' '}
        <strong className="text-foreground">{ETA[fulfillment]}</strong>
        {fulfillment === 'delivery' && <span>· 77040 &amp; nearby</span>}
      </p>
    </div>
  )
}

function CartView({ onCheckout }: { onCheckout: () => void }) {
  const cart = useCart()
  const p = cart.pricing

  return (
    <>
      <div className="flex-1 space-y-6 overflow-y-auto px-5 py-5">
        <FulfillmentToggle />

        <ul className="divide-y divide-white/5" aria-label="Items in your order">
          {cart.lines.map((l) => {
            const item = menuById.get(l.itemId)
            const size = item?.sizes.find((s) => s.key === l.size)
            if (!item || !size) return null
            return (
              <li key={`${l.itemId}-${l.size}`} className="flex gap-3 py-4">
                <div className="min-w-0 flex-1">
                  <p className="font-semibold text-foreground">{item.name}</p>
                  <p className="text-xs text-muted-foreground">
                    {size.label} · {formatPrice(size.price)}
                  </p>
                  <div className="mt-2 flex items-center gap-1">
                    <QtyButton label={`Decrease ${item.name}`} onClick={() => cart.setQty(l.itemId, l.size, l.qty - 1)}>
                      {l.qty === 1 ? <Trash2 className="size-3.5" /> : <Minus className="size-3.5" />}
                    </QtyButton>
                    <span className="w-8 text-center text-sm font-semibold tabular-nums" aria-live="polite">
                      {l.qty}
                    </span>
                    <QtyButton label={`Increase ${item.name}`} onClick={() => cart.setQty(l.itemId, l.size, l.qty + 1)}>
                      <Plus className="size-3.5" />
                    </QtyButton>
                  </div>
                </div>
                <p className="font-semibold text-foreground tabular-nums">{formatPrice(size.price * l.qty)}</p>
              </li>
            )
          })}
          {p.reward && (
            <li className="flex gap-3 py-4">
              <Gift className="mt-0.5 size-5 shrink-0 text-gold" />
              <div className="flex-1">
                <p className="font-semibold text-gold">{rewards[p.reward].label}</p>
                <p className="text-xs text-muted-foreground">Grand Opening gift with {PROMO_CODE}</p>
              </div>
              <p className="text-right font-semibold tabular-nums">
                <span className="block text-xs text-muted-foreground line-through">{formatPrice(p.rewardValue)}</span>
                <span className="text-gold">FREE</span>
              </p>
            </li>
          )}
        </ul>

        <PromoField />
      </div>

      <div className="border-t border-white/10 bg-[#101010] px-5 py-5">
        <Totals />
        <button
          type="button"
          onClick={onCheckout}
          className="mt-4 flex w-full items-center justify-between rounded-sm bg-gold px-5 py-4 text-sm font-bold tracking-[0.12em] text-black uppercase transition-colors hover:bg-gold-deep"
        >
          <span>Checkout</span>
          <span className="tabular-nums">{formatPrice(p.total)}</span>
        </button>
      </div>
    </>
  )
}

function QtyButton({ label, onClick, children }: { label: string; onClick: () => void; children: React.ReactNode }) {
  return (
    <button type="button" onClick={onClick} aria-label={label} className="grid size-8 place-items-center rounded-full border border-white/10 text-foreground/80 hover:border-gold/60 hover:text-gold">
      {children}
    </button>
  )
}

function PromoField() {
  const cart = useCart()
  const p = cart.pricing
  const [draft, setDraft] = React.useState(cart.promoCode)
  const [previousPromoCode, setPreviousPromoCode] = React.useState(cart.promoCode)
  const [touched, setTouched] = React.useState(false)

  if (cart.promoCode !== previousPromoCode) {
    setPreviousPromoCode(cart.promoCode)
    setDraft(cart.promoCode)
  }

  const apply = (e: React.FormEvent) => {
    e.preventDefault()
    setTouched(true)
    cart.setPromoCode(draft.trim().toUpperCase())
  }

  const rewardIds = Object.keys(rewards) as Reward[]
  const qualifyingPrice = unitPrice('cheese', '18')

  return (
    <div className="rounded-md border border-dashed border-gold/40 bg-gold/[0.03] p-4">
      <form onSubmit={apply} className="flex gap-2">
        <label htmlFor="promo" className="sr-only">
          Promo code
        </label>
        <div className="relative flex-1">
          <Tag className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-gold" />
          <input
            id="promo"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder="Promo code"
            autoCapitalize="characters"
            className={`${inputCls} py-2.5 pl-9 font-mono tracking-widest uppercase`}
          />
        </div>
        {cart.promoCode && p.promoValid ? (
          <button
            type="button"
            onClick={() => {
              cart.setPromoCode('')
              setTouched(false)
            }}
            className="rounded-sm border border-white/15 px-4 text-xs font-bold tracking-wider uppercase hover:border-white/40"
          >
            Remove
          </button>
        ) : (
          <button type="submit" className="rounded-sm bg-white/10 px-4 text-xs font-bold tracking-wider uppercase hover:bg-white/15">
            Apply
          </button>
        )}
      </form>

      <div aria-live="polite" className="text-xs">
        {p.promoApplies && (
          <fieldset className="mt-3">
            <legend className="mb-2 flex items-center gap-1.5 font-semibold text-gold">
              <Check className="size-3.5" /> {PROMO_CODE} applied — choose your free item:
            </legend>
            <div className="grid grid-cols-2 gap-2">
              {rewardIds.map((r) => (
                <label
                  key={r}
                  className={`cursor-pointer rounded-sm border px-3 py-2 text-center font-semibold transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring ${
                    cart.reward === r ? 'border-gold bg-gold/10 text-gold' : 'border-white/10 text-foreground/75'
                  }`}
                >
                  <input type="radio" name="reward" className="sr-only" checked={cart.reward === r} onChange={() => cart.setReward(r)} />
                  {rewards[r].label}
                </label>
              ))}
            </div>
          </fieldset>
        )}
        {p.promoValid && !p.promoApplies && (
          <p className="mt-3 text-muted-foreground">
            <span className="font-semibold text-gold">{PROMO_CODE}</span> is ready — add any 18" NY XL Signature or Classic pie
            {qualifyingPrice ? ` (from ${formatPrice(qualifyingPrice)})` : ''} to unlock your free Garlic Knots or 10" Cheese Pizza.
          </p>
        )}
        {touched && cart.promoCode && !p.promoValid && <p className="mt-3 text-red-300">That code isn’t valid. Try {PROMO_CODE}.</p>}
      </div>
    </div>
  )
}

function Totals() {
  const { pricing: p, fulfillment } = useCart()
  return (
    <dl className="space-y-1.5 text-sm">
      <Row label="Subtotal" value={formatPrice(p.subtotal)} />
      {p.reward && <Row label="Grand Opening gift" value={`−${formatPrice(p.rewardValue)} (free item)`} accent />}
      {fulfillment === 'delivery' && <Row label="Delivery fee" value={formatPrice(p.deliveryFee)} />}
      <Row label="Tax (8.25%)" value={formatPrice(p.tax)} />
      <div className="flex justify-between border-t border-white/10 pt-2 text-base font-bold">
        <dt>Total</dt>
        <dd className="text-gold tabular-nums">{formatPrice(p.total)}</dd>
      </div>
    </dl>
  )
}

function Row({ label, value, accent }: { label: string; value: string; accent?: boolean }) {
  return (
    <div className={`flex justify-between ${accent ? 'text-gold' : 'text-muted-foreground'}`}>
      <dt>{label}</dt>
      <dd className="tabular-nums">{value}</dd>
    </div>
  )
}

function CheckoutForm({ onPlaced }: { onPlaced: (c: { orderNumber: number; total: number; eta: string }) => void }) {
  const cart = useCart()
  const [sending, setSending] = React.useState(false)
  const [error, setError] = React.useState<string | null>(null)

  const onSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const f = new FormData(e.currentTarget)
    setSending(true)
    setError(null)
    try {
      const result = await placeOrder({
        data: {
          customerName: String(f.get('name') ?? ''),
          phone: String(f.get('phone') ?? ''),
          email: String(f.get('email') ?? ''),
          fulfillment: cart.fulfillment,
          address: cart.fulfillment === 'delivery' ? String(f.get('address') ?? '') : undefined,
          notes: String(f.get('notes') ?? '') || undefined,
          promoCode: cart.promoCode || undefined,
          reward: cart.pricing.reward ?? undefined,
          lines: cart.lines,
        },
      })
      onPlaced(result)
    } catch {
      setError('We couldn’t place your order. Please check your details and try again, or call the shop.')
    } finally {
      setSending(false)
    }
  }

  return (
    <form onSubmit={onSubmit} className="flex flex-1 flex-col overflow-hidden">
      <div className="flex-1 space-y-4 overflow-y-auto px-5 py-5">
        <FulfillmentToggle />
        <Field label="Full name">
          <input name="name" required minLength={2} autoComplete="name" className={inputCls} />
        </Field>
        <Field label="Mobile phone">
          <input name="phone" type="tel" required minLength={7} autoComplete="tel" placeholder="(713) 555-0123" className={inputCls} />
        </Field>
        <Field label="Email (for receipt)">
          <input name="email" type="email" autoComplete="email" className={inputCls} />
        </Field>
        {cart.fulfillment === 'delivery' && (
          <Field label="Delivery address">
            <input name="address" required minLength={5} autoComplete="street-address" placeholder="Street, apt / suite, ZIP" className={inputCls} />
          </Field>
        )}
        <Field label="Order notes">
          <textarea name="notes" rows={2} maxLength={500} placeholder="Allergies, gate code, extra crispy…" className={inputCls} />
        </Field>
        <p className="rounded-sm bg-white/[0.03] p-3 text-xs text-muted-foreground">
          Pay securely at {cart.fulfillment === 'delivery' ? 'the door' : 'the counter'} with card, Apple Pay or cash. We’ll text you when your
          order is {cart.fulfillment === 'delivery' ? 'out for delivery' : 'ready'}.
        </p>
        {error && (
          <p role="alert" className="text-sm text-red-300">
            {error}
          </p>
        )}
      </div>
      <div className="border-t border-white/10 bg-[#101010] px-5 py-5">
        <Totals />
        <button
          type="submit"
          disabled={sending}
          className="mt-4 flex w-full items-center justify-center gap-2 rounded-sm bg-gold px-5 py-4 text-sm font-bold tracking-[0.12em] text-black uppercase transition-colors hover:bg-gold-deep disabled:opacity-60"
        >
          {sending ? <Loader2 className="size-4 animate-spin" /> : <ShoppingBag className="size-4" />}
          {sending ? 'Placing order…' : `Place Order · ${formatPrice(cart.pricing.total)}`}
        </button>
      </div>
    </form>
  )
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="grid gap-1.5 text-xs font-semibold tracking-wide text-foreground/80 uppercase">
      {label}
      {children}
    </label>
  )
}

function EmptyCart({ onBrowse }: { onBrowse: () => void }) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center px-8 text-center">
      <div className="grid size-16 place-items-center rounded-full border border-gold/30 text-gold">
        <ShoppingBag className="size-7" />
      </div>
      <p className="mt-5 font-display text-2xl">Your order is empty</p>
      <p className="mt-2 text-sm text-muted-foreground">Start with a Signature NY pie — they’re fired to order in 90 seconds.</p>
      <a href="#menu" onClick={onBrowse} className="mt-6 rounded-sm bg-gold px-6 py-3 text-sm font-bold tracking-wider text-black uppercase hover:bg-gold-deep">
        Browse the Menu
      </a>
    </div>
  )
}

function Confirmation({ orderNumber, total, eta, fulfillment, onClose }: { orderNumber: number; total: number; eta: string; fulfillment: string; onClose: () => void }) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center px-8 text-center" role="status">
      <div className="grid size-16 place-items-center rounded-full bg-gold text-black">
        <Check className="size-8" />
      </div>
      <p className="mt-6 text-xs font-semibold tracking-[0.3em] text-gold uppercase">Order #{orderNumber}</p>
      <p className="mt-2 font-display text-3xl">Grazie! It’s in the oven.</p>
      <p className="mt-3 text-sm text-muted-foreground">
        {fulfillment === 'delivery' ? 'Estimated delivery' : 'Ready for pickup at 7676 Hillmont St #315 in'}{' '}
        <strong className="text-foreground">{eta}</strong>. Total due: <strong className="text-foreground">{formatPrice(total)}</strong>.
      </p>
      <button type="button" onClick={onClose} className="mt-8 rounded-sm border border-gold/50 px-6 py-3 text-sm font-bold tracking-wider text-gold uppercase hover:bg-gold/10">
        Back to the Menu
      </button>
    </div>
  )
}
