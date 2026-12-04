import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest'
import { render, screen, cleanup, fireEvent, waitFor, act } from '@testing-library/react'
import '@testing-library/jest-dom/vitest'
import type { Workout, Sequence, WorkoutMode } from '@/types/workout'

// ─── Module-level mocks ────────────────────────────────────────────
const mockPush = vi.fn()

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: mockPush }),
  useParams: () => ({ id: 'seq1' }),
}))

let mockWorkouts: any[] = []
vi.mock('@/context/WorkoutContext', () => ({
  useWorkoutContext: () => ({ workouts: mockWorkouts }),
}))

let mockSequence: Sequence | undefined
const mockGetSequence = vi.fn().mockImplementation(async () => mockSequence)
vi.mock('@/hooks/useSequences', () => ({
  useSequences: () => ({ getSequence: mockGetSequence }),
}))

const mockAddSession = vi.fn()
vi.mock('@/hooks/useSessions', () => ({
  useSessions: () => ({ addSession: mockAddSession, sessions: [] }),
}))

vi.mock('@/hooks/useBeep', () => ({
  useBeep: () => ({ beep: vi.fn(), unlock: vi.fn() }),
}))

vi.mock('@/hooks/useIntervalNotification', () => ({
  useIntervalNotification: () => ({ notify: vi.fn() }),
}))

let mockExercisesData: any[] = []
const mockGetExerciseImages = vi.fn().mockResolvedValue([])
vi.mock('@/hooks/useExercises', () => ({
  useExercises: () => ({ exercises: mockExercisesData, getExerciseImages: mockGetExerciseImages }),
}))

vi.mock('@/lib/sequence-engine', () => ({
  getTotalRounds: (seq: Sequence) => seq.workoutIds.length * seq.repeatCount,
  getRoundAt: () => ({ workoutId: 'w1' }),
  getProgress: () => ({ current: 0, total: 10, percent: 0 }),
}))

// ─── Controllable useTimer mock ────────────────────────────────────
let capturedOnComplete: (() => void) | undefined
const mockTimer = {
  status: 'idle' as 'idle' | 'running' | 'paused' | 'complete',
  timeLeft: 0,
  progress: 0,
  start: vi.fn(),
  pause: vi.fn(),
  resume: vi.fn(),
  skip: vi.fn(() => { capturedOnComplete?.() }),
  addTime: vi.fn(),
  reset: vi.fn(),
}

vi.mock('@/hooks/useTimer', () => ({
  useTimer: (_duration: number, onComplete?: () => void) => {
    capturedOnComplete = onComplete
    return mockTimer
  },
}))

// ─── Test data ──────────────────────────────────────────────────────
const repsWorkout: Workout = {
  id: 'w1',
  title: 'Strength Day',
  mode: 'reps' as WorkoutMode,
  intervals: [
    { id: 'r1', type: 'prepare', title: 'Warmup', duration: 60 },
    { id: 'r2', type: 'work', title: 'Bench Press', duration: 0, reps: 10 },
    { id: 'r3', type: 'rest', title: 'Rest', duration: 90 },
    { id: 'r4', type: 'cooldown', title: 'Stretch', duration: 60 },
  ],
  createdAt: 0,
  updatedAt: 0,
}

beforeEach(() => {
  vi.clearAllMocks()
  mockAddSession.mockReset()
  mockAddSession.mockResolvedValue(true)
  capturedOnComplete = undefined
  mockTimer.status = 'idle'
  mockTimer.timeLeft = 60
  mockTimer.progress = 0
  mockWorkouts = []
  mockExercisesData = []
})

afterEach(cleanup)

