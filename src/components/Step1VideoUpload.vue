<template>
  <div class="step-upload">
    <h2 class="step-title">步骤 1: 选择视频与提取设置</h2>
    
    <div
      class="upload-area"
      :class="{ 'is-dragover': isDragover, 'has-video': videoInfo }"
      @dragover.prevent="onDragOver"
      @dragleave="onDragLeave"
      @drop.prevent="onDrop"
      @click="triggerUpload"
    >
      <input
        ref="fileInput"
        type="file"
        accept="video/*"
        @change="onFileSelect"
        style="display: none"
      />
      
      <template v-if="!videoInfo">
        <el-icon class="upload-icon" :size="64">
          <VideoCamera />
        </el-icon>
        <p class="upload-text">点击选择视频文件或拖动到此处</p>
        <p class="upload-hint">支持 MP4, WebM, MOV, AVI 等常见视频格式</p>
      </template>
      
      <template v-else>
        <video
          ref="videoPreview"
          class="video-preview"
          :src="videoInfo.url"
          controls
          muted
        ></video>
        <div class="video-info">
          <p><strong>文件名:</strong> {{ videoInfo.name }}</p>
          <p><strong>分辨率:</strong> {{ videoInfo.width }} × {{ videoInfo.height }}</p>
          <p><strong>时长:</strong> {{ formatDuration(videoInfo.duration) }}</p>
        </div>
        <el-button type="danger" size="small" @click.stop="removeVideo" class="remove-btn">
          更换视频
        </el-button>
      </template>
    </div>
    
    <el-form v-if="videoInfo" label-width="120px" class="settings-form">
      <el-divider>提取设置</el-divider>
      
      <el-form-item label="起始时间">
        <div class="time-input-group">
          <el-slider
            v-model="settings.startTime"
            :min="0"
            :max="videoInfo.duration"
            :step="0.1"
            :format-tooltip="formatTime"
            class="time-slider"
          ></el-slider>
          <el-input-number
            v-model="settings.startTime"
            :min="0"
            :max="settings.endTime - 0.1"
            :step="0.1"
            :precision="1"
            size="small"
            controls-position="right"
            class="time-number"
          ></el-input-number>
          <span class="time-unit">秒</span>
        </div>
      </el-form-item>
      
      <el-form-item label="结束时间">
        <div class="time-input-group">
          <el-slider
            v-model="settings.endTime"
            :min="settings.startTime + 0.1"
            :max="videoInfo.duration"
            :step="0.1"
            :format-tooltip="formatTime"
            class="time-slider"
          ></el-slider>
          <el-input-number
            v-model="settings.endTime"
            :min="settings.startTime + 0.1"
            :max="videoInfo.duration"
            :step="0.1"
            :precision="1"
            size="small"
            controls-position="right"
            class="time-number"
          ></el-input-number>
          <span class="time-unit">秒</span>
        </div>
      </el-form-item>
      
      <el-form-item label="提取帧率">
        <el-select v-model="settings.frameRate" size="large" style="width: 200px">
          <el-option :value="1" label="1 帧/秒"></el-option>
          <el-option :value="2" label="2 帧/秒"></el-option>
          <el-option :value="5" label="5 帧/秒"></el-option>
          <el-option :value="10" label="10 帧/秒"></el-option>
          <el-option :value="15" label="15 帧/秒"></el-option>
          <el-option :value="24" label="24 帧/秒"></el-option>
          <el-option :value="30" label="30 帧/秒"></el-option>
        </el-select>
        <span class="frame-hint">
          预计提取 {{ estimatedFrames }} 帧
        </span>
      </el-form-item>
      
      <el-form-item>
        <el-button
          type="primary"
          size="large"
          :loading="isExtracting"
          @click="startExtraction"
        >
          {{ isExtracting ? '正在提取帧...' : '开始提取帧' }}
        </el-button>
      </el-form-item>
    </el-form>
    
    <el-dialog v-model="showProgress" title="正在提取帧" :close-on-click-modal="false" :close-on-press-escape="false">
      <el-progress :percentage="Math.round(extractionProgress * 100)" :stroke-width="20"></el-progress>
      <p class="progress-text">
        已提取 {{ Math.round(extractionProgress * estimatedFrames) }} / {{ estimatedFrames }} 帧
      </p>
    </el-dialog>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, watch } from 'vue'
import { ElMessage } from 'element-plus'
import { VideoCamera } from '@element-plus/icons-vue'
import type { VideoInfo, ExtractionSettings } from '../types'
import { getVideoInfo, extractFrames } from '../utils/videoExtractor'

const emit = defineEmits<{
  (e: 'frames-extracted', frames: any[], videoInfo: VideoInfo): void
}>()

