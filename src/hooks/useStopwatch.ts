'use client'

import { useEffect, useRef, useState } from 'react'

export function useStopwatch() {
  const [elapsed, setElapsed] = useState(0)
  const [running, setRunning] = useState(false)
  const accumulated = useRef(0)
  const startedAt = useRef(0)

  useEffect(() => {
    if (!running) return
    const tick = () => setElapsed(accumulated.current + Date.now() - startedAt.current)
    const interval = setInterval(tick, 100)
    document.addEventListener('visibilitychange', tick)
    return () => {
      clearInterval(interval)
      document.removeEventListener('visibilitychange', tick)
    }
  }, [running])

  function start() {
    if (running) return
    startedAt.current = Date.now()
    setRunning(true)
  }
  function pause() {
    if (!running) return
    accumulated.current += Date.now() - startedAt.current
    setElapsed(accumulated.current)
    setRunning(false)
  }
  function reset() {
    accumulated.current = 0
    setElapsed(0)
    setRunning(false)
  }
  return { elapsed, running, start, pause, reset }
}
