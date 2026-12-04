import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { act, renderHook, waitFor } from '@testing-library/react'
import type { Session } from '@/types/workout'

// ── Hoisted mocks ──────────────────────────────────────────────────

const { mockFrom, mockUseAuth } = vi.hoisted(() => ({
  mockFrom: vi.fn(),
  mockUseAuth: vi.fn(),
}))

vi.mock('@/lib/supabase/client', () => ({
  createClient: vi.fn(() => ({ from: mockFrom })),
}))

vi.mock('@/context/AuthContext', () => ({
  useAuth: mockUseAuth,
}))

// Deterministic offline cache: these tests assert the hook's contract, never
// whatever a previous test happened to leave in real localStorage.
const { mockGetFallback, mockSetFallback } = vi.hoisted(() => ({
  mockGetFallback: vi.fn(() => []),
  mockSetFallback: vi.fn(),
}))
vi.mock('@/lib/supabase/offline-fallback', () => ({
  getFallback: mockGetFallback,
  setFallback: mockSetFallback,
}))

import { useSessions } from '../useSessions'

// ── Helpers ────────────────────────────────────────────────────────

function mockQueryBuilder(resolvesTo: { data: unknown; error: unknown }) {
  const builder = {
    select: vi.fn(),
    eq: vi.fn(),
    order: vi.fn(),
    range: vi.fn(),
    single: vi.fn(),
    upsert: vi.fn(),
    insert: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
    then<TR = typeof resolvesTo>(
      resolve: (value: TR) => TR | PromiseLike<TR>,
    ): Promise<TR> {
      return Promise.resolve(resolvesTo as unknown as TR).then(resolve)
    },
    catch: vi.fn(),
  }
  builder.select.mockReturnValue(builder)
  builder.eq.mockReturnValue(builder)
  builder.order.mockReturnValue(builder)
  builder.range.mockReturnValue(builder)
  builder.single.mockReturnValue(builder)
  builder.upsert.mockReturnValue(builder)
  builder.insert.mockReturnValue(builder)
  builder.update.mockReturnValue(builder)
  builder.delete.mockReturnValue(builder)
  return builder
}

const mockUser = { id: 'user-1', email: 'test@test.com' }

const mockRow = {
  id: 's-1',
  user_id: 'user-1',
  type: 'workout',
  workout_id: 'w-1',
  sequence_id: null,
  started_at: '2026-07-25T10:00:00.000Z',
  completed_at: '2026-07-25T10:30:00.000Z',
  intervals: [],
  created_at: '2026-07-25T10:00:00.000Z',
}

const expectedSession: Session = {
  id: 's-1',
  type: 'workout',
  workoutId: 'w-1',
  sequenceId: undefined,
  startedAt: new Date('2026-07-25T10:00:00.000Z').getTime(),
  completedAt: new Date('2026-07-25T10:30:00.000Z').getTime(),
  intervals: [],
}

// ── Setup ──────────────────────────────────────────────────────────

beforeEach(() => {
  mockUseAuth.mockReturnValue({ user: mockUser })
})

afterEach(() => {
  vi.clearAllMocks()
})

// ── Tests ──────────────────────────────────────────────────────────

