/** Fifth Avenue Pizza menu catalog. Prices are in cents. Shared by the UI and the order server function. */

export type SizeKey = '10' | '14' | '18' | 'slice' | 'reg' | 'lg' | '6pc' | '12pc' | '24pc' | 'one'
export type Tag = 'Vegetarian' | 'Spicy' | 'Chef’s Pick' | 'New'

export type MenuItem = {
  id: string
  name: string
  description: string
  category: CategoryId
  tags?: Tag[]
  sizes: { key: SizeKey; label: string; price: number }[]
}

export const categories = [
  { id: 'signature', label: 'Signature NY Pizzas' },
  { id: 'classics', label: 'Wood-Fired Classics' },
  { id: 'slices', label: 'Pizza by the Slice' },
  { id: 'calzones', label: 'Calzones & Stromboli' },
  { id: 'sides', label: 'Wings & Sides' },
  { id: 'salads', label: 'Salads' },
  { id: 'drinks', label: 'Drinks & Desserts' },
] as const

export type CategoryId = (typeof categories)[number]['id']

const pie = (s: number, m: number, l: number) => [
  { key: '10' as const, label: '10"', price: s },
  { key: '14' as const, label: '14"', price: m },
  { key: '18' as const, label: '18" NY XL', price: l },
]

export const menu: MenuItem[] = [
  // Signature NY Pizzas
  { id: 'fifth-avenue', name: 'The Fifth Avenue', category: 'signature', tags: ['Chef’s Pick'],
    description: 'Pepperoni cups, sweet Italian sausage, whole-milk mozzarella, Calabrian hot honey drizzle, fresh basil.', sizes: pie(1595, 2195, 2795) },
  { id: 'brooklyn-bridge', name: 'Brooklyn Bridge', category: 'signature',
    description: 'Fresh ricotta dollops, roasted garlic, mozzarella, pecorino romano, cracked black pepper, extra-virgin olive oil.', tags: ['Vegetarian'], sizes: pie(1495, 1995, 2595) },
  { id: 'bronx-bomber', name: 'The Bronx Bomber', category: 'signature', tags: ['Spicy'],
    description: 'Spicy soppressata, cherry peppers, Calabrian chili crush, mozzarella, San Marzano-style sauce, oregano.', sizes: pie(1595, 2195, 2795) },
  { id: 'little-italy', name: 'Little Italy', category: 'signature',
    description: 'Prosciutto di Parma, baby arugula, shaved Parmigiano, fig glaze, fresh mozzarella. Finished after the bake.', sizes: pie(1695, 2295, 2995) },
  { id: 'queens-veggie', name: 'Queens Garden', category: 'signature', tags: ['Vegetarian'],
    description: 'Roasted wild mushrooms, caramelized onion, sweet peppers, Kalamata olives, spinach, mozzarella.', sizes: pie(1495, 1995, 2595) },
  { id: 'meatpacking', name: 'Meatpacking District', category: 'signature',
    description: 'Pepperoni, Italian sausage, applewood bacon, meatball, ham, mozzarella. Built for the hungry.', sizes: pie(1795, 2395, 3095) },
  { id: 'harlem-heat', name: 'Harlem Heat', category: 'signature', tags: ['Spicy', 'New'],
    description: 'Buffalo-tossed roasted chicken, jalapeño, red onion, mozzarella, blue cheese crumble, ranch swirl.', sizes: pie(1595, 2195, 2795) },

  // Wood-Fired Classics
  { id: 'cheese', name: 'Classic NY Cheese', category: 'classics', tags: ['Vegetarian'],
    description: 'The benchmark. Vine-ripened tomato sauce, whole-milk mozzarella, a dusting of pecorino and oregano.', sizes: pie(1195, 1595, 1995) },
  { id: 'pepperoni', name: 'Old-School Pepperoni', category: 'classics',
    description: 'Natural-casing cup-and-char pepperoni over our classic cheese pie. Crispy edges, every slice.', sizes: pie(1395, 1795, 2295) },
  { id: 'margherita', name: 'Wood-Fired Margherita', category: 'classics', tags: ['Vegetarian'],
    description: 'Crushed San Marzano-style tomatoes, fior di latte, fresh basil, sea salt, extra-virgin olive oil.', sizes: pie(1395, 1795, 2295) },
  { id: 'white', name: 'White Pie (Bianca)', category: 'classics', tags: ['Vegetarian'],
    description: 'Ricotta, mozzarella, garlic confit, pecorino, oregano, olive oil. No sauce, all flavor.', sizes: pie(1395, 1795, 2295) },
  { id: 'sausage-peppers', name: 'Sausage & Peppers', category: 'classics',
    description: 'Fennel sausage, roasted red and green peppers, sweet onion, mozzarella, tomato sauce.', sizes: pie(1495, 1895, 2395) },
  { id: 'grandma', name: 'Grandma Square', category: 'classics', tags: ['Vegetarian'],
    description: 'Thin pan-baked square, mozzarella under, garlicky plum tomato sauce over, basil and pecorino.', sizes: [{ key: '14', label: '12×12 Square', price: 1895 }, { key: '18', label: '16×16 Party', price: 2595 }] },

  // Slices
  { id: 'slice-cheese', name: 'Cheese Slice', category: 'slices', tags: ['Vegetarian'],
    description: 'A classic 18" NY slice — foldable, crisp, and gooey. Reheated in the wood-fired oven to order.', sizes: [{ key: 'slice', label: 'Slice', price: 395 }] },
  { id: 'slice-pepperoni', name: 'Pepperoni Slice', category: 'slices',
    description: 'Cup-and-char pepperoni over our cheese slice. The lunchtime legend.', sizes: [{ key: 'slice', label: 'Slice', price: 450 }] },
  { id: 'slice-fifth', name: 'Fifth Avenue Slice', category: 'slices', tags: ['Chef’s Pick'],
    description: 'Our signature pie by the slice — pepperoni, sausage, hot honey, basil.', sizes: [{ key: 'slice', label: 'Slice', price: 525 }] },
  { id: 'slice-grandma', name: 'Grandma Square Slice', category: 'slices', tags: ['Vegetarian'],
    description: 'A thick corner square of our Grandma pie with garlicky plum tomato.', sizes: [{ key: 'slice', label: 'Square', price: 475 }] },
  { id: 'slice-combo', name: 'Two Slices & a Soda', category: 'slices',
    description: 'Any two cheese or pepperoni slices plus a fountain drink. Lunch, handled.', sizes: [{ key: 'one', label: 'Combo', price: 995 }] },

  // Calzones & Stromboli
  { id: 'calzone-classic', name: 'Classic Calzone', category: 'calzones', tags: ['Vegetarian'],
    description: 'Ricotta, mozzarella, pecorino and parsley folded in our dough, baked golden. Marinara on the side.', sizes: [{ key: 'reg', label: 'Regular', price: 1295 }, { key: 'lg', label: 'Large', price: 1795 }] },
  { id: 'calzone-meat', name: 'Five-Borough Calzone', category: 'calzones',
    description: 'Pepperoni, sausage, ham, meatball, ricotta and mozzarella. One for every borough.', sizes: [{ key: 'reg', label: 'Regular', price: 1495 }, { key: 'lg', label: 'Large', price: 1995 }] },
  { id: 'stromboli-italian', name: 'Italian Stromboli', category: 'calzones',
    description: 'Rolled with Genoa salami, capicola, ham, provolone and mozzarella. Sesame-seed crust.', sizes: [{ key: 'reg', label: 'Regular', price: 1395 }, { key: 'lg', label: 'Large', price: 1895 }] },
  { id: 'stromboli-spicy', name: 'Spicy Chicken Stromboli', category: 'calzones', tags: ['Spicy'],
    description: 'Buffalo chicken, pepper jack, roasted jalapeño, mozzarella. Ranch on the side.', sizes: [{ key: 'reg', label: 'Regular', price: 1395 }, { key: 'lg', label: 'Large', price: 1895 }] },

  // Wings & Sides
  { id: 'wings', name: 'Wood-Fired Wings', category: 'sides',
    description: 'Oven-roasted then charred. Choose your toss at checkout: Buffalo, garlic parm, or hot honey.', tags: ['Spicy'], sizes: [{ key: '6pc', label: '6 pc', price: 995 }, { key: '12pc', label: '12 pc', price: 1795 }, { key: '24pc', label: '24 pc', price: 3295 }] },
  { id: 'garlic-knots', name: 'Garlic Knots', category: 'sides', tags: ['Vegetarian'],
    description: 'Hand-tied knots brushed with garlic butter, parsley and pecorino. Marinara for dipping.', sizes: [{ key: '6pc', label: '6 pc', price: 695 }, { key: '12pc', label: '12 pc', price: 1195 }] },
  { id: 'mozz-sticks', name: 'Mozzarella Sticks', category: 'sides', tags: ['Vegetarian'],
    description: 'Hand-breaded whole-milk mozzarella, golden fried, house marinara.', sizes: [{ key: 'one', label: '6 pc', price: 895 }] },
  { id: 'meatballs', name: 'Nonna’s Meatballs', category: 'sides',
    description: 'Three beef-and-pork meatballs braised in Sunday gravy, ricotta, basil, grilled bread.', sizes: [{ key: 'one', label: '3 pc', price: 1195 }] },
  { id: 'fries', name: 'Parmesan Truffle Fries', category: 'sides', tags: ['Vegetarian'],
    description: 'Crispy fries, truffle oil, Parmigiano, parsley, garlic aioli.', sizes: [{ key: 'one', label: 'Basket', price: 695 }] },

  // Salads
  { id: 'caesar', name: 'Little Italy Caesar', category: 'salads',
    description: 'Crisp romaine, white anchovy, garlic croutons, shaved Parmigiano, lemon-anchovy dressing.', sizes: [{ key: 'reg', label: 'Side', price: 795 }, { key: 'lg', label: 'Entrée', price: 1195 }] },
  { id: 'chopped', name: 'NY Chopped Antipasto', category: 'salads',
    description: 'Salami, provolone, chickpeas, pepperoncini, olives, tomato, red onion, red-wine vinaigrette.', sizes: [{ key: 'reg', label: 'Side', price: 895 }, { key: 'lg', label: 'Entrée', price: 1395 }] },
  { id: 'caprese', name: 'Burrata Caprese', category: 'salads', tags: ['Vegetarian'],
    description: 'Creamy burrata, heirloom tomatoes, basil, aged balsamic, olive oil, flaky salt.', sizes: [{ key: 'one', label: 'Plate', price: 1295 }] },
  { id: 'garden', name: 'Fifth Avenue Garden', category: 'salads', tags: ['Vegetarian'],
    description: 'Mixed greens, cucumber, cherry tomato, shaved carrot, croutons, house Italian dressing.', sizes: [{ key: 'reg', label: 'Side', price: 695 }, { key: 'lg', label: 'Entrée', price: 1095 }] },

  // Drinks & Desserts
  { id: 'cannoli', name: 'Ricotta Cannoli', category: 'drinks', tags: ['Vegetarian'],
    description: 'Crisp shells piped to order with sweet ricotta, chocolate chips and pistachio.', sizes: [{ key: 'one', label: '2 pc', price: 695 }] },
  { id: 'cheesecake', name: 'NY Cheesecake', category: 'drinks', tags: ['Vegetarian'],
    description: 'Dense, creamy, graham crust — the real New York way. Strawberry or plain.', sizes: [{ key: 'one', label: 'Slice', price: 795 }] },
  { id: 'zeppole', name: 'Wood-Fired Zeppole', category: 'drinks', tags: ['Vegetarian', 'New'],
    description: 'Hot Italian doughnuts, powdered sugar, Nutella dipping sauce.', sizes: [{ key: 'one', label: '6 pc', price: 795 }] },
  { id: 'soda', name: 'Fountain Soda', category: 'drinks',
    description: 'Coke, Diet Coke, Sprite, Dr Pepper or lemonade.', sizes: [{ key: 'reg', label: 'Regular', price: 295 }, { key: 'lg', label: '2 Liter', price: 495 }] },
  { id: 'italian-soda', name: 'Italian Craft Soda', category: 'drinks',
    description: 'San Pellegrino Aranciata, Limonata or Melograno e Arancia.', sizes: [{ key: 'one', label: 'Can', price: 350 }] },
]

export const menuById = new Map(menu.map((m) => [m.id, m]))

export const formatPrice = (cents: number) => `$${(cents / 100).toFixed(2)}`
