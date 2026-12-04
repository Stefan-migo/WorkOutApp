'use client'

import { useState } from 'react'
import { Button } from '@/components/ui'
import { usePublications, type PublicationKind } from '@/hooks/usePublications'
import type { PublicationSnapshot } from '@/types/workout'

interface Props {
  kind: PublicationKind
  title: string
  description?: string
  snapshot: PublicationSnapshot
  sourceWorkoutId?: string
  sourceSequenceId?: string
  authorName?: string
  /** Compact variant for list cards. */
  size?: 'sm' | 'md'
}

type State = 'idle' | 'working' | 'shared' | 'error'

export default function ShareRoutineButton({
  kind, title, description, snapshot, sourceWorkoutId, sourceSequenceId, authorName, size = 'sm',
}: Props) {
  const { publish, unpublish } = usePublications()
  const [state, setState] = useState<State>('idle')
  const [publicationId, setPublicationId] = useState<string | null>(null)

  async function share() {
    if (state === 'working') return
    setState('working')
    const id = await publish({ kind, title, description, snapshot, sourceWorkoutId, sourceSequenceId, authorName })
    if (id) {
      setPublicationId(id)
      setState('shared')
    } else {
      setState('error')
    }
  }

  async function stopSharing() {
    if (!publicationId || state === 'working') return
    setState('working')
    const done = await unpublish(publicationId)
    if (done) {
      setPublicationId(null)
      setState('idle')
    } else {
      setState('error')
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      {state === 'shared' ? (
        <Button size={size} variant="outline" onClick={() => void stopSharing()}>
          Stop sharing
        </Button>
      ) : (
        <Button size={size} variant="ghost" onClick={() => void share()} disabled={state === 'working'}>
          {state === 'working' ? 'Sharing…' : 'Share'}
        </Button>
      )}
      {state === 'shared' && <p role="status" className="text-xs text-muted">Shared with the community</p>}
      {state === 'error' && <p role="alert" className="text-xs text-danger">Could not update sharing.</p>}
    </div>
  )
}
