'use client'

import Link from 'next/link'
import { useExercises } from '@/hooks/useExercises'
import { ExerciseVisual } from '@/components/ExerciseVisual'
import { formatDuration } from '@/lib/format'
import type { Session } from '@/types/workout'

export function FreeTrainingSessionDetail({ session }: { session: Session }) {
  const { exercises, getExerciseImages, isLoading, error } = useExercises()
  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-16">
      <Link href="/history" className="w-fit text-sm font-semibold text-accent hover:underline">Back to training log</Link>
      <header>
        <p className="mb-2 text-sm text-muted">{new Date(session.startedAt).toLocaleDateString(undefined, { month: 'long', day: 'numeric', year: 'numeric', hour: '2-digit', minute: '2-digit' })}</p>
        <h1 className="break-words text-headline-lg font-bold">{session.title || 'Free training'}</h1>
        <Link href={`/history/${session.id}/edit`} className="mt-4 inline-flex min-h-11 items-center rounded-control bg-accent px-4 text-sm font-semibold text-accent-on focus-visible:focus-ring">Edit training</Link>
      </header>
      <section aria-labelledby="logged-exercises" className="flex flex-col gap-8">
        <h2 id="logged-exercises" className="text-lg font-semibold">Exercises</h2>
        {error && <p role="status" className="text-sm text-muted">Could not refresh exercise details. Your recorded training is shown below.</p>}
        <ul className="divide-y divide-border-soft rounded-card border border-border-soft bg-surface">
          {session.intervals.map((interval, index) => {
            const exercise = exercises.find((item) => item.id === interval.exerciseId)
            return (
              <li key={`${interval.intervalId}-${index}`} className="flex flex-wrap items-center gap-4 p-16">
                {exercise && <Link href={`/exercises/${exercise.id}`} aria-label={`View ${exercise.name}`} className="rounded-control focus-visible:focus-ring"><ExerciseVisual exercise={exercise} getImages={getExerciseImages} className="size-28 sm:size-[128px]" /></Link>}
                <div className="min-w-0 flex-1">
                  <p className="break-words font-semibold">{interval.title}</p>
                  <p className="mt-1 font-mono text-sm text-accent">{interval.actualReps != null ? `${interval.actualReps} reps` : formatDuration(interval.actualDuration)}</p>
                  {exercise && <Link href={`/exercises/${exercise.id}`} className="mt-2 inline-flex min-h-11 items-center text-sm font-semibold text-accent hover:underline">View exercise</Link>}
                  {interval.exerciseId && !exercise && !isLoading && !error && <p className="mt-1 text-sm text-muted">Exercise details are no longer available.</p>}
                </div>
              </li>
            )
          })}
        </ul>
      </section>
    </div>
  )
}
