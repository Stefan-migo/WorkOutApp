import {
  EXERCISE_CLIP_DURATION_TOLERANCE_SECONDS,
  MAX_EXERCISE_CLIP_BYTES,
  TARGET_EXERCISE_CLIP_BYTES,
} from './exercise-media'
import { assertFinalClipBytes, renderVideoClip, type ClipRange } from './exercise-recording'

export interface ExerciseDemoProfile {
  id: 'standard' | 'compact'
  /** Longest side in px. Aspect ratio is preserved and a smaller source is never enlarged. */
  maxSide: number
  fps: number
  videoBitsPerSecond: number
}

/**
 * Local optimization profiles, tried in order and always from the original capture.
 * They are a starting point: a fast movement or a wide frame may need more detail,
 * so acceptance is decided by the measured output, never by the requested bitrate.
 */
export const EXERCISE_DEMO_PROFILES: readonly ExerciseDemoProfile[] = [
  { id: 'standard', maxSide: 480, fps: 15, videoBitsPerSecond: 450_000 },
  { id: 'compact', maxSide: 360, fps: 12, videoBitsPerSecond: 300_000 },
]

export interface PreparedDemonstration {
  file: File
  bytes: number
  /** Measured duration when readable, otherwise the requested range length. */
  duration: number
  durationVerified: boolean
  profile: ExerciseDemoProfile['id'] | 'source'
  attempts: number
}

export interface PrepareDemonstrationOptions {
  source: File
  /** Element with real `videoWidth`/`videoHeight`/`duration` for re-encoding. */
  video: HTMLVideoElement | null
  range: ClipRange | null
  signal?: AbortSignal
  /** Injectable probe; defaults to reading the produced file's metadata. */
  measureDuration?: (file: File) => Promise<number | null>
}

function abortError() {
  return new DOMException('Demonstration preparation was cancelled.', 'AbortError')
}

/**
 * Reads the duration of a produced file. Returns null when the container does not
 * expose a usable duration — never 0, which would look like a valid measurement.
 */
export function measureExerciseClipDuration(file: File): Promise<number | null> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file)
    const video = document.createElement('video')
    let settled = false
    const finish = (value: number | null) => {
      if (settled) return
      settled = true
      window.clearTimeout(timer)
      video.removeAttribute('src')
      URL.revokeObjectURL(url)
      resolve(value)
    }
    const timer = window.setTimeout(() => finish(null), 5000)
    video.preload = 'metadata'
    video.muted = true
    video.onloadedmetadata = () => {
      const duration = video.duration
      finish(Number.isFinite(duration) && duration > 0 ? duration : null)
    }
    video.onerror = () => finish(null)
    video.src = url
  })
}

/**
 * Produces the single permanent demonstration from a working capture: one trim +
 * optimize pass per profile (at most two, the second from the original), then the
 * measured output decides. An already compliant take is returned untouched, and a
 * result that cannot fit the permanent budget throws instead of uploading the raw
 * capture, so the caller keeps the draft and offers a retry.
 */
export async function prepareExerciseDemonstration(
  options: PrepareDemonstrationOptions,
): Promise<PreparedDemonstration> {
  const { source, video, range, signal } = options
  const measure = options.measureDuration ?? measureExerciseClipDuration

  const untouched: PreparedDemonstration = {
    file: source,
    bytes: source.size,
    duration: 0,
    durationVerified: false,
    profile: 'source',
    attempts: 0,
  }

  // Nothing to trim and already within the optimization goal: never degrade it.
  if (!range && source.size <= TARGET_EXERCISE_CLIP_BYTES) return untouched
  if (!video) {
    // Without a preview element there is nothing to re-encode; only an already
    // compliant file can be accepted, never a large capture.
    if (source.size <= MAX_EXERCISE_CLIP_BYTES) return untouched
    throw new Error('Open the recorded preview before saving this demonstration.')
  }

  const sourceDuration = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : null
  const start = Math.max(0, range?.start ?? 0)
  const requestedEnd = range?.end ?? sourceDuration
  if (requestedEnd === null || !Number.isFinite(requestedEnd)) {
    throw new Error('The recorded take has no readable duration. Record it again.')
  }
  const end = sourceDuration === null ? requestedEnd : Math.min(requestedEnd, sourceDuration)
  const requested = end - start
  if (!(requested >= 0.2)) {
    throw new Error('The selected range is too short. Keep at least a moment of the movement.')
  }
  const tolerance = Math.max(EXERCISE_CLIP_DURATION_TOLERANCE_SECONDS, requested * 0.15)

  let attempts = 0
  let fallback: Omit<PreparedDemonstration, 'attempts'> | null = null
  for (const profile of EXERCISE_DEMO_PROFILES) {
    if (signal?.aborted) throw abortError()
    attempts += 1
    const file = await renderVideoClip(video, {
      range: { start, end },
      maxSide: profile.maxSide,
      fps: profile.fps,
      videoBitsPerSecond: profile.videoBitsPerSecond,
      signal,
    })
    if (file.size > MAX_EXERCISE_CLIP_BYTES) continue

    // The requested bitrate is only a hint for the encoder, so trust the output.
    const measured = await measure(file)
    if (measured !== null && Math.abs(measured - requested) > tolerance) continue

    const result: Omit<PreparedDemonstration, 'attempts'> = {
      file,
      bytes: file.size,
      duration: measured ?? requested,
      durationVerified: measured !== null,
      profile: profile.id,
    }
    if (file.size <= TARGET_EXERCISE_CLIP_BYTES) return { ...result, attempts }
    fallback ??= result
  }

  if (fallback) {
    assertFinalClipBytes(fallback.bytes)
    return { ...fallback, attempts }
  }
  throw new Error(
    'The demonstration is still too large after optimization. Keep this screen open and try a shorter take.',
  )
}
