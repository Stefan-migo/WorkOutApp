'use client'

import Link from 'next/link'
import { useRef, useState, type FormEvent } from 'react'
import { useRouter } from 'next/navigation'
import { PageHeading } from '@/components/ui/PageHeading'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { SequenceWorkoutPicker } from '@/components/SequenceWorkoutPicker'
import { SequenceWorkoutOrder } from '@/components/SequenceWorkoutOrder'
import { useSequences } from '@/hooks/useSequences'
import { useWorkoutContext } from '@/context/WorkoutContext'
import { sequenceTiming } from '@/lib/sequence-display'

export default function NewSequencePage() {
  const { saveSequence } = useSequences()
  const { workouts, isLoading } = useWorkoutContext()
  const router = useRouter()
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [repeatCount, setRepeatCount] = useState('1')
  const [selectedIds, setSelectedIds] = useState<string[]>([])
  const [saving, setSaving] = useState(false)
  const [saveFailed, setSaveFailed] = useState(false)
  const [announcement, setAnnouncement] = useState('')
  const draft = useRef<{ id: string; createdAt: number } | null>(null)
  const submitting = useRef(false)
  const selected = selectedIds.flatMap((id) => { const workout = workouts.find((item) => item.id === id); return workout ? [workout] : [] })
  const repeats = Number(repeatCount)
  const validRepeats = Number.isInteger(repeats) && repeats >= 1 && repeats <= 99
  const canSave = title.trim().length > 0 && selected.length > 0 && validRepeats

  function toggleWorkout(id: string) {
    const included = selectedIds.includes(id)
    setSelectedIds((current) => included ? current.filter((item) => item !== id) : [...current, id])
    setAnnouncement(`${workouts.find((item) => item.id === id)?.title ?? 'Workout'} ${included ? 'removed from' : 'added to'} your sequence.`)
  }
  function moveWorkout(from: number, to: number) {
    if (to < 0 || to >= selected.length || from === to) return
    const next = selected.map((workout) => workout.id)
    const [id] = next.splice(from, 1)
    if (!id) return
    next.splice(to, 0, id)
    setSelectedIds(next)
    setAnnouncement(`${selected[from]?.title} moved to position ${to + 1}.`)
  }
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!canSave || submitting.current) return
    submitting.current = true
    setSaving(true)
    setSaveFailed(false)
    draft.current ??= { id: crypto.randomUUID(), createdAt: Date.now() }
    try {
      const saved = await saveSequence({ ...draft.current, title: title.trim(), description: description.trim() || undefined,
        workoutIds: selected.map((workout) => workout.id), repeatCount: repeats, updatedAt: Date.now() })
      if (saved) router.push('/sequences')
      else setSaveFailed(true)
    } catch { setSaveFailed(true) }
    finally { submitting.current = false; setSaving(false) }
  }

  return (
    <div className="mx-auto flex w-full min-w-0 max-w-5xl flex-col gap-6">
      <Link href="/sequences" className="inline-flex min-h-11 w-fit items-center gap-2 text-sm font-semibold text-accent hover:underline"><span aria-hidden="true" className="material-symbols-outlined text-lg">arrow_back</span>Back to sequences</Link>
      <PageHeading title="New sequence" description="Combine saved workouts into one session. They will play in the order you choose." />
      <form onSubmit={save} className="flex min-w-0 flex-col gap-6">
        <fieldset disabled={saving} className="flex min-w-0 flex-col gap-6">
          <section aria-labelledby="sequence-details" className="rounded-card border border-border-soft bg-surface p-4 sm:p-6">
            <h2 id="sequence-details" className="text-lg font-semibold">1. Name your sequence</h2>
            <div className="mt-4 grid min-w-0 gap-4">
              <Input label="Sequence name" required maxLength={100} placeholder="e.g. Morning full body" value={title} onChange={(event) => setTitle(event.target.value)} className="min-w-0 text-base" />
              <label className="flex min-w-0 flex-col gap-1 text-sm font-semibold">Description (optional)
                <textarea value={description} maxLength={1000} rows={2} onChange={(event) => setDescription(event.target.value)} placeholder="A reminder of what this session is for" className="min-w-0 w-full resize-y rounded-lg border border-border-soft bg-surface p-3 text-base font-normal focus-visible:focus-ring" />
              </label>
            </div>
          </section>
          <section aria-labelledby="sequence-workouts" className="min-w-0">
            <h2 id="sequence-workouts" className="text-lg font-semibold">2. Choose and order workouts</h2>
            <p className="mt-1 text-sm text-muted">Select the workouts you want to include, then arrange them on your list.</p>
            <div className="mt-4 grid min-w-0 gap-4 lg:grid-cols-2">
              <SequenceWorkoutPicker workouts={workouts} selectedIds={selectedIds} onToggle={toggleWorkout} loading={isLoading} />
              <SequenceWorkoutOrder workouts={selected} onMove={moveWorkout} onRemove={toggleWorkout} />
            </div>
            {selected.some((workout) => workout.mode === 'reps') && <p className="mt-3 text-sm text-muted">In sequences, rep-based workouts use a timer. Exercises without a set time run for 30 seconds.</p>}
            <p role="status" className="sr-only">{announcement}</p>
          </section>
          <section aria-labelledby="sequence-repeat" className="rounded-card border border-border-soft bg-surface p-4 sm:p-6">
            <h2 id="sequence-repeat" className="text-lg font-semibold">3. Choose how many times to repeat</h2>
            <div className="mt-4 max-w-40">
              <Input label="Repeat sequence" type="number" inputMode="numeric" min={1} max={99} step={1} required value={repeatCount} onChange={(event) => setRepeatCount(event.target.value)} aria-describedby="repeat-help" className="text-base" />
            </div>
            <p id="repeat-help" className="mt-2 text-sm text-muted">{validRepeats ? repeats === 1 ? 'Play the whole list once.' : `Play the whole list ${repeats} times, in the same order each time.` : 'Choose a whole number from 1 to 99.'}</p>
          </section>
        </fieldset>
        <footer className="flex flex-col gap-4 rounded-card border border-border-soft bg-surface-warm p-4 sm:flex-row sm:items-center sm:justify-between sm:p-6">
          <div aria-live="polite"><p className="font-semibold">{selected.length} workout{selected.length !== 1 ? 's' : ''}{validRepeats && repeats > 1 ? ` · ${repeats} repeats` : ''}</p><p className="mt-1 text-sm text-muted">{selected.length ? sequenceTiming(selected, validRepeats ? repeats : 1) : 'Add at least one workout to your sequence.'}</p></div>
          <div className="flex flex-wrap gap-3"><Button variant="outline" disabled={saving} onClick={() => router.push('/sequences')}>Cancel</Button><Button type="submit" disabled={!canSave || saving}>{saving ? 'Saving…' : 'Save sequence'}</Button></div>
        </footer>
        {!canSave && <p className="text-sm text-muted">Enter a name, choose at least one workout and set the repeat count to save.</p>}
        {saveFailed && <p role="alert" className="rounded-control bg-danger/10 p-3 text-sm text-fg-2">Could not save your sequence. Your changes are still here. Please try again.</p>}
      </form>
    </div>
  )
}
