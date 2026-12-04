import Link from 'next/link'

interface HeatmapCell {
  date: string
  count: number
  future?: boolean
  href?: string
}

interface ConsistencyHeatmapProps {
  heatmap: HeatmapCell[][]
  periodLabel?: string
}

export default function ConsistencyHeatmap({ heatmap, periodLabel }: ConsistencyHeatmapProps) {
  return (
    <div className="glass-card flex min-w-0 flex-col gap-2 rounded-card p-4 md:col-span-7">
      <h3 className="text-lg font-semibold text-fg-2">Consistency</h3>
      {periodLabel && <p className="text-xs text-muted">{periodLabel}</p>}
      <div className="grid grid-cols-7 gap-1 text-center text-xs text-muted" aria-hidden="true">
        {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((day) => <span key={day}>{day}</span>)}
      </div>
      <div className="grid grid-cols-7 gap-1" role="group" aria-label="Consistency calendar">
        {heatmap.flat().map(({ date, count, future, href }) => {
          const label = `${date}: ${future ? 'upcoming' : count ? `${count} session${count === 1 ? '' : 's'}` : 'no sessions'}`
          const cell = <span role="img" aria-label={label} title={label} className={`block h-5 rounded-sm ${future ? 'bg-surface-warm opacity-40' : count > 1 ? 'bg-accent' : count === 1 ? 'bg-accent/55' : 'bg-surface-warm'}`} />
          return <div key={date}>{href && !future ? <Link href={href} aria-label={`View logs for ${date}`}>{cell}</Link> : cell}</div>
        })}
      </div>
      <p className="text-xs text-muted">Legend: no sessions · one session · multiple sessions · upcoming</p>
      <p className="text-xs text-muted">{heatmap.flat().filter(({ count, future }) => count > 0 && !future).length} active days in this period</p>
    </div>
  )
}
