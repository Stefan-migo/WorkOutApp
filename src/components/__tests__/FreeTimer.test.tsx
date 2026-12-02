import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import '@testing-library/jest-dom/vitest'
import { FreeCountdown, FreeStopwatch } from '../FreeTimer'

vi.mock('@/hooks/useBeep', () => ({ useBeep: () => ({ beep, unlock: vi.fn() }) }))
const beep = vi.fn()
beforeEach(() => { vi.useFakeTimers(); beep.mockClear() })
afterEach(() => { cleanup(); vi.useRealTimers() })

describe('free clocks', () => {
  it('counts down, pauses, continues and announces completion once', () => {
    render(<FreeCountdown />)
    fireEvent.change(screen.getByLabelText('Minutes'), { target: { value: '0' } })
    fireEvent.change(screen.getByLabelText('Seconds'), { target: { value: '3' } })
    fireEvent.click(screen.getByRole('button', { name: 'Start' }))
    act(() => { vi.advanceTimersByTime(1000) })
    expect(screen.getByRole('timer')).toHaveTextContent('00:02')
    fireEvent.click(screen.getByRole('button', { name: 'Pause' }))
    act(() => { vi.advanceTimersByTime(5000) })
    expect(screen.getByRole('timer')).toHaveTextContent('00:02')
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }))
    act(() => { vi.advanceTimersByTime(2000) })
    expect(screen.getByRole('status')).toHaveTextContent('Time’s up!')
    expect(beep).toHaveBeenCalledTimes(1)
    fireEvent.click(screen.getByRole('button', { name: 'Reset' }))
    expect(screen.getByRole('timer')).toHaveTextContent('00:03')
  })
  it('rejects a zero or invalid countdown', () => {
    render(<FreeCountdown />)
    fireEvent.change(screen.getByLabelText('Minutes'), { target: { value: '0' } })
    expect(screen.getByRole('button', { name: 'Start' })).toBeDisabled()
    fireEvent.change(screen.getByLabelText('Seconds'), { target: { value: '60' } })
    expect(screen.getByRole('button', { name: 'Start' })).toBeDisabled()
  })
  it('preserves stopwatch elapsed time across pause and continue and clears it on reset', () => {
    render(<FreeStopwatch />)
    fireEvent.click(screen.getByRole('button', { name: 'Start' }))
    act(() => { vi.advanceTimersByTime(2500) })
    fireEvent.click(screen.getByRole('button', { name: 'Pause' }))
    expect(screen.getByRole('timer')).toHaveTextContent('00:02.5')
    act(() => { vi.advanceTimersByTime(5000) })
    expect(screen.getByRole('timer')).toHaveTextContent('00:02.5')
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }))
    act(() => { vi.advanceTimersByTime(1000) })
    expect(screen.getByRole('timer')).toHaveTextContent('00:03.5')
    fireEvent.click(screen.getByRole('button', { name: 'Reset' }))
    expect(screen.getByRole('timer')).toHaveTextContent('00:00.0')
  })
})
