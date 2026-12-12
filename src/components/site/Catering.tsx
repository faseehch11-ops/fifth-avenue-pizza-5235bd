import * as React from 'react'
import { Check, Loader2 } from 'lucide-react'
import { submitCateringInquiry } from '@/lib/orders.functions'
import { cdn, srcSet } from './img'
import { SectionHeading } from './MenuSection'

const inputCls =
  'w-full rounded-sm border border-input bg-black/40 px-3.5 py-3 text-sm text-foreground placeholder:text-muted-foreground/70 focus:border-gold focus:outline-none focus:ring-1 focus:ring-gold'

export function Catering() {
  const [status, setStatus] = React.useState<'idle' | 'sending' | 'done' | 'error'>('idle')

  const onSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const f = new FormData(e.currentTarget)
    const guests = Number(f.get('guests'))
    setStatus('sending')
    try {
      await submitCateringInquiry({
        data: {
          name: String(f.get('name') ?? ''),
          email: String(f.get('email') ?? ''),
          phone: String(f.get('phone') ?? ''),
          eventDate: String(f.get('eventDate') ?? '') || undefined,
          guests: guests > 0 ? guests : undefined,
          details: String(f.get('details') ?? '') || undefined,
        },
      })
      setStatus('done')
    } catch {
      setStatus('error')
    }
  }

  return (
    <section id="catering" aria-labelledby="catering-title" className="relative overflow-hidden border-y border-white/5 bg-[#0e0e0e]">
      <div className="mx-auto grid max-w-content gap-12 px-4 py-20 sm:px-6 sm:py-28 lg:grid-cols-2 lg:items-center">
        <div>
          <SectionHeading eyebrow="Catering" id="catering-title" title="Feed the Whole Block" align="left">
            Office lunches, birthdays, game days and weddings across Houston. 18" NY XL pies, party trays of wings and knots, salads and
            cannoli — delivered hot and set up on time.
          </SectionHeading>
          <ul className="mt-8 grid gap-3 text-sm text-foreground/85 sm:grid-cols-2">
            {['Party packs for 10–200 guests', 'On-time delivery across NW Houston', 'Half-and-half & dietary options', 'Corporate invoicing available'].map((t) => (
              <li key={t} className="flex items-start gap-2">
                <Check className="mt-0.5 size-4 shrink-0 text-gold" /> {t}
              </li>
            ))}
          </ul>
          <div className="relative mt-10 hidden aspect-[16/9] overflow-hidden rounded-md border border-white/10 lg:block">
            <img src={cdn('catering.jpg', 900)} srcSet={srcSet('catering.jpg', [600, 900, 1300])} sizes="40vw" alt="Large New York-style pizzas set out for a catered event" loading="lazy" decoding="async" className="size-full object-cover" />
          </div>
        </div>

        <div className="rounded-md border border-gold/30 bg-card p-6 shadow-[0_30px_80px_-40px_var(--gold)] sm:p-8">
          {status === 'done' ? (
            <div className="py-10 text-center" role="status">
              <div className="mx-auto grid size-14 place-items-center rounded-full bg-gold/15 text-gold">
                <Check className="size-7" />
              </div>
              <h3 className="mt-5 font-display text-2xl font-semibold">Request received</h3>
              <p className="mt-2 text-sm text-muted-foreground">Our catering team will call you within one business day to plan your menu.</p>
              <button type="button" onClick={() => setStatus('idle')} className="mt-6 text-sm font-semibold text-gold underline-offset-4 hover:underline">
                Send another request
              </button>
            </div>
          ) : (
            <form onSubmit={onSubmit} className="grid gap-4" aria-describedby="catering-hint">
              <h3 className="font-display text-2xl font-semibold">Request a Catering Quote</h3>
              <p id="catering-hint" className="-mt-2 text-sm text-muted-foreground">Tell us about your event — we’ll build the perfect spread.</p>
              <div className="grid gap-4 sm:grid-cols-2">
                <label className="grid gap-1.5 text-xs font-semibold tracking-wide text-foreground/80 uppercase">
                  Name
                  <input name="name" required minLength={2} autoComplete="name" className={inputCls} />
                </label>
                <label className="grid gap-1.5 text-xs font-semibold tracking-wide text-foreground/80 uppercase">
                  Phone
                  <input name="phone" type="tel" required minLength={7} autoComplete="tel" className={inputCls} />
                </label>
              </div>
              <label className="grid gap-1.5 text-xs font-semibold tracking-wide text-foreground/80 uppercase">
                Email
                <input name="email" type="email" required autoComplete="email" className={inputCls} />
              </label>
              <div className="grid gap-4 sm:grid-cols-2">
                <label className="grid gap-1.5 text-xs font-semibold tracking-wide text-foreground/80 uppercase">
                  Event date
                  <input name="eventDate" type="date" className={`${inputCls} [color-scheme:dark]`} />
                </label>
                <label className="grid gap-1.5 text-xs font-semibold tracking-wide text-foreground/80 uppercase">
                  Guests
                  <input name="guests" type="number" min={1} max={5000} inputMode="numeric" className={inputCls} />
                </label>
              </div>
              <label className="grid gap-1.5 text-xs font-semibold tracking-wide text-foreground/80 uppercase">
                Event details
                <textarea name="details" rows={3} maxLength={1000} placeholder="Location, time, favorite pies, dietary needs…" className={inputCls} />
              </label>
              {status === 'error' && (
                <p className="text-sm text-red-300" role="alert">
                  Something went wrong sending your request. Please try again or call us.
                </p>
              )}
              <button
                type="submit"
                disabled={status === 'sending'}
                className="mt-2 inline-flex items-center justify-center gap-2 rounded-sm bg-gold px-6 py-3.5 text-sm font-bold tracking-[0.15em] text-black uppercase transition-colors hover:bg-gold-deep disabled:opacity-60"
              >
                {status === 'sending' && <Loader2 className="size-4 animate-spin" />}
                {status === 'sending' ? 'Sending…' : 'Request Quote'}
              </button>
            </form>
          )}
        </div>
      </div>
    </section>
  )
}
