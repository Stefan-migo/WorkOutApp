import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, cleanup, fireEvent, waitFor } from '@testing-library/react'
import '@testing-library/jest-dom/vitest'
import type { Publication } from '@/types/workout'

const { mockCopy, mockPublish, mockUnpublish, mockFetch, state } = vi.hoisted(() => {
  const state = {
    publications: [] as unknown[],
    isLoading: false,
    error: null as string | null,
  }
  return {
    state,
    mockCopy: vi.fn(),
    mockPublish: vi.fn(),
    mockUnpublish: vi.fn(),
    mockFetch: vi.fn(async () => {}),
  }
})

vi.mock('@/hooks/usePublications', () => ({
  usePublications: () => ({
    publications: state.publications,
    isLoading: state.isLoading,
    error: state.error,
    fetchPublications: mockFetch,
    copyToLibrary: mockCopy,
    publish: mockPublish,
    unpublish: mockUnpublish,
  }),
}))

import CommunityLibrary from '../CommunityLibrary'
import ShareRoutineButton from '../ShareRoutineButton'

const publication: Publication = {
  id: 'p1',
  ownerId: 'other-user',
  kind: 'workout',
  title: 'Push day',
  description: 'Chest and triceps',
  authorName: 'Alex',
  visibility: 'community',
  version: 3,
  snapshot: { title: 'Push day', intervals: [] },
  createdAt: 1,
  updatedAt: 1,
}

beforeEach(() => {
  vi.clearAllMocks()
  state.publications = []
  state.isLoading = false
  state.error = null
})

afterEach(cleanup)

describe('CommunityLibrary', () => {
  it('lists a shared routine with its author and version', () => {
    state.publications = [publication]

    render(<CommunityLibrary kind="workout" />)

    expect(screen.getByText('Push day')).toBeInTheDocument()
    expect(screen.getByText(/By Alex/)).toBeInTheDocument()
    expect(screen.getByText(/Version 3/)).toBeInTheDocument()
    expect(screen.getByText(/Save to my workouts/)).toBeInTheDocument()
  })

  it('saves a copy and then offers to start it from the copy', async () => {
    state.publications = [publication]
    mockCopy.mockResolvedValue('copy-1')

    render(<CommunityLibrary kind="workout" />)
    fireEvent.click(screen.getByRole('button', { name: /save to my workouts/i }))

    await waitFor(() => expect(screen.getByRole('link', { name: /start your copy/i })).toBeInTheDocument())
    expect(mockCopy).toHaveBeenCalledWith('p1')
    expect(screen.getByRole('link', { name: /start your copy/i })).toHaveAttribute('href', '/workouts/copy-1/play')
  })

  it('reports a failed copy instead of pretending it saved', async () => {
    state.publications = [publication]
    mockCopy.mockResolvedValue(null)

    render(<CommunityLibrary kind="workout" />)
    fireEvent.click(screen.getByRole('button', { name: /save to my workouts/i }))

    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent(/could not save this routine/i))
    expect(screen.queryByRole('link', { name: /start your copy/i })).not.toBeInTheDocument()
  })

  it('shows a distinct empty state and never claims someone else can edit', () => {
    render(<CommunityLibrary kind="sequence" />)

    expect(screen.getByText(/no community sequences yet/i)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /delete/i })).not.toBeInTheDocument()
  })

  it('surfaces a load error instead of an empty community', () => {
    state.error = 'boom'
    render(<CommunityLibrary kind="workout" />)

    expect(screen.getByRole('alert')).toHaveTextContent(/could not load community workouts/i)
  })
})

describe('ShareRoutineButton', () => {
  const props = {
    kind: 'workout' as const,
    title: 'Push day',
    snapshot: { title: 'Push day', intervals: [] },
    sourceWorkoutId: 'w1',
  }

  it('publishes the routine and says it is shared', async () => {
    mockPublish.mockResolvedValue('p1')

    render(<ShareRoutineButton {...props} />)
    fireEvent.click(screen.getByRole('button', { name: 'Share' }))

    await waitFor(() => expect(screen.getByText(/shared with the community/i)).toBeInTheDocument())
    expect(mockPublish).toHaveBeenCalledWith(expect.objectContaining({
      kind: 'workout',
      sourceWorkoutId: 'w1',
      snapshot: props.snapshot,
    }))
  })

  it('stops sharing through an explicit action', async () => {
    mockPublish.mockResolvedValue('p1')
    mockUnpublish.mockResolvedValue(true)

    render(<ShareRoutineButton {...props} />)
    fireEvent.click(screen.getByRole('button', { name: 'Share' }))
    await waitFor(() => expect(screen.getByRole('button', { name: /stop sharing/i })).toBeInTheDocument())

    fireEvent.click(screen.getByRole('button', { name: /stop sharing/i }))

    await waitFor(() => expect(mockUnpublish).toHaveBeenCalledWith('p1'))
    expect(screen.getByRole('button', { name: 'Share' })).toBeInTheDocument()
  })

  it('reports a failed share without claiming success', async () => {
    mockPublish.mockResolvedValue(null)

    render(<ShareRoutineButton {...props} />)
    fireEvent.click(screen.getByRole('button', { name: 'Share' }))

    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent(/could not update sharing/i))
    expect(screen.queryByText(/shared with the community/i)).not.toBeInTheDocument()
  })
})
