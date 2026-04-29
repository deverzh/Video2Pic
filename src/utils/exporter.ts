import JSZip from 'jszip'
import type { FrameData, ExportSettings } from '../types'
import { resizeCanvas, canvasToBlob } from './videoExtractor'

function getTargetResolution(settings: ExportSettings, originalWidth: number, originalHeight: number): { width: number; height: number } {
  const aspectRatio = originalWidth / originalHeight

  switch (settings.resolution) {
    case '720p':
      return { width: 1280, height: Math.round(1280 / aspectRatio) }
    case '1080p':
      return { width: 1920, height: Math.round(1920 / aspectRatio) }
    case '4k':
      return { width: 3840, height: Math.round(3840 / aspectRatio) }
    case 'custom':
      return { width: settings.customWidth, height: settings.customHeight }
    case 'original':
    default:
      return { width: originalWidth, height: originalHeight }
  }
}

export async function exportAsZip(
  frames: FrameData[],
  settings: ExportSettings,
  originalWidth: number,
  originalHeight: number,
  onProgress?: (progress: number) => void
): Promise<Blob> {
  const zip = new JSZip()
  const targetResolution = getTargetResolution(settings, originalWidth, originalHeight)
  const selectedFrames = frames.filter((frame) => frame.selected)
  const totalFrames = selectedFrames.length

  for (let i = 0; i < selectedFrames.length; i++) {
    const frame = selectedFrames[i]
    let canvas = frame.canvas

    if (settings.resolution !== 'original') {
      canvas = resizeCanvas(canvas, targetResolution.width, targetResolution.height)
    }

    const blob = await canvasToBlob(canvas, settings.format, settings.jpgQuality)
    const fileName = `frame_${String(frame.index + 1).padStart(4, '0')}.${settings.format}`
    zip.file(fileName, blob)

    if (onProgress) {
      onProgress((i + 1) / totalFrames)
    }

    await sleep(0)
  }

  return zip.generateAsync({ 
    type: 'blob',
    compression: 'DEFLATE',
    compressionOptions: { level: 6 }
  }, (metadata) => {
    if (onProgress) {
      onProgress(0.9 + metadata.percent / 1000)
    }
  })
}

function sleep(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms))
}

function writeLittleEndian(value: number, bytes: number): Uint8Array {
  const result = new Uint8Array(bytes)
  for (let i = 0; i < bytes; i++) {
    result[i] = (value >> (i * 8)) & 0xFF
  }
  return result
}

interface ColorBox {
  rMin: number
  rMax: number
  gMin: number
  gMax: number
  bMin: number
  bMax: number
  colors: number[]
}

function getColorIndex(r: number, g: number, b: number): number {
  return (r << 16) | (g << 8) | b
}

function getRgbFromIndex(index: number): [number, number, number] {
  return [(index >> 16) & 0xFF, (index >> 8) & 0xFF, index & 0xFF]
}

function findLongestDimension(box: ColorBox): 'r' | 'g' | 'b' {
  const rRange = box.rMax - box.rMin
  const gRange = box.gMax - box.gMin
  const bRange = box.bMax - box.bMin

  if (rRange >= gRange && rRange >= bRange) return 'r'
  if (gRange >= rRange && gRange >= bRange) return 'g'
  return 'b'
}

function splitBox(box: ColorBox, dimension: 'r' | 'g' | 'b'): [ColorBox, ColorBox] {
  const colorCounts = new Map<number, number>()
  
  for (const colorIndex of box.colors) {
    const [r, g, b] = getRgbFromIndex(colorIndex)
    let key: number
    if (dimension === 'r') key = r
    else if (dimension === 'g') key = g
    else key = b
    
    colorCounts.set(key, (colorCounts.get(key) || 0) + 1)
  }

  const totalPixels = box.colors.length
  let cumulative = 0
  let medianValue = 0

  const sortedKeys = Array.from(colorCounts.keys()).sort((a, b) => a - b)
  for (const key of sortedKeys) {
    cumulative += colorCounts.get(key)!
    if (cumulative >= totalPixels / 2) {
      medianValue = key
      break
    }
  }

  const box1Colors: number[] = []
  const box2Colors: number[] = []

  for (const colorIndex of box.colors) {
    const [r, g, b] = getRgbFromIndex(colorIndex)
    let value: number
    if (dimension === 'r') value = r
    else if (dimension === 'g') value = g
    else value = b

    if (value <= medianValue) {
      box1Colors.push(colorIndex)
    } else {
      box2Colors.push(colorIndex)
    }
  }

  const box1 = createColorBox(box1Colors)
  const box2 = createColorBox(box2Colors)

  return [box1, box2]
}

