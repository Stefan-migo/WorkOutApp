'use client'

import Link from 'next/link'
import { useState } from 'react'
import { Button } from '@/components/ui/Button'
import { PageHeading } from '@/components/ui/PageHeading'
import { FreeCountdown, FreeStopwatch } from '@/components/FreeTimer'

export default function FreeTimerPage() {
  const [mode, setMode] = useState<'countdown' | 'stopwatch'>('countdown')
  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-8">
      <Link href="/" className="w-fit text-sm font-semibold text-accent hover:underline">Back to Today</Link>
      <PageHeading title="Free timer" description="Time any exercise with a countdown or stopwatch." />
      <div className="flex flex-wrap gap-3" role="group" aria-label="Clock mode">
        <Button variant={mode === 'countdown' ? 'primary' : 'outline'} aria-pressed={mode === 'countdown'} onClick={() => setMode('countdown')}>Countdown</Button>
        <Button variant={mode === 'stopwatch' ? 'primary' : 'outline'} aria-pressed={mode === 'stopwatch'} onClick={() => setMode('stopwatch')}>Stopwatch</Button>
      </div>
      <div hidden={mode !== 'countdown'}><FreeCountdown /></div>
      <div hidden={mode !== 'stopwatch'}><FreeStopwatch /></div>
      <p className="text-sm text-muted">Keep this page open while timing your training.</p>
      <Link href="/history/new" className="min-h-11 text-sm font-semibold text-accent hover:underline">Log free training</Link>
    </div>
  )
}
