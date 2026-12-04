// Metadata is optional: unsupported media must not prevent an upload.
export async function readVideoDuration(file: File): Promise<number | undefined> {
  if (file.type !== 'video/mp4') return undefined
  return new Promise(resolve => {
    const video = document.createElement('video')
    const url = URL.createObjectURL(file)
    const finish = (duration?: number) => {
      clearTimeout(timer)
      video.onloadedmetadata = null
      video.onerror = null
      video.removeAttribute('src')
      video.load()
      URL.revokeObjectURL(url)
      resolve(duration)
    }
    const timer = setTimeout(() => finish(), 5000)
    video.preload = 'metadata'
    video.onloadedmetadata = () => finish(Number.isFinite(video.duration) && video.duration >= 0 ? video.duration : undefined)
    video.onerror = () => finish()
    video.src = url
  })
}
