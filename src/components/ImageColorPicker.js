import { copyText } from '../utils/clipboard.js'
import { track } from '../utils/analytics.js'
import { colorStore, watchSaved } from '../utils/colorStore.js'
import { showToast } from '../utils/toast.js'
import { handleSaveButtonClick, renderSaveButton, savePalette, updateSaveButtons } from './saveActions.js'

export class ImageColorPicker {
  constructor() {
    this.canvas = null
    this.ctx = null
    this.imageData = null
    this.extractedColors = []
    this.container = null
    this.zoomLevel = 1
    this.isEyedropperMode = false
    this.interactionsSetup = false
    this.colorWorker = null
    this.workerTaskId = 0
    this.pendingWorkerTasks = new Map()
  }

  // Helper method to get elements within this container
  getElement(id) {
    return this.container ? this.container.querySelector(`#${id}`) : null
  }

  ensureColorWorker() {
    if (this.colorWorker || typeof Worker === 'undefined') {
      return this.colorWorker
    }

    this.colorWorker = new Worker(
      new URL('../workers/colorExtractionWorker.js', import.meta.url),
      { type: 'module' }
    )

    this.colorWorker.addEventListener('message', (event) => {
      const { id, colors, error } = event.data || {}
      if (!id || !this.pendingWorkerTasks.has(id)) return

      const { resolve, reject } = this.pendingWorkerTasks.get(id)
      this.pendingWorkerTasks.delete(id)

      if (error) {
        reject(new Error(error))
        return
      }

      resolve(colors || [])
    })

    this.colorWorker.addEventListener('error', (error) => {
      this.pendingWorkerTasks.forEach(({ reject }) => reject(error))
      this.pendingWorkerTasks.clear()
    })

    return this.colorWorker
  }

  runWorkerTask(task, payload) {
    const worker = this.ensureColorWorker()
    if (!worker) {
      return Promise.reject(new Error('Web Worker not available'))
    }

    const id = `task-${Date.now()}-${++this.workerTaskId}`

    return new Promise((resolve, reject) => {
      this.pendingWorkerTasks.set(id, { resolve, reject })
      worker.postMessage({ id, task, payload })
    })
  }

