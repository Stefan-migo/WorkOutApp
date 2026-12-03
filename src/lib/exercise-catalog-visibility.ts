import type { Exercise } from '@/types/workout'
import { isSharedExercise } from '@/lib/exercise-ownership'

/** `String(checked)` string. Only the literal 'false' turns the catalog off. */
export const OPEN_SOURCE_PREFERENCE_KEY = 'show-open-source-exercises'
/** JSON array of exercise ids hidden one by one from the catalog. */
export const HIDDEN_CATALOG_EXERCISES_KEY = 'workoutapp-hidden-catalog-exercises'

export interface CatalogVisibilityPreferences {
  showOpenSource: boolean
  hiddenIds: readonly string[]
}

export function parseHiddenCatalogIds(raw: unknown): string[] {
  if (!Array.isArray(raw)) return []
  return raw.filter((id): id is string => typeof id === 'string')
}

/**
 * One rule for every surface that offers a *new* selection: a catalog exercise is
 * available only when the switch is on and it was not hidden individually. Own and
 * non-cataloged community exercises are always available — "community" and
 * "open source" are not the same category.
 */
export function createCatalogVisibilityPredicate(
  preferences: CatalogVisibilityPreferences,
): (exercise: Exercise) => boolean {
  const hiddenIds = new Set(preferences.hiddenIds)
  const { showOpenSource } = preferences
  return (exercise) => {
    if (!isSharedExercise(exercise)) return true
    return showOpenSource && !hiddenIds.has(exercise.id)
  }
}

export function isCatalogExerciseVisible(exercise: Exercise, preferences: CatalogVisibilityPreferences) {
  return createCatalogVisibilityPredicate(preferences)(exercise)
}

export function filterVisibleCatalogExercises(exercises: Exercise[], preferences: CatalogVisibilityPreferences) {
  return exercises.filter(createCatalogVisibilityPredicate(preferences))
}
