<template>
  <div class="step-preview">
    <h2 class="step-title">步骤 2: 选择要导出的帧</h2>
    
    <div class="toolbar">
      <div class="similarity-settings">
        <span class="label">相似度阈值:</span>
        <el-slider
          v-model="similarityThreshold"
          :min="0.5"
          :max="1"
          :step="0.05"
          :show-tooltip="true"
          :format-tooltip="formatThreshold"
          class="threshold-slider"
        ></el-slider>
        <span class="threshold-value">{{ formatThreshold(similarityThreshold) }}</span>
        <el-button
          type="primary"
          size="small"
          :loading="isComparing"
          @click="runSimilarityCheck"
        >
          检测相似帧
        </el-button>
      </div>
      
      <div class="selection-actions">
        <el-button size="small" @click="selectAll">全选</el-button>
        <el-button size="small" @click="deselectAll">取消全选</el-button>
        <el-button size="small" @click="selectNonDuplicates">仅保留不重复</el-button>
      </div>
    </div>
    
    <div class="stats-bar">
      <el-tag type="info">共 {{ frames.length }} 帧</el-tag>
      <el-tag type="primary">已选 {{ selectedCount }} 帧</el-tag>
      <el-tag v-if="hasDuplicates" type="warning">检测到 {{ duplicateCount }} 个相似帧</el-tag>
    </div>
    
    <div class="frames-grid">
      <div
        v-for="frame in frames"
        :key="frame.id"
        class="frame-item"
        :class="{
          'is-selected': frame.selected,
          'is-duplicate': frame.isDuplicate
        }"
        @click="toggleFrame(frame)"
      >
        <div class="frame-image">
          <img :src="frame.dataUrl" :alt="'Frame ' + frame.index" />
          <div class="frame-checkbox">
            <el-checkbox :model-value="frame.selected"></el-checkbox>
          </div>
          <div v-if="frame.isDuplicate" class="duplicate-badge">
            <el-tag type="warning" size="small">相似</el-tag>
          </div>
        </div>
        <div class="frame-info">
          <span class="frame-index">#{{ frame.index + 1 }}</span>
          <span class="frame-time">{{ formatTime(frame.time) }}</span>
        </div>
        <div v-if="frame.similarityScore !== undefined" class="similarity-score">
          <el-progress
            :percentage="Math.round(frame.similarityScore * 100)"
            :status="frame.isDuplicate ? 'warning' : ''"
            :stroke-width="8"
            :show-text="false"
          ></el-progress>
          <span class="score-text">{{ Math.round(frame.similarityScore * 100) }}%</span>
        </div>
      </div>
    </div>
    
    <div class="action-buttons">
      <el-button size="large" @click="goBack">返回上一步</el-button>
      <el-button
        type="primary"
        size="large"
        :disabled="selectedCount === 0"
        @click="goToExport"
      >
        下一步: 导出设置
      </el-button>
    </div>
    
    <el-dialog v-model="showProgress" title="正在检测相似帧" :close-on-click-modal="false" :close-on-press-escape="false">
      <el-progress :percentage="Math.round(comparisonProgress * 100)" :stroke-width="20"></el-progress>
      <p class="progress-text">
        正在比较帧 {{ Math.round(comparisonProgress * (frames.length - 1)) }} / {{ frames.length - 1 }}
      </p>
    </el-dialog>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, watch } from 'vue'
import { ElMessage } from 'element-plus'
import type { FrameData } from '../types'
import { markDuplicates } from '../utils/similarity'

const props = defineProps<{
  frames: FrameData[]
}>()

const emit = defineEmits<{
  (e: 'update-frames', frames: FrameData[]): void
  (e: 'go-back'): void
  (e: 'go-export'): void
}>()

const localFrames = ref<FrameData[]>([])
const similarityThreshold = ref(0.85)
const isComparing = ref(false)
const showProgress = ref(false)
const comparisonProgress = ref(0)

watch(
  () => props.frames,
  (newFrames) => {
    localFrames.value = [...newFrames]
  },
  { immediate: true, deep: true }
)

const selectedCount = computed(() => {
  return localFrames.value.filter((f) => f.selected).length
})

const hasDuplicates = computed(() => {
  return localFrames.value.some((f) => f.isDuplicate)
})

const duplicateCount = computed(() => {
  return localFrames.value.filter((f) => f.isDuplicate).length
})

function formatThreshold(value: number): string {
  return `${Math.round(value * 100)}%`
}