  render(container) {
    this.container = container
    container.innerHTML = `
      <div class="image-picker space-y-8">
        <!-- Hero Section -->
        <div class="text-center">
          <h2 class="text-3xl font-bold text-gray-900 mb-4">Image Color Picker</h2>
          <p class="text-gray-600 max-w-2xl mx-auto">
            Upload an image and extract colors by clicking on it. 
            Build beautiful color palettes from your favorite images.
          </p>
        </div>

        <!-- Upload Area -->
        <div class="card max-w-md mx-auto">
          <div class="border-2 border-dashed border-slate-300 rounded-lg p-8 text-center bg-slate-50/65 transition-colors duration-200" id="upload-area">
            <div class="space-y-4">
              <div class="mx-auto w-12 h-12 bg-white border border-slate-200 rounded-lg flex items-center justify-center text-slate-600">
                <svg class="w-6 h-6" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                  <path d="M4 7a2 2 0 012-2h3l1.2-1.5h3.6L15 5h3a2 2 0 012 2v10a2 2 0 01-2 2H6a2 2 0 01-2-2V7z" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/>
                  <circle cx="12" cy="13" r="3.2" stroke="currentColor" stroke-width="1.8"/>
                </svg>
              </div>
              <div>
                <p class="text-gray-600">Drop an image here or</p>
                <button class="btn-primary mt-2">Choose File</button>
                <input type="file" id="image-input" accept="image/*" class="hidden">
              </div>
              <div class="text-sm text-gray-500">or</div>
              <div>
                <input type="url" id="url-input" placeholder="Enter image URL" class="input-field">
                <button class="btn-secondary mt-2" id="load-url">Load from URL</button>
              </div>
              <p class="text-xs text-gray-400">PNG, JPG, JPEG up to 10MB</p>
            </div>
          </div>
        </div>

        <!-- Image Canvas Area -->
        <div id="canvas-container" class="hidden">
          <div class="card">
            <div class="flex flex-col gap-3 sm:flex-row sm:justify-between sm:items-center mb-4">
              <div>
                <h3 class="text-lg font-semibold">Click on the image to pick colors</h3>
                <p class="text-sm text-gray-600" id="cursor-info">Move mouse over image to see color preview</p>
              </div>
              <div class="flex flex-wrap gap-2">
                 <button class="btn-secondary eyedropper-btn" id="toggle-eyedropper" title="Toggle Eyedropper Mode">
                  🔍 Eyedropper
                 </button>
                <button class="btn-secondary" id="clear-image">Clear Image</button>
              </div>
            </div>
            
            <!-- Zoom and Tool Controls -->
            <div class="flex flex-col gap-3 lg:flex-row lg:justify-between lg:items-center mb-4 p-3 bg-gray-50 rounded">
              <div class="flex flex-wrap items-center gap-2 sm:gap-3">
                <span class="text-sm font-medium">Zoom:</span>
                 <button class="btn-sm zoom-out-btn" id="zoom-out">−</button>
                 <span class="text-sm font-mono zoom-level" id="zoom-level">100%</span>
                 <button class="btn-sm zoom-in-btn" id="zoom-in">+</button>
                 <button class="btn-sm zoom-reset-btn" id="zoom-reset">Reset</button>
              </div>
              
              <div class="flex items-center space-x-2 self-start lg:self-auto">
                <div class="w-8 h-8 border-2 border-gray-300 rounded" id="live-color-preview" style="background-color: #ffffff"></div>
                <span class="text-sm font-mono" id="live-color-hex">#ffffff</span>
              </div>
            </div>
            
            <div class="relative overflow-auto max-h-96 border rounded" id="canvas-wrapper">
              <canvas id="image-canvas" class="cursor-crosshair transition-transform" style="transform-origin: top left;"></canvas>
              <div id="color-picker-info" class="absolute top-2 left-2 bg-black bg-opacity-75 text-white px-2 py-1 rounded text-sm pointer-events-none">
                <div id="picker-coordinates"></div>
                <div id="picker-color"></div>
              </div>
            </div>
          </div>
        </div>

        <!-- Extracted Colors -->
        <div id="extracted-colors-section" class="hidden">
           <div class="card image-picker">
            <div class="flex justify-between items-center mb-4">
              <h3 class="text-lg font-semibold">Extracted Colors</h3>
              <div class="space-x-2">
                <button class="btn-secondary" id="clear-colors">Clear All</button>
                <button class="btn-primary" id="save-palette">Save Palette</button>
              </div>
            </div>
             <div id="color-grid" class="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 lg:grid-cols-8 gap-4 dominant-colors">
              <!-- Colors will be inserted here -->
            </div>
          </div>
        </div>

        <!-- Quick Actions -->
        <div class="card">
          <h3 class="text-lg font-semibold mb-4">Quick Actions</h3>
          <div class="grid grid-cols-1 md:grid-cols-3 gap-4">
            <button class="btn-secondary p-4 text-left extract-dominant-btn" id="extract-dominant">
              <div class="font-medium">Extract Dominant Colors</div>
              <div class="text-sm text-gray-600">Get the most prominent colors automatically</div>
            </button>
            <button class="btn-secondary p-4 text-left" id="extract-palette">
              <div class="font-medium">Generate Palette</div>
              <div class="text-sm text-gray-600">Create a harmonious color palette</div>
            </button>
            <button class="btn-secondary p-4 text-left" id="analyze-colors">
              <div class="font-medium">Analyze Colors</div>
              <div class="text-sm text-gray-600">Get detailed color statistics</div>
            </button>
          </div>
        </div>
      </div>
    `

    this.setupEventListeners()
    watchSaved(container, () => updateSaveButtons(container))
  }

