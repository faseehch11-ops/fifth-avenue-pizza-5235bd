import { Flame, Star, Truck } from 'lucide-react'
import { cdn, srcSet } from './img'

export function Hero() {
  return (
    <section id="top" aria-labelledby="hero-title" className="grain relative isolate flex min-h-[100svh] items-end overflow-hidden pb-16 sm:items-center sm:pb-0">
      <img
        src={cdn('hero.jpg', 1600)}
        srcSet={srcSet('hero.jpg', [640, 960, 1280, 1600, 2200])}
        sizes="100vw"
        alt="A hand pulling a slice of New York-style pizza with stretching mozzarella and basil in front of a glowing wood-fired brick oven"
        fetchPriority="high"
        className="absolute inset-0 -z-20 size-full object-cover object-[70%_center] sm:object-center"
      />
      <div className="absolute inset-0 -z-10 bg-gradient-to-t from-[#121212] via-[#121212]/70 to-black/30 sm:bg-gradient-to-r sm:from-[#0b0b0b] sm:via-[#121212]/75 sm:to-transparent" />
      <div className="mx-auto w-full max-w-content px-4 pt-28 sm:px-6">
        <div className="max-w-2xl">
          <p className="mb-5 inline-flex items-center gap-3 text-xs font-semibold tracking-[0.3em] text-gold uppercase">
            <span className="h-px w-10 bg-gold" /> New York Tradition • Artisan & Wood-Fired
          </p>
          <h1 id="hero-title" className="font-display text-4xl leading-[1.05] font-bold text-balance text-foreground sm:text-6xl lg:text-7xl">
            Authentic New York Tradition, <em className="text-gold-gradient not-italic sm:italic">Wood-Fired in Houston.</em>
          </h1>
          <p className="mt-6 max-w-xl text-base leading-relaxed text-foreground/80 sm:text-lg">
            Hand-stretched dough, vine-ripened tomato sauce, and 800°F brick-oven perfection delivered hot to your door in 77040.
          </p>
          <div className="mt-8 flex flex-col gap-3 sm:flex-row">
            <a
              href="#menu"
              className="inline-flex items-center justify-center rounded-sm bg-gold px-8 py-4 text-sm font-bold tracking-[0.15em] text-black uppercase shadow-[0_10px_40px_-10px_var(--gold)] transition-colors hover:bg-gold-deep"
            >
              Order Now
            </a>
            <a
              href="#menu"
              className="inline-flex items-center justify-center rounded-sm border border-foreground/30 px-8 py-4 text-sm font-bold tracking-[0.15em] text-foreground uppercase backdrop-blur-sm transition-colors hover:border-gold hover:text-gold"
            >
              View Menu
            </a>
          </div>
          <ul className="mt-10 flex flex-wrap items-center gap-x-6 gap-y-3 text-sm text-foreground/85" aria-label="Highlights">
            <li className="flex items-center gap-2">
              <Star className="size-4 fill-gold text-gold" /> <strong className="font-semibold">4.8★</strong> Rated
            </li>
            <li className="hidden text-gold/50 sm:block" aria-hidden>•</li>
            <li className="flex items-center gap-2">
              <Flame className="size-4 text-gold" /> Wood-Fired Brick Oven
            </li>
            <li className="hidden text-gold/50 sm:block" aria-hidden>•</li>
            <li className="flex items-center gap-2">
              <Truck className="size-4 text-gold" /> Fast Local Delivery
            </li>
          </ul>
        </div>
      </div>
    </section>
  )
}
