<template>
  <div class="app">
    <header class="app-header">
      <div class="header-content">
        <h1 class="app-title">
          <el-icon :size="32"><VideoCamera /></el-icon>
          <span>Video2Pic</span>
        </h1>
        <p class="app-subtitle">视频转序列帧 · 智能去重 · 一站式工具</p>
      </div>
    </header>
    
    <div class="steps-nav">
      <el-steps :active="currentStepIndex" finish-status="success" align-center>
        <el-step title="选择视频" description="上传视频并设置提取参数">
          <template #icon>
            <el-icon :size="24"><Upload /></el-icon>
          </template>
        </el-step>
        <el-step title="选择帧" description="预览并选择要导出的帧">
          <template #icon>
            <el-icon :size="24"><Picture /></el-icon>
          </template>
        </el-step>
        <el-step title="导出" description="设置参数并导出">
          <template #icon>
            <el-icon :size="24"><Download /></el-icon>
          </template>
        </el-step>
      </el-steps>
    </div>
    
    <main class="app-main">
      <Step1VideoUpload
        v-if="currentStep === 'upload'"
        @frames-extracted="onFramesExtracted"
      />
      
      <Step2FramePreview
        v-else-if="currentStep === 'preview'"
        :frames="frames"
        @update-frames="onUpdateFrames"
        @go-back="goToUpload"
        @go-export="goToExport"
      />
      
      <Step3ExportSettings
        v-else-if="currentStep === 'export'"
        :frames="frames"
        :video-info="videoInfo"
        @go-back="goToPreview"
      />
    </main>
    
    <footer class="app-footer">
      <p>完全在浏览器中运行 · 无需安装任何软件 · 您的视频不会上传到服务器</p>
    </footer>
  </div>
</template>

<script setup lang="ts">
import { ref, computed } from 'vue'
import { VideoCamera, Upload, Picture, Download } from '@element-plus/icons-vue'
import Step1VideoUpload from './components/Step1VideoUpload.vue'
import Step2FramePreview from './components/Step2FramePreview.vue'
import Step3ExportSettings from './components/Step3ExportSettings.vue'
import type { FrameData, VideoInfo, Step } from './types'

type StepIndex = 0 | 1 | 2

const currentStep = ref<Step>('upload')
const frames = ref<FrameData[]>([])
const videoInfo = ref<VideoInfo | null>(null)

const stepToIndex: Record<Step, StepIndex> = {
  upload: 0,
  preview: 1,
  export: 2
}

const currentStepIndex = computed(() => stepToIndex[currentStep.value])

function onFramesExtracted(extractedFrames: FrameData[], info: VideoInfo) {
  frames.value = extractedFrames
  videoInfo.value = info
  currentStep.value = 'preview'
}

function onUpdateFrames(updatedFrames: FrameData[]) {
  frames.value = updatedFrames
}

function goToUpload() {
  currentStep.value = 'upload'
}

function goToPreview() {
  currentStep.value = 'preview'
}

function goToExport() {
  currentStep.value = 'export'
}
</script>

<style>
* {
  margin: 0;
  padding: 0;
  box-sizing: border-box;
}

html, body {
  height: 100%;
  font-family: 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif;
  background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
  background-attachment: fixed;
}

#app {
  min-height: 100%;
  display: flex;
  flex-direction: column;
}

.app {
  min-height: 100vh;
  display: flex;
  flex-direction: column;
}

.app-header {
  background: rgba(255, 255, 255, 0.95);
  backdrop-filter: blur(10px);
  box-shadow: 0 2px 12px rgba(0, 0, 0, 0.1);
  position: sticky;
  top: 0;
  z-index: 100;
}

.header-content {
  max-width: 1400px;
  margin: 0 auto;
  padding: 16px 24px;
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.app-title {
  display: flex;
  align-items: center;
  gap: 12px;
  font-size: 28px;
  font-weight: 700;
  background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
  -webkit-background-clip: text;
  -webkit-text-fill-color: transparent;
  background-clip: text;
}

.app-title span {
  background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
  -webkit-background-clip: text;
  -webkit-text-fill-color: transparent;
  background-clip: text;
}

.app-subtitle {
  font-size: 14px;
  color: #909399;
}

.steps-nav {
  background: rgba(255, 255, 255, 0.9);
  backdrop-filter: blur(10px);
  padding: 24px;
  border-bottom: 1px solid #ebeef5;
}

.steps-nav .el-steps {
  max-width: 900px;
  margin: 0 auto;
}

.app-main {
  flex: 1;
  padding: 32px 24px;
}

.app-footer {
  background: rgba(255, 255, 255, 0.95);
  backdrop-filter: blur(10px);
  padding: 16px;
  text-align: center;
  color: #909399;
  font-size: 13px;
  border-top: 1px solid #ebeef5;
}

@media (max-width: 768px) {
  .header-content {
    flex-direction: column;
    gap: 8px;
    text-align: center;
  }
  
  .app-title {
    font-size: 22px;
  }
  
  .steps-nav {
    padding: 16px;
  }
  
  .app-main {
    padding: 16px;
  }
}
</style>
