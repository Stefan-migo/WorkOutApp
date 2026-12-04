import { describe, it, expect, afterEach, vi } from 'vitest'
import { render, screen, cleanup } from '@testing-library/react'
import '@testing-library/jest-dom/vitest'
import StatsDashboard from '../StatsDashboard'
import type { Session } from '@/types/workout'

// ponytail: mock supabase client + auth to avoid env vars and provider requirements
const mockData = { data: [], error: null }
// The session history now pages with two .order() calls plus .range(), so a
// single-shot stub is not enough: this result is both chainable and awaitable.
function queryResult(): any {
  return {
    data: [],
    error: null,
    order: () => queryResult(),
    range: () => queryResult(),
    single: () => queryResult(),
    maybeSingle: () => queryResult(),
    then: (resolve: (value: unknown) => unknown, reject?: (reason: unknown) => unknown) =>
      Promise.resolve({ data: [], error: null }).then(resolve, reject),
  }
}
vi.mock('@/lib/supabase/client', () => ({
  createClient: vi.fn(() => ({
    from: vi.fn(() => ({
      select: vi.fn(() => ({
        eq: vi.fn(() => ({
          order: vi.fn(() => queryResult()),
          single: vi.fn(() => mockData),
          maybeSingle: vi.fn(() => mockData),
        })),
        or: vi.fn(() => ({
          order: vi.fn(() => mockData),
        })),
      })),
      insert: vi.fn(() => mockData),
      upsert: vi.fn(() => mockData),
      delete: vi.fn(() => ({
        eq: vi.fn(() => mockData),
      })),
    })),
    storage: {
      from: vi.fn(() => ({
        upload: vi.fn(() => mockData),
        getPublicUrl: vi.fn(() => ({ data: { publicUrl: '' } })),
        remove: vi.fn(() => mockData),
        list: vi.fn(() => mockData),
      })),
    },
    auth: {
      getSession: vi.fn(() => ({ data: { session: null } })),
      onAuthStateChange: vi.fn(() => ({ data: { subscription: { unsubscribe: vi.fn() } } })),
      signInWithPassword: vi.fn(() => mockData),
      signUp: vi.fn(() => mockData),
      signOut: vi.fn(),
    },
  })),
}))

vi.mock('@/context/AuthContext', () => ({
  useAuth: () => ({
    user: { id: 'test-user' },
    loading: false,
    signIn: vi.fn(),
    signUp: vi.fn(),
    signOut: vi.fn(),
  }),
}))

afterEach(cleanup)

function session(overrides: Partial<Session> & { startedAt: number }): Session {
  return {
    id: `s-${Math.random().toString(36).slice(2, 8)}`,
    type: 'workout',
    workoutId: 'w1',
    intervals: [],
    ...overrides,
  }
}

function interval(actual: number, type: 'work' | 'rest' | 'prepare' | 'cooldown' = 'work') {
  return {
    intervalId: 'i1',
    title: type === 'work' ? 'Work' : 'Rest',
    type,
    plannedDuration: actual,
    actualDuration: actual,
    completed: true,
  }
}