  setupEventListeners() {
    // File input
    const imageInput = this.getElement('image-input')
    const uploadArea = this.getElement('upload-area')
    const chooseFileBtn = uploadArea.querySelector('.btn-primary')
    const urlInput = this.getElement('url-input')
    const loadUrlBtn = this.getElement('load-url')

    chooseFileBtn.addEventListener('click', () => imageInput.click())

    imageInput.addEventListener('change', (e) => {
      const file = e.target.files[0]
      if (file) {
        this.loadImage(file)
      }
    })

    // URL input
    loadUrlBtn.addEventListener('click', () => {
      const url = urlInput.value.trim()
      if (url) {
        this.loadImageFromUrl(url)
      }
    })

    urlInput.addEventListener('keypress', (e) => {
      if (e.key === 'Enter') {
        const url = urlInput.value.trim()
        if (url) {
          this.loadImageFromUrl(url)
        }
      }
    })

    // Drag and drop
    uploadArea.addEventListener('dragover', (e) => {
      e.preventDefault()
      uploadArea.classList.add('border-primary-300', 'bg-primary-50')
    })

    uploadArea.addEventListener('dragleave', (e) => {
      e.preventDefault()
      uploadArea.classList.remove('border-primary-300', 'bg-primary-50')
    })

    uploadArea.addEventListener('drop', (e) => {
      e.preventDefault()
      uploadArea.classList.remove('border-primary-300', 'bg-primary-50')
      
      const file = e.dataTransfer.files[0]
      if (!file) return
      if (file.type.startsWith('image/')) {
        this.loadImage(file)
      } else {
        this.reportUnreadableFile()
      }
    })

    // Canvas click for color picking (scoped)
    this.container.addEventListener('click', (e) => {
      if (e.target && e.target.id === 'image-canvas') {
        try {
          this.pickColorFromCanvas(e)
        } catch {
          alert('Unable to read image pixels (CORS). Please download and upload the image instead.')
        }
      }
    })

    // Action buttons
    this.getElement('clear-image')?.addEventListener('click', () => {
      this.clearImage()
    })

    this.getElement('clear-colors')?.addEventListener('click', () => {
      this.clearExtractedColors()
    })

    this.getElement('color-grid')?.addEventListener('click', handleSaveButtonClick)

    this.getElement('save-palette')?.addEventListener('click', () => {
      this.savePalette()
    })

    this.getElement('extract-dominant')?.addEventListener('click', () => {
      this.extractDominantColors()
    })

    this.getElement('extract-palette')?.addEventListener('click', () => {
      this.generatePalette()
    })

    this.getElement('analyze-colors')?.addEventListener('click', () => {
      this.analyzeColors()
    })

    // Enhanced canvas interactions
    this.setupCanvasInteractions()
  }

  setupCanvasInteractions() {
    if (this.interactionsSetup) return

    const canvas = this.getElement('image-canvas')
    const colorPreview = this.getElement('live-color-preview')
    const colorHex = this.getElement('live-color-hex')
    const pickerInfo = this.getElement('color-picker-info')
    const coordinates = this.getElement('picker-coordinates')
    const pickerColor = this.getElement('picker-color')
    this.interactionsSetup = true
    
    // Zoom controls
    this.getElement('zoom-in')?.addEventListener('click', () => {
      this.zoomLevel = Math.min(this.zoomLevel * 1.2, 5)
      this.updateZoom()
    })
    
    this.getElement('zoom-out')?.addEventListener('click', () => {
      this.zoomLevel = Math.max(this.zoomLevel / 1.2, 0.1)
      this.updateZoom()
    })
    
    this.getElement('zoom-reset')?.addEventListener('click', () => {
      this.zoomLevel = 1
      this.updateZoom()
    })
    
    // Eyedropper toggle
    this.getElement('toggle-eyedropper')?.addEventListener('click', () => {
      this.isEyedropperMode = !this.isEyedropperMode
      const btn = this.getElement('toggle-eyedropper')
      if (this.isEyedropperMode) {
        btn.textContent = '🎯 Normal Mode'
        btn.classList.add('bg-primary-100', 'border-primary-300')
        canvas.style.cursor = 'crosshair'
      } else {
        btn.textContent = '🔍 Eyedropper'
        btn.classList.remove('bg-primary-100', 'border-primary-300')
        canvas.style.cursor = 'pointer'
      }
    })
    
    // Mouse move for live preview
    canvas?.addEventListener('mousemove', (e) => {
      if (!this.ctx || !this.imageData) return
      
      // The rect already includes the zoom transform, so do not divide by zoomLevel.
      const rect = canvas.getBoundingClientRect()
      const scaleX = canvas.width / rect.width
      const scaleY = canvas.height / rect.height
      
      const x = Math.floor((e.clientX - rect.left) * scaleX)
      const y = Math.floor((e.clientY - rect.top) * scaleY)
      
      if (x >= 0 && x < canvas.width && y >= 0 && y < canvas.height) {
        const pixelData = this.getPixelColor(x, y)
        const hex = this.rgbToHex(pixelData.r, pixelData.g, pixelData.b)
        
        if (colorPreview) colorPreview.style.backgroundColor = hex
        if (colorHex) colorHex.textContent = hex
        
        if (coordinates) coordinates.textContent = `${x}, ${y}`
        if (pickerColor) pickerColor.textContent = hex
        
        if (pickerInfo) {
          pickerInfo.style.display = 'block'
          pickerInfo.style.left = `${e.clientX - rect.left + 10}px`
          pickerInfo.style.top = `${e.clientY - rect.top - 40}px`
        }
      }
    })
    
    canvas?.addEventListener('mouseleave', () => {
      if (pickerInfo) pickerInfo.style.display = 'none'
    })
  }

