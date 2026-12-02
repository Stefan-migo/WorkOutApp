import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import '@testing-library/jest-dom/vitest'
import { ExerciseCamera } from '../ExerciseCamera'

const { createRecorder } = vi.hoisted(() => ({ createRecorder: vi.fn() }))
vi.mock('@/lib/exercise-recording', async (importOriginal) => ({
  ...await importOriginal<typeof import('@/lib/exercise-recording')>(),
  createExerciseRecorder: createRecorder,
}))
beforeEach(() => { vi.useFakeTimers(); vi.clearAllMocks() })
afterEach(() => { cleanup(); vi.useRealTimers(); vi.unstubAllGlobals() })

it('allows up to 30 seconds while keeping the initial recording length at 10 seconds', () => {
  render(<ExerciseCamera onCapture={vi.fn()} onCancel={vi.fn()} />)
  expect(screen.getByLabelText('Recording length')).toHaveValue('10')
  expect(screen.getByRole('option', { name: '30 s' })).toBeInTheDocument()
  expect(screen.queryByRole('option', { name: '31 s' })).not.toBeInTheDocument()
  fireEvent.change(screen.getByLabelText('Recording length'), { target: { value: '30' } })
  expect(screen.getByLabelText('Recording length')).toHaveValue('30')
})

it('records the entire selected 30 seconds and stops automatically', async () => {
  const onCapture = vi.fn()
  const recorder = {
    state: 'inactive', mimeType: 'video/webm',
    onstop: null as (() => void) | null,
    ondataavailable: null as ((event: { data: Blob }) => void) | null,
    start: vi.fn(() => { recorder.state = 'recording' }),
    stop: vi.fn(() => {
      recorder.state = 'inactive'
      recorder.ondataavailable?.({ data: new Blob(['clip'], { type: 'video/webm' }) })
      recorder.onstop?.()
    }),
  }
  createRecorder.mockReturnValue(recorder)
  vi.stubGlobal('MediaRecorder', class {})
  vi.stubGlobal('navigator', { mediaDevices: { getUserMedia: vi.fn(async () => ({ getTracks: () => [{ stop: vi.fn() }] })) } })
  render(<ExerciseCamera onCapture={onCapture} onCancel={vi.fn()} />)
  fireEvent.change(screen.getByLabelText('Recording length'), { target: { value: '30' } })
  fireEvent.change(screen.getByLabelText('Countdown'), { target: { value: '3' } })
  await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Enable camera' })) })
  fireEvent.playing(screen.getByLabelText('Camera preview'))
  fireEvent.click(screen.getByRole('button', { name: 'Start countdown' }))
  act(() => { vi.advanceTimersByTime(3000) })
  expect(recorder.start).toHaveBeenCalledTimes(1)
  act(() => { vi.advanceTimersByTime(29999) })
  expect(recorder.stop).not.toHaveBeenCalled()
  act(() => { vi.advanceTimersByTime(1) })
  expect(recorder.stop).toHaveBeenCalledTimes(1)
  expect(onCapture).toHaveBeenCalledWith(expect.any(File), 30)
})