function createColorBox(colors: number[]): ColorBox {
  let rMin = 255, rMax = 0
  let gMin = 255, gMax = 0
  let bMin = 255, bMax = 0

  for (const colorIndex of colors) {
    const [r, g, b] = getRgbFromIndex(colorIndex)
    rMin = Math.min(rMin, r)
    rMax = Math.max(rMax, r)
    gMin = Math.min(gMin, g)
    gMax = Math.max(gMax, g)
    bMin = Math.min(bMin, b)
    bMax = Math.max(bMax, b)
  }

  return { rMin, rMax, gMin, gMax, bMin, bMax, colors }
}

function getBoxVolume(box: ColorBox): number {
  return (box.rMax - box.rMin + 1) * (box.gMax - box.gMin + 1) * (box.bMax - box.bMin + 1)
}

function medianCutQuantization(imageDataList: ImageData[], numColors: number = 256): [number, number, number][] {
  const allColors = new Set<number>()

  for (const imageData of imageDataList) {
    const data = imageData.data
    for (let i = 0; i < data.length; i += 4) {
      const r = data[i]
      const g = data[i + 1]
      const b = data[i + 2]
      const a = data[i + 3]
      
      if (a > 0) {
        allColors.add(getColorIndex(r, g, b))
      }
    }
  }

  const colorArray = Array.from(allColors)
  
  if (colorArray.length <= numColors) {
    return colorArray.map(index => getRgbFromIndex(index))
  }

  const initialBox = createColorBox(colorArray)
  const boxes: ColorBox[] = [initialBox]

  while (boxes.length < numColors) {
    let maxVolumeIndex = 0
    let maxVolume = 0

    for (let i = 0; i < boxes.length; i++) {
      const volume = getBoxVolume(boxes[i])
      if (volume > maxVolume && boxes[i].colors.length > 1) {
        maxVolume = volume
        maxVolumeIndex = i
      }
    }

    const boxToSplit = boxes[maxVolumeIndex]
    const dimension = findLongestDimension(boxToSplit)
    const [box1, box2] = splitBox(boxToSplit, dimension)

    boxes.splice(maxVolumeIndex, 1)
    if (box1.colors.length > 0) boxes.push(box1)
    if (box2.colors.length > 0) boxes.push(box2)

    if (boxes.length >= numColors) break
  }

  const palette: [number, number, number][] = []

  for (const box of boxes) {
    let rSum = 0, gSum = 0, bSum = 0
    for (const colorIndex of box.colors) {
      const [r, g, b] = getRgbFromIndex(colorIndex)
      rSum += r
      gSum += g
      bSum += b
    }
    const count = box.colors.length || 1
    palette.push([
      Math.round(rSum / count),
      Math.round(gSum / count),
      Math.round(bSum / count)
    ])
  }

  while (palette.length < numColors) {
    palette.push([0, 0, 0])
  }

  return palette
}

function createPaletteLookup(palette: [number, number, number][]): Map<number, number> {
  const lookup = new Map<number, number>()
  
  for (let i = 0; i < palette.length; i++) {
    const [r, g, b] = palette[i]
    lookup.set(getColorIndex(r, g, b), i)
  }
  
  return lookup
}

