import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { renderHook, act, cleanup } from '@testing-library/react'
import {
  HIDDEN_CATALOG_EXERCISES_KEY,
  OPEN_SOURCE_PREFERENCE_KEY,
} from '@/lib/exercise-catalog-visibility'
import { useExerciseCatalogPreferences } from '../useExerciseCatalogPreferences'

// ponytail: Node 26 exposes an experimental WebStorage global that leaves jsdom's
// window.localStorage undefined, so tests install an explicit in-memory Storage
// (same trick ExercisesPage.test.tsx already uses).
function createStorage(backing: Map<string, string>) {
  return {
    getItem: (key: string) => backing.get(key) ?? null,
    setItem: (key: string, value: string) => void backing.set(key, value),
    removeItem: (key: string) => void backing.delete(key),
    clear: () => backing.clear(),
    key: (index: number) => [...backing.keys()][index] ?? null,
    get length() {
      return backing.size
    },
  }
}

let backing: Map<string, string>

beforeEach(() => {
  backing = new Map()
  vi.stubGlobal('localStorage', createStorage(backing))
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('useExerciseCatalogPreferences', () => {
  it('defaults to a visible catalog when nothing is stored', () => {
    const { result } = renderHook(() => useExerciseCatalogPreferences())
    expect(result.current.ready).toBe(true)
    expect(result.current.showOpenSource).toBe(true)
    expect(result.current.hiddenIds).toEqual([])
  })

  it('reads a persisted "false" and persists the stringified checkbox value', () => {
    backing.set(OPEN_SOURCE_PREFERENCE_KEY, 'false')
    const { result } = renderHook(() => useExerciseCatalogPreferences())
    expect(result.current.showOpenSource).toBe(false)

    act(() => {
      expect(result.current.setShowOpenSource(true)).toBe(true)
    })
    expect(backing.get(OPEN_SOURCE_PREFERENCE_KEY)).toBe('true')
    expect(result.current.showOpenSource).toBe(true)
  })

  it('treats any stored value other than "false" as enabled', () => {
    backing.set(OPEN_SOURCE_PREFERENCE_KEY, 'true')
    const first = renderHook(() => useExerciseCatalogPreferences())
    expect(first.result.current.showOpenSource).toBe(true)
    first.unmount()

    backing.set(OPEN_SOURCE_PREFERENCE_KEY, 'anything-else')
    const second = renderHook(() => useExerciseCatalogPreferences())
    expect(second.result.current.showOpenSource).toBe(true)
  })

  it('survives invalid JSON in the hidden list without throwing', () => {
    backing.set(HIDDEN_CATALOG_EXERCISES_KEY, '{not json')
    const { result } = renderHook(() => useExerciseCatalogPreferences())
    expect(result.current.hiddenIds).toEqual([])
    expect(result.current.showOpenSource).toBe(true)
  })

  it('keeps the toggle working in memory when the storage write fails', () => {
    vi.stubGlobal('localStorage', {
      ...createStorage(backing),
      setItem: () => {
        throw new Error('storage blocked')
      },
    })
    const { result } = renderHook(() => useExerciseCatalogPreferences())

    act(() => {
      expect(result.current.setShowOpenSource(false)).toBe(false)
    })
    expect(result.current.showOpenSource).toBe(false)
  })

  it('works when localStorage is entirely unavailable', () => {
    vi.stubGlobal('localStorage', undefined)
    const { result } = renderHook(() => useExerciseCatalogPreferences())
    expect(result.current.showOpenSource).toBe(true)
    expect(result.current.hiddenIds).toEqual([])

    act(() => {
      expect(result.current.hideCatalogExercises(['ex1'])).toBe(false)
    })
    expect(result.current.hiddenIds).toEqual(['ex1'])
  })

  it('shares one state between mounted instances and notifies both immediately', () => {
    const first = renderHook(() => useExerciseCatalogPreferences())
    const second = renderHook(() => useExerciseCatalogPreferences())

    act(() => {
      first.result.current.setShowOpenSource(false)
    })

    expect(first.result.current.showOpenSource).toBe(false)
    expect(second.result.current.showOpenSource).toBe(false)
  })

  it('merges, dedupes and restores individual hidden ids', () => {
    const { result } = renderHook(() => useExerciseCatalogPreferences())

    act(() => {
      expect(result.current.hideCatalogExercises(['ex1', 'ex2'])).toBe(true)
    })
    act(() => {
      result.current.hideCatalogExercises(['ex2', 'ex3'])
    })
    expect(result.current.hiddenIds).toEqual(['ex1', 'ex2', 'ex3'])
    expect(JSON.parse(backing.get(HIDDEN_CATALOG_EXERCISES_KEY) ?? 'null')).toEqual(['ex1', 'ex2', 'ex3'])

    act(() => {
      result.current.restoreCatalogExercise('ex2')
    })
    expect(result.current.hiddenIds).toEqual(['ex1', 'ex3'])
    expect(JSON.parse(backing.get(HIDDEN_CATALOG_EXERCISES_KEY) ?? 'null')).toEqual(['ex1', 'ex3'])
  })

  it('clears the individual hidden list without turning the catalog switch on', () => {
    backing.set(OPEN_SOURCE_PREFERENCE_KEY, 'false')
    const { result } = renderHook(() => useExerciseCatalogPreferences())

    act(() => {
      result.current.hideCatalogExercises(['ex1'])
    })
    act(() => {
      result.current.restoreAllCatalogExercises()
    })

    expect(result.current.hiddenIds).toEqual([])
    expect(result.current.showOpenSource).toBe(false)
  })

  it('re-reads preferences on a fresh mount so later visits agree', () => {
    const first = renderHook(() => useExerciseCatalogPreferences())
    act(() => {
      first.result.current.setShowOpenSource(false)
    })
    first.unmount()

    backing.set(OPEN_SOURCE_PREFERENCE_KEY, 'true')
    const second = renderHook(() => useExerciseCatalogPreferences())
    expect(second.result.current.showOpenSource).toBe(true)
  })

  it('follows storage events from another tab, including localStorage.clear()', () => {
    const { result } = renderHook(() => useExerciseCatalogPreferences())

    act(() => {
      backing.set(OPEN_SOURCE_PREFERENCE_KEY, 'false')
      window.dispatchEvent(new StorageEvent('storage', { key: OPEN_SOURCE_PREFERENCE_KEY }))
    })
    expect(result.current.showOpenSource).toBe(false)

    act(() => {
      backing.set(HIDDEN_CATALOG_EXERCISES_KEY, JSON.stringify(['ex1']))
      window.dispatchEvent(new StorageEvent('storage', { key: HIDDEN_CATALOG_EXERCISES_KEY }))
    })
    expect(result.current.hiddenIds).toEqual(['ex1'])

    act(() => {
      backing.clear()
      window.dispatchEvent(new StorageEvent('storage', { key: null }))
    })
    expect(result.current.showOpenSource).toBe(true)
    expect(result.current.hiddenIds).toEqual([])
  })

  it('ignores storage events for unrelated keys', () => {
    const { result } = renderHook(() => useExerciseCatalogPreferences())

    act(() => {
      backing.set(OPEN_SOURCE_PREFERENCE_KEY, 'false')
      window.dispatchEvent(new StorageEvent('storage', { key: 'some-other-key' }))
    })
    expect(result.current.showOpenSource).toBe(true)
  })
})