describe('useSessions', () => {
  it('loads every page when the history exceeds one page', async () => {
    const page1 = Array.from({ length: 1000 }, (_, i) => ({ ...mockRow, id: `s-${i}` }))
    const page2 = [{ ...mockRow, id: 's-last' }]
    const first = mockQueryBuilder({ data: page1, error: null })
    const second = mockQueryBuilder({ data: page2, error: null })
    mockFrom.mockReturnValueOnce(first).mockReturnValueOnce(second)

    const { result } = renderHook(() => useSessions())
    await waitFor(() => expect(result.current.isLoading).toBe(false))

    expect(second.range).toHaveBeenCalledWith(1000, 1999)
    expect(result.current.sessions.map((session) => session.id)).toEqual([...page1.map((row) => row.id), 's-last'])
  })

  it('stops after a single short page', async () => {
    const qb = mockQueryBuilder({ data: [mockRow], error: null })
    mockFrom.mockReturnValue(qb)
    const { result } = renderHook(() => useSessions())
    await waitFor(() => expect(result.current.isLoading).toBe(false))
    expect(mockFrom).toHaveBeenCalledTimes(1)
    expect(qb.range).toHaveBeenCalledWith(0, 999)
  })

  it('keeps the user filter on every page', async () => {
    const first = mockQueryBuilder({ data: Array.from({ length: 1000 }, (_, i) => ({ ...mockRow, id: `s-${i}` })), error: null })
    const second = mockQueryBuilder({ data: [], error: null })
    mockFrom.mockReturnValueOnce(first).mockReturnValueOnce(second)
    const { result } = renderHook(() => useSessions())
    await waitFor(() => expect(result.current.isLoading).toBe(false))
    expect(first.eq).toHaveBeenCalledWith('user_id', 'user-1')
    expect(second.eq).toHaveBeenCalledWith('user_id', 'user-1')
  })

  it('reports an error instead of silently truncating when the source never ends', async () => {
    const fullPage = Array.from({ length: 1000 }, (_, i) => ({ ...mockRow, id: `s-${i}` }))
    mockFrom.mockImplementation(() => mockQueryBuilder({ data: fullPage, error: null }))
    const { result } = renderHook(() => useSessions())
    await waitFor(() => expect(result.current.isLoading).toBe(false))
    expect(result.current.error).toMatch(/maximum.*pages/i)
    expect(result.current.sessions).toEqual([])
    expect(mockFrom).toHaveBeenCalledTimes(100)
  })

  it('loads sessions on mount (happy path)', async () => {
    const qb = mockQueryBuilder({ data: [mockRow], error: null })
    mockFrom.mockReturnValue(qb)

    const { result } = renderHook(() => useSessions())

    await waitFor(() => expect(result.current.isLoading).toBe(false))

    expect(result.current.sessions).toHaveLength(1)
    expect(result.current.sessions[0]).toEqual(expectedSession)
    expect(result.current.error).toBeNull()
    expect(mockFrom).toHaveBeenCalledWith('sessions')
    expect(qb.select).toHaveBeenCalledWith('*')
    expect(qb.eq).toHaveBeenCalledWith('user_id', 'user-1')
    expect(qb.order).toHaveBeenCalledWith('started_at', { ascending: false })
  })

  it('returns empty array when no sessions exist', async () => {
    const qb = mockQueryBuilder({ data: [], error: null })
    mockFrom.mockReturnValue(qb)

    const { result } = renderHook(() => useSessions())

    await waitFor(() => expect(result.current.isLoading).toBe(false))

    expect(result.current.sessions).toEqual([])
    expect(result.current.error).toBeNull()
  })

  it('surfaces supabase error', async () => {
    const qb = mockQueryBuilder({ data: null, error: new Error('DB error') })
    mockFrom.mockReturnValue(qb)

    const { result } = renderHook(() => useSessions())

    await waitFor(() => expect(result.current.isLoading).toBe(false))

    expect(result.current.sessions).toEqual([])
    expect(result.current.error).toBe('DB error')
  })

  it('returns empty when user is null', async () => {
    mockUseAuth.mockReturnValue({ user: null })

    const { result } = renderHook(() => useSessions())

    await waitFor(() => expect(result.current.isLoading).toBe(false))

    expect(result.current.sessions).toEqual([])
    expect(result.current.error).toBeNull()
    expect(mockFrom).not.toHaveBeenCalled()
  })

  it('addSession writes guided sessions idempotently by identity and refreshes the list', async () => {
    const loadQb = mockQueryBuilder({ data: [mockRow], error: null })
    const writeQb = mockQueryBuilder({ data: null, error: null })
    const refreshQb = mockQueryBuilder({ data: [mockRow], error: null })
    mockFrom
      .mockReturnValueOnce(loadQb)   // initial fetch
      .mockReturnValueOnce(writeQb)  // write call
      .mockReturnValueOnce(refreshQb) // refresh after write

    const { result } = renderHook(() => useSessions())

    await waitFor(() => expect(result.current.isLoading).toBe(false))

    const newSession: Session = {
      ...expectedSession,
      id: 's-2',
      startedAt: Date.now(),
    }

    const saved = await result.current.addSession(newSession)

    expect(saved).toBe(true)
    expect(writeQb.upsert).toHaveBeenCalledWith({
      id: 's-2',
      user_id: 'user-1',
      type: 'workout',
      workout_id: 'w-1',
      sequence_id: null,
      started_at: expect.any(String),
      completed_at: expect.any(String),
      intervals: [],
    }, { onConflict: 'id', ignoreDuplicates: true })
    // A retried write must never insert a second row or overwrite an existing one.
    expect(writeQb.insert).not.toHaveBeenCalled()
    // After the write, list is refreshed
    expect(result.current.sessions).toHaveLength(1)
  })

  it('addSession sets error on failure and reports it to the caller', async () => {
    const loadQb = mockQueryBuilder({ data: [mockRow], error: null })
    const writeQb = mockQueryBuilder({ data: null, error: new Error('Insert failed') })
    mockFrom
      .mockReturnValueOnce(loadQb)  // initial fetch
      .mockReturnValueOnce(writeQb) // write call

    const { result } = renderHook(() => useSessions())

    await waitFor(() => expect(result.current.isLoading).toBe(false))

    const newSession: Session = { ...expectedSession, id: 's-2' }
    const saved = await result.current.addSession(newSession)

    expect(saved).toBe(false)
    await waitFor(() => expect(result.current.error).toBe('Insert failed'))
  })

  it('saves a free session without a template and reloads its name and actual reps', async () => {
    const intervals: Session['intervals'] = [{
      intervalId: 'push-ups', title: 'Push-ups', type: 'work',
      plannedDuration: 0, actualDuration: 0, actualReps: 25, completed: true,
    }]
    const insert = mockQueryBuilder({ data: null, error: null })
    mockFrom
      .mockReturnValueOnce(mockQueryBuilder({ data: [], error: null }))
      .mockReturnValueOnce(insert)
      .mockReturnValueOnce(mockQueryBuilder({
        data: [{ ...mockRow, id: 'free-1', type: 'free', title: 'At the park', workout_id: null, intervals }],
        error: null,
      }))
    const { result } = renderHook(() => useSessions())
    await waitFor(() => expect(result.current.isLoading).toBe(false))

    const saved = await result.current.addSession({
      id: 'free-1', type: 'free', title: 'At the park',
      startedAt: expectedSession.startedAt, intervals,
    })

    expect(saved).toBe(true)
    expect(insert.upsert).toHaveBeenCalledWith(expect.objectContaining({
      type: 'free', title: 'At the park', workout_id: null, sequence_id: null, intervals,
    }), { onConflict: 'id', ignoreDuplicates: true })
    await waitFor(() => expect(result.current.sessions[0]).toMatchObject({
      type: 'free', title: 'At the park', intervals,
    }))
  })
})


