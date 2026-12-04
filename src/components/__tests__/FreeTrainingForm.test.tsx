import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeAll, beforeEach, expect, it, vi } from 'vitest'
import '@testing-library/jest-dom/vitest'
import FreeTrainingForm from '../FreeTrainingForm'
import type { Session } from '@/types/workout'

const { updateSession, addSession, replace } = vi.hoisted(() => ({ updateSession: vi.fn(), addSession: vi.fn(), replace: vi.fn() }))
vi.mock('next/navigation', () => ({ useRouter: () => ({ replace }) }))
vi.mock('@/hooks/useSessions', () => ({ useSessions: () => ({ updateSession, addSession, error: null }) }))
const { getExerciseImages } = vi.hoisted(() => ({ getExerciseImages: vi.fn(async () => []) }))
vi.mock('@/hooks/useExercises', () => ({ useExercises: () => ({ exercises: [{ id: 'push-ups', name: 'Push-ups', category: 'strength', images: ['https://example.com/push-ups.jpg'], createdAt: 1, updatedAt: 1 }], isLoading: false, error: null, getExerciseImages }) }))
vi.mock('@/hooks/useFavorites', () => ({ useFavorites: () => ({ isFavorite: () => false, toggleFavorite: vi.fn() }) }))
beforeAll(() => {
  HTMLDialogElement.prototype.showModal = function () { this.open = true }
  HTMLDialogElement.prototype.close = function () { this.open = false; this.dispatchEvent(new Event('close')) }
})
const session: Session = { id: 'free-1', type: 'free', title: 'At home', startedAt: 1000, version: 3, intervals: [{ intervalId: 'squats', title: 'Squats', type: 'work', plannedDuration: 0, actualDuration: 0, actualReps: 20, completed: true, notes: 'Keep this note' }] }
beforeEach(() => { vi.clearAllMocks() })
afterEach(cleanup)
it('changes 20 reps to 40 in the same session while preserving exercise metadata', async () => {
  updateSession.mockResolvedValue({ ok: true, version: 4 })
  render(<FreeTrainingForm session={session} />)
  fireEvent.change(screen.getByLabelText('Amount'), { target: { value: '40' } })
  fireEvent.click(screen.getByRole('button', { name: 'Save changes' }))
  await waitFor(() => expect(replace).toHaveBeenCalledWith('/history/free-1'))
  expect(updateSession).toHaveBeenCalledWith('free-1', { title: 'At home', intervals: [{ ...session.intervals[0], actualReps: 40 }] }, 3)
  expect(addSession).not.toHaveBeenCalled()
})
it('keeps the draft and offers an explicit reload when the session changed elsewhere', async () => {
  updateSession.mockResolvedValue({ ok: false, conflict: true })
  render(<FreeTrainingForm session={session} />)
  fireEvent.change(screen.getByLabelText('Amount'), { target: { value: '40' } })
  fireEvent.click(screen.getByRole('button', { name: 'Save changes' }))
  await waitFor(() => expect(screen.getByText(/changed somewhere else/i)).toBeInTheDocument())
  // never silently overwrite, never navigate away
  expect(replace).not.toHaveBeenCalled()
  // the user's edit survives the conflict
  expect(screen.getByLabelText('Amount')).toHaveValue(40)
  fireEvent.click(screen.getByRole('button', { name: /reload the latest version/i }))
  expect(replace).toHaveBeenCalledWith('/history/free-1')
})

it('keeps edits available after a save failure', async () => {
  updateSession.mockResolvedValue({ ok: false, error: 'nope' })
  render(<FreeTrainingForm session={session} />)
  fireEvent.change(screen.getByLabelText('Amount'), { target: { value: '40' } })
  fireEvent.click(screen.getByRole('button', { name: 'Save changes' }))
  await waitFor(() => expect(screen.getByRole('button', { name: 'Save changes' })).toBeEnabled())
  expect(screen.getByLabelText('Amount')).toHaveValue(40)
  expect(replace).not.toHaveBeenCalled()
})