function findNearestColor(
  r: number, g: number, b: number,
  palette: [number, number, number][],
  cache: Map<number, number>
): number {
  const colorKey = getColorIndex(r, g, b)
  
  if (cache.has(colorKey)) {
    return cache.get(colorKey)!
  }

  let minDistance = Infinity
  let nearestIndex = 0

  for (let i = 0; i < palette.length; i++) {
    const [pr, pg, pb] = palette[i]
    const dr = r - pr
    const dg = g - pg
    const db = b - pb
    
    const distance = dr * dr * 0.299 + dg * dg * 0.587 + db * db * 0.114

    if (distance < minDistance) {
      minDistance = distance
      nearestIndex = i
      if (distance === 0) break
    }
  }

  cache.set(colorKey, nearestIndex)
  return nearestIndex
}

function floydSteinbergDithering(
  imageData: ImageData,
  palette: [number, number, number][],
  cache: Map<number, number>
): Uint8Array {
  const width = imageData.width
  const height = imageData.height
  const data = imageData.data
  
  const pixels = new Uint8Array(width * height)
  const errors = new Float32Array(width * height * 3)

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = (y * width + x) * 4
      const errorIdx = (y * width + x) * 3

      let r = data[idx] + errors[errorIdx]
      let g = data[idx + 1] + errors[errorIdx + 1]
      let b = data[idx + 2] + errors[errorIdx + 2]
      const a = data[idx + 3]

      r = Math.max(0, Math.min(255, Math.round(r)))
      g = Math.max(0, Math.min(255, Math.round(g)))
      b = Math.max(0, Math.min(255, Math.round(b)))

      if (a === 0) {
        pixels[y * width + x] = 0
        continue
      }

      const paletteIndex = findNearestColor(r, g, b, palette, cache)
      pixels[y * width + x] = paletteIndex

      const [newR, newG, newB] = palette[paletteIndex]

      const errorR = r - newR
      const errorG = g - newG
      const errorB = b - newB

      if (x + 1 < width) {
        const nextIdx = (y * width + x + 1) * 3
        errors[nextIdx] += errorR * 7 / 16
        errors[nextIdx + 1] += errorG * 7 / 16
        errors[nextIdx + 2] += errorB * 7 / 16
      }

      if (y + 1 < height) {
        if (x > 0) {
          const nextIdx = ((y + 1) * width + x - 1) * 3
          errors[nextIdx] += errorR * 3 / 16
          errors[nextIdx + 1] += errorG * 3 / 16
          errors[nextIdx + 2] += errorB * 3 / 16
        }

        const nextIdx = ((y + 1) * width + x) * 3
        errors[nextIdx] += errorR * 5 / 16
        errors[nextIdx + 1] += errorG * 5 / 16
        errors[nextIdx + 2] += errorB * 5 / 16

        if (x + 1 < width) {
          const nextIdx2 = ((y + 1) * width + x + 1) * 3
          errors[nextIdx2] += errorR * 1 / 16
          errors[nextIdx2 + 1] += errorG * 1 / 16
          errors[nextIdx2 + 2] += errorB * 1 / 16
        }
      }
    }
  }

  return pixels
}

function imageDataToColorIndicesSimple(
  imageData: ImageData,
  palette: [number, number, number][],
  cache: Map<number, number>,
  useDithering: boolean = true
): Uint8Array {
  if (useDithering) {
    return floydSteinbergDithering(imageData, palette, cache)
  }

  const width = imageData.width
  const height = imageData.height
  const data = imageData.data
  const pixels = new Uint8Array(width * height)

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = (y * width + x) * 4
      const r = data[idx]
      const g = data[idx + 1]
      const b = data[idx + 2]
      const a = data[idx + 3]

      if (a === 0) {
        pixels[y * width + x] = 0
      } else {
        pixels[y * width + x] = findNearestColor(r, g, b, palette, cache)
      }
    }
  }

  return pixels
}

