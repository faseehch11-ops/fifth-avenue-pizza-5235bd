import { createFileRoute } from '@tanstack/react-router'
import { CartProvider } from '@/lib/cart'
import { Header } from '@/components/site/Header'
import { Hero } from '@/components/site/Hero'
import { PromoBanner } from '@/components/site/PromoBanner'
import { MenuSection } from '@/components/site/MenuSection'
import { Difference } from '@/components/site/Difference'
import { Reviews } from '@/components/site/Reviews'
import { Catering } from '@/components/site/Catering'
import { Location } from '@/components/site/Location'
import { CartDrawer } from '@/components/site/CartDrawer'
import { MobileOrderBar } from '@/components/site/MobileOrderBar'

export const Route = createFileRoute('/')({
  component: Home,
})

function Home() {
  return (
    <CartProvider>
      <a href="#menu" className="sr-only z-50 rounded bg-gold px-4 py-2 text-black focus:not-sr-only focus:fixed focus:top-2 focus:left-2">
        Skip to menu
      </a>
      <Header />
      <main>
        <Hero />
        <PromoBanner />
        <MenuSection />
        <Difference />
        <Reviews />
        <Catering />
      </main>
      <Location />
      <CartDrawer />
      <MobileOrderBar />
    </CartProvider>
  )
}
