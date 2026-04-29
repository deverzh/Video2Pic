export interface VideoInfo {
  file: File
  url: string
  duration: number
  width: number
  height: number
  name: string
}

export interface ExtractionSettings {
  startTime: number
  endTime: number
  frameRate: number
}

export interface FrameData {
  id: string
  index: number
  time: number
  canvas: HTMLCanvasElement
  dataUrl: string
  selected: boolean
  similarityScore?: number
  isDuplicate?: boolean
}

export interface ExportSettings {
  format: 'jpg' | 'png'
  resolution: 'original' | '720p' | '1080p' | '4k' | 'custom'
  customWidth: number
  customHeight: number
  exportType: 'zip' | 'gif'
  jpgQuality: number
  gifFrameDelay: number
}

export type Step = 'upload' | 'preview' | 'export'

export interface SimilarityResult {
  index: number
  score: number
  isDuplicate: boolean
}
