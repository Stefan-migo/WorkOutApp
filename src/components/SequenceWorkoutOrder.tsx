'use client'

import { useState } from 'react'
import { IconButton } from '@/components/ui/IconButton'
import { sequenceTiming } from '@/lib/sequence-display'
import type { Workout } from '@/types/workout'

export function SequenceWorkoutOrder({ workouts, onMove, onRemove }: {
  workouts: Workout[]; onMove: (from: number, to: number) => void; onRemove: (id: string) => void
}) {
  const [dragIndex, setDragIndex] = useState<number | null>(null)
  return (
    <div className="min-w-0 rounded-card border border-border-soft bg-surface p-4 sm:p-5">
      <h3 className="text-base font-semibold">Your workout order</h3>
      <p className="mt-1 text-sm text-muted">Workouts play from top to bottom. Use the arrows to change the order.</p>
      {workouts.length === 0 ? <p className="mt-4 rounded-control border border-dashed border-border p-6 text-center text-sm text-muted">Choose a workout from the list to get started.</p> : (
        <ol className="mt-4 divide-y divide-border-soft">
          {workouts.map((workout, index) => (
            <li key={workout.id} draggable onDragStart={() => setDragIndex(index)} onDragEnd={() => setDragIndex(null)}
              onDragOver={(event) => { event.preventDefault(); event.dataTransfer.dropEffect = 'move' }}
              onDrop={(event) => { event.preventDefault(); if (dragIndex !== null) onMove(dragIndex, index); setDragIndex(null) }}
              className={`flex flex-wrap items-center gap-3 py-4 ${dragIndex === index ? 'opacity-50' : ''}`}>
              <span aria-hidden="true" className="grid size-32 shrink-0 place-items-center rounded-full bg-surface-warm text-sm font-bold text-accent">{index + 1}</span>
              <div className="min-w-0 flex-1"><p className="break-words font-semibold">{workout.title}</p><p className="text-sm text-muted">{sequenceTiming([workout])}</p></div>
              <div className="ml-auto flex basis-full justify-end gap-1 sm:basis-auto sm:shrink-0">
                <IconButton variant="outline" aria-label={`Move ${workout.title} up`} disabled={index === 0} onClick={() => onMove(index, index - 1)}><span aria-hidden="true" className="material-symbols-outlined">arrow_upward</span></IconButton>
                <IconButton variant="outline" aria-label={`Move ${workout.title} down`} disabled={index === workouts.length - 1} onClick={() => onMove(index, index + 1)}><span aria-hidden="true" className="material-symbols-outlined">arrow_downward</span></IconButton>
                <IconButton variant="ghost" aria-label={`Remove ${workout.title}`} onClick={() => onRemove(workout.id)}><span aria-hidden="true" className="material-symbols-outlined">close</span></IconButton>
              </div>
            </li>
          ))}
        </ol>
      )}
    </div>
  )
}
