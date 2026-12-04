import { describe, it, expect, afterEach } from 'vitest'
import { render, screen, cleanup, within } from '@testing-library/react'
import '@testing-library/jest-dom/vitest'
import WhatYouTrained from '../WhatYouTrained'
import type { CompletedInterval, Session } from '@/types/workout'

const ZONE = 'America/Argentina/Buenos_Aires'
const start = Date.parse('2026-12-03T12:00:00-03:00')

function interval(overrides: Partial<CompletedInterval> & { title: string }): CompletedInterval {
  return {
    intervalId: `i-${Math.random().toString(36).slice(2, 8)}`,
    type: 'work',
    plannedDuration: 0,
    actualDuration: 0,
    completed: true,
    ...overrides,
  }
}

function session(overrides: Partial<Session> & { startedAt: number }): Session {
  return {
    id: `s-${Math.random().toString(36).slice(2, 8)}`,
    type: 'workout',
    intervals: [],
    ...overrides,
  }
}

afterEach(cleanup)

describe('WhatYouTrained', () => {
  it('lists performed routines with their count, last date and a link', () => {
    render(
      <WhatYouTrained
        timeZone={ZONE}
        sessions={[
          session({ type: 'workout', workoutId: 'w1', title: 'Push day', startedAt: start - 86_400_000 }),
          session({ type: 'workout', workoutId: 'w1', title: 'Push day', startedAt: start }),
        ]}
      />,
    )

    const section = screen.getByRole('region', { name: /what you trained/i })
    expect(within(section).getByText(/2 sessions/)).toBeInTheDocument()
    expect(within(section).getByText(/last Dec 3/)).toBeInTheDocument()
    expect(within(section).getByRole('link', { name: 'Push day' })).toHaveAttribute('href', '/workouts/w1')
  })

  it('shows exercise frequency and quantities with links to the logs', () => {
    render(
      <WhatYouTrained
        timeZone={ZONE}
        sessions={[
          session({ id: 'log-1', startedAt: start, intervals: [interval({ title: 'Squat', actualReps: 10, weight: 100, actualDuration: 60 })] }),
        ]}
      />,
    )

    const section = screen.getByRole('region', { name: /progress by exercise/i })
    expect(within(section).getByText('Squat')).toBeInTheDocument()
    // the accumulated total and the single-set mark both mention the reps
expect(within(section).getAllByText(/10 reps/).length).toBeGreaterThan(0)
    expect(within(section).getByRole('link', { name: /last log/i })).toHaveAttribute('href', '/history/log-1')
  })

  it('shows a confirmed set mark with its own date and link, not as a session total', () => {
    render(
      <WhatYouTrained
        timeZone={ZONE}
        sessions={[
          session({ id: 'log-mark', startedAt: start, intervals: [interval({ title: 'Bench Press', actualReps: 3, weight: 120 })] }),
        ]}
      />,
    )

    expect(screen.getByText(/Best set:/)).toBeInTheDocument()
    expect(screen.getByText(/120 kg × 3 reps/)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /see that log/i })).toHaveAttribute('href', '/history/log-mark')
  })

  it('never treats a free accumulated total as a confirmed set mark', () => {
    render(
      <WhatYouTrained
        timeZone={ZONE}
        sessions={[
          session({ type: 'free', startedAt: start, intervals: [interval({ title: 'Push-up', actualReps: 40, amountKind: 'accumulated' })] }),
        ]}
      />,
    )

    expect(screen.getByText(/40 reps/)).toBeInTheDocument()
    expect(screen.queryByText(/Best set:/)).not.toBeInTheDocument()
  })

  it('renders a distinct empty message when the period has no activity', () => {
    render(<WhatYouTrained timeZone={ZONE} sessions={[]} />)
    expect(screen.getByText(/no activity in this period/i)).toBeInTheDocument()
  })
})
