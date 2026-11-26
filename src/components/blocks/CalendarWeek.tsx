'use client'

import { useMemo, useState } from 'react'
import type { DayAssignment, ProgramTemplate, Sequence, WeekPlan, Workout } from '@/types/workout'
import {
  buildMonthMatrix,
  deriveNextUp,
  deriveTypeLabel,
  formatWeekRange,
  getDayOfWeek,
  getMonday,
  nextWeek,
  previousWeek,
  weekOfDate,
} from '@/lib/calendar-utils'
import { formatDuration } from '@/lib/format'
import { CalendarHeader } from '@/components/CalendarHeader'
import { MonthOverview } from '@/components/MonthOverview'
import DayAssignmentModal from '@/components/DayAssignmentModal'

const DAY_NAMES = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] as const
const DISPLAY_FONT = '"Plus Jakarta Sans", var(--font-inter), sans-serif'

// Scoped presentational CSS: hides the imported CalendarHeader's own nav row
// (the hero provides navigation) and softens the native dialog backdrop.
const STYLES = `
.cwv2-header-shell header > div:first-child { display: none; }
dialog::backdrop {
  background-color: color-mix(in srgb, var(--color-bg) 55%, transparent);
  backdrop-filter: blur(6px);
  -webkit-backdrop-filter: blur(6px);
}
`

export interface CalendarWeekProps {
  /** ISO YYYY-MM-DD of the Monday displayed in the week grid. */
  weekStart: string
  /** Resolved plan for the displayed week (undefined = not yet loaded). */
  weekPlan: WeekPlan | undefined
  /** All loaded week plans, used for month-grid density. */
  weekPlans: WeekPlan[]
  workouts: Workout[]
  sequences: Sequence[]
  templates: ProgramTemplate[]
  /** ISO YYYY-MM-DD treated as "today" — keeps stories deterministic. */
  todayIso: string
  onNavigate: (monday: string) => void
  onAssign: (dayIndex: number, assignment: DayAssignment) => void
  onClear: (dayIndex: number) => void
  onStartWorkout: (assignment: DayAssignment) => void
  onSaveTemplate: (template: ProgramTemplate) => void
  onSaveWeekPlan: (plan: WeekPlan) => void
  onDeleteTemplate: (id: string) => void
}

// ── Day row ──────────────────────────────────────────────────────────────────

interface DayRowCardProps {
  dayName: string
  dayNum: number
  title?: string
  typeLabel: string
  duration: number
  isToday: boolean
  isEmpty: boolean
  isDeleted: boolean
  onClick: () => void
}

function DayRowCard({
  dayName,
  dayNum,
  title,
  typeLabel,
  duration,
  isToday,
  isEmpty,
  isDeleted,
  onClick,
}: DayRowCardProps) {
  return (
    <button
      onClick={onClick}
      className={`group flex w-full items-center gap-16 rounded-card p-16 text-left transition-all duration-200 focus-visible:focus-ring cursor-pointer ${
        isToday
          ? 'bg-accent/10 border border-accent/40'
          : isEmpty
            ? 'bg-surface/50 border border-dashed border-border-soft hover:border-accent'
            : 'bg-surface border border-border-soft hover:border-accent hover:shadow-card-hover'
      }`}
    >
      <div
        className={`flex flex-col items-center justify-center w-12 h-12 shrink-0 rounded-control ${
          isToday ? 'bg-accent/20 text-accent' : 'bg-surface-warm/60 text-muted'
        }`}
      >
        <span className="text-label-caps">{dayName}</span>
        <span className={`text-data-lg font-bold ${isToday ? 'text-accent' : 'text-fg-2'}`}>
          {dayNum}
        </span>
      </div>

      <div className="flex-1 min-w-0">
        {isEmpty ? (
          isDeleted ? (
            <span className="text-body-md italic text-muted">(deleted)</span>
          ) : (
            <span className="text-body-md text-muted">Rest day</span>
          )
        ) : (
          <>
            <h4 className="text-body-md font-bold text-fg-2 truncate">{title}</h4>
            <div className="flex items-center gap-12 mt-xs">
              <span className="px-8 py-0.5 rounded-pill bg-accent/15 text-accent text-label-caps font-bold uppercase tracking-wider">
                {typeLabel}
              </span>
              {duration > 0 && (
                <span className="text-data-sm text-muted">{Math.floor(duration / 60)} min</span>
              )}
            </div>
          </>
        )}
      </div>

      <span className="material-symbols-outlined shrink-0 text-muted group-hover:text-accent transition-colors">
        {isEmpty ? 'add_circle' : 'chevron_right'}
      </span>
    </button>
  )
}

