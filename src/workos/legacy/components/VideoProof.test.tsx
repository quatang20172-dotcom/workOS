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
function surface() {
  const el = screen.getByTestId('proof-surface')
  vi.spyOn(el, 'getBoundingClientRect').mockReturnValue({ left: 0, top: 0, width: 200, height: 100, right: 200, bottom: 100, x: 0, y: 0, toJSON: () => ({}) })
  return el
}
// jsdom's PointerEvent drops clientX/clientY, so dispatch mouse events under pointer names.
const ptr = (el: HTMLElement, type: string, x: number, y: number) => fireEvent(el, new MouseEvent(type, { bubbles: true, cancelable: true, clientX: x, clientY: y }))
const tap = (el: HTMLElement, x: number, y: number) => { ptr(el, 'pointerdown', x, y); ptr(el, 'pointerup', x, y) }
it('pins only a paused loaded frame at the current second with normalized coordinates', async () => {
  const { video, onPin } = await mount()
  video.currentTime = 4.25
  tap(surface(), 50, 50)
  expect(onPin).toHaveBeenCalledWith({ x: 25, y: 50 }, 4.25, undefined, expect.objectContaining({ preset: 'desktop' }))
  fireEvent.click(screen.getByRole('button', { name: 'Phát' }))
  tap(surface(), 100, 50)
  expect(onPin).toHaveBeenCalledTimes(1)
  expect(screen.getByText(/Tạm dừng video/)).toBeTruthy()
})
it('draws an arrow on the paused frame and sends it with the timecode', async () => {
  const { video, onPin } = await mount()
  video.currentTime = 2
  fireEvent.click(screen.getByRole('button', { name: 'Mũi tên' }))
  const el = surface()
  ptr(el, 'pointerdown', 20, 20); ptr(el, 'pointermove', 100, 60); ptr(el, 'pointerup', 100, 60)
  fireEvent.click(screen.getByRole('button', { name: 'Gắn nét vào trao đổi' }))
  expect(onPin).toHaveBeenCalledWith({ x: 10, y: 20 }, 2, undefined, expect.objectContaining({ shape: expect.objectContaining({ tool: 'arrow', points: [{ x: 10, y: 20 }, { x: 50, y: 60 }] }) }))
})
it('shows a drawn mark only around its second', async () => {
  const marked = [{ id: 9, x: 10, y: 10, text: 'Logo', kind: 'timecode' as const, timeSec: 3, assetId: 'v1', proof: { preset: 'desktop' as const, viewportWidth: 1280, scrollY: 0, shape: { tool: 'rect' as const, color: '#2563eb', stroke: 2, points: [{ x: 10, y: 10 }, { x: 40, y: 40 }] } } }]
  render(<VideoProof code="AIS-1" asset={asset} src="/v.mp4" comments={marked} active={null} onSelect={vi.fn()} showPins readOnly />)
  const video = await screen.findByLabelText('Video draft') as HTMLVideoElement
  Object.defineProperties(video, { duration: { configurable: true, value: 12 } })
  fireEvent.loadedMetadata(video)
  video.currentTime = 3.2; fireEvent.timeUpdate(video)
  expect(document.querySelector('svg rect')).toBeTruthy()
  expect(screen.getByRole('button', { name: /Ghim 1: 0:03 · Logo/ })).toBeTruthy()
  video.currentTime = 6; fireEvent.timeUpdate(video)
  expect(document.querySelector('svg rect')).toBeNull()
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
