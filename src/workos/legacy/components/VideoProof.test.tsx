import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
const m = vi.hoisted(() => ({ getOrderAssetUrl: vi.fn() }))
vi.mock('@/workos/actions/delivery', () => ({ getOrderAssetUrl: m.getOrderAssetUrl, listOrderAssets: vi.fn() }))
import { VideoProof } from './VideoProof'

const asset = { id: 'v1', label: 'Video draft', kind: 'preview' as const, version: 2, filename: 'draft.mp4', mimeType: 'video/mp4', filesize: 100 }
const comments = [{ id: 1, x: 25, y: 50, text: 'Change this', kind: 'timecode' as const, timeSec: 3, assetId: 'v1' }]
beforeEach(() => { vi.resetAllMocks(); m.getOrderAssetUrl.mockResolvedValue({ url: '/signed-video' }) })
afterEach(() => { cleanup(); vi.restoreAllMocks() })

async function mount() {
  const onPin = vi.fn(), onSelect = vi.fn()
  const result = render(<VideoProof code="AIS-1" asset={asset} comments={comments} active={null} onPin={onPin} onSelect={onSelect} showPins />)
  const video = await screen.findByLabelText('Video draft') as HTMLVideoElement
  let paused = true
  Object.defineProperties(video, { duration: { configurable: true, value: 12 }, readyState: { configurable: true, value: 1 }, paused: { configurable: true, get: () => paused } })
  const play = vi.spyOn(video, 'play').mockImplementation(async () => { paused = false; fireEvent.play(video) })
  const pause = vi.spyOn(video, 'pause').mockImplementation(() => { paused = true; fireEvent.pause(video) })
  fireEvent.loadedMetadata(video)
  const frame = screen.getByRole('group', { name: /Space phát/ })
  vi.spyOn(frame, 'getBoundingClientRect').mockReturnValue({ left: 0, top: 0, width: 200, height: 100, right: 200, bottom: 100, x: 0, y: 0, toJSON: () => ({}) })
  return { ...result, video, frame, onPin, onSelect, play, pause }
}
it('pins only a paused loaded frame at the current second with normalized coordinates', async () => {
  const { video, frame, onPin } = await mount()
  video.currentTime = 4.25
  fireEvent.click(frame, { clientX: 50, clientY: 50 })
  expect(onPin).toHaveBeenCalledWith({ x: 25, y: 50 }, 4.25)
  fireEvent.click(screen.getByRole('button', { name: 'Phát' }))
  fireEvent.click(frame, { clientX: 100, clientY: 50 })
  expect(onPin).toHaveBeenCalledTimes(1)
})
it('supports Space and one-second arrows with duration clamping', async () => {
  const { video, frame, play, pause } = await mount()
  fireEvent.keyDown(frame, { code: 'Space' })
  expect(play).toHaveBeenCalledOnce()
  fireEvent.keyDown(frame, { code: 'Space' })
  expect(pause).toHaveBeenCalled()
  video.currentTime = 5
  fireEvent.keyDown(frame, { key: 'ArrowRight' })
  expect(video.currentTime).toBe(6)
  fireEvent.keyDown(frame, { key: 'ArrowLeft' })
  expect(video.currentTime).toBe(5)
  video.currentTime = 12
  fireEvent.keyDown(frame, { key: 'ArrowRight' })
  expect(video.currentTime).toBe(12)
  video.currentTime = 0
  fireEvent.keyDown(frame, { key: 'ArrowLeft' })
  expect(video.currentTime).toBe(0)
})
it('seeks to timeline comments and repeats sidebar seek requests for the same comment', async () => {
  const { video, onPin, onSelect, rerender } = await mount()
  fireEvent.click(screen.getByRole('button', { name: 'Tua tới góp ý 0:03' }))
  expect(video.currentTime).toBe(3)
  expect(onSelect).toHaveBeenCalledWith(1)
  expect(onPin).not.toHaveBeenCalled()
  const props = { code: 'AIS-1', asset, comments, active: 1, onSelect, onPin, showPins: true }
  rerender(<VideoProof {...props} seekRequest={1} />)
  video.currentTime = 8
  rerender(<VideoProof {...props} seekRequest={2} />)
  expect(video.currentTime).toBe(3)
})