// ── Focus card ───────────────────────────────────────────────────────────────

interface FocusCardProps {
  assignment: DayAssignment | null
  workout?: Workout
  sequence?: Sequence
  typeLabel: string
  isCurrentWeek: boolean
  nextUpLabel: string | null
  onStartWorkout: () => void
}

function FocusCard({
  assignment,
  workout,
  sequence,
  typeLabel,
  isCurrentWeek,
  nextUpLabel,
  onStartWorkout,
}: FocusCardProps) {
  if (!isCurrentWeek) return null

  const title = workout?.title ?? sequence?.title
  const totalSec = workout ? workout.intervals.reduce((s, i) => s + i.duration, 0) : 0

  return (
    <section className="bg-surface border border-border-soft rounded-card p-24 flex flex-col gap-16">
      <div>
        <span className="text-label-caps text-accent font-bold">Today&apos;s Focus</span>
        <h3
          style={{ fontFamily: DISPLAY_FONT }}
          className="text-2xl font-bold tracking-tight text-fg-2 mt-8"
        >
          {title ?? 'Rest day'}
        </h3>
      </div>

      {assignment && title && (
        <div className="flex items-center gap-12">
          <span className="px-12 py-6 rounded-pill bg-accent/15 text-accent text-label-caps font-bold">
            {typeLabel}
          </span>
          {totalSec > 0 && (
            <span className="text-data-sm text-muted">{Math.floor(totalSec / 60)} min</span>
          )}
        </div>
      )}

      {assignment && title && (
        <button
          onClick={onStartWorkout}
          className="inline-flex items-center justify-center gap-12 w-full rounded-pill bg-accent text-accent-on px-24 py-12 text-label-caps font-bold ambient-shadow transition-all duration-200 hover:bg-accent-hover active:bg-accent-active active:scale-[0.98] focus-visible:focus-ring"
        >
          <span className="material-symbols-outlined text-lg">play_arrow</span>
          Start Workout
        </button>
      )}

      <p className="flex items-center gap-8 text-data-sm text-muted border-t border-border-soft pt-12">
        <span className="material-symbols-outlined text-sm text-accent">event_upcoming</span>
        {nextUpLabel ?? 'Nothing else scheduled this week — enjoy the rest.'}
      </p>
    </section>
  )
}

// ── Main block ───────────────────────────────────────────────────────────────

