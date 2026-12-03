import { useEffect, useRef, useState } from 'react'
import type { ClipRange } from '@/lib/exercise-recording'
import {
  prepareExerciseDemonstration,
  type PreparedDemonstration,
} from '@/lib/exercise-demo-preparation'

/** Identity of one prepared result: the capture, the chosen range and the take itself. */
function draftKey(file: File, range: ClipRange | null) {
  const span = range ? `${range.start}-${range.end}` : 'full'
  return `${file.name}:${file.size}:${file.lastModified}:${span}`
}

export function useExerciseDemoDraft(open: boolean) {
  const [cameraOpen, setCameraOpen] = useState(false)
  const [file, setFile] = useState<File | null>(null)
  const [duration, setDuration] = useState(0)
  const [range, setRange] = useState<ClipRange | null>(null)
  const videoRef = useRef<HTMLVideoElement>(null)
  const [preview, setPreview] = useState<string>()
  const prepared = useRef<{ key: string; result: PreparedDemonstration } | null>(null)
  const uploaded = useRef<{ key: string; url: string } | null>(null)
  // Bumped whenever the take changes so a late preparation can never publish itself.
  const attempt = useRef(0)

  function invalidate() {
    attempt.current += 1
    prepared.current = null
    uploaded.current = null
  }

  useEffect(() => {
    if (!open) {
      setCameraOpen(false)
      setFile(null)
      setRange(null)
      invalidate()
    }
  }, [open])

  useEffect(() => {
    if (!file) {
      setPreview(undefined)
      return
    }
    const url = URL.createObjectURL(file)
    setPreview(url)
    return () => URL.revokeObjectURL(url)
  }, [file])

  function capture(next: File, seconds: number) {
    invalidate()
    setFile(next)
    setDuration(seconds)
    setRange(null)
    setCameraOpen(false)
  }

  function discard() {
    invalidate()
    setFile(null)
    setRange(null)
  }

  async function prepare(source: File, currentRange: ClipRange | null) {
    const key = draftKey(source, currentRange)
    if (prepared.current?.key === key) return prepared.current.result
    const epoch = attempt.current
    const result = await prepareExerciseDemonstration({ source, video: videoRef.current, range: currentRange })
    if (epoch !== attempt.current) {
      throw new Error('This take changed while it was being prepared. Save it again.')
    }
    prepared.current = { key, result }
    return result
  }

  async function getMedia(upload: (file: File) => Promise<string>) {
    if (!file) return undefined
    const key = draftKey(file, range)
    if (uploaded.current?.key === key) return uploaded.current.url

    const epoch = attempt.current
    const result = await prepare(file, range)
    // A retried save reuses the prepared result instead of re-encoding the take.
    const url = await upload(result.file)
    if (epoch !== attempt.current) {
      throw new Error('This take changed while it was being prepared. Save it again.')
    }
    uploaded.current = { key, url }
    return url
  }

  function changeRange(next: ClipRange | null) {
    setRange(next)
    invalidate()
  }

  return {
    cameraOpen, setCameraOpen, preview, file, capture, discard, getMedia,
    duration, range, changeRange, videoRef,
  }
}
