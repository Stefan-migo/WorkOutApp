import { Button } from '@/components/ui/Button'
import { resolveWorkouts } from '@/lib/sequence-engine'
import { sequenceTiming } from '@/lib/sequence-display'
import type { Sequence, Workout } from '@/types/workout'

export function SequenceCard({ sequence, workouts, loading, onStart, onDelete }: {
  sequence: Sequence; workouts: Workout[]; loading?: boolean; onStart: () => void; onDelete: () => void
}) {
  const resolved = resolveWorkouts(sequence, workouts)
  const missing = sequence.workoutIds.length - resolved.length
  return (
    <article className="flex h-full min-w-0 flex-col rounded-card border border-border-soft bg-surface p-4 sm:p-5">
      <div className="flex items-start gap-3">
        <span aria-hidden="true" className="grid size-11 shrink-0 place-items-center rounded-control bg-surface-warm text-accent"><span className="material-symbols-outlined">playlist_play</span></span>
        <div className="min-w-0"><h2 className="break-words text-xl font-semibold tracking-tight text-fg-2">{sequence.title}</h2>{sequence.description && <p className="mt-1 break-words text-sm text-muted">{sequence.description}</p>}</div>
      </div>
      <p className="mt-4 text-sm text-muted">{sequence.workoutIds.length} workout{sequence.workoutIds.length !== 1 ? 's' : ''} · {sequence.repeatCount === 1 ? 'Play once' : `Repeat ${sequence.repeatCount} times`}</p>
      <p className="mt-1 text-sm text-muted">{loading ? 'Loading workout details…' : sequenceTiming(resolved, sequence.repeatCount)}</p>
      <ol aria-label={`Workout order for ${sequence.title}`} className="my-4 space-y-2 border-y border-border-soft py-4">
        {sequence.workoutIds.slice(0, 3).map((id, index) => <li key={`${id}-${index}`} className="flex min-w-0 items-center gap-3 text-sm"><span className="grid size-6 shrink-0 place-items-center rounded-full bg-surface-warm text-xs font-semibold text-accent">{index + 1}</span><span className="min-w-0 break-words">{workouts.find((workout) => workout.id === id)?.title ?? (loading ? 'Loading…' : 'Workout unavailable')}</span></li>)}
        {sequence.workoutIds.length > 3 && <li className="pl-9 text-sm text-muted">+{sequence.workoutIds.length - 3} more workouts</li>}
      </ol>
      {!loading && missing > 0 && <p className="mb-4 text-sm text-muted">{missing} workout{missing !== 1 ? 's are' : ' is'} no longer available. Use “Skip to next” during playback to move past missing workouts.</p>}
      {!loading && resolved.length === 0 && <p className="mb-4 text-sm text-muted">Create a new sequence with available workouts to start training.</p>}
      <div className="mt-auto flex flex-wrap items-center justify-between gap-3">
        <Button disabled={loading || resolved.length === 0} onClick={onStart}><span aria-hidden="true" className="material-symbols-outlined text-lg">play_arrow</span>Start sequence</Button>
        <Button variant="ghost" aria-label={`Delete ${sequence.title}`} onClick={onDelete}>Delete</Button>
      </div>
    </article>
  )
}