describe('session updates', () => {
  it('writes with the loaded version, bumps it and reports the new version', async () => {
    const update = mockQueryBuilder({ data: [{ id: 's-1' }], error: null })
    mockFrom.mockReturnValueOnce(mockQueryBuilder({ data: [mockRow], error: null })).mockReturnValueOnce(update)
    const { result } = renderHook(() => useSessions())
    await waitFor(() => expect(result.current.isLoading).toBe(false))
    const intervals: Session['intervals'] = [{ intervalId: 'squats', title: 'Squats', type: 'work', plannedDuration: 0, actualDuration: 0, actualReps: 40, completed: true }]
    let saved: unknown
    await act(async () => { saved = await result.current.updateSession('s-1', { title: 'Free training', intervals }, 1) })
    expect(saved).toEqual({ ok: true, version: 2 })
    expect(update.update).toHaveBeenCalledWith({ title: 'Free training', intervals, version: 2 })
    expect(update.eq).toHaveBeenCalledWith('id', 's-1')
    expect(update.eq).toHaveBeenCalledWith('user_id', 'user-1')
    expect(update.eq).toHaveBeenCalledWith('version', 1)
    expect(result.current.sessions[0]).toMatchObject({ intervals, version: 2 })
  })

  it('reports a conflict instead of overwriting when the stored version moved', async () => {
    const update = mockQueryBuilder({ data: [], error: null })
    mockFrom.mockReturnValueOnce(mockQueryBuilder({ data: [mockRow], error: null })).mockReturnValueOnce(update)
    const { result } = renderHook(() => useSessions())
    await waitFor(() => expect(result.current.isLoading).toBe(false))
    const intervals: Session['intervals'] = [{ intervalId: 'squats', title: 'Squats', type: 'work', plannedDuration: 0, actualDuration: 0, actualReps: 40, completed: true }]
    let saved: unknown
    await act(async () => { saved = await result.current.updateSession('s-1', { intervals }, 1) })
    expect(saved).toEqual({ ok: false, conflict: true })
    // the stale draft must not replace what is stored
    expect(result.current.sessions[0]).toEqual(expectedSession)
  })

  it('reports a real failure as an error without changing local data', async () => {
    mockFrom.mockReturnValueOnce(mockQueryBuilder({ data: [mockRow], error: null })).mockReturnValueOnce(mockQueryBuilder({ data: null, error: { message: 'Update failed' } }))
    const { result } = renderHook(() => useSessions())
    await waitFor(() => expect(result.current.isLoading).toBe(false))
    let saved: unknown
    await act(async () => { saved = await result.current.updateSession('s-1', { intervals: [] }) })
    expect(saved).toEqual({ ok: false, error: 'Update failed' })
    expect(result.current.error).toBe('Update failed')
    expect(result.current.sessions[0]).toEqual(expectedSession)
  })

  it('exposes the stored version and never sends a stale one on a new session', async () => {
    const versionedRow = { ...mockRow, id: 's-v1', version: 1 }
    const write = mockQueryBuilder({ data: null, error: null })
    mockFrom
      .mockReturnValueOnce(mockQueryBuilder({ data: [versionedRow], error: null }))
      .mockReturnValueOnce(write)
      .mockReturnValueOnce(mockQueryBuilder({ data: [], error: null }))
    const { result } = renderHook(() => useSessions())
    await waitFor(() => expect(result.current.isLoading).toBe(false))
    expect(result.current.sessions[0]?.version).toBe(1)
    await result.current.addSession({ ...expectedSession, id: 's-2' })
    expect((write.upsert as any).mock.calls[0][0]).not.toHaveProperty('version')
  })
})
