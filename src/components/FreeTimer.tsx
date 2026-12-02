'use client'

import { useState } from 'react'
import { Button } from '@/components/ui/Button'
import { useTimer } from '@/hooks/useTimer'
import { useStopwatch } from '@/hooks/useStopwatch'
import { useBeep } from '@/hooks/useBeep'
import { formatTime } from '@/lib/format'

const display = 'py-8 text-center font-mono text-6xl font-bold tabular-nums text-fg-2 sm:text-7xl'
const panel = 'glass-card flex flex-col gap-6 rounded-card p-6'
const field = 'min-h-11 w-full rounded-control border border-border bg-surface px-3 text-base text-fg-2 focus-visible:focus-ring'

export function FreeCountdown() {
  const [minutes, setMinutes] = useState('1')
  const [seconds, setSeconds] = useState('0')
  const { beep, unlock } = useBeep()
  const duration = Number(minutes) * 60 + Number(seconds)
  const valid = Number.isInteger(Number(minutes)) && Number(minutes) >= 0 && Number(minutes) <= 999
    && Number.isInteger(Number(seconds)) && Number(seconds) >= 0 && Number(seconds) <= 59 && duration > 0
  const timer = useTimer(duration, () => beep({ duration: 1, pitch: 880 }))
  const active = timer.status === 'running' || timer.status === 'paused'
  const shown = timer.status === 'idle' ? (valid ? duration : 0) : timer.timeLeft
  return (
    <section className={panel} aria-label="Countdown">
      <fieldset disabled={active} className="grid grid-cols-2 gap-4">
        <legend className="sr-only">Countdown duration</legend>
        <label className="flex min-w-0 flex-col gap-2 text-sm font-semibold">Minutes
          <input className={field} type="number" inputMode="numeric" min={0} max={999} step={1} value={minutes} onChange={(event) => { timer.reset(); setMinutes(event.target.value) }} />
        </label>
        <label className="flex min-w-0 flex-col gap-2 text-sm font-semibold">Seconds
          <input className={field} type="number" inputMode="numeric" min={0} max={59} step={1} value={seconds} onChange={(event) => { timer.reset(); setSeconds(event.target.value) }} />
        </label>
      </fieldset>
      <div role="timer" aria-label="Time remaining" className={display}>{formatTime(shown)}</div>
      <p role="status" className="text-center text-sm text-muted">{timer.status === 'complete' ? "Time’s up!" : timer.status === 'paused' ? 'Paused' : timer.status === 'running' ? 'Counting down' : 'Ready'}</p>
      {!valid && <p role="alert" className="text-sm text-danger">Choose 0–999 minutes and 0–59 seconds, with a total greater than zero.</p>}
      <div className="flex flex-wrap justify-center gap-3">
        {timer.status === 'running'
          ? <Button size="lg" onClick={timer.pause}>Pause</Button>
          : <Button size="lg" disabled={!valid} onClick={() => { unlock(); if (timer.status === 'paused') timer.resume(); else timer.start() }}>{timer.status === 'paused' ? 'Continue' : timer.status === 'complete' ? 'Start again' : 'Start'}</Button>}
        <Button size="lg" variant="outline" onClick={timer.reset}>Reset</Button>
      </div>
    </section>
  )
}

export function FreeStopwatch() {
  const clock = useStopwatch()
  return (
    <section className={panel} aria-label="Stopwatch">
      <div role="timer" aria-label="Elapsed time" className={display}>{formatTime(Math.floor(clock.elapsed / 1000))}<span className="text-2xl">.{Math.floor(clock.elapsed % 1000 / 100)}</span></div>
      <p role="status" className="text-center text-sm text-muted">{clock.running ? 'Running' : clock.elapsed > 0 ? 'Paused' : 'Ready'}</p>
      <div className="flex flex-wrap justify-center gap-3">
        {clock.running
          ? <Button size="lg" onClick={clock.pause}>Pause</Button>
          : <Button size="lg" onClick={clock.start}>{clock.elapsed > 0 ? 'Continue' : 'Start'}</Button>}
        <Button size="lg" variant="outline" onClick={clock.reset}>Reset</Button>
      </div>
    </section>
  )
}