  loadImage(file) {
    const reader = new FileReader()
    
    reader.onload = (e) => {
      const img = new Image()
      
      img.onload = () => {
        this.displayImage(img, 'file')
      }
      img.onerror = () => this.reportUnreadableFile()
      
      img.src = /** @type {string} */ (e.target.result)
    }
    
    reader.readAsDataURL(file)
  }

  reportUnreadableFile() {
    track('image_load_error', 'file')
    showToast('That file could not be read as an image', { type: 'error' })
    // Lets the same file be chosen again, for example after it has been repaired
    const input = this.getElement('image-input')
    if (input) input.value = ''
  }

  loadImageFromUrl(url) {
    // Basic URL validation
    if (!url.match(/^https?:\/\/.+\.(jpg|jpeg|png|gif|webp|bmp)(\?.*)?$/i) && 
        !url.match(/^https?:\/\/.+/i)) {
      track('image_load_error', 'invalid_url')
      alert('Please enter a valid image URL')
      return
    }

    const img = new Image()
    
    // Show loading state
    const loadUrlBtn = this.getElement('load-url')
    const originalText = loadUrlBtn.textContent
    loadUrlBtn.textContent = 'Loading...'
    loadUrlBtn.disabled = true
    
    img.onload = () => {
      this.displayImage(img, 'url')
      loadUrlBtn.textContent = originalText
      loadUrlBtn.disabled = false
      
      // Clear the URL input
      const urlInput = this.getElement('url-input')
      urlInput.value = ''
    }
    
    img.onerror = () => {
      track('image_load_error', 'url')
      alert('Failed to load image from URL. Please check the URL and try again.')
      loadUrlBtn.textContent = originalText
      loadUrlBtn.disabled = false
    }
    
    // Handle CORS issues by adding crossOrigin attribute
    img.crossOrigin = 'anonymous'
    img.src = url
  }

  displayImage(img, source) {
    const canvasContainer = this.getElement('canvas-container')
    const canvas = this.getElement('image-canvas')
    const ctx = canvas.getContext('2d')

    // Calculate display size (max 800px width)
    const maxWidth = 800
    const ratio = Math.min(maxWidth / img.width, maxWidth / img.height)
    const displayWidth = img.width * ratio
    const displayHeight = img.height * ratio

    canvas.width = displayWidth
    canvas.height = displayHeight

    // Draw image. Small images are enlarged without smoothing, which would blend
    // neighbouring pixels into colors that are not in the picture.
    ctx.imageSmoothingEnabled = ratio < 1
    ctx.drawImage(img, 0, 0, displayWidth, displayHeight)

    // Store image data for color picking
    this.canvas = canvas
    this.ctx = ctx
    this.imageData = ctx.getImageData(0, 0, displayWidth, displayHeight)

    // Initialize zoom and interaction features
    this.zoomLevel = 1
    this.isEyedropperMode = false
    this.updateZoom()

    // Show canvas
    canvasContainer.classList.remove('hidden')
    track('image_ready', source)
    
    // Clear previous colors
    this.extractedColors = []
    this.updateColorGrid()
    
  }

