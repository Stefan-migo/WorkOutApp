'use client'

import Link from 'next/link'
import { formatDuration } from '@/lib/format'
import { summarizeExercises, summarizeRoutines, formatLocalDay } from '@/lib/training-insights'
import type { Session } from '@/types/workout'

interface Props {
  sessions: Session[]
  timeZone: string
}

function plural(count: number, word: string): string {
  return `${count} ${word}${count === 1 ? '' : 's'}`
}

export default function WhatYouTrained({ sessions, timeZone }: Props) {
  const exercises = summarizeExercises(sessions)
  const { workouts, sequences } = summarizeRoutines(sessions)

  const routines = [
    ...workouts.map((routine) => ({ ...routine, kind: 'Workout' as const, href: `/workouts/${routine.id}` })),
    ...sequences.map((routine) => ({ ...routine, kind: 'Sequence' as const, href: `/sequences/${routine.id}` })),
  ]

  if (exercises.length === 0 && routines.length === 0) {
    return (
      <section className="glass-card rounded-card p-4">
        <h3 className="text-lg font-semibold">What you trained</h3>
        <p className="text-sm text-muted">No activity in this period.</p>
      </section>
    )
  }

  return (
    <div className="grid min-w-0 grid-cols-1 items-start gap-3 md:grid-cols-2">
      <section aria-labelledby="trained-routines" className="glass-card min-w-0 rounded-card p-4">
        <h3 id="trained-routines" className="text-lg font-semibold">What you trained</h3>
        {routines.length === 0 ? (
          <p className="text-sm text-muted">No saved workout or sequence was performed in this period.</p>
        ) : (
          <ul className="mt-2 flex flex-col gap-2">
            {routines.map((routine) => (
              <li key={`${routine.kind}-${routine.id}`} className="text-sm">
                <Link href={routine.href} className="font-semibold text-accent hover:underline">
                  {routine.title}
                </Link>
                <span className="text-muted">
                  {' · '}{routine.kind}{' · '}{plural(routine.count, 'session')}
                  {' · last '}{formatLocalDay(routine.lastStartedAt, timeZone)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="progress-by-exercise" className="glass-card min-w-0 rounded-card p-4">
        <h3 id="progress-by-exercise" className="text-lg font-semibold">Progress by exercise</h3>
        {exercises.length === 0 ? (
          <p className="text-sm text-muted">No exercise was recorded in this period.</p>
        ) : (
          <ul className="mt-2 flex flex-col gap-3">
            {exercises.slice(0, 6).map((exercise) => (
              <li key={exercise.key}>
                <p className="font-semibold">
                  {exercise.display}
                  {exercise.identityUnknown && (
                    <span className="text-xs font-normal text-muted">{' · '}identity unknown</span>
                  )}
                </p>
                <p className="text-sm text-muted">
                  {plural(exercise.sessionCount, 'session')}{' · '}
                  {plural(exercise.registeredReps, 'rep')}{' · '}
                  {formatDuration(exercise.registeredSeconds)} timed{' · last '}
                  {formatLocalDay(exercise.lastStartedAt, timeZone)}
                </p>
                {exercise.bestSet && (
                  <p className="text-sm">
                    {'Best set: '}
                    {exercise.bestSet.weight != null ? `${exercise.bestSet.weight} kg × ` : ''}
                    {plural(exercise.bestSet.reps, 'rep')}
                    {' · '}{formatLocalDay(exercise.bestSet.startedAt, timeZone)}
                    {' · '}
                    <Link href={`/history/${exercise.bestSet.sessionId}`} className="text-accent hover:underline">
                      see that log
                    </Link>
                  </p>
                )}
                <Link href={`/history/${exercise.lastSessionId}`} className="text-sm text-accent hover:underline">
                  Last log
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  )
}
