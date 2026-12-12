import { Clock, MapPin, Navigation, ShoppingBag } from 'lucide-react'
import { useCart } from '@/lib/cart'
import { Logo } from './Logo'

const ADDRESS = '7676 Hillmont St #315, Houston, TX 77040'
const mapsQuery = encodeURIComponent(ADDRESS)

const partners = [
  { name: 'DoorDash', color: '#FF3008', href: 'https://www.doordash.com/search/store/fifth%20avenue%20pizza%20houston/' },
  { name: 'Uber Eats', color: '#06C167', href: 'https://www.ubereats.com/search?q=fifth%20avenue%20pizza%20houston' },
  { name: 'Grubhub', color: '#FF8000', href: 'https://www.grubhub.com/search?queryText=fifth%20avenue%20pizza' },
]

export function Location() {
  const { setOpen } = useCart()
  return (
    <footer id="location" aria-labelledby="location-title" className="bg-[#0b0b0b]">
      <div className="mx-auto grid max-w-content gap-10 px-4 py-20 sm:px-6 sm:py-24 lg:grid-cols-[1.1fr_1fr]">
        <div className="relative min-h-80 overflow-hidden rounded-md border border-white/10">
          <iframe
            title="Map showing Fifth Avenue Pizza at 7676 Hillmont St, Houston"
            src={`https://maps.google.com/maps?q=${mapsQuery}&z=15&output=embed`}
            loading="lazy"
            referrerPolicy="no-referrer-when-downgrade"
            className="absolute inset-0 size-full border-0 [filter:invert(92%)_hue-rotate(180deg)_grayscale(35%)_contrast(90%)]"
          />
          <a
            href={`https://www.google.com/maps/dir/?api=1&destination=${mapsQuery}`}
            target="_blank"
            rel="noopener noreferrer"
            className="absolute right-4 bottom-4 inline-flex items-center gap-2 rounded-sm bg-gold px-4 py-2.5 text-xs font-bold tracking-wider text-black uppercase shadow-lg hover:bg-gold-deep"
          >
            <Navigation className="size-4" /> Get Directions
          </a>
        </div>

        <div className="flex flex-col gap-8">
          <div>
            <p className="text-xs font-semibold tracking-[0.3em] text-gold uppercase">Visit · Pick Up · Delivery</p>
            <h2 id="location-title" className="mt-3 font-display text-3xl font-bold sm:text-4xl">Location &amp; Hours</h2>
          </div>
          <address className="flex items-start gap-3 not-italic">
            <MapPin className="mt-1 size-5 shrink-0 text-gold" />
            <span>
              <span className="block font-semibold">Fifth Avenue Pizza</span>
              <span className="block text-muted-foreground">7676 Hillmont St #315</span>
              <span className="block text-muted-foreground">Houston, TX 77040</span>
            </span>
          </address>
          <div className="flex items-start gap-3">
            <Clock className="mt-1 size-5 shrink-0 text-gold" />
            <dl className="grid w-full max-w-sm grid-cols-[auto_1fr] gap-x-6 gap-y-2 text-sm">
              <dt className="font-semibold">Sun – Thu</dt>
              <dd className="text-right text-muted-foreground tabular-nums">11:00 AM – 10:00 PM</dd>
              <dt className="font-semibold">Fri – Sat</dt>
              <dd className="text-right text-muted-foreground tabular-nums">11:00 AM – 12:00 AM</dd>
            </dl>
          </div>

          <div className="rounded-md border border-gold/30 bg-card p-5">
            <p className="font-display text-lg font-semibold">Order direct &amp; save</p>
            <p className="mt-1 text-sm text-muted-foreground">Lowest prices, Grand Opening rewards, and the fastest prep times when you order with us.</p>
            <button
              type="button"
              onClick={() => setOpen(true)}
              className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-sm bg-gold px-5 py-3 text-sm font-bold tracking-[0.15em] text-black uppercase hover:bg-gold-deep sm:w-auto"
            >
              <ShoppingBag className="size-4" /> Direct Online Order
            </button>
            <p className="mt-5 text-xs font-semibold tracking-widest text-muted-foreground uppercase">Also on</p>
            <ul className="mt-2 flex flex-wrap gap-2">
              {partners.map((p) => (
                <li key={p.name}>
                  <a
                    href={p.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-black/40 px-4 py-2 text-sm font-semibold transition-colors hover:border-white/30"
                  >
                    <span className="size-2.5 rounded-full" style={{ backgroundColor: p.color }} aria-hidden />
                    {p.name}
                  </a>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
      <div className="border-t border-white/5">
        <div className="mx-auto flex max-w-content flex-col items-center justify-between gap-4 px-4 py-8 text-xs text-muted-foreground sm:flex-row sm:px-6">
          <Logo />
          <p>© {new Date().getFullYear()} Fifth Avenue Pizza · New York Tradition • Artisan &amp; Wood-Fired · Houston, TX 77040</p>
        </div>
      </div>
    </footer>
  )
}
