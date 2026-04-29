<template>
  <div class="step-export">
    <h2 class="step-title">步骤 3: 导出设置</h2>
    
    <div class="export-container">
      <div class="settings-panel">
        <el-form label-width="120px">
          <el-divider>图片格式</el-divider>
          
          <el-form-item label="输出格式">
            <el-radio-group v-model="settings.format">
              <el-radio value="jpg">JPG</el-radio>
              <el-radio value="png">PNG</el-radio>
            </el-radio-group>
          </el-form-item>
          
          <el-form-item v-if="settings.format === 'jpg'" label="JPG质量">
            <el-slider
              v-model="settings.jpgQuality"
              :min="0.1"
              :max="1"
              :step="0.05"
              :format-tooltip="formatQuality"
            ></el-slider>
            <span class="quality-value">{{ formatQuality(settings.jpgQuality) }}</span>
          </el-form-item>
          
          <el-divider>分辨率设置</el-divider>
          
          <el-form-item label="分辨率">
            <el-select v-model="settings.resolution" size="large" style="width: 200px">
              <el-option value="original" label="原始分辨率"></el-option>
              <el-option value="720p" label="720p (1280x720)"></el-option>
              <el-option value="1080p" label="1080p (1920x1080)"></el-option>
              <el-option value="4k" label="4K (3840x2160)"></el-option>
              <el-option value="custom" label="自定义"></el-option>
            </el-select>
          </el-form-item>
          
          <el-form-item v-if="settings.resolution === 'custom'" label="自定义尺寸">
            <div class="custom-resolution">
              <el-input-number
                v-model="settings.customWidth"
                :min="1"
                :max="8192"
                :step="1"
                size="large"
                placeholder="宽度"
              ></el-input-number>
              <span class="resolution-separator">×</span>
              <el-input-number
                v-model="settings.customHeight"
                :min="1"
                :max="8192"
                :step="1"
                size="large"
                placeholder="高度"
              ></el-input-number>
            </div>
          </el-form-item>
          
          <el-divider>导出方式</el-divider>
          
          <el-form-item label="导出类型">
            <div class="export-type-radios">
              <label class="radio-item" @click="settings.exportType = 'zip'">
                <el-radio
                  v-model="settings.exportType"
                  value="zip"
                  class="radio-input"
                ></el-radio>
                <div class="radio-content">
                  <span class="radio-label">ZIP压缩包</span>
                  <span class="radio-hint">所有图片打包下载（推荐用于高质量导出）</span>
                </div>
              </label>
              <label class="radio-item" @click="settings.exportType = 'gif'">
                <el-radio
                  v-model="settings.exportType"
                  value="gif"
                  class="radio-input"
                ></el-radio>
                <div class="radio-content">
                  <span class="radio-label">GIF动画</span>
                  <span class="radio-hint">将帧序列合成为GIF（限制：最多256色）</span>
                </div>
              </label>
            </div>
          </el-form-item>
          
          <el-form-item v-if="settings.exportType === 'gif'">
            <el-alert
              title="GIF格式说明"
              type="warning"
              :closable="false"
              show-icon
              class="gif-alert"
            >
              <p>GIF格式有以下限制：</p>
              <ul style="margin-top: 8px; padding-left: 20px; list-style-type: disc;">
                <li>最多支持256种颜色（已启用抖动算法改善视觉效果）</li>
                <li>最多支持500帧</li>
                <li>使用您选择的分辨率（大分辨率可能导出较慢）</li>
                <li>如需高质量导出，请选择ZIP格式（PNG/JPG无颜色限制）</li>
              </ul>
            </el-alert>
          </el-form-item>
          
          <el-form-item v-if="settings.exportType === 'gif'" label="帧间隔">
            <div class="gif-delay">
              <el-input-number
                v-model="settings.gifFrameDelay"
                :min="10"
                :max="1000"
                :step="10"
                size="large"
              ></el-input-number>
              <span class="delay-unit">毫秒</span>
              <span class="delay-hint">(约 {{ Math.round(1000 / settings.gifFrameDelay) }} 帧/秒)</span>
            </div>
          </el-form-item>
        </el-form>
      </div>
      
      <div class="preview-panel">
        <h3 class="preview-title">导出预览</h3>
        
        <div class="preview-card">
          <div class="preview-item">
            <span class="preview-label">导出帧数:</span>
            <span class="preview-value">{{ selectedCount }} 帧</span>
          </div>
          
          <div class="preview-item">
            <span class="preview-label">图片格式:</span>
            <span class="preview-value">{{ settings.format.toUpperCase() }}</span>
          </div>
          
          <div class="preview-item">
            <span class="preview-label">输出分辨率:</span>
            <span class="preview-value">{{ resolutionPreview }}</span>
          </div>
          
          <div class="preview-item">
            <span class="preview-label">导出类型:</span>
            <span class="preview-value">{{ settings.exportType.toUpperCase() }}</span>
          </div>
          
          <div v-if="settings.exportType === 'zip'" class="preview-item">
            <span class="preview-label">预计文件:</span>
            <span class="preview-value">images.zip ({{ selectedCount }} 张图片)</span>
          </div>
          
          <div v-if="settings.exportType === 'gif'" class="preview-item">
            <span class="preview-label">预计时长:</span>
            <span class="preview-value">{{ formatDuration(selectedCount * settings.gifFrameDelay / 1000) }}</span>
          </div>
        </div>
        
        <div class="sample-preview">
          <h4 class="sample-title">样本预览 (第1帧)</h4>
          <div class="sample-image" v-if="sampleFrame">
            <img :src="sampleFrame.dataUrl" alt="Sample frame" />
          </div>
          <div v-else class="no-sample">
            <el-icon :size="48"><Picture /></el-icon>
            <p>无预览图片</p>
          </div>
        </div>
      </div>
    </div>
    
    <div class="action-buttons">
      <el-button size="large" @click="goBack">返回上一步</el-button>
      <el-button
        type="primary"
        size="large"
        :loading="isExporting"
        :disabled="selectedCount === 0"
        @click="startExport"
      >
        {{ isExporting ? '正在导出...' : '开始导出' }}
      </el-button>
    </div>
    
    <el-dialog v-model="showProgress" title="正在导出" :close-on-click-modal="false" :close-on-press-escape="false">
      <el-progress :percentage="Math.round(exportProgress * 100)" :stroke-width="20"></el-progress>
      <p class="progress-text">
        {{ settings.exportType === 'zip' ? '正在打包图片...' : '正在生成GIF...' }}
      </p>
    </el-dialog>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, watch } from 'vue'
