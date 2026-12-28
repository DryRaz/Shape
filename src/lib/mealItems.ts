import type { MealItemSource } from '@/types/database'

interface Nutrients {
  portion_g: number
  calories: number
  protein_g: number
  carbs_g: number
  fat_g: number
}

export interface DetectedItem extends Nutrients {
  name: string
  source: MealItemSource
  food_id: string | null
  matched_name?: string | null
  category?: string | null
}

/** A detected item being edited on screen. */
export interface EditableItem extends DetectedItem {
  key: string
  /** Values as first detected, so successive portion edits don't accumulate rounding errors. */
  base: Nutrients
}

let nextKey = 0

export function toEditable(item: DetectedItem): EditableItem {
  const { portion_g, calories, protein_g, carbs_g, fat_g } = item
  return { ...item, key: `item-${nextKey++}`, base: { portion_g, calories, protein_g, carbs_g, fat_g } }
}

export function withPortion(item: EditableItem, portionG: number): EditableItem {
  const { base } = item
  // Without a known starting portion there is nothing to scale from.
  if (base.portion_g <= 0) return { ...item, portion_g: portionG }
  const ratio = portionG / base.portion_g
  return {
    ...item,
    portion_g: portionG,
    calories: Math.round(base.calories * ratio),
    protein_g: Math.round(base.protein_g * ratio),
    carbs_g: Math.round(base.carbs_g * ratio),
    fat_g: Math.round(base.fat_g * ratio),
  }
}

const sameName = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase()

/**
 * The corrected analysis returns the full list again. Items it left alone keep the values already
 * on screen, so a correction about one food never shifts the numbers of the others.
 */
export function mergeCorrected(current: EditableItem[], corrected: DetectedItem[]): EditableItem[] {
  const remaining = [...current]
  return corrected.map((item) => {
    const index = remaining.findIndex(
      (c) =>
        sameName(c.name, item.name) &&
        Math.abs(c.portion_g - item.portion_g) < 1 &&
        // Same food and portion but clearly different calories is a correction ("the juice is sugar-free").
        Math.abs(c.calories - item.calories) <= Math.max(5, c.calories * 0.1)
    )
    return index === -1 ? toEditable(item) : remaining.splice(index, 1)[0]
  })
}
