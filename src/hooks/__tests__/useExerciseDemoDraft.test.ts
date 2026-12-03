import { describe, it, expect, vi, beforeEach, afterEach, type Mock } from 'vitest'
import { renderHook, act, cleanup } from '@testing-library/react'
import type { PreparedDemonstration } from '@/lib/exercise-demo-preparation'

const { prepareMock } = vi.hoisted(() => ({ prepareMock: vi.fn() }))

vi.mock('@/lib/exercise-demo-preparation', () => ({
  prepareExerciseDemonstration: prepareMock,
}))

const { useExerciseDemoDraft } = await import('../useExerciseDemoDraft')

function fileOf(name: string, bytes = 1_000_000) {
  return new File([new Uint8Array(bytes)], name, { type: 'video/webm', lastModified: 1 })
}

function prepared(): PreparedDemonstration {
  return {
    file: new File([new Uint8Array(500_000)], 'prepared.webm', { type: 'video/webm' }),
    bytes: 500_000,
    duration: 10,
    durationVerified: true,
    profile: 'standard',
    attempts: 1,
  }
}

let upload: Mock<(file: File) => Promise<string>>

beforeEach(() => {
  prepareMock.mockReset()
  upload = vi.fn(async (file: File) => {
    void file
    return 'https://media.example/final'
  })
})

afterEach(cleanup)

describe('useExerciseDemoDraft', () => {
  it('returns no media when nothing was recorded', async () => {
    const { result } = renderHook(() => useExerciseDemoDraft(true))
    await expect(result.current.getMedia(upload)).resolves.toBeUndefined()
    expect(prepareMock).not.toHaveBeenCalled()
  })

  it('prepares once and reuses the confirmed upload on a retried save', async () => {
    const source = fileOf('take.webm')
    prepareMock.mockResolvedValue(prepared())
    const { result } = renderHook(() => useExerciseDemoDraft(true))
    act(() => result.current.capture(source, 10))

    const first = await result.current.getMedia(upload)
    const second = await result.current.getMedia(upload)

    expect(first).toBe('https://media.example/final')
    expect(second).toBe(first)
    expect(prepareMock).toHaveBeenCalledTimes(1)
    expect(upload).toHaveBeenCalledTimes(1)
  })

  it('re-prepares after a failed upload without re-encoding the same result', async () => {
    const source = fileOf('take.webm')
    prepareMock.mockResolvedValue(prepared())
    upload.mockRejectedValueOnce(new Error('network down'))
    const { result } = renderHook(() => useExerciseDemoDraft(true))
    act(() => result.current.capture(source, 10))

    await expect(result.current.getMedia(upload)).rejects.toThrow('network down')
    await expect(result.current.getMedia(upload)).resolves.toBe('https://media.example/final')

    expect(prepareMock).toHaveBeenCalledTimes(1)
    expect(upload).toHaveBeenCalledTimes(2)
  })

  it('invalidates the prepared result when the range changes', async () => {
    const source = fileOf('take.webm')
    prepareMock.mockResolvedValue(prepared())
    const { result } = renderHook(() => useExerciseDemoDraft(true))
    act(() => result.current.capture(source, 10))

    await result.current.getMedia(upload)
    act(() => result.current.changeRange({ start: 1, end: 8 }))
    await result.current.getMedia(upload)

    expect(prepareMock).toHaveBeenCalledTimes(2)
    expect(prepareMock.mock.calls[1]![0]).toMatchObject({ range: { start: 1, end: 8 } })
    expect(upload).toHaveBeenCalledTimes(2)
  })

  it('keeps the draft when preparation fails and never uploads the raw capture', async () => {
    const source = fileOf('take.webm')
    prepareMock.mockRejectedValue(new Error('The demonstration is still too large after optimization.'))
    const { result } = renderHook(() => useExerciseDemoDraft(true))
    act(() => result.current.capture(source, 10))

    await expect(result.current.getMedia(upload)).rejects.toThrow('still too large')
    expect(upload).not.toHaveBeenCalled()
    expect(result.current.file).toBe(source)
  })

  it('never lets a late preparation publish a take that was already replaced', async () => {
    const source = fileOf('first.webm')
    const replacement = fileOf('second.webm')
    let resolvePrepare: ((value: PreparedDemonstration) => void) | undefined
    prepareMock.mockImplementationOnce(
      () => new Promise<PreparedDemonstration>((resolve) => { resolvePrepare = resolve }),
    )
    const { result } = renderHook(() => useExerciseDemoDraft(true))
    act(() => result.current.capture(source, 10))

    const pending = result.current.getMedia(upload)
    act(() => result.current.capture(replacement, 10))
    resolvePrepare!(prepared())

    await expect(pending).rejects.toThrow('This take changed while it was being prepared.')
    expect(upload).not.toHaveBeenCalled()
    expect(result.current.file).toBe(replacement)
  })

  it('drops the prepared result when the draft is discarded', async () => {
    const source = fileOf('take.webm')
    prepareMock.mockResolvedValue(prepared())
    const { result } = renderHook(() => useExerciseDemoDraft(true))
    act(() => result.current.capture(source, 10))
    await result.current.getMedia(upload)

    act(() => result.current.discard())
    expect(result.current.file).toBeNull()

    await expect(result.current.getMedia(upload)).resolves.toBeUndefined()
    expect(upload).toHaveBeenCalledTimes(1)
  })
})
