'use client'

import { ExerciseMedia } from '@/components/ExerciseMedia'
import { useIntervalImage } from '@/hooks/useIntervalImage'
import type { UseIndexedDBReturn } from '@/hooks/useIndexedDB'
import type { Exercise } from '@/types/workout'

interface Props {
  exercise: Exercise
  getImages: UseIndexedDBReturn['getImages']
  className?: string
}

export function ExerciseVisual({ exercise, getImages, className = 'size-[96px]' }: Props) {
  const image = useIntervalImage({
    id: exercise.id, type: 'work', title: exercise.name, duration: 0, exerciseId: exercise.id,
  }, exercise.images?.[0], getImages)
  return (
    <span className={`flex shrink-0 items-center justify-center overflow-hidden rounded-control bg-surface-warm ${className}`}>
      {image
        ? <ExerciseMedia src={image} alt={exercise.name} loading="lazy" className="h-full w-full object-contain" />
        : <span aria-hidden="true" className="material-symbols-outlined text-accent">fitness_center</span>}
    </span>
  )
}
