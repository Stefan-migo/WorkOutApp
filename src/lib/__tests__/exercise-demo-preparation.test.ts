import { describe, it, expect, vi, beforeEach } from 'vitest'
import { MAX_EXERCISE_CLIP_BYTES, TARGET_EXERCISE_CLIP_BYTES } from '../exercise-media'
import type { RenderClipOptions } from '../exercise-recording'

const { renderMock } = vi.hoisted(() => ({ renderMock: vi.fn() }))

vi.mock('@/lib/exercise-recording', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/exercise-recording')>()
  return { ...actual, renderVideoClip: renderMock }
})

const { prepareExerciseDemonstration, EXERCISE_DEMO_PROFILES } = await import('../exercise-demo-preparation')

function clipOf(bytes: number) {
  return new File([new Uint8Array(bytes)], 'demonstration.webm', { type: 'video/webm' })
}

function fakeVideo(overrides: Partial<{ duration: number; videoWidth: number; videoHeight: number }> = {}) {
  return { duration: 30, videoWidth: 640, videoHeight: 480, ...overrides } as unknown as HTMLVideoElement
}

const source = clipOf(4_000_000)

beforeEach(() => {
  renderMock.mockReset()
})

describe('prepareExerciseDemonstration', () => {
  it('leaves an already compliant take untouched when there is nothing to trim', async () => {
    const small = clipOf(1_000_000)
    const result = await prepareExerciseDemonstration({ source: small, video: null, range: null })

    expect(result.profile).toBe('source')
    expect(result.file).toBe(small)
    expect(result.attempts).toBe(0)
    expect(renderMock).not.toHaveBeenCalled()
  })

  it('optimizes a large take even when the user applied no trim', async () => {
    const optimized = clipOf(1_500_000)
    renderMock.mockResolvedValue(optimized)

    const result = await prepareExerciseDemonstration({
      source,
      video: fakeVideo(),
      range: null,
      measureDuration: async () => 30,
    })

    expect(result.profile).toBe('standard')
    expect(result.bytes).toBe(1_500_000)
    expect(result.attempts).toBe(1)
    expect(result.durationVerified).toBe(true)
    expect(resolveOptions(0)).toMatchObject({
      range: { start: 0, end: 30 },
      maxSide: 480,
      fps: 15,
      videoBitsPerSecond: 450_000,
    })
  })

  it('keeps the requested range and passes it to the single render pass', async () => {
    renderMock.mockResolvedValue(clipOf(900_000))

    const result = await prepareExerciseDemonstration({
      source,
      video: fakeVideo(),
      range: { start: 4, end: 24 },
      measureDuration: async () => 20,
    })

    expect(resolveOptions(0).range).toEqual({ start: 4, end: 24 })
    expect(result.duration).toBe(20)
    expect(renderMock).toHaveBeenCalledTimes(1)
  })

  it('tries the compact profile from the original when the first still exceeds the maximum', async () => {
    renderMock
      .mockResolvedValueOnce(clipOf(MAX_EXERCISE_CLIP_BYTES + 1))
      .mockResolvedValueOnce(clipOf(1_200_000))

    const result = await prepareExerciseDemonstration({
      source,
      video: fakeVideo(),
      range: { start: 0, end: 30 },
      measureDuration: async () => 30,
    })

    expect(result.profile).toBe('compact')
    expect(result.attempts).toBe(2)
    expect(renderMock).toHaveBeenCalledTimes(2)
    expect(resolveOptions(1)).toMatchObject({ maxSide: 360, fps: 12, videoBitsPerSecond: 300_000 })
    // the second attempt always starts from the original capture
    expect(resolveOptions(1).range).toEqual({ start: 0, end: 30 })
  })

  it('prefers the higher quality profile that fits the maximum but not the target', async () => {
    const between = TARGET_EXERCISE_CLIP_BYTES + 100_000
    renderMock
      .mockResolvedValueOnce(clipOf(between))
      .mockResolvedValueOnce(clipOf(MAX_EXERCISE_CLIP_BYTES - 100_000))

    const result = await prepareExerciseDemonstration({
      source,
      video: fakeVideo(),
      range: { start: 0, end: 30 },
      measureDuration: async () => 30,
    })

    expect(result.profile).toBe('standard')
    expect(result.bytes).toBe(between)
    expect(result.attempts).toBe(2)
  })

  it('rejects a profile whose produced duration does not match the range', async () => {
    renderMock
      .mockResolvedValueOnce(clipOf(500_000))
      .mockResolvedValueOnce(clipOf(600_000))
    const measure = vi.fn<(file: File) => Promise<number | null>>()
      .mockResolvedValueOnce(10)
      .mockResolvedValueOnce(30)

    const result = await prepareExerciseDemonstration({
      source,
      video: fakeVideo(),
      range: { start: 0, end: 30 },
      measureDuration: measure,
    })

    expect(result.profile).toBe('compact')
    expect(result.attempts).toBe(2)
  })

  it('accepts the output when the container reports no usable duration', async () => {
    renderMock.mockResolvedValue(clipOf(800_000))

    const result = await prepareExerciseDemonstration({
      source,
      video: fakeVideo(),
      range: { start: 0, end: 30 },
      measureDuration: async () => null,
    })

    expect(result.durationVerified).toBe(false)
    expect(result.duration).toBe(30)
  })

  it('never uploads an oversized original as a silent fallback', async () => {
    renderMock.mockResolvedValue(clipOf(MAX_EXERCISE_CLIP_BYTES + 1))

    await expect(
      prepareExerciseDemonstration({
        source,
        video: fakeVideo(),
        range: { start: 0, end: 30 },
        measureDuration: async () => 30,
      }),
    ).rejects.toThrow('The demonstration is still too large after optimization.')
    expect(renderMock).toHaveBeenCalledTimes(EXERCISE_DEMO_PROFILES.length)
  })

  it('clamps the requested end to the real duration of the capture', async () => {
    renderMock.mockResolvedValue(clipOf(700_000))

    await prepareExerciseDemonstration({
      source,
      video: fakeVideo({ duration: 12 }),
      range: { start: 0, end: 30 },
      measureDuration: async () => 12,
    })

    expect(resolveOptions(0).range).toEqual({ start: 0, end: 12 })
  })

  it('refuses a range that is too short to be useful', async () => {
    await expect(
      prepareExerciseDemonstration({
        source,
        video: fakeVideo(),
        range: { start: 5, end: 5.05 },
        measureDuration: async () => 1,
      }),
    ).rejects.toThrow('The selected range is too short.')
    expect(renderMock).not.toHaveBeenCalled()
  })

  it('refuses a large capture without a preview element to re-encode', async () => {
    await expect(prepareExerciseDemonstration({ source, video: null, range: null }))
      .rejects.toThrow('Open the recorded preview before saving this demonstration.')
  })

  it('refuses a take whose duration cannot be read', async () => {
    await expect(
      prepareExerciseDemonstration({
        source,
        video: fakeVideo({ duration: Number.POSITIVE_INFINITY }),
        range: null,
        measureDuration: async () => null,
      }),
    ).rejects.toThrow('The recorded take has no readable duration.')
  })

  it('stops before rendering when the cancellation signal is already aborted', async () => {
    const controller = new AbortController()
    controller.abort()

    await expect(
      prepareExerciseDemonstration({
        source,
        video: fakeVideo(),
        range: { start: 0, end: 30 },
        signal: controller.signal,
        measureDuration: async () => 30,
      }),
    ).rejects.toThrow('Demonstration preparation was cancelled.')
    expect(renderMock).not.toHaveBeenCalled()
  })
})

function resolveOptions(call: number) {
  return renderMock.mock.calls[call]![1] as RenderClipOptions
}