  pickColorFromCanvas(event) {
    if (!this.imageData) return

    // The rect already includes the zoom transform, so do not divide by zoomLevel.
    const rect = this.canvas.getBoundingClientRect()
    const scaleX = this.canvas.width / rect.width
    const scaleY = this.canvas.height / rect.height
    const x = Math.floor((event.clientX - rect.left) * scaleX)
    const y = Math.floor((event.clientY - rect.top) * scaleY)

    if (x < 0 || x >= this.imageData.width || y < 0 || y >= this.imageData.height) {
      return
    }

    // Get pixel data
    const pixelIndex = (y * this.imageData.width + x) * 4
    const r = this.imageData.data[pixelIndex]
    const g = this.imageData.data[pixelIndex + 1]
    const b = this.imageData.data[pixelIndex + 2]

    // Convert to hex
    const hex = this.rgbToHex(r, g, b)

    // Add to extracted colors
    const colorData = {
      hex,
      r,
      g,
      b,
      rgb: { r, g, b },
      position: { x, y },
      timestamp: new Date().toISOString(),
      id: Date.now() + Math.random()
    }

    this.extractedColors.push(colorData)
    this.updateColorGrid()

    track('color_pick', 'pixel')
    // Show extracted colors section
    this.getElement('extracted-colors-section').classList.remove('hidden')
  }

  addExtractedColor(hex, r, g, b) {
    // Check if color already exists
    const existingColor = this.extractedColors.find(color => color.hex.toLowerCase() === hex.toLowerCase())
    if (existingColor) {
      return // Don't add duplicates
    }
    
    const colorData = {
      hex: hex,
      r: r,
      g: g,
      b: b,
      timestamp: new Date().toISOString(),
      id: Date.now() + Math.random() // Ensure uniqueness
    }
    
    this.extractedColors.push(colorData)
    this.updateColorGrid()
  }

  updateColorGrid() {
    const colorGrid = this.getElement('color-grid')
    const extractedSection = this.getElement('extracted-colors-section')
    
    if (this.extractedColors.length > 0) {
      extractedSection.classList.remove('hidden')
      
      const savedHexes = colorStore.savedHexes()
      colorGrid.innerHTML = this.extractedColors.map(color => `
        <div class="group relative">
          <button class="aspect-square w-full rounded border-2 border-gray-200 cursor-pointer hover:border-gray-400 transition-colors extracted-color-tile"
                  style="background-color: ${color.hex}"
                  title="Click to copy ${color.hex}"
                  data-hex="${color.hex}">
          </button>
          <div class="flex flex-wrap items-center justify-center gap-x-1.5 text-xs mt-1 font-mono">${color.hex}${renderSaveButton(color.hex, savedHexes)}</div>
          
          <!-- Remove button -->
          <button class="absolute -top-1 -right-1 w-5 h-5 bg-red-500 text-white rounded-full text-xs opacity-0 group-hover:opacity-100 transition-opacity remove-color-btn"
                  data-id="${color.id}" title="Remove">
            ×
          </button>
        </div>
      `).join('')
      
      // Wire up tile copy and remove buttons
      colorGrid.querySelectorAll('.extracted-color-tile').forEach(tile => {
        tile.addEventListener('click', () => {
          const hex = tile.dataset.hex
          copyText(hex, `Copied ${hex}`, 'hex')
        })
      })
      
      colorGrid.querySelectorAll('.remove-color-btn').forEach(btn => {
        btn.addEventListener('click', (e) => {
          e.stopPropagation()
          const id = btn.dataset.id
          this.removeExtractedColor(id)
        })
      })
    } else {
      extractedSection.classList.add('hidden')
    }
  }

