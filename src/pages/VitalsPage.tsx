import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Droplets, Footprints, HeartPulse } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { useAuth } from '@/lib/AuthContext'
import { displayDate, todayInTimezone, trailingDays } from '@/lib/date'
import TrendBarChart from '@/components/TrendBarChart'
import type { Vitals } from '@/types/database'

type Field = 'steps' | 'resting_hr' | 'avg_hr' | 'max_hr' | 'spo2_pct'

// Bounds mirror the check constraints in 0011_vitals.sql.
const FIELDS: { key: Field; min: number; max: number; step: string }[] = [
  { key: 'steps', min: 0, max: 200000, step: '1' },
  { key: 'resting_hr', min: 20, max: 250, step: '1' },
  { key: 'avg_hr', min: 20, max: 250, step: '1' },
  { key: 'max_hr', min: 20, max: 250, step: '1' },
  { key: 'spo2_pct', min: 50, max: 100, step: '0.1' },
]

const EMPTY_FORM: Record<Field, string> = { steps: '', resting_hr: '', avg_hr: '', max_hr: '', spo2_pct: '' }

export default function VitalsPage() {
  const { t } = useTranslation()
  const { user, profile } = useAuth()
  const timezone = profile?.timezone ?? 'Africa/Nairobi'
  const today = useMemo(() => todayInTimezone(timezone), [timezone])

  const [date, setDate] = useState(today)
  const [logs, setLogs] = useState<Vitals[]>([])
  const [loading, setLoading] = useState(true)
  const [form, setForm] = useState(EMPTY_FORM)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function loadLogs() {
    if (!user) return
    const { data, error: loadError } = await supabase
      .from('vitals')
      .select('*')
      .eq('user_id', user.id)
      .order('date', { ascending: false })
      .limit(30)
    setError(loadError ? t('vitals.loadError') : null)
    setLogs(data ?? [])
    setLoading(false)
  }

  useEffect(() => {
    loadLogs()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user])

  // Show what is already stored for the chosen day, so saving never wipes a value unseen.
  useEffect(() => {
    const log = logs.find((l) => l.date === date)
    const next = { ...EMPTY_FORM }
    if (log) for (const { key } of FIELDS) next[key] = log[key]?.toString() ?? ''
    setForm(next)
  }, [logs, date])

  async function handleDateChange(next: string) {
    if (!next) return
    setDate(next)
    if (!user || logs.some((l) => l.date === next)) return
    // Older than the loaded history: fetch that day too.
    const { data } = await supabase.from('vitals').select('*').eq('user_id', user.id).eq('date', next).maybeSingle()
    if (data) setLogs((prev) => [...prev, data].sort((a, b) => b.date.localeCompare(a.date)))
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    if (!user) return
    if (FIELDS.every(({ key }) => form[key] === '')) {
      setError(t('vitals.emptyError'))
      return
    }
    setSaving(true)
    const values = Object.fromEntries(
      FIELDS.map(({ key }) => [key, form[key] === '' ? null : Number(form[key])])
    ) as Record<Field, number | null>
    const { error: saveError } = await supabase
      .from('vitals')
      .upsert({ user_id: user.id, date, ...values, source: 'manual' }, { onConflict: 'user_id,date' })
    setSaving(false)
    if (saveError) {
      setError(t('vitals.saveError'))
      return
    }
    loadLogs()
  }

  const byDate = new Map(logs.map((l) => [l.date, l]))
  const week = trailingDays(7, timezone)
  const trend = (key: Field) => week.map((d) => ({ date: d, value: byDate.get(d)?.[key] ?? null }))

  return (
    <div className="space-y-6">
      <header className="flex items-center gap-3">
        <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-rose-500/15 text-rose-400">
          <HeartPulse size={22} />
        </div>
        <div>
          <h1 className="text-xl font-semibold text-slate-50">{t('vitals.title')}</h1>
          <p className="text-xs text-slate-400">{t('vitals.subtitle')}</p>
        </div>
      </header>

      <form onSubmit={handleSubmit} className="card space-y-4">
        <div>
          <label className="label" htmlFor="vitals-date">{t('vitals.date')}</label>
          <input
            id="vitals-date"
            type="date"
            className="input"
            max={today}
            value={date}
            onChange={(e) => handleDateChange(e.target.value)}
            required
          />
        </div>
        <div className="grid grid-cols-2 gap-3">
          {FIELDS.map(({ key, min, max, step }) => (
            <div key={key} className={key === 'steps' ? 'col-span-2' : undefined}>
              <label className="label" htmlFor={`vitals-${key}`}>{t(`vitals.fields.${key}`)}</label>
              <input
                id={`vitals-${key}`}
                type="number"
                inputMode={step === '1' ? 'numeric' : 'decimal'}
                className="input"
                min={min}
                max={max}
                step={step}
                value={form[key]}
                onChange={(e) => setForm((prev) => ({ ...prev, [key]: e.target.value }))}
              />
            </div>
          ))}
        </div>
        {error && <p role="alert" className="text-sm text-red-400">{error}</p>}
        <button type="submit" className="btn-primary w-full" disabled={saving || loading}>
          {saving ? t('vitals.saving') : t('vitals.save')}
        </button>
        <p className="text-xs text-slate-500">{t('vitals.disclaimer')}</p>
      </form>

      {loading ? (
        <p className="text-sm text-slate-500">{t('common.loading')}</p>
      ) : (
        <>
          <section className="space-y-3">
            <h2 className="text-sm font-medium text-slate-300">{t('vitals.last7')}</h2>
            <TrendBarChart
              title={t('vitals.fields.steps')}
              icon={Footprints}
              iconWrapClassName="bg-brand-500/15 text-brand-400"
              barClassName="bg-brand-400"
              unit={t('vitals.stepsUnit')}
              data={trend('steps')}
            />
            <TrendBarChart
              title={t('vitals.fields.resting_hr')}
              icon={HeartPulse}
              iconWrapClassName="bg-rose-500/15 text-rose-400"
              barClassName="bg-rose-400"
              unit="bpm"
              data={trend('resting_hr')}
            />
            <TrendBarChart
              title={t('vitals.fields.spo2_pct')}
              icon={Droplets}
              iconWrapClassName="bg-sky-500/15 text-sky-400"
              barClassName="bg-sky-400"
              unit="%"
              decimals={1}
              data={trend('spo2_pct')}
            />
          </section>

          <section>
            <h2 className="mb-2 text-sm font-medium text-slate-300">{t('vitals.recentHistory')}</h2>
            <ul className="space-y-2">
              {logs.map((log) => (
                <li key={log.id} className="card flex items-center justify-between gap-3 py-3">
                  <div>
                    <p className="text-sm text-slate-200">{displayDate(log.date)}</p>
                    <p className="text-xs text-slate-500">{t(`vitals.source.${log.source}`)}</p>
                  </div>
                  <div className="text-right text-xs text-slate-300">
                    <p className="text-sm font-medium text-slate-100">
                      {log.steps ?? '—'} {t('vitals.stepsUnit')}
                    </p>
                    <p>
                      {log.resting_hr ?? log.avg_hr ?? '—'} bpm · SpO₂ {log.spo2_pct ?? '—'} %
                    </p>
                  </div>
                </li>
              ))}
              {logs.length === 0 && <p className="text-sm text-slate-500">{t('vitals.noLogsYet')}</p>}
            </ul>
          </section>
        </>
      )}
    </div>
  )
}
