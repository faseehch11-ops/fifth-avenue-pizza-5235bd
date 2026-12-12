import * as React from 'react'
import { Flame, Leaf, Plus, Sparkles, Award } from 'lucide-react'
import { toast } from 'sonner'
import { categories, formatPrice, menu, type CategoryId, type MenuItem, type Tag } from '@/lib/menu'
import { useCart } from '@/lib/cart'

const tagStyle: Record<Tag, { cls: string; icon: React.ReactNode }> = {
  Vegetarian: { cls: 'border-emerald-500/30 text-emerald-300', icon: <Leaf className="size-3" /> },
  Spicy: { cls: 'border-red-500/40 text-red-300', icon: <Flame className="size-3" /> },
  'Chef’s Pick': { cls: 'border-gold/50 text-gold', icon: <Award className="size-3" /> },
  New: { cls: 'border-sky-400/40 text-sky-300', icon: <Sparkles className="size-3" /> },
}

export function MenuSection() {
  const [active, setActive] = React.useState<CategoryId>('signature')
  const items = menu.filter((m) => m.category === active)

  return (
    <section id="menu" aria-labelledby="menu-title" className="mx-auto max-w-content px-4 py-20 sm:px-6 sm:py-28">
      <SectionHeading eyebrow="The Menu" id="menu-title" title="Straight From the Brick Oven">
        Pies in 10", 14" and our 18" NY XL. Every order is fired to order at 800°F.
      </SectionHeading>

      <div
        role="tablist"
        aria-label="Menu categories"
        className="no-scrollbar sticky top-16 z-20 -mx-4 mt-10 flex gap-2 overflow-x-auto border-y border-white/5 bg-[#121212]/95 px-4 py-3 backdrop-blur sm:top-20 sm:mx-0 sm:flex-wrap sm:justify-center sm:rounded-md sm:border"
      >
        {categories.map((c) => {
          const selected = c.id === active
          return (
            <button
              key={c.id}
              role="tab"
              id={`tab-${c.id}`}
              aria-selected={selected}
              aria-controls="menu-panel"
              onClick={() => setActive(c.id)}
              className={`shrink-0 rounded-full px-4 py-2 text-sm font-semibold whitespace-nowrap transition-colors ${
                selected ? 'bg-gold text-black' : 'border border-white/10 text-foreground/75 hover:border-gold/50 hover:text-gold'
              }`}
            >
              {c.label}
            </button>
          )
        })}
      </div>

      <div id="menu-panel" role="tabpanel" aria-labelledby={`tab-${active}`} className="mt-8 grid gap-4 sm:gap-5 md:grid-cols-2 xl:grid-cols-3">
        {items.map((item) => (
          <MenuCard key={item.id} item={item} />
        ))}
      </div>

      <p className="mt-8 text-center text-xs text-muted-foreground">
        Gluten-free 10" crust available (+$3). Please tell us about any allergies in your order notes.
      </p>
    </section>
  )
}

function MenuCard({ item }: { item: MenuItem }) {
  const { add } = useCart()
  const [size, setSize] = React.useState(item.sizes[item.sizes.length > 2 ? 1 : 0].key)
  const selected = item.sizes.find((s) => s.key === size) ?? item.sizes[0]

  const onAdd = () => {
    add(item.id, selected.key)
    toast.success(`${item.name} added`, { description: `${selected.label} · ${formatPrice(selected.price)}` })
  }

  return (
    <article className="group flex flex-col rounded-md border border-white/[0.07] bg-card p-5 transition-colors hover:border-gold/40">
      <div className="flex items-start justify-between gap-4">
        <h3 className="font-display text-xl font-semibold text-foreground">{item.name}</h3>
        <span className="font-display text-xl font-semibold text-gold tabular-nums">{formatPrice(selected.price)}</span>
      </div>
      {item.tags && (
        <ul className="mt-2 flex flex-wrap gap-1.5" aria-label="Dietary and highlight tags">
          {item.tags.map((t) => (
            <li key={t} className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[0.68rem] font-semibold tracking-wide uppercase ${tagStyle[t].cls}`}>
              {tagStyle[t].icon}
              {t}
            </li>
          ))}
        </ul>
      )}
      <p className="mt-3 flex-1 text-sm leading-relaxed text-muted-foreground">{item.description}</p>
      <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
        {item.sizes.length > 1 ? (
          <fieldset className="flex flex-wrap gap-1.5">
            <legend className="sr-only">Choose a size for {item.name}</legend>
            {item.sizes.map((s) => (
              <label
                key={s.key}
                className={`cursor-pointer rounded-sm border px-2.5 py-1.5 text-xs font-semibold transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring ${
                  s.key === size ? 'border-gold bg-gold/10 text-gold' : 'border-white/10 text-foreground/70 hover:border-white/30'
                }`}
              >
                <input type="radio" name={`size-${item.id}`} value={s.key} checked={s.key === size} onChange={() => setSize(s.key)} className="sr-only" />
                {s.label}
              </label>
            ))}
          </fieldset>
        ) : (
          <span className="text-xs font-semibold text-foreground/60 uppercase">{selected.label}</span>
        )}
        <button
          type="button"
          onClick={onAdd}
          className="inline-flex items-center gap-1.5 rounded-sm bg-gold px-4 py-2.5 text-xs font-bold tracking-wider text-black uppercase transition-colors hover:bg-gold-deep"
        >
          <Plus className="size-4" /> Add to Order
        </button>
      </div>
    </article>
  )
}

export function SectionHeading({
  eyebrow,
  title,
  id,
  children,
  align = 'center',
}: {
  eyebrow: string
  title: string
  id: string
  children?: React.ReactNode
  align?: 'center' | 'left'
}) {
  return (
    <header className={align === 'center' ? 'mx-auto max-w-2xl text-center' : 'max-w-xl'}>
      <p className={`flex items-center gap-3 text-xs font-semibold tracking-[0.3em] text-gold uppercase ${align === 'center' ? 'justify-center' : ''}`}>
        <span className="h-px w-8 bg-gold/70" /> {eyebrow} <span className="h-px w-8 bg-gold/70" />
      </p>
      <h2 id={id} className="mt-4 font-display text-3xl font-bold text-balance text-foreground sm:text-5xl">
        {title}
      </h2>
      {children && <p className="mt-4 text-base text-muted-foreground">{children}</p>}
    </header>
  )
}