// Design iteration (v2, clean restructure) of the /calendar layout for
// Storybook. Same information architecture, same prop contract; presentation
// upgraded to a clean, functional style: single-surface cards, measured
// whitespace, clear type hierarchy. The shared app components are not modified.
export function CalendarWeek({
  weekStart,
  weekPlan,
  weekPlans,
  workouts,
  sequences,
  templates,
  todayIso,
  onNavigate,
  onAssign,
  onClear,
  onStartWorkout,
  onSaveTemplate,
  onSaveWeekPlan,
  onDeleteTemplate,
}: CalendarWeekProps) {
  const [modal, setModal] = useState<{ plan: WeekPlan; dayIndex: number } | null>(null)

  const todayIndex = useMemo(() => {
    const todayMon = getMonday(new Date(todayIso + 'T00:00:00'))
    return todayMon === weekStart ? getDayOfWeek(new Date(todayIso + 'T00:00:00')) : -1
  }, [weekStart, todayIso])

  const monthMatrix = useMemo(() => buildMonthMatrix(weekStart, weekPlans), [weekStart, weekPlans])

  const todayAssignment = todayIndex >= 0 && weekPlan ? (weekPlan.days[todayIndex] ?? null) : null
  const todayWorkout = todayAssignment?.workoutId
    ? workouts.find((w) => w.id === todayAssignment.workoutId)
    : undefined
  const todaySequence = todayAssignment?.sequenceId
    ? sequences.find((sq) => sq.id === todayAssignment.sequenceId)
    : undefined
  const todayTypeLabel = todayAssignment
    ? deriveTypeLabel(todayAssignment, todayWorkout, todaySequence)
    : ''

  const nextUpLabel = useMemo(() => {
    const nextUp = deriveNextUp(weekPlan, weekStart, new Date(todayIso + 'T00:00:00'))
    if (!nextUp) return null
    const workout = nextUp.assignment.workoutId
      ? workouts.find((w) => w.id === nextUp.assignment.workoutId)
      : undefined
    const sequence = nextUp.assignment.sequenceId
      ? sequences.find((sq) => sq.id === nextUp.assignment.sequenceId)
      : undefined
    const title = workout?.title ?? sequence?.title
    const label = deriveTypeLabel(nextUp.assignment, workout, sequence)
    const dayName = DAY_NAMES[nextUp.dayIndex]
    const totalSec = workout
      ? workout.intervals.reduce((s, iv) => s + iv.duration, 0)
      : sequence
        ? sequence.workoutIds.reduce(
            (sum, id) =>
              sum +
              (workouts.find((w) => w.id === id)?.intervals.reduce((s, iv) => s + iv.duration, 0) ??
                0),
            0,
          ) * sequence.repeatCount
        : 0
    return title ? `${dayName}: ${title} · ${label} · ${formatDuration(totalSec)}` : null
  }, [weekPlan, weekStart, todayIso, workouts, sequences])

  function handleAssign(dayIndex: number, assignment: DayAssignment) {
    onAssign(dayIndex, assignment)
    setModal(null)
  }

  function handleClear(dayIndex: number) {
    onClear(dayIndex)
    setModal(null)
  }

  function handleSelectDay(dateIso: string) {
    const ws = weekOfDate(dateIso)
    const plan = weekPlans.find((wp) => wp.startDate === ws)
    onNavigate(ws)
    if (plan) setModal({ plan, dayIndex: getDayOfWeek(new Date(dateIso + 'T00:00:00')) })
  }

  return (
    <div className="flex flex-col min-h-screen p-margin-mobile md:p-margin-desktop max-w-6xl mx-auto gap-24">
      {/* Hero */}
      <header className="flex flex-col md:flex-row md:items-end justify-between gap-16">
        <div className="flex flex-col gap-8">
          <span className="flex items-center gap-8 text-label-caps text-accent font-bold">
            <span aria-hidden className="w-1.5 h-1.5 rounded-full bg-accent" />
            Weekly plan
          </span>
          <h1
            style={{ fontFamily: DISPLAY_FONT }}
            className="text-3xl md:text-4xl font-extrabold tracking-tight text-fg"
          >
            {formatWeekRange(weekStart)}
          </h1>
        </div>

        <nav aria-label="Week navigation" className="flex items-center gap-8 self-start md:self-auto">
          <button
            onClick={() => onNavigate(previousWeek(weekStart))}
            aria-label="Previous week"
            className="flex items-center justify-center w-11 h-11 rounded-full text-fg-2 bg-surface border border-border-soft transition-colors hover:bg-surface-warm active:scale-95 focus-visible:focus-ring"
          >
            <span className="material-symbols-outlined text-2xl">chevron_left</span>
          </button>
          <button
            onClick={() => onNavigate(getMonday(new Date(todayIso + 'T00:00:00')))}
            className="h-11 px-16 rounded-full text-label-caps font-bold text-fg-2 bg-surface border border-border-soft transition-colors hover:text-accent hover:border-accent active:scale-95 focus-visible:focus-ring"
          >
            Today
          </button>
          <button
            onClick={() => onNavigate(nextWeek(weekStart))}
            aria-label="Next week"
            className="flex items-center justify-center w-11 h-11 rounded-full text-fg-2 bg-surface border border-border-soft transition-colors hover:bg-surface-warm active:scale-95 focus-visible:focus-ring"
          >
            <span className="material-symbols-outlined text-2xl">chevron_right</span>
          </button>
        </nav>
      </header>

      {/* Template actions (imported header, nav row hidden by scoped CSS) */}
      <div className="cwv2-header-shell">
        <CalendarHeader
          weekStart={weekStart}
          onPrev={() => onNavigate(previousWeek(weekStart))}
          onNext={() => onNavigate(nextWeek(weekStart))}
          onToday={() => onNavigate(getMonday(new Date(todayIso + 'T00:00:00')))}
          templates={templates}
          weekPlan={weekPlan}
          saveTemplate={onSaveTemplate}
          saveWeekPlan={onSaveWeekPlan}
          deleteTemplate={onDeleteTemplate}
        />
      </div>

      {/* Content. Desktop order: month overview (primary focus) → today's
          focus card (with Start Workout) → week rows. Mobile keeps the
          previous flow: week rows → focus card → collapsed month details. */}
      <div className="flex flex-col gap-24">
        <div className="hidden md:block md:order-1 w-full md:max-w-3xl md:mx-auto">
          <MonthOverview
            anchorMonday={weekStart}
            currentMonday={weekStart}
            matrix={monthMatrix}
            todayIso={todayIso}
            onSelectWeek={onNavigate}
            onSelectDay={handleSelectDay}
          />
        </div>

        <div className="order-2 w-full md:max-w-2xl">
          <FocusCard
            assignment={todayAssignment}
            workout={todayWorkout}
            sequence={todaySequence}
            typeLabel={todayTypeLabel}
            isCurrentWeek={todayIndex >= 0}
            nextUpLabel={nextUpLabel}
            onStartWorkout={() => {
              if (todayAssignment) onStartWorkout(todayAssignment)
            }}
          />
        </div>

        <main className="order-1 md:order-3 flex flex-col gap-16">
          {DAY_NAMES.map((name, i) => {
            if (!weekPlan) return null
            const d = new Date(weekStart + 'T00:00:00')
            d.setDate(d.getDate() + i)
            const dayNum = d.getDate()
            const assignment = weekPlan.days[i] ?? null
            const isToday = todayIndex === i
            const workout = assignment?.workoutId
              ? workouts.find((w) => w.id === assignment.workoutId)
              : undefined
            const sequence = assignment?.sequenceId
              ? sequences.find((sq) => sq.id === assignment.sequenceId)
              : undefined
            const isDeleted = assignment !== null && !workout && !sequence
            const title = isDeleted ? '(deleted)' : (workout?.title ?? sequence?.title)
            const typeLabel = assignment && !isDeleted
              ? deriveTypeLabel(assignment, workout, sequence)
              : ''
            const totalSec = workout
              ? workout.intervals.reduce((s, iv) => s + iv.duration, 0)
              : 0

            return (
              <DayRowCard
                key={i}
                dayName={name}
                dayNum={dayNum}
                title={title}
                typeLabel={typeLabel}
                duration={totalSec}
                isToday={isToday}
                isEmpty={!assignment || isDeleted}
                isDeleted={isDeleted}
                onClick={() => setModal({ plan: weekPlan, dayIndex: i })}
              />
            )
          })}
        </main>

        <details className="order-3 md:hidden bg-surface border border-border-soft rounded-card overflow-hidden">
          <summary className="flex items-center gap-8 px-16 py-8 cursor-pointer text-label-caps text-muted">
            <span className="material-symbols-outlined text-sm">calendar_month</span>
            Month overview
          </summary>
          <div className="px-16 pb-16">
            <MonthOverview
              anchorMonday={weekStart}
              currentMonday={weekStart}
              matrix={monthMatrix}
              todayIso={todayIso}
              onSelectWeek={onNavigate}
              onSelectDay={handleSelectDay}
            />
          </div>
        </details>
      </div>

      {modal && (
        <DayAssignmentModal
          dayIndex={modal.dayIndex}
          currentAssignment={modal.plan.days[modal.dayIndex]}
          workouts={workouts}
          sequences={sequences}
          onAssign={handleAssign}
          onClear={handleClear}
          onClose={() => setModal(null)}
        />
      )}

      <style>{STYLES}</style>
    </div>
  )
}