function formatTime(seconds: number): string {
  const mins = Math.floor(seconds / 60)
  const secs = Math.floor(seconds % 60)
  const ms = Math.floor((seconds % 1) * 100)
  return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}.${ms.toString().padStart(2, '0')}`
}

function toggleFrame(frame: FrameData) {
  const index = localFrames.value.findIndex((f) => f.id === frame.id)
  if (index !== -1) {
    localFrames.value[index] = {
      ...localFrames.value[index],
      selected: !localFrames.value[index].selected
    }
    emitUpdate()
  }
}

function selectAll() {
  localFrames.value = localFrames.value.map((f) => ({ ...f, selected: true }))
  emitUpdate()
}

function deselectAll() {
  localFrames.value = localFrames.value.map((f) => ({ ...f, selected: false }))
  emitUpdate()
}

function selectNonDuplicates() {
  if (!hasDuplicates.value) {
    ElMessage.info('未检测到重复帧')
    return
  }
  localFrames.value = localFrames.value.map((f) => ({
    ...f,
    selected: !f.isDuplicate
  }))
  emitUpdate()
  ElMessage.success(`已选择 ${selectedCount.value} 个不重复的帧`)
}

async function runSimilarityCheck() {
  if (localFrames.value.length < 2) {
    ElMessage.warning('至少需要2帧才能进行相似度比较')
    return
  }

  isComparing.value = true
  showProgress.value = true
  comparisonProgress.value = 0

  try {
    const markedFrames = markDuplicates(localFrames.value, similarityThreshold.value)
    
    localFrames.value = markedFrames
    emitUpdate()

    const dupCount = markedFrames.filter((f) => f.isDuplicate).length
    ElMessage.success(`检测完成，共发现 ${dupCount} 个相似帧`)
  } catch (error) {
    ElMessage.error('相似度检测失败')
    console.error(error)
  } finally {
    isComparing.value = false
    showProgress.value = false
  }
}

function emitUpdate() {
  emit('update-frames', [...localFrames.value])
}

function goBack() {
  emit('go-back')
}

function goToExport() {
  if (selectedCount.value === 0) {
    ElMessage.warning('请至少选择一帧')
    return
  }
  emit('go-export')
}
</script>

<style scoped>
.step-preview {
  max-width: 1400px;
  margin: 0 auto;
}

.step-title {
  font-size: 24px;
  font-weight: 600;
  margin-bottom: 24px;
  color: #303133;
}

.toolbar {
  display: flex;
  justify-content: space-between;
  align-items: center;
  flex-wrap: wrap;
  gap: 16px;
  margin-bottom: 16px;
  padding: 16px;
  background: #fff;
  border-radius: 12px;
  box-shadow: 0 2px 12px rgba(0, 0, 0, 0.05);
}

.similarity-settings {
  display: flex;
  align-items: center;
  gap: 12px;
  flex-wrap: wrap;
}

.similarity-settings .label {
  color: #606266;
  font-size: 14px;
}

.threshold-slider {
  width: 200px;
}

.threshold-value {
  color: #409eff;
  font-weight: 600;
  min-width: 50px;
}

.selection-actions {
  display: flex;
  gap: 8px;
}

.stats-bar {
  display: flex;
  gap: 12px;
  margin-bottom: 16px;
}

.frames-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(180px, 1fr));
  gap: 16px;
  margin-bottom: 24px;
}

.frame-item {
  background: #fff;
  border-radius: 8px;
  overflow: hidden;
  cursor: pointer;
  transition: all 0.3s;
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.08);
  position: relative;
}

.frame-item:hover {
  transform: translateY(-4px);
  box-shadow: 0 4px 16px rgba(0, 0, 0, 0.12);
}

.frame-item.is-selected {
  box-shadow: 0 0 0 3px #409eff;
}

.frame-item.is-duplicate {
  opacity: 0.7;
}

.frame-item.is-duplicate.is-selected {
  opacity: 1;
}

.frame-image {
  position: relative;
  aspect-ratio: 16 / 9;
  background: #000;
  overflow: hidden;
}

.frame-image img {
  width: 100%;
  height: 100%;
  object-fit: contain;
}

.frame-checkbox {
  position: absolute;
  top: 8px;
  left: 8px;
}

.duplicate-badge {
  position: absolute;
  top: 8px;
  right: 8px;
}

.frame-info {
  display: flex;
  justify-content: space-between;
  padding: 8px 12px;
  font-size: 12px;
  color: #909399;
  background: #fafafa;
}

.frame-index {
  font-weight: 600;
  color: #606266;
}

.similarity-score {
  padding: 8px 12px;
  border-top: 1px solid #ebeef5;
}

.similarity-score .score-text {
  display: block;
  text-align: center;
  font-size: 12px;
  color: #909399;
  margin-top: 4px;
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
</style>
