import { Star } from 'lucide-react'
import { SectionHeading } from './MenuSection'

const reviews = [
  { name: 'Marcus T.', area: 'Jersey Village', text: 'Finally — a real New York slice in Houston. The crust is crispy on the bottom, chewy in the middle, and folds perfectly. I grew up in Queens and this is the closest to home I’ve found.' },
  { name: 'Danielle R.', area: 'Fairbanks · 77040', text: 'Ordered the Fifth Avenue for delivery and it showed up in 30 minutes, still blistering hot. That hot honey on the pepperoni cups is dangerous.' },
  { name: 'Luis G.', area: 'Spring Branch', text: 'You can taste the wood fire. Leopard spots on the crust, sauce that actually tastes like tomatoes. The garlic knots alone are worth the drive.' },
  { name: 'Priya S.', area: 'Cypress', text: 'Catered our office lunch for 40 people — five 18" pies arrived early, perfectly cut, and gone in ten minutes. Already booked them again.' },
  { name: 'Anthony M.', area: 'Brooklyn transplant', text: 'Legit Brooklyn-level pizza. Thin, foldable, the grease-to-cheese ratio is exactly right. The white pie is my new Friday ritual.' },
  { name: 'Kayla W.', area: 'Northwest Houston', text: 'Fast delivery, friendly staff, and the online ordering is so easy on my phone. The Grandma square is unreal.' },
]

export function Reviews() {
  return (
    <section id="reviews" aria-labelledby="reviews-title" className="mx-auto max-w-content px-4 py-20 sm:px-6 sm:py-28">
      <SectionHeading eyebrow="Houston Loves It" id="reviews-title" title="Rated 4.8★ by Our Neighbors">
        Crispy crust, fast delivery, and a true NYC taste — here’s what locals are saying.
      </SectionHeading>
      <div className="mt-6 flex items-center justify-center gap-2 text-sm text-muted-foreground">
        <span className="flex" aria-hidden>
          {Array.from({ length: 5 }).map((_, i) => (
            <Star key={i} className="size-4 fill-gold text-gold" />
          ))}
        </span>
        <span>
          <strong className="text-foreground">4.8</strong> average from 326 reviews
        </span>
      </div>
      <div className="no-scrollbar -mx-4 mt-12 flex snap-x snap-mandatory gap-4 overflow-x-auto px-4 pb-2 md:mx-0 md:grid md:grid-cols-3 md:overflow-visible md:px-0">
        {reviews.map((r) => (
          <figure key={r.name} className="flex w-[85%] shrink-0 snap-center flex-col rounded-md border border-white/[0.07] bg-card p-6 md:w-auto">
            <div className="flex" aria-label="5 out of 5 stars">
              {Array.from({ length: 5 }).map((_, i) => (
                <Star key={i} className="size-4 fill-gold text-gold" aria-hidden />
              ))}
            </div>
            <blockquote className="mt-4 flex-1 text-[0.95rem] leading-relaxed text-foreground/85">“{r.text}”</blockquote>
            <figcaption className="mt-6 flex items-center gap-3 border-t border-white/5 pt-4">
              <span className="grid size-9 place-items-center rounded-full bg-crimson/80 font-display text-sm font-bold text-white">{r.name[0]}</span>
              <span>
                <span className="block text-sm font-semibold text-foreground">{r.name}</span>
                <span className="block text-xs text-muted-foreground">{r.area}</span>
              </span>
            </figcaption>
          </figure>
        ))}
      </div>
    </section>
  )
}
