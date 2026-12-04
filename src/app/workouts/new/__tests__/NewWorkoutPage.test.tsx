import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, cleanup, fireEvent, act } from '@testing-library/react'
import '@testing-library/jest-dom/vitest'
import type { Interval } from '@/types/workout'

const mockPush = vi.fn()
const mockSaveWorkout = vi.fn()

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: mockPush }),
}))

vi.mock('@/context/WorkoutContext', () => ({
  useWorkoutContext: () => ({ saveWorkout: mockSaveWorkout }),
}))

// Stands in for the real builder: exposes exactly the contract the page owns
// (async onSave, saving flag, save error) so the page's guard is observable.
type BuilderProps = {
  onSave: (intervals: Interval[], title: string) => void | Promise<void>
  saving?: boolean
  saveError?: string | null
}
const builderProps: { current?: BuilderProps } = {}

const DRAFT_INTERVALS: Interval[] = [
  { id: 'i1', type: 'prepare', title: 'Warmup', duration: 60 },
  { id: 'i2', type: 'work', title: 'Sprints', duration: 30 },
]

vi.mock('@/components/WorkoutBuilder', () => ({
  default: (props: BuilderProps) => {
    builderProps.current = props
    return (
      <div>
        <button
          type="button"
          disabled={props.saving}
          onClick={() => void props.onSave(DRAFT_INTERVALS, 'Push day')}
        >
          {props.saving ? 'Building…' : 'Build Workout'}
        </button>
        {props.saveError ? <p role="alert">{props.saveError}</p> : null}
      </div>
    )
  },
}))

function deferred<T>() {
  let resolve!: (value: T) => void
  let reject!: (reason?: unknown) => void
  const promise = new Promise<T>((res, rej) => {
    resolve = res
    reject = rej
  })
  return { promise, resolve, reject }
}

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
  builderProps.current = undefined
})

describe('NewWorkoutPage', () => {
  it('renders WorkoutBuilder component', async () => {
    const NewWorkoutPage = (await import('../page')).default
    render(<NewWorkoutPage />)
    expect(screen.getByRole('button', { name: 'Build Workout' })).toBeInTheDocument()
  })

  it('creates one workout for three immediate clicks and navigates only after confirmed persistence', async () => {
    const NewWorkoutPage = (await import('../page')).default
    const pending = deferred<boolean>()
    mockSaveWorkout.mockReturnValue(pending.promise)
    render(<NewWorkoutPage />)

    const button = screen.getByRole('button', { name: 'Build Workout' })
    // Same tick, before any re-render: only a synchronous guard can stop these.
    await act(async () => {
      fireEvent.click(button)
      fireEvent.click(button)
      fireEvent.click(button)
    })

    expect(mockSaveWorkout).toHaveBeenCalledTimes(1)
    expect(mockPush).not.toHaveBeenCalled()
    expect(screen.getByRole('button', { name: 'Building…' })).toBeDisabled()

    const saved = mockSaveWorkout.mock.calls[0]![0]
    expect(saved.title).toBe('Push day')
    expect(saved.intervals).toEqual(DRAFT_INTERVALS)

    await act(async () => {
      pending.resolve(true)
      await pending.promise
    })

    expect(mockPush).toHaveBeenCalledTimes(1)
    expect(mockPush).toHaveBeenCalledWith(`/workouts/${saved.id}/edit`)
  })

  it('keeps the draft and reuses the same identity when the save fails and is retried', async () => {
    const NewWorkoutPage = (await import('../page')).default
    mockSaveWorkout.mockResolvedValueOnce(false).mockResolvedValueOnce(true)
    render(<NewWorkoutPage />)

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Build Workout' }))
    })

    expect(mockPush).not.toHaveBeenCalled()
    expect(screen.getByRole('alert')).toHaveTextContent('Could not save your workout')

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Build Workout' }))
    })

    expect(mockSaveWorkout).toHaveBeenCalledTimes(2)
    const first = mockSaveWorkout.mock.calls[0]![0]
    const retry = mockSaveWorkout.mock.calls[1]![0]
    expect(retry.id).toBe(first.id)
    expect(retry.createdAt).toBe(first.createdAt)
    expect(retry.intervals).toEqual(DRAFT_INTERVALS)
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(mockPush).toHaveBeenCalledWith(`/workouts/${first.id}/edit`)
  })

  it('treats a rejected promise as a recoverable failure instead of navigating', async () => {
    const NewWorkoutPage = (await import('../page')).default
    mockSaveWorkout.mockRejectedValueOnce(new Error('network down')).mockResolvedValueOnce(true)
    render(<NewWorkoutPage />)

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Build Workout' }))
    })

    expect(mockPush).not.toHaveBeenCalled()
    expect(screen.getByRole('alert')).toHaveTextContent('Could not save your workout')

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Build Workout' }))
    })

    expect(mockSaveWorkout).toHaveBeenCalledTimes(2)
    const first = mockSaveWorkout.mock.calls[0]![0]
    const retry = mockSaveWorkout.mock.calls[1]![0]
    expect(retry.id).toBe(first.id)
    expect(mockPush).toHaveBeenCalledWith(`/workouts/${first.id}/edit`)
  })
})