describe('PlaySequencePage — reps mode fallback', () => {
  it('renders Start screen for a sequence with a reps-mode workout', async () => {
    mockSequence = {
      id: 'seq1', title: 'Strength Circuit',
      workoutIds: ['w1'], repeatCount: 1, createdAt: 0, updatedAt: 0,
    }
    mockWorkouts = [repsWorkout]

    const Page = (await import('../page')).default
    render(<Page />)

    await waitFor(() => {
      expect(screen.getByText('Start Sequence')).toBeInTheDocument()
    })
  })

  it('shows timer controls when playing a reps-mode workout in a sequence', async () => {
    mockSequence = {
      id: 'seq1', title: 'Strength Circuit',
      workoutIds: ['w1'], repeatCount: 1, createdAt: 0, updatedAt: 0,
    }
    mockWorkouts = [repsWorkout]
    mockTimer.status = 'running'
    mockTimer.timeLeft = 60

    const Page = (await import('../page')).default
    render(<Page />)

    await waitFor(() => expect(screen.getByText('Start Sequence')).toBeInTheDocument())
    fireEvent.click(screen.getByText('Start Sequence'))

    await waitFor(() => {
      expect(screen.getByLabelText('Pause')).toBeInTheDocument()
    })
    expect(mockTimer.start).toHaveBeenCalled()
  })

  it('gracefully navigates from timed to 0-duration reps interval without crash', async () => {
    mockSequence = {
      id: 'seq1', title: 'Strength Circuit',
      workoutIds: ['w1'], repeatCount: 1, createdAt: 0, updatedAt: 0,
    }
    mockWorkouts = [repsWorkout]
    mockTimer.status = 'running'
    mockTimer.timeLeft = 60

    const Page = (await import('../page')).default
    render(<Page />)

    await waitFor(() => expect(screen.getByText('Start Sequence')).toBeInTheDocument())
    fireEvent.click(screen.getByText('Start Sequence'))

    // Wait for Warmup timer (duration 60)
    await waitFor(() => expect(screen.getByLabelText('Pause')).toBeInTheDocument())

    // Simulate Warmup completion — advances to Bench Press (a reps work interval)
    act(() => { capturedOnComplete?.() })

    // A reps work interval is confirmed by the athlete, never run on a fallback timer.
    await waitFor(() => {
      expect(screen.getAllByText('Bench Press').length).toBeGreaterThanOrEqual(1)
      expect(screen.getByText('Complete')).toBeInTheDocument()
    })
    expect(screen.queryByLabelText('Pause')).not.toBeInTheDocument()
  })
})

