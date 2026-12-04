'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useRef, useState, type FormEvent } from 'react'
import { Button } from '@/components/ui'
import { PageHeading } from '@/components/ui/PageHeading'
import { useSessions } from '@/hooks/useSessions'
import { useExercises } from '@/hooks/useExercises'
import { FreeTrainingExerciseFields, type ExerciseEntry } from '@/components/FreeTrainingExerciseFields'
import styles from './FreeTrainingForm.module.css'
import type { Session, CompletedInterval } from '@/types/workout'

const field = 'block h-11 min-w-0 w-full max-w-full box-border rounded-control border border-border bg-surface px-3 text-base text-fg-2 focus-visible:focus-ring'

export default function FreeTrainingForm({ session }: { session?: Session }) {
  const router = useRouter()
  const { addSession, updateSession, error } = useSessions()
  const library = useExercises()
  const [entries, setEntries] = useState<ExerciseEntry[]>(() => session
    ? session.intervals.map((interval, key) => ({
      key, name: interval.title, amount: String(interval.actualReps ?? interval.actualDuration),
      unit: interval.actualReps != null ? 'reps' : 'seconds', exerciseId: interval.exerciseId, original: interval,
    }))
    : [{ key: 0, name: '', amount: '', unit: 'reps' }])
  const [title, setTitle] = useState(session?.title ?? '')
  const [date, setDate] = useState('')
  const [saving, setSaving] = useState(false)
  const [validationError, setValidationError] = useState('')
  const [conflict, setConflict] = useState(false)
  const nextKey = useRef(session?.intervals.length ?? 1)
  const submitting = useRef(false)
  const sessionId = useRef<string | null>(null)

  function updateEntry(key: number, updates: Partial<Omit<ExerciseEntry, 'key'>>) {
    setEntries((items) => items.map((item) => item.key === key ? { ...item, ...updates } : item))
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (submitting.current) return
    setValidationError('')

    const startedAt = date ? new Date(date).getTime() : session?.startedAt ?? Date.now()
    if (!Number.isFinite(startedAt) || startedAt > Date.now()) {
      setValidationError('Choose a valid date and time in the past.')
      return
    }

    const intervals: CompletedInterval[] = []
    for (const entry of entries) {
      const name = entry.name.trim()
      const amount = Number(entry.amount)
      if (!name || !Number.isSafeInteger(amount) || amount < 1 || amount > 99999) {
        setValidationError('Enter an exercise and a whole number greater than zero for each entry.')
        return
      }
      intervals.push({
        ...entry.original,
        intervalId: entry.original?.intervalId ?? crypto.randomUUID(),
        title: name,
        exerciseId: entry.exerciseId,
        type: 'work',
        plannedDuration: 0,
        actualDuration: entry.unit === 'seconds' ? amount : 0,
        actualReps: entry.unit === 'reps' ? amount : undefined,
        completed: true,
      })
    }

    submitting.current = true
    setSaving(true)
    setConflict(false)
    const id = session?.id ?? (sessionId.current ??= crypto.randomUUID())
    const failureMessage = 'Could not save your training. Try again.'
    try {
      const training: Session = {
        id,
        type: 'free',
        title: title.trim() || 'Free training',
        startedAt,
        completedAt: session?.completedAt ?? startedAt,
        intervals,
      }
      if (session) {
        // A conflicting edit must never overwrite: keep the draft and let the user reload.
        const result = await updateSession(
          id,
          { title: training.title, intervals },
          session.version,
        )
        if (result.ok) {
          router.replace(`/history/${id}`)
          return
        }
        if ('conflict' in result && result.conflict) setConflict(true)
        else setValidationError(failureMessage)
      } else {
        const saved = await addSession(training)
        if (saved) {
          router.replace(`/history/${id}`)
          return
        }
        setValidationError(failureMessage)
      }
    } catch {
      setValidationError(failureMessage)
    }
    submitting.current = false
    setSaving(false)
  }

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-16">
      <Link href="/history" className="w-fit text-sm font-semibold text-accent hover:underline">Back to training log</Link>
      <PageHeading title={session ? "Edit free training" : "Log free training"} description={session ? "Update the total reps or seconds, or add exercises to this session." : "Record exercises you did outside a saved workout or sequence."} />
      <form onSubmit={save} className="flex min-w-0 flex-col gap-16">
        <fieldset disabled={saving} className="flex min-w-0 flex-col gap-16">
          <label className="flex flex-col gap-2 text-sm font-semibold">
            Session name (optional)
            <input className={field} value={title} maxLength={100} placeholder="Free training" onChange={(event) => setTitle(event.target.value)} />
          </label>
          {!session && (
          <label className="flex min-w-0 flex-col gap-2 text-sm font-semibold">
            Date and time (defaults to now)
            <input className={`${field} ${styles.dateTime}`} type="datetime-local" value={date} onChange={(event) => setDate(event.target.value)} />
          </label>
          )}
          <div className="flex flex-col gap-8">
            <h2 className="text-lg font-semibold">Exercises</h2>
            {entries.map((entry, index) => (
              <FreeTrainingExerciseFields key={entry.key} entry={entry} index={index} library={library}
                onChange={(updates) => updateEntry(entry.key, updates)}
                onRemove={entries.length > 1 ? () => setEntries((items) => items.filter((item) => item.key !== entry.key)) : undefined} />
            ))}
            <Button variant="outline" className="self-start" onClick={() => {
              const key = nextKey.current++
              setEntries((items) => [...items, { key, name: '', amount: '', unit: 'reps' }])
            }}>Add exercise</Button>
          </div>
        </fieldset>
        {(validationError || error) && <p role="alert" className="text-sm text-danger">{validationError || 'Could not save your training. Try again.'}</p>}
        {conflict && (
          <div role="alert" className="flex flex-col gap-2 rounded-control border border-warn/50 bg-warn/10 p-3 text-sm">
            <p>This training changed somewhere else after you opened it. Your edits are still here.</p>
            <button
              type="button"
              className="w-fit font-semibold text-accent underline"
              onClick={() => router.replace(`/history/${session?.id}`)}
            >
              Reload the latest version
            </button>
          </div>
        )}
        {session && <Link href={`/history/${session.id}`} className="text-sm font-semibold text-accent hover:underline">Cancel</Link>}
        <Button type="submit" size="lg" disabled={saving}>{saving ? 'Saving…' : session ? 'Save changes' : 'Save training'}</Button>
      </form>
    </div>
  )
}
