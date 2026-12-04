'use client'

import Link from 'next/link'
import { useState } from 'react'
import { Button } from '@/components/ui/Button'
import { ExercisePicker } from '@/components/ExercisePicker'
import { ExerciseVisual } from '@/components/ExerciseVisual'
import type { UseExercisesReturn } from '@/hooks/useExercises'
import type { CompletedInterval } from '@/types/workout'

export interface ExerciseEntry {
  key: number
  name: string
  amount: string
  unit: 'reps' | 'seconds'
  exerciseId?: string
  original?: CompletedInterval
}

interface Props {
  entry: ExerciseEntry
  index: number
  library: UseExercisesReturn
  onChange: (updates: Partial<ExerciseEntry>) => void
  onRemove?: () => void
}

const field = 'block h-11 min-w-0 w-full max-w-full box-border rounded-control border border-border bg-surface px-3 text-base text-fg-2 focus-visible:focus-ring'

export function FreeTrainingExerciseFields({ entry, index, library, onChange, onRemove }: Props) {
  const [pickerOpen, setPickerOpen] = useState(false)
  const [increment, setIncrement] = useState('')
  const [incrementError, setIncrementError] = useState('')
  const [announcement, setAnnouncement] = useState('')
  const exercise = library.exercises.find((item) => item.id === entry.exerciseId)

  const unitNoun = entry.unit === 'reps' ? 'reps' : 'seconds'
  const current = Number(entry.amount)
  const incrementValue = Number(increment)
  const incrementValid = /^\d+$/.test(increment.trim()) && Number.isSafeInteger(incrementValue) && incrementValue > 0
  const currentValid = Number.isSafeInteger(current) && current >= 1
  const previewTotal = incrementValid && currentValid ? current + incrementValue : undefined
  const overflows = previewTotal !== undefined && previewTotal > 99999

  function applyIncrement() {
    if (!currentValid) {
      setIncrementError('Set a valid total before adding more.')
      return
    }
    if (!incrementValid) {
      setIncrementError('Enter a whole number greater than zero to add.')
      return
    }
    if (overflows) {
      setIncrementError('That total is too large.')
      return
    }
    // Base the sum on the amount in effect right now, so rapid increments are never lost.
    const total = current + incrementValue
    onChange({ amount: String(total) })
    setIncrement('')
    setIncrementError('')
    setAnnouncement(`Total updated to ${total} ${unitNoun}.`)
  }

  return (
    <fieldset className="glass-card flex min-w-0 flex-col gap-8 rounded-card p-16">
      <legend className="sr-only">Exercise {index + 1}</legend>
      <label className="flex flex-col gap-2 text-sm font-semibold">
        Exercise name
        <input className={field} required maxLength={100} value={entry.name} placeholder="e.g. Push-ups" onChange={(event) => onChange({ name: event.target.value, exerciseId: undefined })} />
      </label>
      <div className="flex flex-wrap gap-2">
        <Button variant="outline" className="self-start" disabled={library.isLoading && library.exercises.length === 0} onClick={() => setPickerOpen(true)}>
          {library.isLoading && library.exercises.length === 0 ? 'Loading exercises…' : exercise ? 'Change exercise' : 'Choose from library'}
        </Button>
        {entry.exerciseId && <Button variant="ghost" onClick={() => onChange({ exerciseId: undefined })}>Use name only</Button>}
      </div>
      {library.error && <p role="status" className="text-sm text-muted">Could not refresh the library. You can still enter an exercise name.</p>}
      {exercise && (
        <Link href={`/exercises/${exercise.id}`} className="flex min-w-0 items-center gap-3 rounded-control border border-border-soft p-3 focus-visible:focus-ring">
          <ExerciseVisual exercise={exercise} getImages={library.getExerciseImages} />
          <span className="min-w-0"><span className="block break-words font-semibold">{exercise.name}</span><span className="text-sm text-accent">View exercise</span></span>
        </Link>
      )}
      <div className="grid min-w-0 grid-cols-2 gap-8">
        <label className="flex min-w-0 flex-col gap-2 text-sm font-semibold">Amount
          <input className={field} type="number" inputMode="numeric" min={1} max={99999} required value={entry.amount} onChange={(event) => onChange({ amount: event.target.value })} />
        </label>
        <label className="flex min-w-0 flex-col gap-2 text-sm font-semibold">Unit
          <select className={field} value={entry.unit} onChange={(event) => {
            // Changing unit clears the pending increment instead of reinterpreting it.
            setIncrement('')
            setIncrementError('')
            onChange({ unit: event.target.value === 'seconds' ? 'seconds' : 'reps' })
          }}>
            <option value="reps">Reps</option><option value="seconds">Seconds</option>
          </select>
        </label>
      </div>
      <div className="flex min-w-0 flex-col gap-2 rounded-control border border-border-soft p-3">
        <p className="text-sm font-semibold">Add more {unitNoun}</p>
        <div className="flex flex-wrap items-end gap-2">
          <label className="flex min-w-0 flex-1 flex-col gap-1 text-sm">
            Amount to add ({unitNoun})
            <input
              className={field}
              type="number"
              inputMode="numeric"
              min={1}
              max={99999}
              value={increment}
              onChange={(event) => { setIncrement(event.target.value); setIncrementError('') }}
              onKeyDown={(event) => {
                if (event.key !== 'Enter') return
                // Enter adds to the total instead of submitting the whole form.
                event.preventDefault()
                applyIncrement()
              }}
            />
          </label>
          <Button type="button" variant="outline" onClick={applyIncrement}>Add more</Button>
        </div>
        {previewTotal !== undefined && !overflows && (
          <p className="text-sm text-muted">
            {entry.amount} + {increment} = {previewTotal} {unitNoun}
          </p>
        )}
        {incrementError && <p role="alert" className="text-sm text-danger">{incrementError}</p>}
        {announcement && <p role="status" className="text-sm text-muted">{announcement}</p>}
      </div>
      {onRemove && <Button variant="ghost" className="self-start" aria-label={`Remove exercise ${index + 1}`} onClick={onRemove}>Remove</Button>}
      {pickerOpen && (
        <div onKeyDown={(event) => { if (event.key === 'Enter' && event.target instanceof HTMLInputElement) event.preventDefault() }}>
          <ExercisePicker open onClose={() => setPickerOpen(false)} selectedId={entry.exerciseId} exercises={library.exercises}
            onSelect={(selected) => onChange({ name: selected.name, exerciseId: selected.id })} />
        </div>
      )}
    </fieldset>
  )
}
