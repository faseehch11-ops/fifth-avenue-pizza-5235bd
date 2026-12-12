import { HeadContent, Scripts, createRootRoute } from '@tanstack/react-router'

import { Toaster } from '@/components/ui/sonner'
import { TooltipProvider } from '@/components/ui/tooltip'
import { NotFoundPage } from '@/components/error-pages'

import '../styles.css'

const siteName = 'Fifth Avenue Pizza | Wood-Fired NY-Style Pizza in Houston, TX 77040'
const siteDescription =
  'Authentic New York-style, wood-fired brick-oven pizza in Houston, TX 77040. 72-hour cold-fermented dough, 800°F oven, fast local delivery and online ordering at 7676 Hillmont St #315.'

const restaurantSchema = {
  '@context': 'https://schema.org',
  '@type': 'Restaurant',
  '@id': 'https://fifth-avenue-pizza-5235bd.netlify.app/#restaurant',
  name: 'Fifth Avenue Pizza',
  slogan: 'New York Tradition • Artisan & Wood-Fired',
  description: siteDescription,
  url: 'https://fifth-avenue-pizza-5235bd.netlify.app/',
  image: 'https://fifth-avenue-pizza-5235bd.netlify.app/img/hero.jpg',
  servesCuisine: ['Pizza', 'Italian', 'New York-style Pizza'],
  priceRange: '$$',
  acceptsReservations: false,
  hasMenu: 'https://fifth-avenue-pizza-5235bd.netlify.app/#menu',
  address: {
    '@type': 'PostalAddress',
    streetAddress: '7676 Hillmont St #315',
    addressLocality: 'Houston',
    addressRegion: 'TX',
    postalCode: '77040',
    addressCountry: 'US',
  },
  geo: { '@type': 'GeoCoordinates', latitude: 29.8607, longitude: -95.5323 },
  areaServed: { '@type': 'City', name: 'Houston' },
  openingHoursSpecification: [
    {
      '@type': 'OpeningHoursSpecification',
      dayOfWeek: ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday'],
      opens: '11:00',
      closes: '22:00',
    },
    {
      '@type': 'OpeningHoursSpecification',
      dayOfWeek: ['Friday', 'Saturday'],
      opens: '11:00',
      closes: '23:59',
    },
  ],
  aggregateRating: { '@type': 'AggregateRating', ratingValue: '4.8', reviewCount: '326' },
  potentialAction: {
    '@type': 'OrderAction',
    target: 'https://fifth-avenue-pizza-5235bd.netlify.app/#menu',
    deliveryMethod: ['http://purl.org/goodrelations/v1#DeliveryModeOwnFleet', 'http://purl.org/goodrelations/v1#DeliveryModePickUp'],
  },
}

export const Route = createRootRoute({
  head: () => ({
    meta: [
      {
        charSet: 'utf-8',
      },
      {
        name: 'viewport',
        content: 'width=device-width, initial-scale=1',
      },
      {
        title: siteName,
      },
      {
        name: 'description',
        content: siteDescription,
      },
      {
        property: 'og:title',
        content: siteName,
      },
      {
        property: 'og:description',
        content: siteDescription,
      },
      {
        property: 'og:type',
        content: 'website',
      },
      { property: 'og:image', content: '/img/hero.jpg' },
      { name: 'theme-color', content: '#121212' },
      { name: 'geo.region', content: 'US-TX' },
      { name: 'geo.placename', content: 'Houston' },
      {
        name: 'twitter:card',
        content: 'summary_large_image',
      },
    ],
    links: [
      { rel: 'preconnect', href: 'https://fonts.googleapis.com' },
      { rel: 'preconnect', href: 'https://fonts.gstatic.com', crossOrigin: 'anonymous' },
      {
        rel: 'stylesheet',
        href: 'https://fonts.googleapis.com/css2?family=Playfair+Display:ital,wght@0,500;0,600;0,700;0,800;1,500;1,600&family=Plus+Jakarta+Sans:wght@400;500;600;700&display=swap',
      },

      {
        rel: 'icon',
        type: 'image/svg+xml',
        href: '/favicon.svg',
      },
      {
        rel: 'icon',
        sizes: '32x32',
        href: '/favicon.ico',
      },
    ],
  }),
  shellComponent: RootDocument,
  notFoundComponent: NotFoundPage,
})

function RootDocument({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className="dark">
      <head>
        <HeadContent />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(restaurantSchema) }}
        />
      </head>
      <body>
        <TooltipProvider>{children}</TooltipProvider>
        <Toaster />
        <Scripts />
      </body>
    </html>
  )
}
