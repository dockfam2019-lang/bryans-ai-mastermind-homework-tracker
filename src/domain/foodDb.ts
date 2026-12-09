// A small built-in list of common foods, so most meals can be logged without looking anything up.
// Numbers are typical values for one ordinary serving (rounded, from standard nutrition labels and
// USDA averages). They are estimates: edit them in the form when your food differs.

export interface FoodItem {
  name: string
  /** Other words people use for it. */
  aliases?: string[]
  serving: string
  calories: number
  protein: number
}

const F = (name: string, serving: string, calories: number, protein: number, aliases?: string[]): FoodItem => ({ name, serving, calories, protein, aliases })

export const FOODS: FoodItem[] = [
  // breakfast
  F('Egg', '1 large', 72, 6, ['eggs', 'scrambled egg', 'fried egg', 'boiled egg']),
  F('Toast', '1 slice', 80, 3, ['bread', 'slice of bread', 'slice of toast']),
  F('Bagel', '1 bagel', 270, 10),
  F('Cream cheese', '2 tbsp', 100, 2),
  F('Oatmeal', '1 cup cooked', 160, 6, ['oats']),
  F('Cereal with milk', '1 bowl', 250, 8, ['cereal', 'bowl of cereal']),
  F('Pancakes', '3 pancakes', 350, 9, ['pancake']),
  F('Waffle', '1 waffle', 220, 6, ['waffles']),
  F('Bacon', '3 slices', 130, 9),
  F('Sausage', '2 links', 170, 9, ['sausages']),
  F('Hash browns', '1 serving', 150, 2),
  F('Greek yogurt', '1 cup', 150, 20, ['yogurt']),
  F('Granola bar', '1 bar', 120, 2),
  F('Breakfast burrito', '1 burrito', 450, 20),
  F('Muffin', '1 muffin', 400, 5),
  F('Donut', '1 donut', 250, 3, ['doughnut']),
  F('Smoothie', '16 oz', 300, 6),
  F('Protein shake', '1 scoop with milk', 220, 30, ['shake']),
  F('Protein bar', '1 bar', 200, 20),
  // drinks
  F('Milk', '1 cup', 120, 8, ['glass of milk', 'chocolate milk']),
  F('Orange juice', '1 cup', 110, 2, ['juice', 'oj']),
  F('Soda', '1 can', 150, 0, ['coke', 'sprite', 'dr pepper', 'pop']),
  F('Sports drink', '20 oz', 140, 0, ['gatorade', 'powerade']),
  F('Energy drink', '1 can', 110, 0),
  F('Hot chocolate', '1 cup', 190, 3),
  // fruit and veg
  F('Banana', '1 medium', 105, 1, ['bananas']),
  F('Apple', '1 medium', 95, 0, ['apples']),
  F('Orange', '1 medium', 60, 1, ['oranges']),
  F('Grapes', '1 cup', 100, 1),
  F('Strawberries', '1 cup', 50, 1),
  F('Blueberries', '1 cup', 85, 1),
  F('Baby carrots', '10 carrots', 35, 1, ['carrots']),
  F('Salad', '1 side salad', 150, 3),
  F('Broccoli', '1 cup', 55, 4),
  F('Corn', '1 cup', 130, 5),
  F('Green beans', '1 cup', 45, 2),
  // lunch and dinner
  F('Chicken breast', '6 oz cooked', 280, 52, ['chicken', 'grilled chicken']),
  F('Ground beef', '4 oz cooked', 290, 26, ['beef']),
  F('Steak', '8 oz', 540, 60),
  F('Salmon', '6 oz', 350, 38, ['fish']),
  F('Tuna', '1 can', 120, 26),
  F('Turkey sandwich', '1 sandwich', 350, 24),
  F('Ham sandwich', '1 sandwich', 350, 20),
  F('PB&J', '1 sandwich', 380, 13, ['peanut butter and jelly', 'pbj', 'peanut butter sandwich']),
  F('Grilled cheese', '1 sandwich', 400, 15),
  F('Chicken burrito', '1 burrito', 700, 40, ['burrito']),
  F('Burrito bowl', '1 bowl', 650, 40, ['chipotle bowl']),
  F('Tacos', '2 tacos', 340, 16, ['taco']),
  F('Quesadilla', '1 quesadilla', 500, 22),
  F('Nachos', '1 plate', 600, 18),
  F('Cheese pizza', '1 slice', 285, 12, ['pizza', 'slice of pizza']),
  F('Pepperoni pizza', '1 slice', 310, 13),
  F('Hamburger', '1 burger', 500, 28, ['burger', 'cheeseburger']),
  F('Chicken sandwich', '1 sandwich', 450, 28),
  F('Chicken nuggets', '10 nuggets', 450, 24, ['nuggets']),
  F('Chicken tenders', '4 tenders', 450, 30, ['tenders', 'chicken strips']),
  F('French fries', 'medium', 350, 4, ['fries']),
  F('Hot dog', '1 hot dog', 290, 11),
  F('Spaghetti', '2 cups with sauce', 450, 15, ['pasta']),
  F('Mac and cheese', '1 cup', 350, 12, ['macaroni']),
  F('Lasagna', '1 piece', 400, 22),
  F('Rice', '1 cup cooked', 205, 4, ['white rice', 'brown rice']),
  F('Fried rice', '1 cup', 240, 6),
  F('Orange chicken', '1 serving', 490, 25),
  F('Ramen', '1 package', 380, 9, ['instant noodles', 'cup noodles']),
  F('Soup', '1 bowl', 200, 8, ['chicken noodle soup']),
  F('Chili', '1 cup', 260, 18),
  F('Mashed potatoes', '1 cup', 210, 4),
  F('Baked potato', '1 medium', 160, 4, ['potato']),
  F('Sub sandwich', '6 inch', 400, 22, ['subway', 'sub']),
  F('Wrap', '1 wrap', 450, 25),
  F('Sushi roll', '8 pieces', 350, 12, ['sushi']),
  F('Teriyaki chicken', '1 plate', 600, 40),
  F('Frozen meal', '1 meal', 350, 15),
  // snacks and sweets
  F('Chips', '1 small bag', 150, 2, ['potato chips', 'doritos', 'cheetos']),
  F('Pretzels', '1 oz', 110, 3),
  F('Popcorn', '3 cups', 100, 3),
  F('Crackers', '1 serving', 140, 2, ['goldfish']),
  F('String cheese', '1 stick', 80, 7, ['cheese stick']),
  F('Cheese', '1 slice', 110, 7),
  F('Peanut butter', '2 tbsp', 190, 7),
  F('Almonds', '1 handful', 160, 6, ['nuts']),
  F('Beef jerky', '1 oz', 80, 13, ['jerky']),
  F('Trail mix', '1/4 cup', 175, 5),
  F('Hummus', '1/4 cup', 100, 4),
  F('Cookie', '1 cookie', 150, 2, ['cookies']),
  F('Brownie', '1 brownie', 230, 3),
  F('Ice cream', '1 cup', 270, 5),
  F('Candy bar', '1 bar', 250, 3, ['chocolate', 'candy', 'snickers']),
  F('Fruit snacks', '1 pouch', 80, 0, ['gummies']),
  F('Cake', '1 slice', 350, 4, ['cupcake']),
  F('Pie', '1 slice', 400, 4),
  F('Sweet roll', '1 roll', 400, 6, ['cinnamon roll']),
  F('Cottage cheese', '1 cup', 220, 25),
]

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9& ]/g, ' ').replace(/\s+/g, ' ').trim()
const singular = (s: string) => s.replace(/(ies)$/, 'y').replace(/([^s])s$/, '$1')