import { ElMessage } from 'element-plus'
import { Picture } from '@element-plus/icons-vue'
import type { FrameData, VideoInfo, ExportSettings } from '../types'
import { exportAsZip, exportAsGif, downloadBlob } from '../utils/exporter'

const props = defineProps<{
  frames: FrameData[]
  videoInfo: VideoInfo | null
}>()

const emit = defineEmits<{
  (e: 'go-back'): void
}>()

const settings = ref<ExportSettings>({
  format: 'jpg',
  resolution: 'original',
  customWidth: 1920,
  customHeight: 1080,
  exportType: 'zip',
  jpgQuality: 0.92,
  gifFrameDelay: 100
})

const isExporting = ref(false)
const showProgress = ref(false)
const exportProgress = ref(0)

const selectedFrames = computed(() => {
  return props.frames.filter((f) => f.selected)
})

const selectedCount = computed(() => {
  return selectedFrames.value.length
})

const sampleFrame = computed(() => {
  return selectedFrames.value[0] || null
})

const resolutionPreview = computed(() => {
  if (!props.videoInfo) return '未知'
  
  const originalWidth = props.videoInfo.width
  const originalHeight = props.videoInfo.height
  const aspectRatio = originalWidth / originalHeight

  switch (settings.value.resolution) {
    case 'original':
      return `${originalWidth} × ${originalHeight} (原始)`
    case '720p':
      return `1280 × ${Math.round(1280 / aspectRatio)} (720p)`
    case '1080p':
      return `1920 × ${Math.round(1920 / aspectRatio)} (1080p)`
    case '4k':
      return `3840 × ${Math.round(3840 / aspectRatio)} (4K)`
    case 'custom':
      return `${settings.value.customWidth} × ${settings.value.customHeight} (自定义)`
    default:
      return '未知'
  }
})

watch(
  () => props.videoInfo,
  (newVideo) => {
    if (newVideo) {
      settings.value.customWidth = newVideo.width
      settings.value.customHeight = newVideo.height
    }
  },
  { immediate: true }
)

function formatQuality(value: number): string {
  return `${Math.round(value * 100)}%`
}

function formatDuration(seconds: number): string {
  if (seconds < 60) {
    return `${seconds.toFixed(1)} 秒`
  }
  const mins = Math.floor(seconds / 60)
  const secs = (seconds % 60).toFixed(1)
  return `${mins} 分 ${secs} 秒`
}

