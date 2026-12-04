'use client'
import { Suspense, useCallback, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { useWorkoutContext } from '@/context/WorkoutContext'
import WorkoutBuilder from '@/components/WorkoutBuilder'
import type { Interval, Workout } from '@/types/workout'

const SAVE_FAILED_MESSAGE =
  'Could not save your workout. Your draft is still here. Please try again.'

function NewWorkoutInner() {
  const { saveWorkout } = useWorkoutContext()
  const router = useRouter()
  // Identity of this creation intent: stable across retries, never derived from the title.
  const draftRef = useRef<{ id: string; createdAt: number } | null>(null)
  // Synchronous guard: blocks a second click in the same tick, before any re-render.
  const submittingRef = useRef(false)
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState<string | null>(null)

  const handleBuilderSave = useCallback(
    async (intervals: Interval[], title: string) => {
      if (submittingRef.current) return
      submittingRef.current = true
      setSaving(true)
      setSaveError(null)

      draftRef.current ??= { id: crypto.randomUUID(), createdAt: Date.now() }
      const workout: Workout = {
        id: draftRef.current.id,
        title: title.trim() || 'Untitled',
        intervals,
        createdAt: draftRef.current.createdAt,
        updatedAt: Date.now(),
      }

      try {
        const saved = await saveWorkout(workout)
        if (saved) {
          // Guard stays held through the navigation window.
          router.push(`/workouts/${workout.id}/edit`)
          return
        }
        setSaveError(SAVE_FAILED_MESSAGE)
      } catch {
        setSaveError(SAVE_FAILED_MESSAGE)
      }

      submittingRef.current = false
      setSaving(false)
    },
    [saveWorkout, router],
  )

  return (
    <WorkoutBuilder
      onSave={handleBuilderSave}
      onCancel={() => router.push('/workouts')}
      saving={saving}
      saveError={saveError}
    />
  )
}

export default function NewWorkoutPage() {
  return (
    <Suspense fallback={<div className="p-24 text-center text-muted">Loading...</div>}>
      <NewWorkoutInner />
    </Suspense>
  )
}
