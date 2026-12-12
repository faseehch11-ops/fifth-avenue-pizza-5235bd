export function Logo({ className = '' }: { className?: string }) {
  return (
    <a href="#top" className={`group flex items-center gap-3 ${className}`} aria-label="Fifth Avenue Pizza — home">
      <span className="grid size-10 place-items-center rounded-full border border-gold/60 bg-black font-display text-lg font-bold text-gold shadow-[0_0_20px_-6px_var(--gold)] transition-colors group-hover:border-gold">
        5<span className="-ml-0.5 align-super text-[0.55em]">th</span>
      </span>
      <span className="leading-none">
        <span className="block font-display text-lg font-bold tracking-wide text-foreground sm:text-xl">
          Fifth Avenue <span className="text-gold">Pizza</span>
        </span>
        <span className="mt-1 hidden text-[0.6rem] font-semibold tracking-[0.28em] text-muted-foreground uppercase sm:block">
          New York Tradition • Wood-Fired
        </span>
      </span>
    </a>
  )
}
