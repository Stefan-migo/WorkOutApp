import { useExerciseCatalogPreferences } from '@/hooks/useExerciseCatalogPreferences'

/**
 * Adapter kept for the exercises pages: individual catalog hides now live in the
 * shared preferences store, so every surface reads the same state.
 */
export function useHiddenCatalogExercises() {
  const {
    hiddenIds,
    hideCatalogExercises,
    restoreCatalogExercise,
    restoreAllCatalogExercises,
  } = useExerciseCatalogPreferences()

  return {
    hiddenIds,
    hide: hideCatalogExercises,
    restore: restoreCatalogExercise,
    restoreAll: restoreAllCatalogExercises,
  }
}
