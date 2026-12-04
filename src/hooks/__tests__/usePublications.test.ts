import { describe, it, expect, vi, beforeEach } from 'vitest'
import { act, renderHook, waitFor } from '@testing-library/react'
import type { Sequence, Workout } from '@/types/workout'

const { mockFrom, mockRpc, mockUseAuth } = vi.hoisted(() => ({
  mockFrom: vi.fn(),
  mockRpc: vi.fn(),
  mockUseAuth: vi.fn(() => ({ user: { id: 'user-1' } })),
}))

vi.mock('@/lib/supabase/client', () => ({
  createClient: vi.fn(() => ({ from: mockFrom, rpc: mockRpc })),
}))
vi.mock('@/context/AuthContext', () => ({ useAuth: mockUseAuth }))
vi.mock('@/lib/supabase/offline-fallback', () => ({ getFallback: () => [], setFallback: () => {} }))

import { usePublications, buildWorkoutSnapshot, buildSequenceSnapshot } from '../usePublications'

function queryBuilder(result: { data: unknown; error: unknown }) {
  const builder: Record<string, unknown> = {}
  const chain = () => builder
  Object.assign(builder, {
    select: vi.fn(chain),
    insert: vi.fn(chain),
    update: vi.fn(chain),
    eq: vi.fn(chain),
    order: vi.fn(chain),
    single: vi.fn(() => Promise.resolve(result)),
    maybeSingle: vi.fn(() => Promise.resolve(result)),
    then: (resolve: (value: unknown) => unknown, reject?: (reason: unknown) => unknown) =>
      Promise.resolve(result).then(resolve, reject),
  })
  return builder
}

const workout: Workout = {
  id: 'w1',
  title: 'Push day',
  description: 'Chest and triceps',
  intervals: [{ id: 'i1', type: 'work', title: 'Bench', duration: 30, exerciseId: 'ex1' }],
  createdAt: 1,
  updatedAt: 1,
}

const sequence: Sequence = {
  id: 'seq1',
  title: 'Full body',
  workoutIds: ['w1', 'w1', 'w2'],
  repeatCount: 2,
  createdAt: 1,
  updatedAt: 1,
}

beforeEach(() => {
  vi.clearAllMocks()
  mockUseAuth.mockReturnValue({ user: { id: 'user-1' } } as never)
})

describe('snapshot builders', () => {
  it('publishes a workout with its own intervals', () => {
    expect(buildWorkoutSnapshot(workout)).toEqual({
      title: 'Push day',
      description: 'Chest and triceps',
      intervals: workout.intervals,
    })
  })

  it('keeps a repeated routine once in the snapshot but twice in the order', () => {
    const second: Workout = { ...workout, id: 'w2', title: 'Pull day' }
    const snapshot = buildSequenceSnapshot(sequence, [workout, second])

    expect(snapshot).toMatchObject({
      title: 'Full body',
      repeatCount: 2,
      order: ['w1', 'w1', 'w2'],
    })
    if ('workouts' in snapshot) {
      expect(Object.keys(snapshot.workouts)).toEqual(['w1', 'w2'])
      expect(snapshot.workouts.w1?.intervals).toEqual(workout.intervals)
    }
  })

  it('drops a routine that no longer exists instead of publishing a broken reference', () => {
    const snapshot = buildSequenceSnapshot({ ...sequence, workoutIds: ['w1', 'gone'] }, [workout])
    if ('order' in snapshot) expect(snapshot.order).toEqual(['w1'])
  })
})