  removeExtractedColor(colorId) {
    this.extractedColors = this.extractedColors.filter(color => color.id.toString() !== colorId)
    this.updateColorGrid()
  }

  clearImage() {
    this.getElement('canvas-container').classList.add('hidden')
    this.getElement('extracted-colors-section').classList.add('hidden')
    this.getElement('image-input').value = ''
    this.canvas = null
    this.ctx = null
    this.imageData = null
    this.extractedColors = []
  }

  clearExtractedColors() {
    this.extractedColors = []
    this.updateColorGrid()
    this.getElement('extracted-colors-section').classList.add('hidden')
  }

  savePalette() {
    if (this.extractedColors.length === 0) {
      alert('No colors to save!')
      return
    }

    savePalette(`Palette ${new Date().toLocaleDateString()}`, this.extractedColors.map((color) => color.hex))
  }

  async extractDominantColors() {
    if (!this.imageData) {
      alert('Please load an image first!')
      return
    }

    const extractButton = this.getElement('extract-dominant')
    const defaultLabel = extractButton?.querySelector('.font-medium')?.textContent || 'Extract Dominant Colors'

    if (extractButton) {
      extractButton.disabled = true
      const label = extractButton.querySelector('.font-medium')
      if (label) label.textContent = 'Extracting...'
    }

    try {
      let colors
      try {
        colors = await this.runWorkerTask('extractDominant', {
          pixels: new Uint8ClampedArray(this.imageData.data),
          width: this.imageData.width,
          height: this.imageData.height,
          limit: 8
        })
      } catch {
        colors = this.extractDominantColorsSync()
      }

      this.applyExtractedColors(colors)
      if (this.extractedColors.length) track('color_pick', 'dominant')
      this.showToast(`Found ${colors.length} dominant colors!`)
    } finally {
      if (extractButton) {
        extractButton.disabled = false
        const label = extractButton.querySelector('.font-medium')
        if (label) label.textContent = defaultLabel
      }
    }
  }

  async generatePalette() {
    if (!this.imageData) {
      alert('Please load an image first!')
      return
    }

    const paletteButton = this.getElement('extract-palette')
    const defaultLabel = paletteButton?.querySelector('.font-medium')?.textContent || 'Generate Palette'

    if (paletteButton) {
      paletteButton.disabled = true
      const label = paletteButton.querySelector('.font-medium')
      if (label) label.textContent = 'Generating...'
    }

    try {
      let colors
      try {
        colors = await this.runWorkerTask('generatePalette', {
          pixels: new Uint8ClampedArray(this.imageData.data),
          width: this.imageData.width,
          height: this.imageData.height,
          limit: 6
        })
      } catch {
        colors = this.generatePaletteSync()
      }

      this.applyExtractedColors(colors)
      if (this.extractedColors.length) track('color_pick', 'palette')
      this.showToast(`Generated palette with ${colors.length} harmonious colors!`)
    } finally {
      if (paletteButton) {
        paletteButton.disabled = false
        const label = paletteButton.querySelector('.font-medium')
        if (label) label.textContent = defaultLabel
      }
    }
  }

  applyExtractedColors(colors) {
    this.extractedColors = []
    colors.forEach((color) => {
      const hex = color.hex || this.rgbToHex(color.r, color.g, color.b)
      this.addExtractedColor(hex, color.r, color.g, color.b)
    })
  }

  extractDominantColorsSync() {
    const data = this.imageData.data
    const colorMap = new Map()
    const step = 4

    for (let i = 0; i < data.length; i += 4 * step) {
      const r = data[i]
      const g = data[i + 1]
      const b = data[i + 2]
      const a = data[i + 3]

      if (a < 128) continue

      const clusteredR = Math.round(r / 16) * 16
      const clusteredG = Math.round(g / 16) * 16
      const clusteredB = Math.round(b / 16) * 16
      const key = `${clusteredR},${clusteredG},${clusteredB}`

      if (colorMap.has(key)) {
        colorMap.set(key, {
          count: colorMap.get(key).count + 1,
          r: clusteredR,
          g: clusteredG,
          b: clusteredB
        })
      } else {
        colorMap.set(key, { count: 1, r: clusteredR, g: clusteredG, b: clusteredB })
      }
    }

    return Array.from(colorMap.values())
      .sort((a, b) => b.count - a.count)
      .slice(0, 8)
      .map((color) => ({
        ...color,
        hex: this.rgbToHex(color.r, color.g, color.b)
      }))
  }

