import { mealOf } from './food';

/** Words in a meal's name, and the picture that goes with them. The first row that matches wins, so the specific comes before the general. */
const WORDS: [RegExp, string][] = [
  [/\b(biryani|pulao|pulav|fried rice)\b/, '🍛'],
  [/\b(pizza)\b/, '🍕'],
  [/\b(burger)\b/, '🍔'],
  [/\b(wrap|roll|shawarma|frankie|burrito|taco)s?\b/, '🌯'],
  [/\b(sandwich|toast|bread|bun|pav)\b/, '🥪'],
  [/\b(pasta|noodles?|maggi|spaghetti|macaroni|ramen)\b/, '🍝'],
  [/\b(dosa|dosai|uttapam|pesarattu|cheela|pancake)s?\b/, '🥞'],
  [/\b(idli|idly|vada|medu vada)s?\b/, '🍘'],
  [/\b(poha|upma|khichdi|pongal|oats?|porridge|cereal|muesli|granola)\b/, '🥣'],
  [/\b(paratha|roti|chapati|chapatti|phulka|naan|kulcha|bhatura|puri|thepla)s?\b/, '🫓'],
  [/\b(dal|dhal|sambar|sambhar|rasam|curry|kadhi|rajma|chole|chana|sabzi|sabji|gravy|stew)\b/, '🍲'],
  [/\b(rice|curd rice|bisibele)\b/, '🍚'],
  [/\b(paneer|tofu)\b/, '🧀'],
  [/\b(chicken|mutton|lamb|kebab|tikka|tandoori|meat)\b/, '🍗'],
  [/\b(fish|prawn|shrimp|crab|seafood)\b/, '🐟'],
  [/\b(egg|eggs|omelette|omelet|bhurji)\b/, '🍳'],
  [/\b(fries|chips|wafers?)\b/, '🍟'],
  [/\b(samosa|pakora|pakoda|bhaji|bajji|kachori|chaat|bhel|puri)\b/, '🥟'],
  [/\b(salad|veg|veggies|vegetables?|sprouts)\b/, '🥗'],
  [/\b(soup)\b/, '🥣'],
  [/\b(banana)\b/, '🍌'],
  [/\b(apple)\b/, '🍎'],
  [/\b(mango)\b/, '🥭'],
  [/\b(orange|mosambi|lemon)\b/, '🍊'],
  [/\b(grapes?)\b/, '🍇'],
  [/\b(watermelon|melon|papaya)\b/, '🍉'],
  [/\b(fruit|fruits|berries|berry)\b/, '🍓'],
  [/\b(coffee|latte|cappuccino|espresso)\b/, '☕'],
  [/\b(tea|chai)\b/, '🍵'],
  [/\b(juice|smoothie|shake|lassi|buttermilk|chaas)\b/, '🥤'],
  [/\b(milk|curd|yogurt|yoghurt|raita)\b/, '🥛'],
  [/\b(ice cream|kulfi|gelato)\b/, '🍨'],
  [/\b(cake|pastry|brownie|donut|doughnut|muffin)\b/, '🍰'],
  [/\b(chocolate|sweet|sweets|gulab jamun|jalebi|ladoo|laddu|halwa|payasam|kheer|dessert)\b/, '🍫'],
  [/\b(biscuit|biscuits|cookie|cookies|rusk)\b/, '🍪'],
  [/\b(nuts?|almonds?|cashews?|peanuts?|walnuts?|dry fruits?|makhana)\b/, '🥜'],
  [/\b(protein|whey)\b/, '💪'],
];

/** The picture for a meal with no photo: from its name when it says what it is, otherwise from the part of the day it was eaten in. */
export function foodEmoji(name: string, at: number): string {
  const n = name.toLowerCase();
  for (const [re, emoji] of WORDS) if (re.test(n)) return emoji;
  return { Breakfast: '🍳', Lunch: '🍛', Snack: '🍪', Dinner: '🍽️' }[mealOf(at)];
}
