import type { Meal, MealItem, MealType } from '@/types/database'

export type MealWithItems = Meal & { meal_items: MealItem[] }

/** Meal the user is most likely logging at this local hour (0-23). */
export function mealTypeForHour(hour: number): MealType {
  if (hour >= 4 && hour < 11) return 'breakfast'
  if (hour >= 11 && hour < 15) return 'lunch'
  if (hour >= 15 && hour < 18) return 'snack'
  return 'dinner'
}

function signature(meal: MealWithItems): string {
  if (meal.meal_items.length === 0) return `${meal.meal_type}:${Math.round(meal.estimated_calories ?? 0)}`
  return meal.meal_items
    .map((i) => `${i.name.trim().toLowerCase()}:${i.portion_g ?? ''}`)
    .sort()
    .join('|')
}

/**
 * Distinct meals worth repeating: those already eaten as `mealType` first, then the rest,
 * newest first within each group. `meals` must be sorted newest first.
 */
export function pickRecentMeals(meals: MealWithItems[], mealType: MealType, limit: number): MealWithItems[] {
  const seen = new Set<string>()
  const ordered = [...meals.filter((m) => m.meal_type === mealType), ...meals.filter((m) => m.meal_type !== mealType)]
  return ordered
    .filter((meal) => {
      if (meal.estimated_calories === null) return false
      const key = signature(meal)
      if (seen.has(key)) return false
      seen.add(key)
      return true
    })
    .slice(0, limit)
}