const fileInput = ref<HTMLInputElement>()
const isDragover = ref(false)
const videoInfo = ref<VideoInfo | null>(null)
const isExtracting = ref(false)
const showProgress = ref(false)
const extractionProgress = ref(0)

const settings = ref<ExtractionSettings>({
  startTime: 0,
  endTime: 0,
  frameRate: 5
})

const estimatedFrames = computed(() => {
  if (!videoInfo.value) return 0
  const duration = settings.value.endTime - settings.value.startTime
  return Math.max(0, Math.floor(duration * settings.value.frameRate))
})

watch(videoInfo, (newVideo) => {
  if (newVideo) {
    settings.value.startTime = 0
    settings.value.endTime = newVideo.duration
  }
})

function triggerUpload() {
  fileInput.value?.click()
}

function onDragOver() {
  isDragover.value = true
}

function onDragLeave() {
  isDragover.value = false
}

function onDrop(e: DragEvent) {
  isDragover.value = false
  const files = e.dataTransfer?.files
  if (files && files.length > 0) {
    handleFile(files[0])
  }
}

function onFileSelect(e: Event) {
  const input = e.target as HTMLInputElement
  const files = input.files
  if (files && files.length > 0) {
    handleFile(files[0])
  }
}

async function handleFile(file: File) {
  if (!file.type.startsWith('video/')) {
    ElMessage.error('请选择视频文件')
    return
  }

  try {
    videoInfo.value = await getVideoInfo(file)
    ElMessage.success('视频加载成功')
  } catch (error) {
    ElMessage.error('视频加载失败，请检查文件格式')
    console.error(error)
  }
}

function removeVideo() {
  videoInfo.value = null
  if (fileInput.value) {
    fileInput.value.value = ''
  }
}

function formatTime(seconds: number): string {
  const mins = Math.floor(seconds / 60)
  const secs = Math.floor(seconds % 60)
  const ms = Math.floor((seconds % 1) * 10)
  return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}.${ms}`
}

function formatDuration(seconds: number): string {
  const mins = Math.floor(seconds / 60)
  const secs = Math.floor(seconds % 60)
  return `${mins}分${secs}秒`
}

async function startExtraction() {
  if (!videoInfo.value || estimatedFrames.value <= 0) {
    ElMessage.error('请检查提取设置')
    return
  }

  isExtracting.value = true
  showProgress.value = true
  extractionProgress.value = 0

  try {
    const frames = await extractFrames(
      videoInfo.value,
      settings.value,
      (progress) => {
        extractionProgress.value = progress
      }
    )

    showProgress.value = false
    isExtracting.value = false
    ElMessage.success(`成功提取 ${frames.length} 帧`)
    emit('frames-extracted', frames, videoInfo.value)
  } catch (error) {
    showProgress.value = false
    isExtracting.value = false
    ElMessage.error('帧提取失败')
    console.error(error)
  }
}
</script>

<style scoped>
.step-upload {
  max-width: 900px;
  margin: 0 auto;
}

.step-title {
  font-size: 24px;
  font-weight: 600;
  margin-bottom: 24px;
  color: #303133;
}

.upload-area {
  border: 2px dashed #dcdfe6;
  border-radius: 12px;
  padding: 40px;
  text-align: center;
  cursor: pointer;
  transition: all 0.3s;
  background-color: #fafafa;
  position: relative;
}

.upload-area:hover,
.upload-area.is-dragover {
  border-color: #409eff;
  background-color: #ecf5ff;
}

.upload-area.has-video {
  padding: 20px;
}

.upload-icon {
  color: #909399;
  margin-bottom: 16px;
}

.upload-text {
  font-size: 18px;
  color: #606266;
  margin-bottom: 8px;
}

.upload-hint {
  font-size: 14px;
  color: #909399;
}

.video-preview {
  max-width: 100%;
  max-height: 400px;
  border-radius: 8px;
}

.video-info {
  margin-top: 16px;
  text-align: left;
  background: #fff;
  padding: 16px;
  border-radius: 8px;
}

.video-info p {
  margin: 8px 0;
  color: #606266;
}

.remove-btn {
  position: absolute;
  top: 20px;
  right: 20px;
}

.settings-form {
  margin-top: 24px;
  background: #fff;
  padding: 24px;
  border-radius: 12px;
  box-shadow: 0 2px 12px rgba(0, 0, 0, 0.05);
}

.time-input-group {
  display: flex;
  align-items: center;
  gap: 16px;
}

.time-slider {
  flex: 1;
  min-width: 200px;
}

.time-number {
  width: 120px;
}

.time-unit {
  color: #909399;
}

.frame-hint {
  margin-left: 16px;
  color: #909399;
  font-size: 14px;
}

.progress-text {
  text-align: center;
  margin-top: 16px;
  color: #606266;
}
</style>
