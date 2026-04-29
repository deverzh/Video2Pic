import type { FrameData, SimilarityResult } from '../types'

function getImageData(canvas: HTMLCanvasElement): ImageData {
  const ctx = canvas.getContext('2d')
  if (!ctx) {
    throw new Error('无法获取画布上下文')
  }
  return ctx.getImageData(0, 0, canvas.width, canvas.height)
}

function resizeToSmall(canvas: HTMLCanvasElement, size: number = 32): HTMLCanvasElement {
  const smallCanvas = document.createElement('canvas')
  smallCanvas.width = size
  smallCanvas.height = size
  const ctx = smallCanvas.getContext('2d')
  if (!ctx) return canvas
  ctx.drawImage(canvas, 0, 0, size, size)
  return smallCanvas
}

function toGrayscale(imageData: ImageData): number[] {
  const grayscale: number[] = []
  const data = imageData.data
  for (let i = 0; i < data.length; i += 4) {
    const r = data[i]
    const g = data[i + 1]
    const b = data[i + 2]
    const gray = 0.299 * r + 0.587 * g + 0.114 * b
    grayscale.push(gray)
  }
  return grayscale
}

function computeDCT(pixels: number[], size: number): number[][] {
  const dct: number[][] = []
  for (let u = 0; u < size; u++) {
    dct[u] = []
    for (let v = 0; v < size; v++) {
      let sum = 0
      for (let i = 0; i < size; i++) {
        for (let j = 0; j < size; j++) {
          sum +=
            pixels[i * size + j] *
            Math.cos(((2 * i + 1) / (2.0 * size)) * u * Math.PI) *
            Math.cos(((2 * j + 1) / (2.0 * size)) * v * Math.PI)
        }
      }
      dct[u][v] = sum
    }
  }
  return dct
}

function getPHash(canvas: HTMLCanvasElement): number[] {
  const size = 32
  const smallCanvas = resizeToSmall(canvas, size)
  const imageData = getImageData(smallCanvas)
  const grayscale = toGrayscale(imageData)
  const dct = computeDCT(grayscale, size)

  const dctLow: number[] = []
  for (let i = 0; i < 8; i++) {
    for (let j = 0; j < 8; j++) {
      dctLow.push(dct[i][j])
    }
  }

  const sum = dctLow.reduce((a, b) => a + b, 0)
  const avg = sum / dctLow.length

  return dctLow.map((val) => (val > avg ? 1 : 0))
}

function hammingDistance(hash1: number[], hash2: number[]): number {
  if (hash1.length !== hash2.length) {
    return hash1.length
  }
  let distance = 0
  for (let i = 0; i < hash1.length; i++) {
    if (hash1[i] !== hash2[i]) {
      distance++
    }
  }
  return distance
}

export function calculateSimilarity(canvas1: HTMLCanvasElement, canvas2: HTMLCanvasElement): number {
  try {
    const hash1 = getPHash(canvas1)
    const hash2 = getPHash(canvas2)
    const distance = hammingDistance(hash1, hash2)
    const maxDistance = hash1.length
    const similarity = 1 - distance / maxDistance
    return similarity
  } catch {
    return 0
  }
}

export function compareMSE(canvas1: HTMLCanvasElement, canvas2: HTMLCanvasElement): number {
  const size = 64
  const small1 = resizeToSmall(canvas1, size)
  const small2 = resizeToSmall(canvas2, size)

  const data1 = getImageData(small1)
  const data2 = getImageData(small2)

  let mse = 0
  const length = data1.data.length

  for (let i = 0; i < length; i += 4) {
    const r1 = data1.data[i]
    const g1 = data1.data[i + 1]
    const b1 = data1.data[i + 2]

    const r2 = data2.data[i]
    const g2 = data2.data[i + 1]
    const b2 = data2.data[i + 2]

    mse += Math.pow(r1 - r2, 2) + Math.pow(g1 - g2, 2) + Math.pow(b1 - b2, 2)
  }

  mse /= length / 4
  const maxMSE = 3 * 255 * 255
  return 1 - mse / maxMSE
}

export function detectDuplicates(
  frames: FrameData[],
  threshold: number,
  onProgress?: (progress: number) => void
): SimilarityResult[] {
  const results: SimilarityResult[] = []
  const totalComparisons = frames.length - 1

  for (let i = 1; i < frames.length; i++) {
    const similarity = calculateSimilarity(frames[i - 1].canvas, frames[i].canvas)
    const isDuplicate = similarity >= threshold

    results.push({
      index: i,
      score: similarity,
      isDuplicate
    })

    if (onProgress) {
      onProgress(i / totalComparisons)
    }
  }

  return results
}

export function markDuplicates(frames: FrameData[], threshold: number): FrameData[] {
  const newFrames = frames.map((frame, index) => {
    if (index === 0) {
      return { ...frame, similarityScore: 1, isDuplicate: false }
    }

    const similarity = calculateSimilarity(frames[index - 1].canvas, frame.canvas)
    const isDuplicate = similarity >= threshold

    return {
      ...frame,
      similarityScore: similarity,
      isDuplicate
    }
  })

  return newFrames
}
