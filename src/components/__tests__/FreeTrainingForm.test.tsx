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
const session: Session = { id: 'free-1', type: 'free', title: 'At home', startedAt: 1000, intervals: [{ intervalId: 'squats', title: 'Squats', type: 'work', plannedDuration: 0, actualDuration: 0, actualReps: 20, completed: true, notes: 'Keep this note' }] }
beforeEach(() => { vi.clearAllMocks() })
afterEach(cleanup)
it('changes 20 reps to 40 in the same session while preserving exercise metadata', async () => {
  updateSession.mockResolvedValue(true)
  render(<FreeTrainingForm session={session} />)
  fireEvent.change(screen.getByLabelText('Amount'), { target: { value: '40' } })
  fireEvent.click(screen.getByRole('button', { name: 'Save changes' }))
  await waitFor(() => expect(replace).toHaveBeenCalledWith('/history/free-1'))
  expect(updateSession).toHaveBeenCalledWith('free-1', { title: 'At home', intervals: [{ ...session.intervals[0], actualReps: 40 }] })
  expect(addSession).not.toHaveBeenCalled()
})
it('keeps edits available after a save failure', async () => {
  updateSession.mockResolvedValue(false)
  render(<FreeTrainingForm session={session} />)
  fireEvent.change(screen.getByLabelText('Amount'), { target: { value: '40' } })
  fireEvent.click(screen.getByRole('button', { name: 'Save changes' }))
  await waitFor(() => expect(screen.getByRole('button', { name: 'Save changes' })).toBeEnabled())
  expect(screen.getByLabelText('Amount')).toHaveValue(40)
  expect(replace).not.toHaveBeenCalled()
})

it('adds another exercise to the existing record', async () => {
  updateSession.mockResolvedValue(true)
  render(<FreeTrainingForm session={session} />)
  fireEvent.click(screen.getByRole('button', { name: 'Add exercise' }))
  fireEvent.change(screen.getAllByLabelText('Exercise name')[1]!, { target: { value: 'Plank' } })
  fireEvent.change(screen.getAllByLabelText('Amount')[1]!, { target: { value: '60' } })
  fireEvent.change(screen.getAllByLabelText('Unit')[1]!, { target: { value: 'seconds' } })
  fireEvent.click(screen.getByRole('button', { name: 'Save changes' }))
  await waitFor(() => expect(updateSession).toHaveBeenCalledWith('free-1', expect.objectContaining({ intervals: [session.intervals[0], expect.objectContaining({ title: 'Plank', actualDuration: 60, actualReps: undefined })] })))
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
  updateSession.mockResolvedValue(true)
  const linked = { ...session, intervals: [{ ...session.intervals[0]!, title: 'Push-ups', exerciseId: 'push-ups' }] }
  render(<FreeTrainingForm session={linked} />)
  expect(screen.getByRole('link', { name: /View exercise/ })).toHaveAttribute('href', '/exercises/push-ups')
  fireEvent.change(screen.getByLabelText('Amount'), { target: { value: '40' } })
  fireEvent.click(screen.getByRole('button', { name: 'Save changes' }))
  await waitFor(() => expect(updateSession).toHaveBeenCalledWith('free-1', expect.objectContaining({ intervals: [expect.objectContaining({ exerciseId: 'push-ups', actualReps: 40 })] })))
})

it('clears a stale exercise reference when the name becomes free text', async () => {
  updateSession.mockResolvedValue(true)
  const linked = { ...session, intervals: [{ ...session.intervals[0]!, title: 'Push-ups', exerciseId: 'push-ups' }] }
  render(<FreeTrainingForm session={linked} />)
  fireEvent.change(screen.getByLabelText('Exercise name'), { target: { value: 'My variation' } })
  expect(screen.queryByRole('link', { name: /View exercise/ })).not.toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: 'Save changes' }))
  await waitFor(() => expect(updateSession).toHaveBeenCalledWith('free-1', expect.objectContaining({ intervals: [expect.objectContaining({ title: 'My variation', exerciseId: undefined })] })))
})
