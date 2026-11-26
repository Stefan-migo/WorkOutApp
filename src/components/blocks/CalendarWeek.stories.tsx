import type { Meta, StoryObj } from '@storybook/nextjs-vite'
import { fn } from 'storybook/test'
import { CalendarWeek } from './CalendarWeek'
import {
  MOCK_EMPTY_WEEK_PLAN,
  MOCK_PROGRAM_TEMPLATES,
  MOCK_SEQUENCES,
  MOCK_WEEK_PLAN,
  MOCK_WEEK_PLANS,
  MOCK_WORKOUTS,
} from './mock-data'

const meta = {
  title: 'Blocks/CalendarWeek',
  component: CalendarWeek,
  tags: ['autodocs'],
  parameters: {
    layout: 'fullscreen',
    backgrounds: { default: 'app' },
    a11y: { test: 'error' },
  },
  // Landmark shell: the isolated story canvas has no landmarks, so axe's
  // region rule flags bare div content (Blocks precedent).
  decorators: [(Story) => <main><Story /></main>],
  args: {
    weekStart: '2026-06-29',
    weekPlan: MOCK_WEEK_PLAN,
    weekPlans: MOCK_WEEK_PLANS,
    workouts: MOCK_WORKOUTS,
    sequences: MOCK_SEQUENCES,
    templates: MOCK_PROGRAM_TEMPLATES,
    todayIso: '2026-06-30',
    onNavigate: fn(),
    onAssign: fn(),
    onClear: fn(),
    onStartWorkout: fn(),
    onSaveTemplate: fn(),
    onSaveWeekPlan: fn(),
    onDeleteTemplate: fn(),
  },
} satisfies Meta<typeof CalendarWeek>

export default meta
type Story = StoryObj<typeof meta>

// Full current /calendar layout: header, 7 day rows, today's focus, and the
// month overview sidebar (desktop + collapsed <details> on mobile).
export const Desktop: Story = {}

// SB 10 story-level viewport: mobile1 = Small mobile 320x568.
export const Mobile: Story = {
  globals: {
    viewport: { value: 'mobile1' },
  },
}

// All-null plan: rest rows everywhere, today's focus in its rest state.
export const EmptyWeek: Story = {
  args: {
    weekPlan: MOCK_EMPTY_WEEK_PLAN,
  },
}

// Friday references workout id 'missing', so its row shows the "(deleted)"
// state — pinned as today so the accent ring draws the eye to it.
export const DeletedAssignment: Story = {
  args: {
    todayIso: '2026-07-03',
  },
}

// Mobile month grid expanded — the same view users get on small screens.
export const MonthDetailOpen: Story = {
  globals: {
    viewport: { value: 'mobile1' },
  },
  play: async ({ canvasElement }) => {
    const summary = canvasElement.querySelector<HTMLElement>(
      'details.md\\:hidden > summary',
    )
    if (summary) summary.click()
  },
}
