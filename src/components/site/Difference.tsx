import { cdn, srcSet } from './img'
import { SectionHeading } from './MenuSection'

const features = [
  {
    img: 'dough.jpg',
    stat: '72 hrs',
    title: '72-Hour Cold-Fermented Dough',
    body: 'Mixed daily, rested three full days. The slow ferment builds a crispy, airy crust with that authentic New York chew — and a fold that never cracks.',
  },
  {
    img: 'oven.jpg',
    stat: '800°F',
    title: '800°F Wood-Fired Brick Oven',
    body: 'Seasoned oak burns hot on a stone deck. Pies come out with a leopard-spotted, charred crust in about 90 seconds — fast enough to stay tender inside.',
  },
  {
    img: 'ingredients.jpg',
    stat: '100%',
    title: 'Premium Imported Ingredients',
    body: 'Whole-milk mozzarella, crushed San Marzano-style tomatoes, Pecorino Romano and cold-pressed olive oil. Nothing from a can of shortcuts.',
  },
]

export function Difference() {
  return (
    <section id="about" aria-labelledby="about-title" className="relative border-y border-white/5 bg-[#0e0e0e] py-20 sm:py-28">
      <div className="mx-auto max-w-content px-4 sm:px-6">
        <SectionHeading eyebrow="Our Craft" id="about-title" title="The Fifth Avenue Difference">
          We brought the corner-pizzeria rituals of Manhattan to Northwest Houston — then cranked the oven to 800°F.
        </SectionHeading>
        <div className="mt-14 grid gap-6 md:grid-cols-3">
          {features.map((f) => (
            <article key={f.title} className="group overflow-hidden rounded-md border border-white/[0.07] bg-card">
              <div className="relative aspect-[4/3] overflow-hidden">
                <img
                  src={cdn(f.img, 800)}
                  srcSet={srcSet(f.img, [480, 800, 1100])}
                  sizes="(min-width: 768px) 33vw, 100vw"
                  alt=""
                  loading="lazy"
                  decoding="async"
                  className="size-full object-cover transition-transform duration-700 group-hover:scale-105 motion-reduce:transition-none"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-card via-transparent" />
                <span className="absolute bottom-3 left-4 font-display text-4xl font-bold text-gold drop-shadow">{f.stat}</span>
              </div>
              <div className="p-6">
                <h3 className="font-display text-xl font-semibold text-foreground">{f.title}</h3>
                <p className="mt-3 text-sm leading-relaxed text-muted-foreground">{f.body}</p>
              </div>
            </article>
          ))}
        </div>
        <div className="mx-auto mt-16 max-w-reading text-center">
          <p className="font-display text-xl leading-relaxed text-foreground/90 italic sm:text-2xl">
            “Every pie is a little piece of Fifth Avenue — the sauce our grandmother taught us, the oven we built by hand, and the
            Houston neighbors who keep it burning.”
          </p>
          <p className="mt-4 text-xs font-semibold tracking-[0.3em] text-gold uppercase">— The Fifth Avenue Family</p>
        </div>
      </div>
    </section>
  )
}
