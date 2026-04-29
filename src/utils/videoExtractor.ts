import type { FrameData, VideoInfo, ExtractionSettings } from '../types'

export async function getVideoInfo(file: File): Promise<VideoInfo> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file)
    const video = document.createElement('video')
    video.preload = 'metadata'
    video.muted = true
    video.src = url

    video.onloadedmetadata = () => {
      resolve({
        file,
        url,
        duration: video.duration,
        width: video.videoWidth,
        height: video.videoHeight,
        name: file.name
      })
    }

    video.onerror = () => {
      reject(new Error('无法加载视频文件'))
    }
  })
}

export async function extractFrames(
  videoInfo: VideoInfo,
  settings: ExtractionSettings,
  onProgress?: (progress: number) => void
): Promise<FrameData[]> {
  return new Promise((resolve, reject) => {
    const video = document.createElement('video')
    video.preload = 'auto'
    video.muted = true
    video.src = videoInfo.url

    const frames: FrameData[] = []
    const startTime = Math.max(0, settings.startTime)
    const endTime = Math.min(videoInfo.duration, settings.endTime)
    const duration = endTime - startTime
    const totalFrames = Math.floor(duration * settings.frameRate)

    if (totalFrames <= 0) {
      reject(new Error('起始时间必须小于结束时间'))
      return
    }

    let currentFrame = 0

    const seekNext = () => {
      if (currentFrame >= totalFrames) {
        resolve(frames)
        return
      }

      const time = startTime + currentFrame / settings.frameRate
      video.currentTime = time
    }

    video.onloadedmetadata = () => {
      seekNext()
    }

    video.onseeked = () => {
      const canvas = document.createElement('canvas')
      canvas.width = videoInfo.width
      canvas.height = videoInfo.height

      const ctx = canvas.getContext('2d')
      if (!ctx) {
        reject(new Error('无法创建画布上下文'))
        return
      }

      ctx.drawImage(video, 0, 0, canvas.width, canvas.height)

      const frameData: FrameData = {
        id: `frame-${currentFrame}`,
        index: currentFrame,
        time: video.currentTime,
        canvas: canvas,
        dataUrl: canvas.toDataURL('image/png'),
        selected: true
      }

      frames.push(frameData)
      currentFrame++

      if (onProgress) {
        onProgress(currentFrame / totalFrames)
      }

      seekNext()
    }

    video.onerror = () => {
      reject(new Error('视频加载失败'))
    }
  })
}

export function resizeCanvas(
  canvas: HTMLCanvasElement,
  targetWidth: number,
  targetHeight: number
): HTMLCanvasElement {
  const newCanvas = document.createElement('canvas')
  newCanvas.width = targetWidth
  newCanvas.height = targetHeight

  const ctx = newCanvas.getContext('2d')
  if (!ctx) return canvas

  ctx.drawImage(canvas, 0, 0, targetWidth, targetHeight)
  return newCanvas
}

export function canvasToBlob(
  canvas: HTMLCanvasElement,
  format: 'jpg' | 'png',
  quality: number = 0.92
): Promise<Blob> {
  return new Promise((resolve, reject) => {
    const mimeType = format === 'jpg' ? 'image/jpeg' : 'image/png'
    canvas.toBlob(
      (blob) => {
        if (blob) {
          resolve(blob)
        } else {
          reject(new Error('无法转换画布为Blob'))
        }
      },
      mimeType,
      quality
    )
  })
}