function lzwEncode(pixels: Uint8Array, minCodeSize: number): Uint8Array {
  const clearCode = 1 << minCodeSize
  const eoiCode = clearCode + 1

  const output: number[] = []
  let bitBuffer = 0
  let bitCount = 0

  let codeSize = minCodeSize + 1
  const dictionary: Map<string, number> = new Map()
  let nextCode = eoiCode + 1

  for (let i = 0; i < clearCode; i++) {
    dictionary.set(String.fromCharCode(i), i)
  }

  function writeCode(code: number, size: number) {
    bitBuffer |= code << bitCount
    bitCount += size

    while (bitCount >= 8) {
      output.push(bitBuffer & 0xFF)
      bitBuffer >>= 8
      bitCount -= 8
    }
  }

  writeCode(clearCode, codeSize)

  if (pixels.length === 0) {
    writeCode(eoiCode, codeSize)
    if (bitCount > 0) {
      output.push(bitBuffer)
    }
    return new Uint8Array(output)
  }

  let currentSequence = String.fromCharCode(pixels[0])

  for (let i = 1; i < pixels.length; i++) {
    const nextPixel = pixels[i]
    const newSequence = currentSequence + String.fromCharCode(nextPixel)

    if (dictionary.has(newSequence)) {
      currentSequence = newSequence
    } else {
      const code = dictionary.get(currentSequence)
      if (code !== undefined) {
        writeCode(code, codeSize)
      }

      if (nextCode < 4096) {
        dictionary.set(newSequence, nextCode)
        nextCode++

        if (nextCode > (1 << codeSize) && codeSize < 12) {
          codeSize++
        }
      } else {
        writeCode(clearCode, codeSize)
        codeSize = minCodeSize + 1
        dictionary.clear()
        nextCode = eoiCode + 1

        for (let j = 0; j < clearCode; j++) {
          dictionary.set(String.fromCharCode(j), j)
        }
      }

      currentSequence = String.fromCharCode(nextPixel)
    }
  }

  const lastCode = dictionary.get(currentSequence)
  if (lastCode !== undefined) {
    writeCode(lastCode, codeSize)
  }

  writeCode(eoiCode, codeSize)

  if (bitCount > 0) {
    output.push(bitBuffer)
  }

  return new Uint8Array(output)
}

function packImageData(encodedData: Uint8Array, minCodeSize: number): Uint8Array {
  const result: number[] = []
  result.push(minCodeSize)

  let offset = 0
  while (offset < encodedData.length) {
    const chunkSize = Math.min(255, encodedData.length - offset)
    result.push(chunkSize)
    for (let i = 0; i < chunkSize; i++) {
      result.push(encodedData[offset + i])
    }
    offset += chunkSize
  }

  result.push(0)

  return new Uint8Array(result)
}

function paletteToBytes(palette: [number, number, number][]): Uint8Array {
  const result = new Uint8Array(768)
  
  for (let i = 0; i < palette.length && i < 256; i++) {
    result[i * 3] = palette[i][0]
    result[i * 3 + 1] = palette[i][1]
    result[i * 3 + 2] = palette[i][2]
  }
  
  return result
}

