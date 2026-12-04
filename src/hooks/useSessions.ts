'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import { getFallback, setFallback } from '@/lib/supabase/offline-fallback'
import { useAuth } from '@/context/AuthContext'
import type { Session } from '@/types/workout'

const SESSION_PAGE_SIZE = 1000
// Generous safety bound: fail visibly rather than loop forever or return partial history.
const MAX_SESSION_PAGES = 100

function mapRowToSession(row: Record<string, unknown>): Session {
  return {
    id: row.id as string,
    type: row.type as Session['type'],
    ...(typeof row.title === 'string' ? { title: row.title } : {}),
    sequenceId: (row.sequence_id as string | null) ?? undefined,
    workoutId: (row.workout_id as string | null) ?? undefined,
    startedAt: new Date(row.started_at as string).getTime(),
    completedAt: row.completed_at
      ? new Date(row.completed_at as string).getTime()
      : undefined,
    intervals: row.intervals as Session['intervals'],
    ...(typeof row.version === 'number' ? { version: row.version } : {}),
  }
}

/**
 * Result of a session edit. `conflict` means the stored version moved on: the caller
 * must keep its draft and tell the user, never overwrite. A successful edit returns
 * the version now stored.
 */
export type UpdateSessionResult =
  | { ok: true; version: number }
  | { ok: false; conflict: true }
  | { ok: false; conflict?: false; error: string }

function toInsertPayload(session: Session, userId: string) {
  return {
    id: session.id,
    user_id: userId,
    type: session.type,
    ...(session.type === 'free' ? { title: session.title } : {}),
    workout_id: session.workoutId ?? null,
    sequence_id: session.sequenceId ?? null,
    started_at: new Date(session.startedAt).toISOString(),
    completed_at: session.completedAt
      ? new Date(session.completedAt).toISOString()
      : null,
    intervals: session.intervals,
  }
}

export function useSessions() {
  const { user } = useAuth()
  const supabase = useMemo(() => createClient(), [])
  const [sessions, setSessions] = useState<Session[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const fetchSessions = useCallback(async () => {
    if (!user) {
      setSessions([])
      setIsLoading(false)
      return
    }

    setIsLoading(true)
    setError(null)
    const fallbackKey = `sessions.${user.id}`

    const rows: Record<string, unknown>[] = []
    let fetchError: { message: string } | null = null

    for (let page = 0; page < MAX_SESSION_PAGES; page += 1) {
      const from = page * SESSION_PAGE_SIZE
      const { data, error: pageError } = await supabase
        .from('sessions')
        .select('*')
        .eq('user_id', user.id)
        .order('started_at', { ascending: false })
        .order('id', { ascending: true })
        .range(from, from + SESSION_PAGE_SIZE - 1)

      if (pageError) {
        fetchError = pageError
        break
      }

      const pageRows = (data ?? []) as Record<string, unknown>[]
      rows.push(...pageRows)
      if (pageRows.length < SESSION_PAGE_SIZE) break
      if (page === MAX_SESSION_PAGES - 1) {
        fetchError = { message: `Session history exceeded the maximum of ${MAX_SESSION_PAGES} pages; complete history was not loaded.` }
      }
    }

    if (fetchError) {
      setError(fetchError.message)
      setSessions(getFallback<Session>(fallbackKey))
    } else {
      const mapped = rows.map(mapRowToSession)
      setSessions(mapped)
      setFallback(fallbackKey, mapped)
    }
    setIsLoading(false)
  }, [user, supabase])

  useEffect(() => {
    fetchSessions()
  }, [fetchSessions])

  const updateSession = useCallback(
    async (
      sessionId: string,
      updates: Partial<Session>,
      expectedVersion?: number,
    ): Promise<UpdateSessionResult> => {
      if (!user) {
        const message = 'Sign in to save your training session.'
        setError(message)
        return { ok: false, error: message }
      }
      setError(null)

      const payload: Record<string, unknown> = {}
      if (updates.intervals) payload.intervals = updates.intervals
      if (updates.title !== undefined) payload.title = updates.title
      if (updates.completedAt) payload.completed_at = new Date(updates.completedAt).toISOString()

      if (Object.keys(payload).length === 0) {
        return { ok: false, error: 'Nothing to update.' }
      }

      const nextVersion = expectedVersion == null ? undefined : expectedVersion + 1
      if (nextVersion !== undefined) payload.version = nextVersion

      let query = supabase
        .from('sessions')
        .update(payload)
        .eq('id', sessionId)
        .eq('user_id', user.id)
      // Conditional on the version we read: a filter miss means the row changed elsewhere.
      if (expectedVersion != null) query = query.eq('version', expectedVersion)

      const { data, error: updateError } = await query.select('id')

      if (updateError) {
        setError(updateError.message)
        return { ok: false, error: updateError.message }
      }
      if (expectedVersion != null && Array.isArray(data) && data.length === 0) {
        return { ok: false, conflict: true }
      }

      setSessions((prev) => {
        const next = prev.map((s) =>
          s.id === sessionId
            ? { ...s, ...updates, ...(nextVersion !== undefined ? { version: nextVersion } : {}) }
            : s,
        )
        setFallback(`sessions.${user.id}`, next)
        return next
      })

      return { ok: true, version: nextVersion ?? 1 }
    },
    [user, supabase],
  )

  const addSession = useCallback(
    async (session: Session) => {
      if (!user) {
        setError('Sign in to save your training session.')
        return false
      }
      setError(null)

      const payload = toInsertPayload(session, user.id)
      // Idempotent by identity for every session type: a retried save is a no-op that
      // still reports success, and a row belonging to another user is never overwritten.
      const { error: writeError } = await supabase
        .from('sessions')
        .upsert(payload, { onConflict: 'id', ignoreDuplicates: true })

      if (writeError) {
        setError(writeError.message)
        return false
      }
      await fetchSessions()
      return true
    },
    [user, supabase, fetchSessions],
  )

  return { sessions, addSession, updateSession, isLoading, error }
}
