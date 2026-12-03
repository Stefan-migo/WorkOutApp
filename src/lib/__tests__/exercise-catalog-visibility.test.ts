import { describe, it, expect } from 'vitest'
import type { Exercise } from '@/types/workout'
import {
  createCatalogVisibilityPredicate,
  filterVisibleCatalogExercises,
  isCatalogExerciseVisible,
  parseHiddenCatalogIds,
} from '../exercise-catalog-visibility'

function exercise(overrides: Partial<Exercise> & { id: string }): Exercise {
  return {
    name: overrides.id,
    category: 'strength',
    createdAt: 1,
    updatedAt: 1,
    ...overrides,
  } as Exercise
}

const userExercise = exercise({ id: 'user-1', source: 'user', isOwned: true })
const communityExercise = exercise({ id: 'community-1', source: 'user', visibility: 'community', isShared: false })
const systemShared = exercise({ id: 'system-1', source: 'system', isShared: true })
const legacyFreeDb = exercise({ id: 'freedb-1', source: 'free-exercise-db' })
const ownedCopyWithCatalogSource = exercise({ id: 'own-copy', source: 'system', isShared: false })

const ALL = [userExercise, communityExercise, systemShared, legacyFreeDb, ownedCopyWithCatalogSource]

describe('parseHiddenCatalogIds', () => {
  it('keeps only string ids from an array', () => {
    expect(parseHiddenCatalogIds(['a', 1, null, { id: 'b' }, 'c'])).toEqual(['a', 'c'])
  })

  it('returns an empty list for values that are not an array', () => {
    expect(parseHiddenCatalogIds(null)).toEqual([])
    expect(parseHiddenCatalogIds({ 0: 'a' })).toEqual([])
    expect(parseHiddenCatalogIds('a')).toEqual([])
    expect(parseHiddenCatalogIds(undefined)).toEqual([])
  })
})

describe('isCatalogExerciseVisible', () => {
  it('shows the whole catalog when nothing is hidden and the switch is on', () => {
    const visible = filterVisibleCatalogExercises(ALL, { showOpenSource: true, hiddenIds: [] })
    expect(visible.map((item) => item.id)).toEqual(ALL.map((item) => item.id))
  })

  it('excludes shared catalog exercises when the switch is off', () => {
    const preferences = { showOpenSource: false, hiddenIds: [] as string[] }
    expect(isCatalogExerciseVisible(systemShared, preferences)).toBe(false)
    expect(isCatalogExerciseVisible(legacyFreeDb, preferences)).toBe(false)
  })

  it('keeps own and non-cataloged community exercises available with the switch off', () => {
    const preferences = { showOpenSource: false, hiddenIds: [] as string[] }
    expect(isCatalogExerciseVisible(userExercise, preferences)).toBe(true)
    expect(isCatalogExerciseVisible(communityExercise, preferences)).toBe(true)
  })

  it('honours isShared over source for a personal copy of a catalog exercise', () => {
    const preferences = { showOpenSource: false, hiddenIds: [] as string[] }
    expect(isCatalogExerciseVisible(ownedCopyWithCatalogSource, preferences)).toBe(true)
  })

  it('falls back to source when isShared is missing (legacy rows)', () => {
    expect(isCatalogExerciseVisible(legacyFreeDb, { showOpenSource: false, hiddenIds: [] })).toBe(false)
    expect(isCatalogExerciseVisible(legacyFreeDb, { showOpenSource: true, hiddenIds: [] })).toBe(true)
  })

  it('hides individually hidden catalog exercises while the switch stays on', () => {
    const preferences = { showOpenSource: true, hiddenIds: ['system-1'] }
    expect(isCatalogExerciseVisible(systemShared, preferences)).toBe(false)
    expect(isCatalogExerciseVisible(legacyFreeDb, preferences)).toBe(true)
  })

  it('ignores a personal exercise id that ended up in the hidden list', () => {
    const preferences = { showOpenSource: true, hiddenIds: ['user-1', 'community-1'] }
    expect(isCatalogExerciseVisible(userExercise, preferences)).toBe(true)
    expect(isCatalogExerciseVisible(communityExercise, preferences)).toBe(true)
  })

  it('keeps a favorited catalog exercise hidden when the preference excludes it', () => {
    // favorites are stored elsewhere; the predicate never consults them
    const preferences = { showOpenSource: false, hiddenIds: [] as string[] }
    expect(isCatalogExerciseVisible(systemShared, preferences)).toBe(false)
  })
})

describe('createCatalogVisibilityPredicate', () => {
  it('filters the five fixture kinds consistently with the single-exercise check', () => {
    const preferences = { showOpenSource: true, hiddenIds: ['system-1'] }
    const predicate = createCatalogVisibilityPredicate(preferences)
    expect(ALL.filter(predicate).map((item) => item.id)).toEqual([
      'user-1',
      'community-1',
      'freedb-1',
      'own-copy',
    ])
  })

  it('returns only own and non-cataloged exercises when the switch is off', () => {
    const visible = filterVisibleCatalogExercises(ALL, { showOpenSource: false, hiddenIds: ['system-1'] })
    expect(visible.map((item) => item.id)).toEqual(['user-1', 'community-1', 'own-copy'])
  })
})