  generatePaletteSync() {
    const data = this.imageData.data
    const colorMap = new Map()

    for (let i = 0; i < data.length; i += 16) {
      const r = data[i]
      const g = data[i + 1]
      const b = data[i + 2]
      const a = data[i + 3]

      if (a < 128) continue

      const hsl = this.rgbToHsl(r, g, b)
      const hueGroup = Math.floor(hsl.h / 30) * 30
      const key = `${hueGroup}-${Math.floor(hsl.s / 20)}-${Math.floor(hsl.l / 20)}`

      if (colorMap.has(key)) {
        const existing = colorMap.get(key)
        colorMap.set(key, {
          count: existing.count + 1,
          r: Math.round((existing.r * existing.count + r) / (existing.count + 1)),
          g: Math.round((existing.g * existing.count + g) / (existing.count + 1)),
          b: Math.round((existing.b * existing.count + b) / (existing.count + 1)),
          hue: hueGroup
        })
      } else {
        colorMap.set(key, { count: 1, r, g, b, hue: hueGroup })
      }
    }

    const hueGroups = new Map()
    Array.from(colorMap.values())
      .sort((a, b) => b.count - a.count)
      .forEach((color) => {
        if (!hueGroups.has(color.hue) && hueGroups.size < 6) {
          hueGroups.set(color.hue, color)
        }
      })

    const remainingColors = Array.from(colorMap.values())
      .sort((a, b) => b.count - a.count)
      .filter((color) => !Array.from(hueGroups.values()).includes(color))
      .slice(0, 6 - hueGroups.size)

    const finalColors = [...hueGroups.values(), ...remainingColors]
    return finalColors.map((color) => ({
      ...color,
      hex: this.rgbToHex(color.r, color.g, color.b)
    }))
  }

  analyzeColors() {
    if (this.extractedColors.length === 0) {
      alert('Please pick some colors first!')
      return
    }

    // Analyze the extracted colors
    const analysis = {
      totalColors: this.extractedColors.length,
      avgBrightness: 0,
      avgSaturation: 0,
      hueDistribution: new Map(),
      colorTemperature: 'neutral'
    }
    
    let totalBrightness = 0
    let totalSaturation = 0
    let warmColors = 0
    let coolColors = 0
    
    this.extractedColors.forEach(colorData => {
      const hsl = this.rgbToHsl(colorData.r, colorData.g, colorData.b)
      
      totalBrightness += hsl.l
      totalSaturation += hsl.s
      
      // Categorize hue
      const hue = hsl.h
      let hueCategory
      if (hue >= 0 && hue < 60) hueCategory = 'Red-Orange'
      else if (hue >= 60 && hue < 120) hueCategory = 'Yellow-Green'
      else if (hue >= 120 && hue < 180) hueCategory = 'Green-Cyan'
      else if (hue >= 180 && hue < 240) hueCategory = 'Cyan-Blue'
      else if (hue >= 240 && hue < 300) hueCategory = 'Blue-Purple'
      else hueCategory = 'Purple-Red'
      
      analysis.hueDistribution.set(hueCategory, 
        (analysis.hueDistribution.get(hueCategory) || 0) + 1)
      
      // Determine warm vs cool
      if ((hue >= 0 && hue <= 60) || (hue >= 300 && hue <= 360)) {
        warmColors++
      } else if (hue >= 120 && hue <= 300) {
        coolColors++
      }
    })
    
    analysis.avgBrightness = Math.round(totalBrightness / this.extractedColors.length)
    analysis.avgSaturation = Math.round(totalSaturation / this.extractedColors.length)
    
    if (warmColors > coolColors * 1.5) {
      analysis.colorTemperature = 'warm'
    } else if (coolColors > warmColors * 1.5) {
      analysis.colorTemperature = 'cool'
    }
    
    // Display analysis results
    this.showColorAnalysis(analysis)
  }