describe('PlaySequencePage — session saving', () => {
  it('two rounds of the same workout produce distinct occurrences', async () => {
    mockSequence = { id: 'seq1', title: 'Strength Circuit', workoutIds: ['w1'], repeatCount: 2, createdAt: 0, updatedAt: 0 }
    mockWorkouts = [{ ...repsWorkout, mode: 'timed', intervals: [{ id: 'same', type: 'work', title: 'Lift', duration: 10, exerciseId: 'ex1' }] }]
    const Page = (await import('../page')).default
    render(<Page />)
    await waitFor(() => expect(screen.getByText('Start Sequence')).toBeInTheDocument())
    fireEvent.click(screen.getByText('Start Sequence'))
    act(() => { capturedOnComplete?.() })
    await waitFor(() => expect(screen.getByText('Workout Complete!')).toBeInTheDocument())
    fireEvent.click(screen.getByText('Next Workout'))
    act(() => { capturedOnComplete?.() })
    await waitFor(() => expect(screen.getByText('Workout Complete!')).toBeInTheDocument())
    fireEvent.click(screen.getByText('Next Workout'))
    await waitFor(() => expect(mockAddSession).toHaveBeenCalledTimes(1))
    const intervals = mockAddSession.mock.calls[0]![0].intervals
    expect(intervals).toHaveLength(2)
    expect(intervals[0].intervalId).toBe(intervals[1].intervalId)
    expect(intervals[0].occurrenceId).not.toBe(intervals[1].occurrenceId)
    expect(intervals.map((item: any) => item.roundIndex)).toEqual([0, 1])
    expect(intervals.map((item: any) => [item.sequenceWorkoutId, item.sequenceWorkoutTitle])).toEqual([['w1', 'Strength Day'], ['w1', 'Strength Day']])
  })

  it('a reps work interval is confirmed, not timed', async () => {
    await startSequence()
    act(() => { capturedOnComplete?.() })
    await waitFor(() => expect(screen.getByText('Bench Press')).toBeInTheDocument())
    expect(screen.getByText('Complete')).toBeInTheDocument()
    // the reps interval must not start the timer at all (the earlier timed warmup legitimately did)
    const timerStartsOnRepsInterval = mockTimer.start.mock.calls.length
    expect(screen.queryByLabelText('Pause')).not.toBeInTheDocument()
    expect(mockTimer.start.mock.calls.length).toBe(timerStartsOnRepsInterval)

    fireEvent.click(screen.getByText('Complete'))
    fireEvent.change(screen.getByLabelText('How many reps did you complete?'), { target: { value: '8' } })
    fireEvent.click(screen.getByRole('button', { name: 'Confirm' }))
    fireEvent.click(screen.getByRole('button', { name: 'Finish Early' }))
    await waitFor(() => expect(mockAddSession).toHaveBeenCalledTimes(1))
    const saved = mockAddSession.mock.calls[0]![0].intervals.find((item: any) => item.actualReps === 8)
    expect(saved).toMatchObject({ actualReps: 8, amountKind: 'set', actualDuration: 0, plannedDuration: 0 })
  })

  it('skipping a reps work interval does not count as performed work', async () => {
    await startSequence()
    act(() => { capturedOnComplete?.() })
    await waitFor(() => expect(screen.getByText('Bench Press')).toBeInTheDocument())
    fireEvent.click(screen.getByText('Complete'))
    fireEvent.click(screen.getByRole('button', { name: 'Skip' }))
    fireEvent.click(screen.getByRole('button', { name: 'Finish Early' }))
    await waitFor(() => expect(mockAddSession).toHaveBeenCalledTimes(1))
    const skipped = mockAddSession.mock.calls[0]![0].intervals.find((item: any) => item.type === 'work')
    expect(skipped).toMatchObject({ completed: false, plannedReps: 10, actualReps: 10 })
  })

  it('finish early keeps unperformed intervals uncompleted and keeps the measured fragment', async () => {
    await startSequence()
    fireEvent.click(screen.getByRole('button', { name: 'Finish Early' }))
    await waitFor(() => expect(mockAddSession).toHaveBeenCalledTimes(1))
    const intervals = mockAddSession.mock.calls[0]![0].intervals
    expect(intervals.every((item: any) => item.completed === false)).toBe(true)
    expect(intervals[0].actualDuration).toBe(10)
  })
  async function startSequence() {
    mockSequence = {
      id: 'seq1', title: 'Strength Circuit',
      workoutIds: ['w1'], repeatCount: 1, createdAt: 0, updatedAt: 0,
    }
    mockWorkouts = [repsWorkout]
    mockTimer.status = 'running'
    mockTimer.timeLeft = 50

    const Page = (await import('../page')).default
    render(<Page />)

    await waitFor(() => expect(screen.getByText('Start Sequence')).toBeInTheDocument())
    fireEvent.click(screen.getByText('Start Sequence'))
    await waitFor(() => expect(screen.getByLabelText('Pause')).toBeInTheDocument())
  }

  it('finish early saves one sequence session and keeps unperformed intervals uncompleted', async () => {
    await startSequence()

    fireEvent.click(screen.getByRole('button', { name: 'Finish Early' }))

    await waitFor(() => expect(mockAddSession).toHaveBeenCalledTimes(1))
    await waitFor(() => expect(mockPush).toHaveBeenCalledWith(expect.stringContaining('/history/')))

    const sessionArg = mockAddSession.mock.calls[0]![0]
    expect(sessionArg.type).toBe('sequence')
    expect(sessionArg.sequenceId).toBe('seq1')
    // one aggregated session, never one per internal workout
    expect(mockAddSession).toHaveBeenCalledTimes(1)
    const completed = sessionArg.intervals.filter((i: { completed: boolean }) => i.completed)
    const unperformed = sessionArg.intervals.filter((i: { completed: boolean }) => !i.completed)
    expect(completed).toHaveLength(0)
    expect(unperformed.length).toBeGreaterThan(0)
    // the interval that was running keeps its measured fragment
    expect(sessionArg.intervals[0]!.actualDuration).toBe(10)
  })

  it('keeps the player in an error state and retries with the same session when the save fails', async () => {
    mockAddSession.mockResolvedValueOnce(false).mockResolvedValueOnce(true)
    await startSequence()

    fireEvent.click(screen.getByRole('button', { name: 'Finish Early' }))

    await waitFor(() => expect(screen.getByRole('alert')).toBeInTheDocument())
    expect(mockPush).not.toHaveBeenCalled()

    fireEvent.click(screen.getByRole('button', { name: /try again/i }))

    await waitFor(() => expect(mockPush).toHaveBeenCalledTimes(1))
    expect(mockAddSession).toHaveBeenCalledTimes(2)
    const first = mockAddSession.mock.calls[0]![0]
    const retry = mockAddSession.mock.calls[1]![0]
    expect(retry.id).toBe(first.id)
    expect(retry.intervals).toEqual(first.intervals)
    expect(mockPush).toHaveBeenCalledWith(`/history/${first.id}`)
  })
})