describe('usePublications', () => {
  it('publishes a new workout with the author and a self-contained snapshot', async () => {
    const lookup = queryBuilder({ data: null, error: null })
    const insert = queryBuilder({ data: { id: 'p1' }, error: null })
    const list = queryBuilder({ data: [], error: null })
    // first call is the mount fetch, then lookup, insert and the refresh
    mockFrom
      .mockReturnValueOnce(queryBuilder({ data: [], error: null }))
      .mockReturnValueOnce(lookup)
      .mockReturnValueOnce(insert)
      .mockReturnValueOnce(list)

    const { result } = renderHook(() => usePublications())
    await waitFor(() => expect(result.current.isLoading).toBe(false))

    let saved: string | null = null
    await act(async () => {
      saved = await result.current.publish({
        kind: 'workout',
        title: 'Push day',
        snapshot: buildWorkoutSnapshot(workout),
        sourceWorkoutId: 'w1',
      })
    })

    expect(saved).toBe('p1')
    expect(insert.insert).toHaveBeenCalledWith(expect.objectContaining({
      owner_id: 'user-1',
      kind: 'workout',
      visibility: 'community',
      source_workout_id: 'w1',
      source_sequence_id: null,
    }))
  })

  it('bumps the version of an existing publication instead of creating a duplicate', async () => {
    const lookup = queryBuilder({ data: { id: 'p1', version: 4 }, error: null })
    const update = queryBuilder({ data: { id: 'p1' }, error: null })
    const list = queryBuilder({ data: [], error: null })
    mockFrom
      .mockReturnValueOnce(queryBuilder({ data: [], error: null }))
      .mockReturnValueOnce(lookup)
      .mockReturnValueOnce(update)
      .mockReturnValueOnce(list)

    const { result } = renderHook(() => usePublications())
    await waitFor(() => expect(result.current.isLoading).toBe(false))

    await act(async () => {
      await result.current.publish({
        kind: 'workout',
        title: 'Push day',
        snapshot: buildWorkoutSnapshot(workout),
        sourceWorkoutId: 'w1',
      })
    })

    expect(update.update).toHaveBeenCalledWith(expect.objectContaining({ version: 5 }))
    expect(update.eq).toHaveBeenCalledWith('owner_id', 'user-1')
  })

  it('scopes the community view to published rows and the mine view to the owner', async () => {
    const community = queryBuilder({ data: [], error: null })
    const mine = queryBuilder({ data: [], error: null })
    mockFrom
      .mockReturnValueOnce(queryBuilder({ data: [], error: null }))
      .mockReturnValueOnce(community)
      .mockReturnValueOnce(mine)

    const { result } = renderHook(() => usePublications())
    await waitFor(() => expect(result.current.isLoading).toBe(false))

    await act(async () => { await result.current.fetchPublications('sequence', 'community') })
    expect(community.eq).toHaveBeenCalledWith('visibility', 'community')

    await act(async () => { await result.current.fetchPublications('sequence', 'mine') })
    expect(mine.eq).toHaveBeenCalledWith('owner_id', 'user-1')
  })

  it('unpublishes by making the row private, never by deleting it', async () => {
    const list = queryBuilder({ data: [], error: null })
    const update = queryBuilder({ data: null, error: null })
    mockFrom
      .mockReturnValueOnce(list)
      .mockReturnValueOnce(update)

    const { result } = renderHook(() => usePublications())
    await waitFor(() => expect(result.current.isLoading).toBe(false))

    await act(async () => { await result.current.unpublish('p1') })

    expect(update.update).toHaveBeenCalledWith(expect.objectContaining({ visibility: 'private' }))
    expect(mockFrom).not.toHaveBeenCalledWith(expect.stringContaining('delete'))
  })

  it('copies a publication through the transactional RPC and returns the new id', async () => {
    const list = queryBuilder({ data: [], error: null })
    mockFrom.mockReturnValueOnce(list)
    mockRpc.mockResolvedValue({ data: 'new-sequence-id', error: null })

    const { result } = renderHook(() => usePublications())
    await waitFor(() => expect(result.current.isLoading).toBe(false))

    let copied: string | null = null
    await act(async () => { copied = await result.current.copyToLibrary('p9') })

    expect(mockRpc).toHaveBeenCalledWith('copy_publication_to_library', { publication_id: 'p9' })
    expect(copied).toBe('new-sequence-id')
  })

  it('reports an RPC failure instead of pretending the copy succeeded', async () => {
    const list = queryBuilder({ data: [], error: null })
    mockFrom.mockReturnValueOnce(list)
    mockRpc.mockResolvedValue({ data: null, error: { message: 'publication not found' } })

    const { result } = renderHook(() => usePublications())
    await waitFor(() => expect(result.current.isLoading).toBe(false))

    let copied: string | null = 'unset'
    await act(async () => { copied = await result.current.copyToLibrary('p9') })

    expect(copied).toBeNull()
    expect(result.current.error).toBe('publication not found')
  })
})