it('adds another exercise to the existing record', async () => {
  updateSession.mockResolvedValue({ ok: true, version: 4 })
  render(<FreeTrainingForm session={session} />)
  fireEvent.click(screen.getByRole('button', { name: 'Add exercise' }))
  fireEvent.change(screen.getAllByLabelText('Exercise name')[1]!, { target: { value: 'Plank' } })
  fireEvent.change(screen.getAllByLabelText('Amount')[1]!, { target: { value: '60' } })
  fireEvent.change(screen.getAllByLabelText('Unit')[1]!, { target: { value: 'seconds' } })
  fireEvent.click(screen.getByRole('button', { name: 'Save changes' }))
  await waitFor(() => expect(updateSession).toHaveBeenCalledWith('free-1', expect.objectContaining({ intervals: [session.intervals[0], expect.objectContaining({ title: 'Plank', actualDuration: 60, actualReps: undefined })] }), 3))
})

it('searches the library and saves a selected exercise reference with a new session', async () => {
  addSession.mockResolvedValue(true)
  render(<FreeTrainingForm />)
  fireEvent.click(screen.getByRole('button', { name: 'Choose from library' }))
  fireEvent.change(screen.getByPlaceholderText('Search exercises...'), { target: { value: 'Push' } })
  fireEvent.keyDown(screen.getByPlaceholderText('Search exercises...'), { key: 'Enter' })
  expect(addSession).not.toHaveBeenCalled()
  fireEvent.click(screen.getByRole('button', { name: /Push-ups.*strength/ }))
  expect(screen.getByLabelText('Exercise name')).toHaveValue('Push-ups')
  expect(screen.getByRole('img', { name: 'Push-ups' })).toHaveAttribute('src', 'https://example.com/push-ups.jpg')
  fireEvent.change(screen.getByLabelText('Amount'), { target: { value: '20' } })
  fireEvent.click(screen.getByRole('button', { name: 'Save training' }))
  await waitFor(() => expect(addSession).toHaveBeenCalledWith(expect.objectContaining({ intervals: [expect.objectContaining({ exerciseId: 'push-ups', title: 'Push-ups', actualReps: 20 })] })))
})

it('preserves a linked exercise when editing its reps', async () => {
  updateSession.mockResolvedValue({ ok: true, version: 4 })
  const linked = { ...session, intervals: [{ ...session.intervals[0]!, title: 'Push-ups', exerciseId: 'push-ups' }] }
  render(<FreeTrainingForm session={linked} />)
  expect(screen.getByRole('link', { name: /View exercise/ })).toHaveAttribute('href', '/exercises/push-ups')
  fireEvent.change(screen.getByLabelText('Amount'), { target: { value: '40' } })
  fireEvent.click(screen.getByRole('button', { name: 'Save changes' }))
  await waitFor(() => expect(updateSession).toHaveBeenCalledWith('free-1', expect.objectContaining({ intervals: [expect.objectContaining({ exerciseId: 'push-ups', actualReps: 40 })] }), 3))
})

it('clears a stale exercise reference when the name becomes free text', async () => {
  updateSession.mockResolvedValue({ ok: true, version: 4 })
  const linked = { ...session, intervals: [{ ...session.intervals[0]!, title: 'Push-ups', exerciseId: 'push-ups' }] }
  render(<FreeTrainingForm session={linked} />)
  fireEvent.change(screen.getByLabelText('Exercise name'), { target: { value: 'My variation' } })
  expect(screen.queryByRole('link', { name: /View exercise/ })).not.toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: 'Save changes' }))
  await waitFor(() => expect(updateSession).toHaveBeenCalledWith('free-1', expect.objectContaining({ intervals: [expect.objectContaining({ title: 'My variation', exerciseId: undefined })] }), 3))
})