/** The best match for a spoken or typed food: exact name or alias first, then the longest that appears in it. */
export function findFood(query: string, extra: FoodItem[] = []): FoodItem | undefined {
  const q = norm(query)
  if (!q) return undefined
  const all = [...extra, ...FOODS]
  const names = (f: FoodItem) => [f.name, ...(f.aliases ?? [])].map(norm)
  const exact = all.find((f) => names(f).some((n) => n === q || singular(n) === singular(q)))
  if (exact) return exact
  let best: FoodItem | undefined
  let bestLen = 0
  for (const f of all) for (const n of names(f)) {
    if (n.length > bestLen && new RegExp(`\\b${n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}s?\\b`).test(q)) { best = f; bestLen = n.length }
  }
  return best
}

/** Foods whose name starts with or contains the words typed, for the search box. */
export function searchFoods(query: string, extra: FoodItem[] = [], max = 8): FoodItem[] {
  const q = norm(query)
  if (q.length < 2) return []
  const seen = new Set<string>()
  const score = (f: FoodItem) => {
    const ns = [f.name, ...(f.aliases ?? [])].map(norm)
    if (ns.some((n) => n.startsWith(q))) return 2
    if (ns.some((n) => n.includes(q))) return 1
    return 0
  }
  return [...extra, ...FOODS]
    .map((f) => ({ f, s: score(f) }))
    .filter((x) => x.s > 0 && !seen.has(x.f.name.toLowerCase()) && seen.add(x.f.name.toLowerCase()))
    .sort((a, b) => b.s - a.s || a.f.name.length - b.f.name.length)
    .slice(0, max)
    .map((x) => x.f)
}
