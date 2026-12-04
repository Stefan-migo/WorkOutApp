'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import { useAuth } from '@/context/AuthContext'
import type {
  Publication,
  PublicationSnapshot,
  PublicationWorkoutSnapshot,
  Sequence,
  Workout,
} from '@/types/workout'

export type PublicationScope = 'community' | 'mine'
export type PublicationKind = Publication['kind']

function mapRowToPublication(row: Record<string, unknown>): Publication {
  return {
    id: row.id as string,
    ownerId: row.owner_id as string,
    kind: row.kind as Publication['kind'],
    title: row.title as string,
    description: (row.description as string | null) ?? undefined,
    authorName: (row.author_name as string | null) ?? undefined,
    visibility: (row.visibility as Publication['visibility']) ?? 'private',
    version: typeof row.version === 'number' ? row.version : 1,
    snapshot: row.snapshot as PublicationSnapshot,
    sourceWorkoutId: (row.source_workout_id as string | null) ?? undefined,
    sourceSequenceId: (row.source_sequence_id as string | null) ?? undefined,
    createdAt: new Date(row.created_at as string).getTime(),
    updatedAt: new Date(row.updated_at as string).getTime(),
  }
}

/** A workout publication carries its own intervals: nothing else is needed to preview or copy it. */
export function buildWorkoutSnapshot(workout: Workout): PublicationSnapshot {
  return {
    title: workout.title,
    ...(workout.description ? { description: workout.description } : {}),
    ...(workout.imageUrl ? { imageUrl: workout.imageUrl } : {}),
    intervals: workout.intervals,
  }
}

/**
 * A sequence publication snapshots every workout it contains, keyed by the original id,
 * plus the author's order. A repeated routine appears twice in `order` but once in
 * `workouts`, so copying cannot produce duplicate routines.
 */
export function buildSequenceSnapshot(sequence: Sequence, workouts: Workout[]): PublicationSnapshot {
  const byId = new Map(workouts.map((workout) => [workout.id, workout]))
  const snapshots: Record<string, PublicationWorkoutSnapshot> = {}

  for (const workoutId of sequence.workoutIds) {
    const workout = byId.get(workoutId)
    if (!workout || snapshots[workoutId]) continue
    snapshots[workoutId] = {
      title: workout.title,
      ...(workout.description ? { description: workout.description } : {}),
      ...(workout.imageUrl ? { imageUrl: workout.imageUrl } : {}),
      intervals: workout.intervals,
    }
  }

  return {
    title: sequence.title,
    ...(sequence.description ? { description: sequence.description } : {}),
    repeatCount: sequence.repeatCount,
    order: sequence.workoutIds.filter((workoutId) => snapshots[workoutId]),
    workouts: snapshots,
  }
}

export function usePublications() {
  const { user } = useAuth()
  const supabase = useMemo(() => createClient(), [])
  const [publications, setPublications] = useState<Publication[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const fetchPublications = useCallback(
    async (kind: PublicationKind, scope: PublicationScope) => {
      if (!user) {
        setPublications([])
        setIsLoading(false)
        return
      }
      setIsLoading(true)
      setError(null)

      // Scoped on the server: the community view never asks for another user's private rows.
      let query = supabase
        .from('publications')
        .select('*')
        .eq('kind', kind)
        .order('updated_at', { ascending: false })

      query = scope === 'mine' ? query.eq('owner_id', user.id) : query.eq('visibility', 'community')

      const { data, error: fetchError } = await query
      if (fetchError) {
        setError(fetchError.message)
        setPublications([])
      } else {
        setPublications((data ?? []).map((row) => mapRowToPublication(row as Record<string, unknown>)))
      }
      setIsLoading(false)
    },
    [user, supabase],
  )

  useEffect(() => {
    void fetchPublications('workout', 'community')
  }, [fetchPublications])

  const publish = useCallback(
    async (input: {
      kind: PublicationKind
      title: string
      description?: string
      authorName?: string
      snapshot: PublicationSnapshot
      sourceWorkoutId?: string
      sourceSequenceId?: string
    }): Promise<string | null> => {
      if (!user) {
        setError('Sign in to share your routines.')
        return null
      }
      setError(null)

      const sourceColumn = input.kind === 'workout' ? 'source_workout_id' : 'source_sequence_id'
      const sourceId = input.kind === 'workout' ? input.sourceWorkoutId : input.sourceSequenceId
      if (!sourceId) {
        setError('This routine cannot be shared yet.')
        return null
      }

      const { data: existing, error: lookupError } = await supabase
        .from('publications')
        .select('id, version')
        .eq('owner_id', user.id)
        .eq(sourceColumn, sourceId)
        .maybeSingle()

      if (lookupError) {
        setError(lookupError.message)
        return null
      }

      const payload = {
        owner_id: user.id,
        kind: input.kind,
        title: input.title,
        description: input.description ?? null,
        author_name: input.authorName ?? null,
        visibility: 'community' as const,
        snapshot: input.snapshot,
        source_workout_id: input.kind === 'workout' ? sourceId : null,
        source_sequence_id: input.kind === 'sequence' ? sourceId : null,
        updated_at: new Date().toISOString(),
      }

      // Republishing repoints the same publication instead of piling up duplicates.
      // Copies already saved by other people are independent rows and stay untouched.
      const { data: written, error: writeError } = existing
        ? await supabase
          .from('publications')
          .update({ ...payload, version: (existing.version as number) + 1 })
          .eq('id', existing.id as string)
          .eq('owner_id', user.id)
          .select('id')
          .single()
        : await supabase.from('publications').insert(payload).select('id').single()

      if (writeError) {
        setError(writeError.message)
        return null
      }
      await fetchPublications(input.kind, 'mine')
      return ((written as { id?: string } | null)?.id) ?? ((existing?.id as string | undefined) ?? null)
    },
    [user, supabase, fetchPublications],
  )

  /** Stops discovery and future access without touching logs or copies people already saved. */
  const unpublish = useCallback(
    async (publicationId: string) => {
      if (!user) return false
      setError(null)
      const { error: writeError } = await supabase
        .from('publications')
        .update({ visibility: 'private', updated_at: new Date().toISOString() })
        .eq('id', publicationId)
        .eq('owner_id', user.id)
      if (writeError) {
        setError(writeError.message)
        return false
      }
      setPublications((prev) =>
        prev.map((item) => (item.id === publicationId ? { ...item, visibility: 'private' } : item)),
      )
      return true
    },
    [user, supabase],
  )

  const copyToLibrary = useCallback(
    async (publicationId: string): Promise<string | null> => {
      if (!user) {
        setError('Sign in to save a routine.')
        return null
      }
      setError(null)
      // One transactional call: dependencies are imported together or not at all.
      const { data, error: rpcError } = await supabase.rpc('copy_publication_to_library', {
        publication_id: publicationId,
      })
      if (rpcError) {
        setError(rpcError.message)
        return null
      }
      return (data as string | null) ?? null
    },
    [user, supabase],
  )

  return { publications, isLoading, error, fetchPublications, publish, unpublish, copyToLibrary }
}
