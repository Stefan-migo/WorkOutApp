'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { useSequences } from '@/hooks/useSequences'
import { useWorkoutContext } from '@/context/WorkoutContext'
import { Button, EmptyState, SearchInput } from '@/components/ui'
import { Dialog } from '@/components/ui/Dialog'
import { PageHeading } from '@/components/ui/PageHeading'
import { SequenceCard } from '@/components/SequenceCard'
import CommunityLibrary from '@/components/CommunityLibrary'
import ShareRoutineButton from '@/components/ShareRoutineButton'
import { buildSequenceSnapshot } from '@/hooks/usePublications'
import type { Sequence } from '@/types/workout'

export default function SequenceListPage() {
  const { sequences, deleteSequence, isLoading, error } = useSequences()
  const { workouts, isLoading: workoutsLoading } = useWorkoutContext()
  const router = useRouter()
  const [search, setSearch] = useState('')
  const [view, setView] = useState<'mine' | 'community'>('mine')
  const [deleting, setDeleting] = useState<Sequence | null>(null)
  const [busy, setBusy] = useState(false)
  const [deleteFailed, setDeleteFailed] = useState(false)
  const query = search.trim().toLowerCase()
  const filtered = sequences.filter((sequence) => !query || [sequence.title, sequence.description ?? '', ...sequence.workoutIds.map((id) => workouts.find((workout) => workout.id === id)?.title ?? '')].some((text) => text.toLowerCase().includes(query)))
  const createSequence = () => router.push('/sequences/new')

  async function confirmDelete() {
    if (!deleting || busy) return
    setBusy(true)
    setDeleteFailed(false)
    try { await deleteSequence(deleting.id); setDeleting(null) }
    catch { setDeleteFailed(true) }
    finally { setBusy(false) }
  }

  return (
    <div className="mx-auto flex w-full min-w-0 max-w-6xl flex-col gap-6">
      <PageHeading title="Sequences" description="Combine workouts into a session and play them one after another." action={<Button onClick={createSequence}><span aria-hidden="true" className="material-symbols-outlined text-lg">add</span>New sequence</Button>} />
      <div role="group" aria-label="Sequence library" className="flex flex-wrap gap-1">
        {([{ key: 'mine', text: 'My sequences' }, { key: 'community', text: 'Community' }] as const).map(({ key, text }) => (
          <Button key={key} size="sm" pill variant={view === key ? 'primary' : 'ghost'} aria-pressed={view === key} onClick={() => setView(key)}>
            {text}
          </Button>
        ))}
      </div>
      {view === 'community'&& <CommunityLibrary kind="sequence" search={search} />}
      {view === 'mine' && (error || deleteFailed) && <p role="alert" className="rounded-control bg-danger/10 p-3 text-sm text-fg-2">Could not update your sequences. Please try again.</p>}
      {view === 'mine' && (isLoading && sequences.length === 0 ? <p role="status" className="text-muted">Loading sequences…</p>
        : sequences.length === 0 && !error ? <div className="rounded-card border border-border-soft bg-surface p-6"><EmptyState icon={<span className="material-symbols-outlined text-4xl">playlist_play</span>} title="Your workouts, in your order" body="Create a sequence to combine a warm-up, a workout and a stretch, or any workouts you like." action={<Button onClick={createSequence}>Create your first sequence</Button>} /></div>
        : sequences.length > 0 && <>
          <div className="w-full sm:max-w-sm"><SearchInput label="Search sequences" placeholder="Search by name or workout" value={search} onChange={setSearch} className="text-base" /></div>
          {filtered.length === 0 ? <EmptyState title="No sequences found" body="Try another name or clear your search." action={<Button variant="outline" onClick={() => setSearch('')}>Clear search</Button>} />
            : <ul className="grid min-w-0 gap-4 lg:grid-cols-2">{filtered.map((sequence) => <li key={sequence.id} className="flex min-w-0 flex-col gap-2"><SequenceCard sequence={sequence} workouts={workouts} loading={workoutsLoading} onStart={() => router.push(`/sequences/${sequence.id}/play`)} onDelete={() => setDeleting(sequence)} /><ShareRoutineButton kind="sequence" title={sequence.title} description={sequence.description} snapshot={buildSequenceSnapshot(sequence, workouts)} sourceSequenceId={sequence.id} /></li>)}</ul>}
        </>)}
      <Dialog open={deleting !== null} onOpenChange={(open) => { if (!open && !busy) setDeleting(null) }} title="Delete sequence?" contained>
        <p className="break-words text-sm text-muted">“{deleting?.title}” will be removed from your sequences. Your saved workouts will stay in your library.</p>
        <div className="mt-4 flex flex-wrap justify-end gap-3"><Button variant="outline" disabled={busy} autoFocus onClick={() => setDeleting(null)}>Keep sequence</Button><Button variant="danger" disabled={busy} onClick={confirmDelete}>{busy ? 'Deleting…' : 'Delete sequence'}</Button></div>
      </Dialog>
    </div>
  )
}