async function createGifFromCanvases(
  canvases: HTMLCanvasElement[],
  width: number,
  height: number,
  delay: number,
  onProgress?: (progress: number) => void
): Promise<Blob> {
  const imageDataList: ImageData[] = []
  
  for (let i = 0; i < canvases.length; i++) {
    const canvas = canvases[i]
    const ctx = canvas.getContext('2d')
    if (ctx) {
      imageDataList.push(ctx.getImageData(0, 0, canvas.width, canvas.height))
    }
    
    if (onProgress) {
      onProgress(0.1 * (i + 1) / canvases.length)
    }
    
    if (i % 10 === 0) {
      await sleep(0)
    }
  }

  if (onProgress) {
    onProgress(0.1)
  }

  const palette = medianCutQuantization(imageDataList, 256)
  const paletteBytes = paletteToBytes(palette)
  const colorCache = new Map<number, number>()

  if (onProgress) {
    onProgress(0.2)
  }

  const delayBytes = writeLittleEndian(Math.round(delay / 10), 2)

  const parts: Uint8Array[] = []

  parts.push(new Uint8Array([0x47, 0x49, 0x46, 0x38, 0x39, 0x61]))
  parts.push(writeLittleEndian(width, 2))
  parts.push(writeLittleEndian(height, 2))
  parts.push(new Uint8Array([0xF7, 0x00, 0x00]))
  parts.push(paletteBytes)

  parts.push(new Uint8Array([0x21, 0xFF, 0x0B]))
  parts.push(new TextEncoder().encode('NETSCAPE2.0'))
  parts.push(new Uint8Array([0x03, 0x01, 0x00, 0x00, 0x00]))

  for (let i = 0; i < imageDataList.length; i++) {
    const imageData = imageDataList[i]
    
    parts.push(new Uint8Array([0x21, 0xF9, 0x04, 0x00]))
    parts.push(delayBytes)
    parts.push(new Uint8Array([0x00, 0x00]))

    parts.push(new Uint8Array([0x2C]))
    parts.push(writeLittleEndian(0, 2))
    parts.push(writeLittleEndian(0, 2))
    parts.push(writeLittleEndian(width, 2))
    parts.push(writeLittleEndian(height, 2))
    parts.push(new Uint8Array([0x00]))

    const colorIndices = imageDataToColorIndicesSimple(imageData, palette, colorCache, true)

    const minCodeSize = 8
    const encodedData = lzwEncode(colorIndices, minCodeSize)
    const packedData = packImageData(encodedData, minCodeSize)

    parts.push(packedData)

    if (onProgress) {
      onProgress(0.2 + 0.8 * ((i + 1) / imageDataList.length))
    }

    if (i % 5 === 0) {
      await sleep(0)
    }
  }

  parts.push(new Uint8Array([0x3B]))

  const totalLength = parts.reduce((sum, part) => sum + part.length, 0)
  const result = new Uint8Array(totalLength)
  let offset = 0
  for (const part of parts) {
    result.set(part, offset)
    offset += part.length
  }

  return new Blob([result], { type: 'image/gif' })
}

function limitGifResolutionForPerformance(
  canvas: HTMLCanvasElement,
  maxWidth: number = 1280,
  maxHeight: number = 720
): HTMLCanvasElement {
  const width = canvas.width
  const height = canvas.height

  if (width <= maxWidth && height <= maxHeight) {
    return canvas
  }

  const scale = Math.min(maxWidth / width, maxHeight / height)
  const newWidth = Math.floor(width * scale)
  const newHeight = Math.floor(height * scale)

  return resizeCanvas(canvas, newWidth, newHeight)
}

export async function exportAsGif(
  frames: FrameData[],
  settings: ExportSettings,
  originalWidth: number,
  originalHeight: number,
  onProgress?: (progress: number) => void
): Promise<Blob> {
  const targetResolution = getTargetResolution(settings, originalWidth, originalHeight)
  const selectedFrames = frames.filter((frame) => frame.selected)
  const totalFrames = selectedFrames.length

  if (selectedFrames.length === 0) {
    throw new Error('没有选择要导出的帧')
  }

  if (selectedFrames.length > 500) {
    throw new Error('GIF导出最多支持500帧，请减少选择的帧数或使用ZIP导出')
  }

  const canvasList: HTMLCanvasElement[] = []
  let gifWidth: number
  let gifHeight: number

  for (let i = 0; i < selectedFrames.length; i++) {
    const frame = selectedFrames[i]
    let frameCanvas = frame.canvas

    if (settings.resolution !== 'original') {
      frameCanvas = resizeCanvas(frameCanvas, targetResolution.width, targetResolution.height)
    }

    canvasList.push(frameCanvas)

    if (onProgress) {
      onProgress(0.05 * (i + 1) / totalFrames)
    }

    await sleep(0)
  }

  gifWidth = canvasList[0].width
  gifHeight = canvasList[0].height

  const gifBlob = await createGifFromCanvases(
    canvasList,
    gifWidth,
    gifHeight,
    settings.gifFrameDelay,
    (progress) => {
      if (onProgress) {
        onProgress(0.05 + progress * 0.95)
      }
    }
  )

  if (onProgress) {
    onProgress(1)
  }

  return gifBlob
}

export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  URL.revokeObjectURL(url)
}
