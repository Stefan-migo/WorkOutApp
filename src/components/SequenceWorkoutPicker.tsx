'use client'

import Link from 'next/link'
import { useState } from 'react'
import { SearchInput } from '@/components/ui/SearchInput'
import { sequenceTiming } from '@/lib/sequence-display'
import type { Workout } from '@/types/workout'

export function SequenceWorkoutPicker({ workouts, selectedIds, onToggle, loading }: {
  workouts: Workout[]; selectedIds: string[]; onToggle: (id: string) => void; loading?: boolean
}) {
  const [search, setSearch] = useState('')
  const query = search.trim().toLowerCase()
  const filtered = workouts.filter((workout) => workout.title.toLowerCase().includes(query))
  return (
    <div className="min-w-0 rounded-card border border-border-soft bg-surface p-4 sm:p-5">
      <h3 className="mb-4 text-base font-semibold">Available workouts</h3>
      <SearchInput label="Search workouts" onKeyDown={(event) => { if (event.key === 'Enter') event.preventDefault() }} value={search} onChange={setSearch} className="min-w-0 text-base" />
      {loading && workouts.length === 0 ? <p role="status" className="py-6 text-sm text-muted">Loading workouts…</p>
        : workouts.length === 0 ? <div className="py-6 text-sm"><p>Create a workout first, then add it to your sequence.</p><Link href="/workouts/new" className="mt-3 inline-flex min-h-11 items-center font-semibold text-accent hover:underline">Create a workout</Link></div>
        : filtered.length === 0 ? <p className="py-6 text-sm text-muted">No workouts match your search.</p>
        : <ul className="mt-4 max-h-80 divide-y divide-border-soft overflow-y-auto">
          {filtered.map((workout) => (
            <li key={workout.id}>
              <label className="flex min-h-16 cursor-pointer items-center gap-3 rounded-control px-2 py-3 hover:bg-surface-warm">
                <input type="checkbox" checked={selectedIds.includes(workout.id)} onChange={() => onToggle(workout.id)} className="size-5 shrink-0 accent-accent focus-visible:focus-ring" />
                <span className="min-w-0 flex-1"><span className="block break-words font-semibold">{workout.title}</span><span className="block text-sm text-muted">{sequenceTiming([workout])}</span></span>
              </label>
            </li>
          ))}
        </ul>}
    </div>
  )
}
