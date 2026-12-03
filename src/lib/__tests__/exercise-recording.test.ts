import { expect, it } from 'vitest'
import { assertFinalClipBytes, recordingFile } from '../exercise-recording'
import { MAX_EXERCISE_CAPTURE_BYTES, MAX_EXERCISE_CLIP_BYTES } from '../exercise-media'

const recorder = { mimeType: 'video/webm' } as MediaRecorder

function clipOf(bytes: number) {
  return new Blob([new Uint8Array(bytes)], { type: 'video/webm' })
}

it('accepts a longer demonstration larger than the old 1 MB cap', () => {
  const clip = recordingFile(recorder, [clipOf(2_500_000)])
  expect(clip.size).toBe(2_500_000)
  expect(clip.type).toBe('video/webm')
})

it('keeps a 30 second take above the permanent limit as a working capture', () => {
  const clip = recordingFile(recorder, [clipOf(MAX_EXERCISE_CLIP_BYTES + 1)])
  expect(clip.size).toBe(MAX_EXERCISE_CLIP_BYTES + 1)
})

it('guards the working capture with its own, larger limit', () => {
  expect(() => recordingFile(recorder, [clipOf(MAX_EXERCISE_CAPTURE_BYTES + 1)]))
    .toThrow('The recorded take is too large to prepare. Record a shorter take.')
})

it('rejects an empty chunk list', () => {
  expect(() => recordingFile(recorder, [])).toThrow('No playable clip was captured. Try again.')
})

it('rejects the permanent output above 3 MB', () => {
  expect(() => assertFinalClipBytes(MAX_EXERCISE_CLIP_BYTES + 1)).toThrow('The clip exceeds 3 MB.')
  expect(() => assertFinalClipBytes(MAX_EXERCISE_CLIP_BYTES)).not.toThrow()
})
