import * as React from 'react'
import { Menu as MenuIcon, ShoppingBag } from 'lucide-react'
import { Sheet, SheetContent, SheetDescription, SheetTitle, SheetTrigger } from '@/components/ui/sheet'
import { useCart } from '@/lib/cart'
import { Logo } from './Logo'

const links = [
  { href: '#top', label: 'Home' },
  { href: '#menu', label: 'Menu' },
  { href: '#catering', label: 'Catering' },
  { href: '#about', label: 'About' },
  { href: '#location', label: 'Location & Hours' },
]

export function Header() {
  const { count, setOpen } = useCart()
  const [scrolled, setScrolled] = React.useState(false)
  const [mobileOpen, setMobileOpen] = React.useState(false)

  React.useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24)
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  return (
    <header
      className={`fixed inset-x-0 top-0 z-40 transition-colors duration-300 motion-reduce:transition-none ${
        scrolled ? 'border-b border-gold/15 bg-[#121212]/90 backdrop-blur-md' : 'bg-gradient-to-b from-black/70 to-transparent'
      }`}
    >
      <nav aria-label="Main" className="mx-auto flex h-16 max-w-content items-center justify-between gap-4 px-4 sm:h-20 sm:px-6">
        <Logo />
        <ul className="hidden items-center gap-7 lg:flex">
          {links.map((l) => (
            <li key={l.href}>
              <a href={l.href} className="text-sm font-medium tracking-wide text-foreground/80 transition-colors hover:text-gold">
                {l.label}
              </a>
            </li>
          ))}
        </ul>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setOpen(true)}
            className="relative grid size-10 place-items-center rounded-full border border-white/10 text-foreground transition-colors hover:border-gold/60 hover:text-gold"
            aria-label={`Open cart, ${count} item${count === 1 ? '' : 's'}`}
          >
            <ShoppingBag className="size-5" />
            {count > 0 && (
              <span className="absolute -top-1 -right-1 grid min-w-5 place-items-center rounded-full bg-crimson px-1 text-[0.65rem] font-bold text-white">
                {count}
              </span>
            )}
          </button>
          <a
            href="#menu"
            className="hidden rounded-sm bg-gold px-5 py-2.5 text-sm font-bold tracking-wide text-black uppercase shadow-[0_6px_24px_-8px_var(--gold)] transition-colors hover:bg-gold-deep sm:inline-flex"
          >
            Order Online
          </a>
          <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
            <SheetTrigger
              className="grid size-10 place-items-center rounded-full border border-white/10 lg:hidden"
              aria-label="Open navigation menu"
            >
              <MenuIcon className="size-5" />
            </SheetTrigger>
            <SheetContent side="right" className="border-gold/20 bg-[#121212] p-6">
              <SheetTitle className="font-display text-2xl text-gold">Fifth Avenue Pizza</SheetTitle>
              <SheetDescription>New York Tradition • Artisan & Wood-Fired</SheetDescription>
              <ul className="mt-4 flex flex-col gap-1">
                {links.map((l) => (
                  <li key={l.href}>
                    <a
                      href={l.href}
                      onClick={() => setMobileOpen(false)}
                      className="block border-b border-white/5 py-3 font-display text-xl text-foreground hover:text-gold"
                    >
                      {l.label}
                    </a>
                  </li>
                ))}
              </ul>
              <a
                href="#menu"
                onClick={() => setMobileOpen(false)}
                className="mt-4 rounded-sm bg-gold px-5 py-3 text-center font-bold tracking-wide text-black uppercase"
              >
                Order Online
              </a>
            </SheetContent>
          </Sheet>
        </div>
      </nav>
    </header>
  )
}
