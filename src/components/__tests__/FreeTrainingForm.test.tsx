import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import '@testing-library/jest-dom/vitest'
import FreeTrainingForm from '../FreeTrainingForm'
import type { Session } from '@/types/workout'

const { updateSession, addSession, replace } = vi.hoisted(() => ({ updateSession: vi.fn(), addSession: vi.fn(), replace: vi.fn() }))
vi.mock('next/navigation', () => ({ useRouter: () => ({ replace }) }))
vi.mock('@/hooks/useSessions', () => ({ useSessions: () => ({ updateSession, addSession, error: null }) }))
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
