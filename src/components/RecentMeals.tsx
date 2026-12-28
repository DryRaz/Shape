import { useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { formatInTimeZone } from 'date-fns-tz'
import { Plus, RotateCcw } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { todayInTimezone } from '@/lib/date'
import { mealTypeForHour, pickRecentMeals, type MealWithItems } from '@/lib/recentMeals'
import type { MealType } from '@/types/database'

const MEAL_TYPES: MealType[] = ['breakfast', 'lunch', 'dinner', 'snack']
const HISTORY_SIZE = 60
const SHOWN = 5

interface Props {
  userId: string
  timezone: string
  /** Called after a meal was added to today, or that addition was undone. */
  onChange: () => void
}

/** One-tap repeat of a recent meal: copies it, with its food breakdown, to today. */
export default function RecentMeals({ userId, timezone, onChange }: Props) {
  const { t } = useTranslation()
  const [history, setHistory] = useState<MealWithItems[]>([])
  const [mealType, setMealType] = useState<MealType>(() =>
    mealTypeForHour(Number(formatInTimeZone(new Date(), timezone, 'H')))
  )
  const [added, setAdded] = useState<{ id: string; type: MealType } | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const busyRef = useRef(false)

  useEffect(() => {
    let cancelled = false
    supabase
      .from('meals')
      .select('*, meal_items(*)')
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
      .limit(HISTORY_SIZE)
      .then(({ data }) => {
        if (!cancelled) setHistory((data ?? []) as MealWithItems[])
      })
    return () => {
      cancelled = true
    }
  }, [userId])

  const recent = useMemo(() => pickRecentMeals(history, mealType, SHOWN), [history, mealType])

  // A ref, not just state: two quick taps can land before the button is re-rendered as disabled.
  async function runOnce(action: () => Promise<void>) {
    if (busyRef.current) return
    busyRef.current = true
    setBusy(true)
    setError(null)
    try {
      await action()
    } finally {
      busyRef.current = false
      setBusy(false)
    }
  }

  const repeat = (meal: MealWithItems) =>
    runOnce(async () => {
      const { data: newMeal, error: mealError } = await supabase
        .from('meals')
        .insert({
          user_id: userId,
          date: todayInTimezone(timezone),
          meal_type: mealType,
          photo_url: meal.photo_url,
          estimated_calories: meal.estimated_calories,
          estimated_protein_g: meal.estimated_protein_g,
          estimated_carbs_g: meal.estimated_carbs_g,
          estimated_fat_g: meal.estimated_fat_g,
          user_adjusted: meal.user_adjusted,
        })
        .select('id')
        .single()
      if (mealError || !newMeal) {
        setAdded(null)
        setError(t('nutrition.repeat.error'))
        return
      }
      if (meal.meal_items.length > 0) {
        const { error: itemsError } = await supabase.from('meal_items').insert(
          meal.meal_items.map(({ food_id, name, portion_g, kcal, protein_g, carbs_g, fat_g, source }) => ({
            meal_id: newMeal.id,
            food_id,
            name,
            portion_g,
            kcal,
            protein_g,
            carbs_g,
            fat_g,
            source,
          }))
        )
        // Same rule as a new meal: the totals are saved, a missing breakdown doesn't block it.
        if (itemsError) console.error('Failed to copy meal item breakdown', itemsError)
      }
      setAdded({ id: newMeal.id, type: mealType })
      onChange()
    })

  const undo = () =>
    runOnce(async () => {
      if (!added) return
      const { error: undoError } = await supabase.from('meals').delete().eq('id', added.id)
      if (undoError) {
        setError(t('nutrition.repeat.undoError'))
        return
      }
      setAdded(null)
      onChange()
    })

  if (recent.length === 0) return null

  return (
    <section className="space-y-2">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-sm font-medium text-slate-300">{t('nutrition.repeat.title')}</h2>
        <select
          aria-label={t('mealCapture.mealTypeLabel')}
          className="rounded-lg border border-slate-800 bg-slate-900 px-2 py-1.5 text-xs text-slate-200"
          value={mealType}
          onChange={(e) => setMealType(e.target.value as MealType)}
        >
          {MEAL_TYPES.map((type) => (
            <option key={type} value={type}>
              {t(`nutrition.mealType.${type}`)}
            </option>
          ))}
        </select>
      </div>

      {error && <p role="alert" className="text-sm text-red-400">{error}</p>}
      {added && (
        <div role="status" className="flex items-center justify-between rounded-xl bg-brand-500/10 px-3 py-2 text-sm text-brand-400">
          <span>{t('nutrition.repeat.added', { type: t(`nutrition.mealType.${added.type}`) })}</span>
          <button type="button" onClick={undo} disabled={busy} className="flex items-center gap-1 p-1 font-medium underline">
            <RotateCcw size={14} />
            {t('nutrition.repeat.undo')}
          </button>
        </div>
      )}

      <ul className="space-y-2">
        {recent.map((meal) => {
          const name =
            meal.meal_items.map((i) => i.name).join(', ') || t(`nutrition.mealType.${meal.meal_type}`)
          return (
            <li key={meal.id}>
              <button
                type="button"
                onClick={() => repeat(meal)}
                disabled={busy}
                aria-label={t('nutrition.repeat.action', { name })}
                className="card flex w-full items-center gap-3 py-2.5 text-left disabled:opacity-60"
              >
                {meal.photo_url && (
                  <img src={meal.photo_url} alt="" loading="lazy" className="h-10 w-10 shrink-0 rounded-lg object-cover" />
                )}
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm text-slate-200">{name}</span>
                  <span className="block text-xs text-slate-500">{Math.round(meal.estimated_calories ?? 0)} kcal</span>
                </span>
                <Plus size={18} className="shrink-0 text-brand-400" />
              </button>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
