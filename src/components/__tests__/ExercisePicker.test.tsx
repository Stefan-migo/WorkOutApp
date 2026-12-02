import { describe, it, expect, vi, afterEach, beforeEach, beforeAll } from 'vitest'

// ponytail: hoisted mock so component and tests share the same spy
const { mockToggleFavorite, favoriteState } = vi.hoisted(() => ({
  mockToggleFavorite: vi.fn(),
  favoriteState: { ids: [] as string[] },
}))

vi.mock('@/hooks/useFavorites', () => ({
  useFavorites: () => ({
    favoriteIds: favoriteState.ids,
    isFavorite: (id: string) => favoriteState.ids.includes(id),
    toggleFavorite: mockToggleFavorite,
  }),
}))

import { render, screen, cleanup, fireEvent } from '@testing-library/react'
import '@testing-library/jest-dom/vitest'
import { ExercisePicker } from '../ExercisePicker'
import type { Exercise } from '@/types/workout'

// ponytail: HTMLDialogElement polyfill for jsdom
beforeAll(() => {
  if (typeof HTMLDialogElement !== 'undefined' && !HTMLDialogElement.prototype.showModal) {
    HTMLDialogElement.prototype.showModal = function () { this.open = true; this.dispatchEvent(new Event('open')) }
    HTMLDialogElement.prototype.close = function () { this.open = false; this.dispatchEvent(new Event('close')) }
  }
})

// ponytail: Node 26 exposes an experimental WebStorage global that leaves jsdom's
// window.localStorage undefined, so tests install an explicit in-memory Storage.
let storageBacking: Map<string, string>

function installStorage() {
  storageBacking = new Map()
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => storageBacking.get(key) ?? null,
    setItem: (key: string, value: string) => void storageBacking.set(key, value),
    removeItem: (key: string) => void storageBacking.delete(key),
    clear: () => storageBacking.clear(),
    key: (index: number) => [...storageBacking.keys()][index] ?? null,
    get length() {
      return storageBacking.size
    },
  })
}

function setPreference(key: string, value: string) {
  storageBacking.set(key, value)
}

beforeEach(installStorage)

afterEach(() => {
  cleanup()
  mockToggleFavorite.mockClear()
  favoriteState.ids = []
  vi.unstubAllGlobals()
})

const exercises: Exercise[] = [
  {
    id: 'ex1', name: 'Push Up', category: 'strength',
    force: 'push', mechanic: 'compound', difficulty: 'beginner',
    primaryMuscles: ['Chest', 'Triceps', 'Shoulders'],
    createdAt: 1, updatedAt: 1,
  },
  {
    id: 'ex2', name: 'Squat', category: 'strength',
    force: 'push', mechanic: 'compound', difficulty: 'intermediate',
    primaryMuscles: ['Quads', 'Glutes'],
    images: ['https://example.com/squat.jpg'],
    createdAt: 2, updatedAt: 2,
  },
  {
    id: 'ex3', name: 'Plank', category: 'stretching',
    force: 'static', mechanic: 'isolation', difficulty: 'beginner',
    primaryMuscles: ['Core'],
    createdAt: 3, updatedAt: 3,
  },
  {
    id: 'ex4', name: 'Deadlift', category: 'powerlifting',
    force: 'pull', mechanic: 'compound', difficulty: 'advanced',
    primaryMuscles: ['Back', 'Hamstrings'],
    createdAt: 4, updatedAt: 4,
  },
]