describe('StatsDashboard', () => {
  describe('empty state', () => {
    it('shows empty message and link to /workouts when no sessions', () => {
      render(<StatsDashboard sessions={[]} />)

      expect(screen.getByText('Complete your first workout to see your progress here.')).toBeInTheDocument()
      const link = screen.getByRole('link', { name: /browse workouts/i })
      expect(link).toHaveAttribute('href', '/workouts')
    })

    it('does not show populated content in empty state', () => {
      render(<StatsDashboard sessions={[]} />)

      expect(screen.queryByText('Volume per Week')).not.toBeInTheDocument()
      expect(screen.queryByText('Work time share')).not.toBeInTheDocument()
      expect(screen.queryByText('Consistency')).not.toBeInTheDocument()
      expect(screen.queryByText('Personal Records')).not.toBeInTheDocument()
    })
  })

  describe('header', () => {
    it('shows the stats heading and current-week summary', () => {
      render(
        <StatsDashboard
          sessions={[
            session({ startedAt: Date.now(), intervals: [interval(600)] }),
          ]}
        />,
      )

      expect(screen.getByText('Performance Stats')).toBeInTheDocument()
      expect(screen.getByText('Sessions this week')).toBeInTheDocument()
    })

    it('shows Export CSV button', () => {
      render(
        <StatsDashboard
          sessions={[
            session({ startedAt: Date.now(), intervals: [interval(600)] }),
          ]}
        />,
      )

      expect(screen.getByRole('button', { name: /export json/i })).toBeInTheDocument()
    })
  })

  describe('bento grid sections', () => {
    it('renders Volume per Week section with bars', () => {
      render(
        <StatsDashboard
          sessions={[
            session({ startedAt: Date.now(), intervals: [interval(600)] }),
          ]}
        />,
      )

      expect(screen.getByText('Volume per Week')).toBeInTheDocument()
      expect(screen.getAllByText('10:00').length).toBeGreaterThan(0)
    })

    it('shows measured work share without labeling it as RPE', () => {
      render(
        <StatsDashboard
          sessions={[
            session({ startedAt: Date.now(), intervals: [interval(600)] }),
          ]}
        />,
      )

      expect(screen.getByText('Work time share')).toBeInTheDocument()
      expect(screen.getByText('100%')).toBeInTheDocument()
    })

    it('renders Consistency heatmap with day labels', () => {
      render(
        <StatsDashboard
          sessions={[
            session({ startedAt: Date.now(), intervals: [interval(600)] }),
          ]}
        />,
      )

      expect(screen.getByText('Consistency')).toBeInTheDocument()
      expect(screen.getByText('Mon')).toBeInTheDocument()
      expect(screen.getByText('Sun')).toBeInTheDocument()
    })

    it('renders Personal Records section with empty states when no rep data', () => {
      render(
        <StatsDashboard
          sessions={[
            session({ startedAt: Date.now(), intervals: [interval(600)] }),
          ]}
        />,
      )

      expect(screen.getByText('Personal Records')).toBeInTheDocument()
      expect(screen.getByText(/No strength PRs yet/i)).toBeInTheDocument()
      expect(screen.getByText(/No cardio PRs yet/i)).toBeInTheDocument()
    })

    it('shows strength PR rows from completed rep intervals', () => {
      render(
        <StatsDashboard
          sessions={[
            session({
              startedAt: Date.now(),
              intervals: [
                {
                  intervalId: 'r1',
                  title: 'Bench Press',
                  type: 'work',
                  plannedDuration: 0,
                  actualDuration: 0,
                  completed: true,
                  actualReps: 10,
                  weight: 80,
                },
              ],
            }),
          ]}
        />,
      )

      expect(screen.getByText('Bench Press')).toBeInTheDocument()
      expect(screen.getByText('80 kg · × 10 · e1RM 107')).toBeInTheDocument()
    })
  })

  describe('heatmap', () => {
    it('renders 28 cells (4 weeks × 7 days)', () => {
      render(
        <StatsDashboard
          sessions={[
            session({ startedAt: Date.now(), intervals: [interval(600)] }),
          ]}
        />,
      )

      // Heatmap grid has 28 cells inside the Consistency card
      // Use a broader approach
      const consistencyCard = screen.getByText('Consistency').closest('.glass-card')
      const heatmapCells = consistencyCard?.querySelectorAll('.grid > div')
      expect(heatmapCells?.length).toBe(28)
    })
  })

  describe('formatDuration and formatHours', () => {
    it('formatHours returns correct string', async () => {
      const { formatHours } = await import('../StatsDashboard')
      expect(formatHours(3600)).toBe('1.0h')
      expect(formatHours(5400)).toBe('1.5h')
      expect(formatHours(900)).toBe('0.3h')
    })

    it('formatDuration returns mm:ss format', async () => {
      const { formatDuration } = await import('@/lib/format')
      expect(formatDuration(65)).toBe('1:05')
      expect(formatDuration(3600)).toBe('60:00')
      expect(formatDuration(30)).toBe('0:30')
    })
  })
})
