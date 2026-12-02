import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import '@testing-library/jest-dom/vitest'
import NewSequencePage from '../page'
import type { Workout } from '@/types/workout'

const { saveSequence, push, data } = vi.hoisted(() => ({ saveSequence: vi.fn(), push: vi.fn(), data: { workouts: [] as Workout[], isLoading: false } }))
vi.mock('@/hooks/useSequences', () => ({ useSequences: () => ({ saveSequence }) }))
vi.mock('@/context/WorkoutContext', () => ({ useWorkoutContext: () => data }))
vi.mock('next/navigation', () => ({ useRouter: () => ({ push }) }))
beforeEach(() => {
  vi.clearAllMocks()
  data.isLoading = false
  data.workouts = ['Warm-up', 'Strength'].map((title, index) => ({ id: `w${index}`, title, createdAt: 1, updatedAt: 1, intervals: [{ id: `i${index}`, title: 'Work', type: 'work', duration: 60 }] }))
})
afterEach(cleanup)
function fill() {
  fireEvent.change(screen.getByLabelText('Sequence name'), { target: { value: 'Morning session' } })
  fireEvent.click(screen.getByRole('checkbox', { name: /Warm-up/ }))
  fireEvent.click(screen.getByRole('checkbox', { name: /Strength/ }))
}
it('requires a name and workout, saves the chosen order and repeats, then returns to the list', async () => {
  saveSequence.mockResolvedValue(true)
  render(<NewSequencePage />)
  expect(screen.getByRole('button', { name: 'Save sequence' })).toBeDisabled()
  fill()
  fireEvent.click(screen.getByRole('button', { name: 'Move Strength up' }))
  fireEvent.change(screen.getByLabelText('Repeat sequence'), { target: { value: '2' } })
  fireEvent.click(screen.getByRole('button', { name: 'Save sequence' }))
  await waitFor(() => expect(push).toHaveBeenCalledWith('/sequences'))
  expect(saveSequence).toHaveBeenCalledWith(expect.objectContaining({ title: 'Morning session', workoutIds: ['w1', 'w0'], repeatCount: 2 }))
})
it('keeps selection when filtering and lets a user remove a selected workout', () => {
  render(<NewSequencePage />)
  fill()
  fireEvent.change(screen.getByRole('searchbox', { name: 'Search workouts' }), { target: { value: 'Strength' } })
  expect(screen.queryByRole('checkbox', { name: /Warm-up/ })).not.toBeInTheDocument()
  expect(screen.getByRole('checkbox', { name: /Strength/ })).toBeChecked()
  fireEvent.click(screen.getByRole('button', { name: 'Remove Warm-up' }))
  expect(screen.queryByRole('button', { name: 'Remove Warm-up' })).not.toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Move Strength up' })).toBeDisabled()
})
it.each(['0', '100', '1.5', ''])('rejects invalid repeat count %s', (repeat) => {
  render(<NewSequencePage />)
  fill()
  fireEvent.change(screen.getByLabelText('Repeat sequence'), { target: { value: repeat } })
  expect(screen.getByRole('button', { name: 'Save sequence' })).toBeDisabled()
  expect(screen.getByText('Choose a whole number from 1 to 99.')).toBeInTheDocument()
})
it('preserves the draft after failure and retries with the same identity', async () => {
  saveSequence.mockResolvedValueOnce(false).mockResolvedValueOnce(true)
  render(<NewSequencePage />)
  fill()
  fireEvent.click(screen.getByRole('button', { name: 'Save sequence' }))
  await screen.findByRole('alert')
  expect(screen.getByLabelText('Sequence name')).toHaveValue('Morning session')
  fireEvent.click(screen.getByRole('button', { name: 'Save sequence' }))
  await waitFor(() => expect(push).toHaveBeenCalledWith('/sequences'))
  expect(saveSequence.mock.calls[1]![0].id).toBe(saveSequence.mock.calls[0]![0].id)
})
it('locks inputs and blocks repeated submissions while saving', async () => {
  let resolve!: (saved: boolean) => void
  saveSequence.mockImplementation(() => new Promise<boolean>((done) => { resolve = done }))
  render(<NewSequencePage />)
  fill()
  fireEvent.click(screen.getByRole('button', { name: 'Save sequence' }))
  expect(screen.getByLabelText('Sequence name')).toBeDisabled()
  expect(screen.getByRole('button', { name: 'Saving…' })).toBeDisabled()
  expect(saveSequence).toHaveBeenCalledTimes(1)
  await act(async () => { resolve(true) })
})
it('explains how to get started without saved workouts', () => {
  data.workouts = []
  render(<NewSequencePage />)
  expect(screen.getByRole('link', { name: 'Create a workout' })).toHaveAttribute('href', '/workouts/new')
  expect(within(screen.getByRole('region', { name: '2. Choose and order workouts' })).getByText(/Choose a workout from the list/)).toBeInTheDocument()
})