describe('ExercisePicker', () => {
  it('opens dialog and shows exercise list', () => {
    render(
      <ExercisePicker
        open={true}
        onClose={vi.fn()}
        onSelect={vi.fn()}
        exercises={exercises}
      />,
    )
    expect(screen.getByText('Select Exercise')).toBeInTheDocument()
    expect(screen.getByText('Push Up')).toBeInTheDocument()
    expect(screen.getByText('Squat')).toBeInTheDocument()
    expect(screen.getByText('Plank')).toBeInTheDocument()
    expect(screen.getByText('Deadlift')).toBeInTheDocument()
  })

  it('search filters exercises by name (case-insensitive)', () => {
    render(
      <ExercisePicker
        open={true}
        onClose={vi.fn()}
        onSelect={vi.fn()}
        exercises={exercises}
      />,
    )
    fireEvent.change(screen.getByPlaceholderText('Search exercises...'), { target: { value: 'PUSH' } })
    expect(screen.getByText('Push Up')).toBeInTheDocument()
    expect(screen.queryByText('Squat')).not.toBeInTheDocument()
    expect(screen.queryByText('Plank')).not.toBeInTheDocument()
  })

  it('category filter select narrows results', () => {
    render(
      <ExercisePicker
        open={true}
        onClose={vi.fn()}
        onSelect={vi.fn()}
        exercises={exercises}
      />,
    )
    fireEvent.change(screen.getByLabelText('Category'), { target: { value: 'stretching' } })
    expect(screen.getByText('Plank')).toBeInTheDocument()
    expect(screen.queryByText('Push Up')).not.toBeInTheDocument()
    expect(screen.queryByText('Squat')).not.toBeInTheDocument()
  })

  it('force filter select narrows results', () => {
    render(
      <ExercisePicker
        open={true}
        onClose={vi.fn()}
        onSelect={vi.fn()}
        exercises={exercises}
      />,
    )
    fireEvent.change(screen.getByLabelText('Force'), { target: { value: 'static' } })
    expect(screen.getByText('Plank')).toBeInTheDocument()
    expect(screen.queryByText('Push Up')).not.toBeInTheDocument()
  })

  it('difficulty filter select narrows results', () => {
    render(
      <ExercisePicker
        open={true}
        onClose={vi.fn()}
        onSelect={vi.fn()}
        exercises={exercises}
      />,
    )
    fireEvent.change(screen.getByLabelText('Level'), { target: { value: 'intermediate' } })
    expect(screen.getByText('Squat')).toBeInTheDocument()
    expect(screen.queryByText('Push Up')).not.toBeInTheDocument()
  })

  it('stacks category + difficulty filters (AND logic)', () => {
    render(
      <ExercisePicker
        open={true}
        onClose={vi.fn()}
        onSelect={vi.fn()}
        exercises={exercises}
      />,
    )
    fireEvent.change(screen.getByLabelText('Category'), { target: { value: 'strength' } })
    fireEvent.change(screen.getByLabelText('Level'), { target: { value: 'beginner' } })
    expect(screen.getByText('Push Up')).toBeInTheDocument()
    expect(screen.queryByText('Squat')).not.toBeInTheDocument() // intermediate
    expect(screen.queryByText('Plank')).not.toBeInTheDocument() // stretching
  })

  it('clicking an exercise calls onSelect with the exercise object', () => {
    const onSelect = vi.fn()
    const onClose = vi.fn()
    render(
      <ExercisePicker
        open={true}
        onClose={onClose}
        onSelect={onSelect}
        exercises={exercises}
      />,
    )
    fireEvent.click(screen.getByText('Squat'))
    expect(onSelect).toHaveBeenCalledTimes(1)
    expect(onSelect).toHaveBeenCalledWith(exercises[1])
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('favorite star button toggles on click', () => {
    render(
      <ExercisePicker
        open={true}
        onClose={vi.fn()}
        onSelect={vi.fn()}
        exercises={exercises}
      />,
    )
    const stars = screen.getAllByRole('button', { name: /add to favorites/i })
    expect(stars).toHaveLength(4)
    fireEvent.click(stars[0]!)
    expect(mockToggleFavorite).toHaveBeenCalledWith('ex1')
  })

  it('shows empty state when no exercises match filters', () => {
    render(
      <ExercisePicker
        open={true}
        onClose={vi.fn()}
        onSelect={vi.fn()}
        exercises={exercises}
      />,
    )
    fireEvent.change(screen.getByPlaceholderText('Search exercises...'), { target: { value: 'zzz' } })
    expect(screen.getByText('No exercises match your filters')).toBeInTheDocument()
  })

  it('has a Favorites toggle button', () => {
    render(
      <ExercisePicker
        open={true}
        onClose={vi.fn()}
        onSelect={vi.fn()}
        exercises={exercises}
      />,
    )
    expect(screen.getByText(/Favorites/i)).toBeInTheDocument()
  })
})

describe('ExercisePicker catalog visibility', () => {
  const catalogExercises: Exercise[] = [
    {
      id: 'catalog-1', name: 'Catalog Press', category: 'strength',
      source: 'free-exercise-db', isShared: true,
      primaryMuscles: ['Chest'], createdAt: 5, updatedAt: 5,
    },
    {
      id: 'own-1', name: 'Own Press', category: 'strength',
      source: 'user', isOwned: true,
      primaryMuscles: ['Chest'], createdAt: 6, updatedAt: 6,
    },
    {
      id: 'community-1', name: 'Community Press', category: 'strength',
      source: 'user', visibility: 'community', isShared: false,
      primaryMuscles: ['Chest'], createdAt: 7, updatedAt: 7,
    },
  ]

  function renderPicker(overrides: Partial<React.ComponentProps<typeof ExercisePicker>> = {}) {
    return render(
      <ExercisePicker
        open={true}
        onClose={vi.fn()}
        onSelect={vi.fn()}
        exercises={catalogExercises}
        {...overrides}
      />,
    )
  }

  it('shows the open-source catalog by default when no preference is stored', () => {
    renderPicker()
    expect(screen.getByText('Catalog Press')).toBeInTheDocument()
    expect(screen.getByText('Own Press')).toBeInTheDocument()
  })

  it('excludes shared catalog exercises when the switch is off', () => {
    setPreference('show-open-source-exercises', 'false')
    renderPicker()
    expect(screen.queryByText('Catalog Press')).not.toBeInTheDocument()
    expect(screen.getByText('Own Press')).toBeInTheDocument()
    expect(screen.getByText('Community Press')).toBeInTheDocument()
  })

  it('excludes individually hidden catalog exercises while the switch stays on', () => {
    setPreference('workoutapp-hidden-catalog-exercises', JSON.stringify(['catalog-1']))
    renderPicker()
    expect(screen.queryByText('Catalog Press')).not.toBeInTheDocument()
    expect(screen.getByText('Own Press')).toBeInTheDocument()
  })

  it('keeps the catalog when individually hidden ids belong to personal exercises', () => {
    setPreference('workoutapp-hidden-catalog-exercises', JSON.stringify(['own-1']))
    renderPicker()
    expect(screen.getByText('Catalog Press')).toBeInTheDocument()
    expect(screen.getByText('Own Press')).toBeInTheDocument()
  })

  it('does not resurrect a hidden catalog exercise through the Favorites filter', () => {
    setPreference('show-open-source-exercises', 'false')
    favoriteState.ids = ['catalog-1']
    renderPicker()
    fireEvent.click(screen.getByText(/Favorites/i))
    expect(screen.queryByText('Catalog Press')).not.toBeInTheDocument()
    expect(mockToggleFavorite).not.toHaveBeenCalled()
  })

  it('keeps the mini preview of an already assigned hidden exercise without listing it', () => {
    setPreference('show-open-source-exercises', 'false')
    renderPicker({ selectedId: 'catalog-1' })
    // one occurrence only: the mini preview, never a selectable row
    expect(screen.getAllByText('Catalog Press')).toHaveLength(1)
    expect(screen.getByText('View Full Details →')).toBeInTheDocument()
  })

  it('shows a comprehensible empty state when the preference leaves no options', () => {
    setPreference('show-open-source-exercises', 'false')
    renderPicker({ exercises: catalogExercises.filter((ex) => ex.isShared) })
    expect(
      screen.getByText('No exercises available with your current visibility preferences.'),
    ).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Change in Exercises' })).toHaveAttribute('href', '/exercises')
  })

  it('keeps the filter empty state when only the local filters exclude everything', () => {
    renderPicker()
    fireEvent.change(screen.getByPlaceholderText('Search exercises...'), { target: { value: 'zzz' } })
    expect(screen.getByText('No exercises match your filters')).toBeInTheDocument()
  })
})