async function startExport() {
  if (!props.videoInfo || selectedCount.value === 0) {
    ElMessage.warning('没有可导出的帧')
    return
  }

  isExporting.value = true
  showProgress.value = true
  exportProgress.value = 0

  try {
    let blob: Blob
    let filename: string

    if (settings.value.exportType === 'zip') {
      blob = await exportAsZip(
        selectedFrames.value,
        settings.value,
        props.videoInfo.width,
        props.videoInfo.height,
        (progress) => {
          exportProgress.value = progress
        }
      )
      filename = `frames_${Date.now()}.zip`
    } else {
      blob = await exportAsGif(
        selectedFrames.value,
        settings.value,
        props.videoInfo.width,
        props.videoInfo.height,
        (progress) => {
          exportProgress.value = progress
        }
      )
      filename = `animation_${Date.now()}.gif`
    }

    showProgress.value = false
    isExporting.value = false

    downloadBlob(blob, filename)
    ElMessage.success('导出成功！')
  } catch (error) {
    showProgress.value = false
    isExporting.value = false
    ElMessage.error('导出失败')
    console.error(error)
  }
}

function goBack() {
  emit('go-back')
}
</script>

<style scoped>
.step-export {
  max-width: 1200px;
  margin: 0 auto;
}

.step-title {
  font-size: 24px;
  font-weight: 600;
  margin-bottom: 24px;
  color: #303133;
}

.export-container {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 24px;
  margin-bottom: 24px;
}

.settings-panel,
.preview-panel {
  background: #fff;
  padding: 24px;
  border-radius: 12px;
  box-shadow: 0 2px 12px rgba(0, 0, 0, 0.05);
}

.preview-title,
.sample-title {
  font-size: 16px;
  font-weight: 600;
  color: #303133;
  margin-bottom: 16px;
}

.preview-card {
  background: #f5f7fa;
  border-radius: 8px;
  padding: 16px;
  margin-bottom: 24px;
}

.preview-item {
  display: flex;
  justify-content: space-between;
  padding: 8px 0;
  border-bottom: 1px solid #e4e7ed;
}

.preview-item:last-child {
  border-bottom: none;
}

.preview-label {
  color: #909399;
}

.preview-value {
  color: #303133;
  font-weight: 500;
}

.sample-preview {
  border-top: 1px solid #e4e7ed;
  padding-top: 16px;
}

.sample-image {
  border: 1px solid #dcdfe6;
  border-radius: 8px;
  overflow: hidden;
  background: #000;
}

.sample-image img {
  width: 100%;
  height: auto;
  display: block;
}

.no-sample {
  text-align: center;
  padding: 40px;
  color: #909399;
  background: #f5f7fa;
  border-radius: 8px;
}

.no-sample p {
  margin-top: 8px;
}

.custom-resolution {
  display: flex;
  align-items: center;
  gap: 12px;
}

.resolution-separator {
  font-size: 20px;
  color: #909399;
}

.gif-delay {
  display: flex;
  align-items: center;
  gap: 8px;
}

.delay-unit {
  color: #606266;
}

.delay-hint {
  color: #909399;
  font-size: 13px;
}

.quality-value {
  margin-left: 16px;
  color: #409eff;
  font-weight: 600;
}

.export-type-radios {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.radio-item {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  cursor: pointer;
  padding: 4px 0;
}

.radio-input {
  margin: 0;
  padding-top: 2px;
  flex-shrink: 0;
}

.radio-content {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.radio-label {
  font-weight: 500;
  color: #303133;
  line-height: 1.4;
}

.radio-hint {
  font-size: 12px;
  color: #909399;
  line-height: 1.4;
  margin: 0;
}

.gif-alert {
  margin-left: 0 !important;
  width: 100%;
}

.gif-alert :deep(.el-alert__content) {
  width: 100%;
}

:deep(.el-form-item--no-label .el-form-item__content) {
  margin-left: 0 !important;
}

.action-buttons {
  display: flex;
  justify-content: space-between;
  padding: 16px;
  background: #fff;
  border-radius: 12px;
  box-shadow: 0 2px 12px rgba(0, 0, 0, 0.05);
}

.progress-text {
  text-align: center;
  margin-top: 16px;
  color: #606266;
}

@media (max-width: 900px) {
  .export-container {
    grid-template-columns: 1fr;
  }
}
</style>
