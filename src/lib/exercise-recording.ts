import {
  EXERCISE_VIDEO_TYPES,
  MAX_EXERCISE_CAPTURE_BYTES,
  MAX_EXERCISE_CLIP_BYTES,
} from './exercise-media'

export interface ClipRange {
  start: number
  end: number
}

export function createExerciseRecorder(stream: MediaStream, videoBitsPerSecond = 650_000) {
  const mimeType = ['video/mp4;codecs=avc1.42001E', 'video/mp4', 'video/webm;codecs=vp8', 'video/webm']
    .find((type) => MediaRecorder.isTypeSupported(type))
  if (!mimeType) throw new Error('This browser cannot record MP4 or WebM.')
  return new MediaRecorder(stream, { mimeType, videoBitsPerSecond })
}

function buildClipFile(chunks: Blob[], mimeType: string) {
  const type = (chunks[0]?.type || mimeType).split(';')[0] ?? ''
  const file = new File(chunks, type === 'video/mp4' ? 'demonstration.mp4' : 'demonstration.webm', { type })
  if (!EXERCISE_VIDEO_TYPES.has(type) || !file.size) throw new Error('No playable clip was captured. Try again.')
  return file
}

/**
 * Builds the *working capture* handed to the preview/optimization step. This is not
 * the permanent file: the 3 MiB budget belongs to the final output only, so a large
 * but valid take can still be trimmed and compressed instead of being thrown away.
 */
export function recordingFile(recorder: MediaRecorder, chunks: Blob[]) {
  const file = buildClipFile(chunks, recorder.mimeType)
  if (file.size > MAX_EXERCISE_CAPTURE_BYTES) {
    throw new Error('The recorded take is too large to prepare. Record a shorter take.')
  }
  return file
}

/** Last line of defence for anything that would become the permanent demonstration. */
export function assertFinalClipBytes(bytes: number) {
  if (bytes > MAX_EXERCISE_CLIP_BYTES) throw new Error('The clip exceeds 3 MB. Choose a shorter take.')
}

function seek(video: HTMLVideoElement, time: number) {
  if (Math.abs(video.currentTime - time) < 0.01 && !video.seeking) return Promise.resolve()
  return new Promise<void>((resolve, reject) => {
    const timeout = window.setTimeout(() => {
      video.removeEventListener('seeked', done)
      reject(new Error('Could not seek to the selected start. Try adjusting the trim.'))
    }, 4000)
    function done() {
      window.clearTimeout(timeout)
      resolve()
    }
    video.addEventListener('seeked', done, { once: true })
    video.currentTime = time
  })
}

export interface RenderClipOptions {
  range: ClipRange
  /** Longest side in px. 0 keeps the source size. Never upscales. */
  maxSide: number
  fps: number
  videoBitsPerSecond: number
  signal?: AbortSignal
}

function abortError() {
  return new DOMException('Demonstration preparation was cancelled.', 'AbortError')
}

/**
 * Single pass that trims and re-encodes at the requested profile: one canvas +
 * MediaRecorder round trip, never trim-then-compress. Aspect ratio is preserved and
 * a smaller source is never enlarged. The returned file is *not* size-checked here;
 * the caller decides whether it fits the permanent budget.
 */
export async function renderVideoClip(video: HTMLVideoElement, options: RenderClipOptions): Promise<File> {
  const { range, signal } = options
  const sourceWidth = video.videoWidth
  const sourceHeight = video.videoHeight
  const canvas = document.createElement('canvas')
  const context = canvas.getContext('2d')
  if (!context || !canvas.captureStream || !sourceWidth || !sourceHeight) {
    throw new Error('Optimizing recordings is unavailable in this browser. Record a shorter take instead.')
  }

  const longestSide = Math.max(sourceWidth, sourceHeight)
  const scale = options.maxSide > 0 ? Math.min(1, options.maxSide / longestSide) : 1
  canvas.width = Math.max(2, Math.round((sourceWidth * scale) / 2) * 2)
  canvas.height = Math.max(2, Math.round((sourceHeight * scale) / 2) * 2)

  if (signal?.aborted) throw abortError()
  video.pause()
  await seek(video, range.start)
  if (signal?.aborted) throw abortError()

  const stream = canvas.captureStream(options.fps)
  let frame = 0
  let timeout = 0
  // holder object keeps the recorder reachable from the finally block
  const holder: { current: MediaRecorder | null } = { current: null }
  const stopRecorder = () => {
    const recorder = holder.current
    if (recorder && recorder.state !== 'inactive') recorder.stop()
  }
  const onAbort = () => {
    window.clearTimeout(timeout)
    stopRecorder()
  }

  try {
    return await new Promise<File>((resolve, reject) => {
      const active = createExerciseRecorder(stream, options.videoBitsPerSecond)
      holder.current = active
      const chunks: Blob[] = []
      active.ondataavailable = ({ data }) => { if (data.size) chunks.push(data) }
      active.onerror = () => reject(new Error('Could not prepare this take. Try again.'))
      active.onstop = () => {
        if (signal?.aborted) {
          reject(abortError())
          return
        }
        try {
          resolve(buildClipFile(chunks, active.mimeType))
        } catch (error) {
          reject(error)
        }
      }

      function renderFrame() {
        if (signal?.aborted) {
          stopRecorder()
          return
        }
        if (video.ended || video.currentTime >= range.end) {
          stopRecorder()
          return
        }
        context!.drawImage(video, 0, 0, canvas.width, canvas.height)
        frame = requestAnimationFrame(renderFrame)
      }

      signal?.addEventListener('abort', onAbort, { once: true })
      active.start()
      context.drawImage(video, 0, 0, canvas.width, canvas.height)
      timeout = window.setTimeout(
        () => reject(new Error('The demonstration did not finish processing. Keep this screen open and try again.')),
        (range.end - range.start + 5) * 1000,
      )
      video.play().then(renderFrame, reject)
    })
  } finally {
    signal?.removeEventListener('abort', onAbort)
    window.clearTimeout(timeout)
    cancelAnimationFrame(frame)
    video.pause()
    stream.getTracks().forEach((track) => track.stop())
    // A rejected promise must never leave a recorder running in the background.
    const recorder = holder.current
    if (recorder && recorder.state !== 'inactive') {
      recorder.onstop = null
      recorder.ondataavailable = null
      recorder.onerror = null
      recorder.stop()
    }
  }
}
