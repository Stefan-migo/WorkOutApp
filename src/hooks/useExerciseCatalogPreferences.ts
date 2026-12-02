'use client'

import { useSyncExternalStore } from 'react'
import {
  HIDDEN_CATALOG_EXERCISES_KEY,
  OPEN_SOURCE_PREFERENCE_KEY,
  parseHiddenCatalogIds,
  type CatalogVisibilityPreferences,
} from '@/lib/exercise-catalog-visibility'

export interface ExerciseCatalogPreferencesState extends CatalogVisibilityPreferences {
  /** false only before the stored preference has been read (SSR/hydration). */
  ready: boolean
}

const EMPTY_HIDDEN_IDS: readonly string[] = Object.freeze([])

const SERVER_STATE: ExerciseCatalogPreferencesState = Object.freeze({
  showOpenSource: true,
  hiddenIds: EMPTY_HIDDEN_IDS,
  ready: false,
})

// ponytail: one tiny module-level store instead of a state library. It exists
// because localStorage must be a single shared source for the Exercises page and
// every ExercisePicker instance, including across tabs.
let state: ExerciseCatalogPreferencesState = SERVER_STATE
let loaded = false
const listeners = new Set<() => void>()
let listeningToStorage = false

function readStorage(): ExerciseCatalogPreferencesState {
  let showOpenSource = true
  let hiddenIds: readonly string[] = EMPTY_HIDDEN_IDS
  if (typeof window !== 'undefined') {
    try {
      // Only the literal 'false' disables the catalog; anything else keeps it on.
      showOpenSource = window.localStorage.getItem(OPEN_SOURCE_PREFERENCE_KEY) !== 'false'
    } catch {
      // storage unavailable — keep the default for this visit
    }
    try {
      const raw = window.localStorage.getItem(HIDDEN_CATALOG_EXERCISES_KEY)
      if (raw !== null) hiddenIds = Object.freeze(parseHiddenCatalogIds(JSON.parse(raw)))
    } catch {
      // invalid JSON or unreadable storage — treat as no individual hides
    }
  }
  return { showOpenSource, hiddenIds, ready: true }
}

function isSameState(a: ExerciseCatalogPreferencesState, b: ExerciseCatalogPreferencesState) {
  if (a.showOpenSource !== b.showOpenSource || a.ready !== b.ready) return false
  if (a.hiddenIds === b.hiddenIds) return true
  if (a.hiddenIds.length !== b.hiddenIds.length) return false
  for (let index = 0; index < a.hiddenIds.length; index += 1) {
    if (a.hiddenIds[index] !== b.hiddenIds[index]) return false
  }
  return true
}

function emit() {
  for (const listener of [...listeners]) listener()
}

function setState(next: ExerciseCatalogPreferencesState) {
  if (isSameState(state, next)) return
  state = next
  emit()
}

function loadOnce() {
  if (loaded) return
  loaded = true
  const next = readStorage()
  // keep the previous reference when nothing changed so getSnapshot stays cached
  state = isSameState(state, next) ? state : next
}

function reload() {
  loaded = true
  setState(readStorage())
}

function handleStorageEvent(event: StorageEvent) {
  // event.key === null means localStorage.clear() was called elsewhere
  if (
    event.key !== null &&
    event.key !== OPEN_SOURCE_PREFERENCE_KEY &&
    event.key !== HIDDEN_CATALOG_EXERCISES_KEY
  ) {
    return
  }
  reload()
}

function subscribe(listener: () => void) {
  loadOnce()
  listeners.add(listener)
  if (!listeningToStorage) {
    listeningToStorage = true
    window.addEventListener('storage', handleStorageEvent)
  }
  return () => {
    listeners.delete(listener)
    if (listeners.size === 0) {
      listeningToStorage = false
      loaded = false // next mount re-reads, so a later visit never shows stale options
      window.removeEventListener('storage', handleStorageEvent)
    }
  }
}

function getSnapshot() {
  loadOnce()
  return state
}

function getServerSnapshot() {
  return SERVER_STATE
}

function currentState() {
  loadOnce()
  return state
}

function persistShowOpenSource(value: boolean) {
  const base = currentState()
  let persisted = true
  try {
    window.localStorage.setItem(OPEN_SOURCE_PREFERENCE_KEY, String(value))
  } catch {
    persisted = false
  }
  setState({ showOpenSource: value, hiddenIds: base.hiddenIds, ready: true })
  return persisted
}

function persistHiddenIds(ids: readonly string[]) {
  const base = currentState()
  const hiddenIds = Object.freeze([...new Set(ids)])
  let persisted = true
  try {
    window.localStorage.setItem(HIDDEN_CATALOG_EXERCISES_KEY, JSON.stringify(hiddenIds))
  } catch {
    persisted = false
  }
  setState({ showOpenSource: base.showOpenSource, hiddenIds, ready: true })
  return persisted
}

function hideCatalogExercises(ids: string[]) {
  return persistHiddenIds([...currentState().hiddenIds, ...ids])
}

function restoreCatalogExercise(id: string) {
  return persistHiddenIds(currentState().hiddenIds.filter((hidden) => hidden !== id))
}

function restoreAllCatalogExercises() {
  return persistHiddenIds([])
}

const ACTIONS = {
  setShowOpenSource: persistShowOpenSource,
  hideCatalogExercises,
  restoreCatalogExercise,
  restoreAllCatalogExercises,
}

export function useExerciseCatalogPreferences() {
  const snapshot = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot)
  return { ...snapshot, ...ACTIONS }
}
