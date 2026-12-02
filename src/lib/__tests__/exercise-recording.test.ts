import { expect, it } from 'vitest'
import { recordingFile } from '../exercise-recording'

const recorder = { mimeType: 'video/webm' } as MediaRecorder
it('accepts a longer demonstration larger than the old 1 MB cap', () => {
  const clip = recordingFile(recorder, [new Blob([new Uint8Array(2_500_000)], { type: 'video/webm' })])
  expect(clip.size).toBe(2_500_000)
  expect(clip.type).toBe('video/webm')
})
it('rejects demonstrations larger than 3 MB before upload', () => {
  expect(() => recordingFile(recorder, [new Blob([new Uint8Array(3 * 1024 * 1024 + 1)], { type: 'video/webm' })])).toThrow('The clip exceeds 3 MB.')
})
