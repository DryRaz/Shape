import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Database, Sparkles, Tag, Trash2 } from 'lucide-react'
import type { EditableItem } from '@/lib/mealItems'

interface Props {
  item: EditableItem
  disabled: boolean
  onPortionChange: (portionG: number) => void
  onRemove: () => void
}

function SourceIcon({ source }: { source: EditableItem['source'] }) {
  if (source === 'catalog') return <Database size={14} className="shrink-0 text-brand-400" />
  if (source === 'label') return <Tag size={14} className="shrink-0 text-indigo-400" />
  return <Sparkles size={14} className={`shrink-0 ${source === 'new' ? 'text-amber-400' : 'text-slate-500'}`} />
}

export default function MealItemRow({ item, disabled, onPortionChange, onRemove }: Props) {
  const { t } = useTranslation()
  // What is being typed, which may be empty or invalid for a moment; null shows the item's own portion.
  const [draft, setDraft] = useState<string | null>(null)

  function handleChange(value: string) {
    setDraft(value)
    const portionG = Number(value)
    if (Number.isFinite(portionG) && portionG > 0) onPortionChange(portionG)
  }

  return (
    <li className="flex items-center gap-2 py-2 text-sm">
      <SourceIcon source={item.source} />
      <span className="min-w-0 flex-1 break-words text-slate-300">{item.name}</span>
      <span className="flex shrink-0 items-center gap-1 text-slate-500">
        <input
          type="number"
          inputMode="decimal"
          min={0}
          step="any"
          aria-label={t('mealCapture.portionOf', { name: item.name })}
          className="w-16 rounded-lg border border-slate-700 bg-slate-900 px-2 py-1.5 text-right text-sm text-slate-100"
          value={draft ?? String(item.portion_g)}
          disabled={disabled}
          onFocus={(e) => e.target.select()}
          onChange={(e) => handleChange(e.target.value)}
          onBlur={() => setDraft(null)}
          onKeyDown={(e) => {
            if (e.key !== 'Enter') return
            // Validate the portion, don't submit the whole meal.
            e.preventDefault()
            e.currentTarget.blur()
          }}
        />
        g
      </span>
      <span className="w-16 shrink-0 text-right text-slate-400">{Math.round(item.calories)} kcal</span>
      <button
        type="button"
        onClick={onRemove}
        disabled={disabled}
        className="shrink-0 p-1.5 text-slate-500 hover:text-red-400"
        aria-label={t('mealCapture.removeItem', { name: item.name })}
      >
        <Trash2 size={16} />
      </button>
    </li>
  )
}
