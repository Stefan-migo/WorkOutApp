import type { Meta, StoryObj } from '@storybook/nextjs-vite'
import WhatYouTrained from './WhatYouTrained'
import type { CompletedInterval, Session } from '@/types/workout'

const meta = {
  title: 'Stats/WhatYouTrained',
  component: WhatYouTrained,
  // Narrow viewport first: this section is the one most likely to overflow on a phone.
  decorators: [(Story) => <main className="mx-auto max-w-md p-4 sm:max-w-4xl sm:p-16"><Story /></main>],
} satisfies Meta<typeof WhatYouTrained>

export default meta
type Story = StoryObj<typeof meta>

const timeZone = 'America/Argentina/Buenos_Aires'
const start = Date.parse('2026-12-03T12:00:00-03:00')

function interval(overrides: Partial<CompletedInterval> & { title: string }): CompletedInterval {
  return {
    intervalId: `i-${overrides.title}`,
    type: 'work',
    plannedDuration: 0,
    actualDuration: 0,
    completed: true,
    ...overrides,
  }
}

const sessions: Session[] = [
  {
    id: 'log-1',
    type: 'workout',
    workoutId: 'w1',
    title: 'Push day',
    startedAt: start,
    intervals: [
      interval({ title: 'Bench Press', exerciseId: 'ex1', actualReps: 3, weight: 120, actualDuration: 45 }),
      interval({ title: 'Bench Press', exerciseId: 'ex1', actualReps: 12, weight: 80 }),
      interval({ title: 'Overhead Press', exerciseId: 'ex2', actualReps: 8, weight: 40, actualDuration: 60 }),
    ],
  },
  {
    id: 'log-2',
    type: 'free',
    title: 'At the park',
    startedAt: start - 86_400_000,
    intervals: [interval({ title: 'Pull-up', actualReps: 30, amountKind: 'accumulated' })],
  },
]

export const WithActivity: Story = {
  args: { sessions, timeZone },
}

export const EmptyPeriod: Story = {
  args: { sessions: [], timeZone },
}
