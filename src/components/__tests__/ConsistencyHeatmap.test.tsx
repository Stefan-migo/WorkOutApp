import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import '@testing-library/jest-dom/vitest'
import ConsistencyHeatmap from '../ConsistencyHeatmap'

describe('ConsistencyHeatmap', () => {
  it('marks future dates as upcoming and links logged days to logs', () => {
    render(<ConsistencyHeatmap periodLabel="This week" heatmap={[[{ date: '2026-06-29', count: 1, href: '/logs?date=2026-06-29' }, { date: '2026-07-01', count: 0, future: true }]]} />)
    expect(screen.getByRole('link', { name: /2026-06-29/ })).toHaveAttribute('href', '/logs?date=2026-06-29')
    expect(screen.getByRole('img', { name: '2026-07-01: upcoming' })).toBeInTheDocument()
    expect(screen.getByText(/Legend:/)).toBeInTheDocument()
  })
})