  showColorAnalysis(analysis) {
    const analysisHtml = `
      <div class="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50" id="analysis-modal" role="dialog" aria-modal="true" aria-label="Color analysis results">
        <div class="bg-white rounded-lg p-6 max-w-md w-full mx-4">
          <div class="flex justify-between items-center mb-4">
            <h3 class="text-lg font-semibold">Color Analysis Results</h3>
            <button class="text-gray-400 hover:text-gray-600" id="close-analysis-modal" aria-label="Close">✕</button>
          </div>
          
          <div class="space-y-3">
            <div class="flex justify-between">
              <span class="text-gray-600">Total Colors:</span>
              <span class="font-medium">${analysis.totalColors}</span>
            </div>
            
            <div class="flex justify-between">
              <span class="text-gray-600">Average Brightness:</span>
              <span class="font-medium">${analysis.avgBrightness}%</span>
            </div>
            
            <div class="flex justify-between">
              <span class="text-gray-600">Average Saturation:</span>
              <span class="font-medium">${analysis.avgSaturation}%</span>
            </div>
            
            <div class="flex justify-between">
              <span class="text-gray-600">Color Temperature:</span>
              <span class="font-medium capitalize">${analysis.colorTemperature}</span>
            </div>
            
            <div>
              <span class="text-gray-600 block mb-2">Hue Distribution:</span>
              <div class="space-y-1">
                ${Array.from(analysis.hueDistribution.entries()).map(([hue, count]) => 
    `<div class="flex justify-between text-sm">
                    <span>${hue}:</span>
                    <span>${count} color${count > 1 ? 's' : ''}</span>
                  </div>`
  ).join('')}
              </div>
            </div>
          </div>
          
          <button class="btn-primary w-full mt-4" id="close-analysis-modal-footer">
            Close
          </button>
        </div>
      </div>
    `
    
    document.body.insertAdjacentHTML('beforeend', analysisHtml)
    const modal = document.getElementById('analysis-modal')
    modal.querySelector('#close-analysis-modal')?.addEventListener('click', () => modal.remove())
    modal.querySelector('#close-analysis-modal-footer')?.addEventListener('click', () => modal.remove())
  }

  rgbToHsl(r, g, b) {
    r /= 255
    g /= 255
    b /= 255

    const max = Math.max(r, g, b)
    const min = Math.min(r, g, b)
    let h, s, l = (max + min) / 2

    if (max === min) {
      h = s = 0 // achromatic
    } else {
      const d = max - min
      s = l > 0.5 ? d / (2 - max - min) : d / (max + min)

      switch (max) {
        case r: h = (g - b) / d + (g < b ? 6 : 0); break
        case g: h = (b - r) / d + 2; break
        case b: h = (r - g) / d + 4; break
      }

      h /= 6
    }

    return { h: h * 360, s: s * 100, l: l * 100 }
  }

  // Utility function
  rgbToHex(r, g, b) {
    return '#' + [r, g, b].map(x => {
      const hex = x.toString(16)
      return hex.length === 1 ? '0' + hex : hex
    }).join('')
  }

  showToast(message) {
    showToast(message)
  }

  updateZoom() {
    const canvas = this.getElement('image-canvas')
    const zoomLevelSpan = this.getElement('zoom-level')
    
    if (canvas) {
      canvas.style.transform = `scale(${this.zoomLevel})`
    }
    
    if (zoomLevelSpan) {
      zoomLevelSpan.textContent = `${Math.round(this.zoomLevel * 100)}%`
    }
  }

  getPixelColor(x, y) {
    if (!this.imageData) return { r: 0, g: 0, b: 0, a: 0 }
    
    const canvas = this.getElement('image-canvas')
    const index = (y * canvas.width + x) * 4
    
    return {
      r: this.imageData.data[index],
      g: this.imageData.data[index + 1],
      b: this.imageData.data[index + 2],
      a: this.imageData.data[index + 3]
    }
  }
}