it('adds 20 more reps to a stored total of 20 and saves 40 exactly once', async () => {
  updateSession.mockResolvedValue({ ok: true, version: 4 })
  render(<FreeTrainingForm session={session} />)
  fireEvent.change(screen.getByLabelText('Amount to add (reps)'), { target: { value: '20' } })
  expect(screen.getByText('20 + 20 = 40 reps')).toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: 'Add more' }))
  expect(screen.getByLabelText('Amount')).toHaveValue(40)
  // applying an increment writes nothing by itself
  expect(updateSession).not.toHaveBeenCalled()
  fireEvent.click(screen.getByRole('button', { name: 'Save changes' }))
  await waitFor(() => expect(replace).toHaveBeenCalledWith('/history/free-1'))
  // 40, never 60: the increment is applied to the draft and not replayed on save
  expect(updateSession).toHaveBeenCalledWith('free-1', { title: 'At home', intervals: [{ ...session.intervals[0], actualReps: 40 }] }, 3)
})

it('adds 15 more seconds to a stored total of 30 without converting units', async () => {
  const secondsSession: Session = {
    id: 'free-2', type: 'free', title: 'Plank', startedAt: 1000, version: 1,
    intervals: [{ intervalId: 'plank', title: 'Plank', type: 'work', plannedDuration: 0, actualDuration: 30, completed: true }],
  }
  updateSession.mockResolvedValue({ ok: true, version: 2 })
  render(<FreeTrainingForm session={secondsSession} />)
  fireEvent.change(screen.getByLabelText('Amount to add (seconds)'), { target: { value: '15' } })
  expect(screen.getByText('30 + 15 = 45 seconds')).toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: 'Add more' }))
  expect(screen.getByLabelText('Amount')).toHaveValue(45)
  fireEvent.click(screen.getByRole('button', { name: 'Save changes' }))
  await waitFor(() => expect(replace).toHaveBeenCalledWith('/history/free-2'))
  expect(updateSession).toHaveBeenCalledWith('free-2', expect.objectContaining({
    intervals: [expect.objectContaining({ actualDuration: 45, actualReps: undefined })],
  }), 1)
})

it('clears the pending increment when the unit changes and keeps the total', async () => {
  render(<FreeTrainingForm session={session} />)
  fireEvent.change(screen.getByLabelText('Amount to add (reps)'), { target: { value: '20' } })
  expect(screen.getByText('20 + 20 = 40 reps')).toBeInTheDocument()
  fireEvent.change(screen.getAllByLabelText('Unit')[0]!, { target: { value: 'seconds' } })
  expect(screen.queryByText('20 + 20 = 40 reps')).not.toBeInTheDocument()
  expect(screen.getByLabelText('Amount')).toHaveValue(20)
})

it('rejects an increment that is not a positive whole number and leaves the total alone', async () => {
  render(<FreeTrainingForm session={session} />)
  fireEvent.change(screen.getByLabelText('Amount to add (reps)'), { target: { value: '0' } })
  fireEvent.click(screen.getByRole('button', { name: 'Add more' }))
  expect(screen.getByRole('alert')).toHaveTextContent('Enter a whole number greater than zero to add.')
  expect(screen.getByLabelText('Amount')).toHaveValue(20)
  fireEvent.change(screen.getByLabelText('Amount to add (reps)'), { target: { value: '-5' } })
  fireEvent.click(screen.getByRole('button', { name: 'Add more' }))
  expect(screen.getByLabelText('Amount')).toHaveValue(20)
})

it('refuses an increment that overflows the total limit', async () => {
  const bigSession: Session = {
    ...session,
    intervals: [{ ...session.intervals[0]!, actualReps: 99990 }],
  }
  render(<FreeTrainingForm session={bigSession} />)
  fireEvent.change(screen.getByLabelText('Amount to add (reps)'), { target: { value: '20' } })
  fireEvent.click(screen.getByRole('button', { name: 'Add more' }))
  expect(screen.getByRole('alert')).toHaveTextContent('That total is too large.')
  expect(screen.getByLabelText('Amount')).toHaveValue(99990)
})

it('Enter in the increment field adds to the total instead of submitting the form', async () => {
  render(<FreeTrainingForm session={session} />)
  const incrementField = screen.getByLabelText('Amount to add (reps)')
  fireEvent.change(incrementField, { target: { value: '20' } })
  fireEvent.keyDown(incrementField, { key: 'Enter' })
  expect(screen.getByLabelText('Amount')).toHaveValue(40)
  expect(updateSession).not.toHaveBeenCalled()
  expect(replace).not.toHaveBeenCalled()
})

