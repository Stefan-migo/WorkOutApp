import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import '@testing-library/jest-dom/vitest'
import VolumeChart from '../VolumeChart'

const buckets = [
  { weekLabel: '2026-W48', totalSeconds: 600, sessions: 2, reps: 13 },
  { weekLabel: '2026-W49', totalSeconds: 1200, sessions: 3, reps: 27 },
  { weekLabel: '2026-W50', totalSeconds: 0, sessions: 0, reps: 0 },
  { weekLabel: '2026-W51', totalSeconds: 300, sessions: 1, reps: 8 },
]

afterEach(cleanup)

describe('VolumeChart', () => {
  it('shows measured duration values for each week', () => {
    render(<VolumeChart weeklyVolume={buckets} timeZone="UTC" />)
    fireEvent.change(screen.getByRole('combobox', { name: /weekly metric/i }), { target: { value: 'time' } })
    expect(screen.getByText('10:00')).toBeInTheDocument()
    expect(screen.getByText('20:00')).toBeInTheDocument()
    expect(screen.getByText('0:00')).toBeInTheDocument()
    expect(screen.getByText('5:00')).toBeInTheDocument()
    expect(screen.getByText(/measured duration only/i)).toBeInTheDocument()
  })

  it('shows training evidence session counts for each week', () => {
    render(<VolumeChart weeklyVolume={buckets} timeZone="UTC" />)
    fireEvent.change(screen.getByRole('combobox', { name: /weekly metric/i }), { target: { value: 'sessions' } })
    expect(screen.getByText('2')).toBeInTheDocument()
    expect(screen.getByText('3')).toBeInTheDocument()
    expect(screen.getByText('1')).toBeInTheDocument()
    expect(screen.getByText(/logs with training evidence/i)).toBeInTheDocument()
  })

  it('shows performed repetition counts for each week', () => {
    render(<VolumeChart weeklyVolume={buckets} timeZone="UTC" />)
    fireEvent.change(screen.getByRole('combobox', { name: /weekly metric/i }), { target: { value: 'reps' } })
    expect(screen.getByText('13')).toBeInTheDocument()
    expect(screen.getByText('27')).toBeInTheDocument()
    expect(screen.getByText('8')).toBeInTheDocument()
    expect(screen.getByText(/reps actually performed/i)).toBeInTheDocument()
  })

  it('switches metric values without changing week order or window label', () => {
    render(<VolumeChart weeklyVolume={buckets} timeZone="UTC" />)
    const chart = screen.getByRole('region', { name: /weekly volume/i })
    const initialLabel = within(chart).getByText(/showing 4 weeks/i).textContent
    const initialBars = within(chart).getAllByRole('img').map((bar) => bar.getAttribute('aria-label')?.split(':')[0])
    fireEvent.change(within(chart).getByRole('combobox', { name: /weekly metric/i }), { target: { value: 'reps' } })
    expect(within(chart).getByText('13')).toBeInTheDocument()
    expect(within(chart).getByText(/showing 4 weeks/i)).toHaveTextContent(initialLabel!)
    expect(within(chart).getAllByRole('img').map((bar) => bar.getAttribute('aria-label')?.split(':')[0])).toEqual(initialBars)
  })

  it('exposes values as text and makes named bars keyboard reachable', () => {
    render(<VolumeChart weeklyVolume={buckets} timeZone="UTC" />)
    const control = screen.getByRole('combobox', { name: /weekly metric/i })
    expect(control).toBeInTheDocument()
    expect(screen.getByText('10:00')).toBeInTheDocument()
    expect(screen.getByRole('img', { name: /nov 23.*10 minutes/i })).toBeInTheDocument()
    expect(screen.getByRole('img', { name: /nov 30.*20 minutes/i })).toHaveAttribute('tabindex', '0')
  })

  it('labels the plotted range and matches the number of bars', () => {
    render(<VolumeChart weeklyVolume={buckets} timeZone="UTC" />)
    const chart = screen.getByRole('region', { name: /weekly volume/i })
    expect(within(chart).getByText(/showing 4 weeks: nov 23 – dec 14/i)).toBeInTheDocument()
    expect(within(chart).getAllByRole('img')).toHaveLength(4)
  })

  it('renders a distinct empty state for an all-zero window', () => {
    render(<VolumeChart weeklyVolume={buckets.map((bucket) => ({ ...bucket, totalSeconds: 0, sessions: 0, reps: 0 }))} timeZone="UTC" />)
    expect(screen.getByText(/no activity in this window/i)).toBeInTheDocument()
    expect(screen.queryAllByRole('img')).toHaveLength(0)
  })
})
