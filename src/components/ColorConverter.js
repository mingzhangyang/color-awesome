import { AdComponent } from './AdComponent.js'

export class ColorConverter {
  constructor(options = {}) {
    this.currentColor = this.normalizeHex(options.initialHex) || '#3b82f6'
    this.contrastColor = this.normalizeHex(options.initialContrast) || '#ffffff'
    this.focusSection = options.focusSection || ''
    this.sharePath = options.sharePath || '/convert'
    this.onStateChange = typeof options.onStateChange === 'function' ? options.onStateChange : null
    this.container = null
  }

  // Helper method to get elements within this container
  getElement(id) {
    return this.container ? this.container.querySelector(`#${id}`) : null
  }

  parseStoredArray(key) {
    try {
      const value = localStorage.getItem(key)
      const parsed = value ? JSON.parse(value) : []
      return Array.isArray(parsed) ? parsed : []
    } catch {
      return []
    }
  }

  render(container) {
    this.container = container
    container.innerHTML = `
      <div class="color-converter space-y-8">
        <!-- Hero Section -->
        <div class="text-center">
          <h2 class="text-3xl font-bold text-gray-900 mb-4">Color Converter</h2>
          <p class="text-gray-600 max-w-2xl mx-auto">
            Convert colors between different formats including RGB, HEX, HSL, and more. 
            Real-time conversion with live preview.
          </p>
        </div>

        <!-- Color Preview -->
        <div class="card max-w-md mx-auto text-center">
          <div class="w-full h-32 rounded-lg mb-4 border-2 border-gray-200 color-preview" 
               style="background-color: ${this.currentColor}" 
               id="color-preview">
          </div>
          <p class="text-sm text-gray-600">Current Color Preview</p>
        </div>

        <!-- Conversion Grid -->
        <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
          <!-- HEX Input -->
          <div class="card tool-section">
            <label class="block text-sm font-medium text-gray-700 mb-2">HEX</label>
            <input 
              type="text" 
              id="hex-input" 
              class="input-field font-mono" 
              placeholder="#3b82f6"
              value="${this.currentColor}"
            >
            <button class="btn-secondary mt-2 w-full copy-color-btn" id="copy-hex">
              Copy HEX
            </button>
          </div>

          <!-- RGB Input -->
          <div class="card tool-section">
            <label class="block text-sm font-medium text-gray-700 mb-2">RGB</label>
            <div class="space-y-2">
              <input type="number" id="rgb-r" class="input-field" placeholder="R" min="0" max="255">
              <input type="number" id="rgb-g" class="input-field" placeholder="G" min="0" max="255">
              <input type="number" id="rgb-b" class="input-field" placeholder="B" min="0" max="255">
            </div>
            <button class="btn-secondary mt-2 w-full copy-color-btn" id="copy-rgb">
              Copy RGB
            </button>
          </div>

          <!-- HSL Input -->
          <div class="card">
            <label class="block text-sm font-medium text-gray-700 mb-2">HSL</label>
            <div class="space-y-2">
              <input type="number" id="hsl-h" class="input-field" placeholder="H" min="0" max="360">
              <input type="number" id="hsl-s" class="input-field" placeholder="S%" min="0" max="100">
              <input type="number" id="hsl-l" class="input-field" placeholder="L%" min="0" max="100">
            </div>
            <button class="btn-secondary mt-2 w-full copy-color-btn" id="copy-hsl">
              Copy HSL
            </button>
          </div>

          <!-- HSV Input -->
          <div class="card">
            <label class="block text-sm font-medium text-gray-700 mb-2">HSV</label>
            <div class="space-y-2">
              <input type="number" id="hsv-h" class="input-field" placeholder="H" min="0" max="360">
              <input type="number" id="hsv-s" class="input-field" placeholder="S%" min="0" max="100">
              <input type="number" id="hsv-v" class="input-field" placeholder="V%" min="0" max="100">
            </div>
            <button class="btn-secondary mt-2 w-full copy-color-btn" id="copy-hsv">
              Copy HSV
            </button>
          </div>

          <!-- CMYK Input -->
          <div class="card">
            <label class="block text-sm font-medium text-gray-700 mb-2">CMYK</label>
            <div class="space-y-2">
              <input type="number" id="cmyk-c" class="input-field" placeholder="C%" min="0" max="100">
              <input type="number" id="cmyk-m" class="input-field" placeholder="M%" min="0" max="100">
              <input type="number" id="cmyk-y" class="input-field" placeholder="Y%" min="0" max="100">
              <input type="number" id="cmyk-k" class="input-field" placeholder="K%" min="0" max="100">
            </div>
            <button class="btn-secondary mt-2 w-full copy-color-btn" id="copy-cmyk">
              Copy CMYK
            </button>
          </div>

          <!-- LAB Input -->
          <div class="card">
            <label class="block text-sm font-medium text-gray-700 mb-2">LAB</label>
            <div class="space-y-2">
              <input type="number" id="lab-l" class="input-field" placeholder="L" min="0" max="100">
              <input type="number" id="lab-a" class="input-field" placeholder="A" min="-128" max="127">
              <input type="number" id="lab-b" class="input-field" placeholder="B" min="-128" max="127">
            </div>
            <button class="btn-secondary mt-2 w-full copy-color-btn" id="copy-lab">
              Copy LAB
            </button>
          </div>

          <!-- Ad Block -->
          ${AdComponent.create('gridBlock').render()}
        </div>

        <!-- Actions -->
        <div class="flex flex-col sm:flex-row justify-center gap-3 sm:gap-4">
          <button class="btn-primary save-color-btn w-full sm:w-auto" id="save-color">
            Save Color
          </button>
          <button class="btn-secondary w-full sm:w-auto" id="random-color">
            Randomize
          </button>
          <button class="btn-secondary w-full sm:w-auto" id="copy-share-link">
            Copy Share Link
          </button>
        </div>

        <!-- Accessibility & Validation -->
        <div class="grid grid-cols-1 md:grid-cols-2 gap-6">
          <!-- Color Validation -->
          <div class="card">
            <h3 class="text-lg font-semibold mb-4">Color Validation</h3>
            <div class="space-y-3">
              <div class="flex justify-between items-center">
                <span class="text-sm">Valid HEX format:</span>
                <span id="hex-valid" class="text-sm font-medium">Valid</span>
              </div>
              <div class="flex justify-between items-center">
                <span class="text-sm">Web safe color:</span>
                <span id="web-safe" class="text-sm font-medium">Yes</span>
              </div>
              <div class="flex justify-between items-center">
                <span class="text-sm">CSS named color:</span>
                <span id="css-named" class="text-sm font-medium">No</span>
              </div>
            </div>
          </div>

          <!-- Accessibility Contrast -->
          <div class="card" id="contrast-checker-section">
            <h3 class="text-lg font-semibold mb-4">Accessibility Contrast</h3>
            <div class="space-y-3">
              <div>
                <label class="block text-sm font-medium text-gray-700 mb-1">Compare with:</label>
                <div class="flex space-x-2">
                  <input type="text" id="contrast-color" class="input-field flex-1 font-mono" placeholder="#ffffff" value="${this.contrastColor}">
                  <div class="w-10 h-10 border-2 border-gray-200 rounded" id="contrast-preview" style="background-color: ${this.contrastColor}"></div>
                </div>
              </div>
              <div class="space-y-2">
                <div class="flex justify-between items-center">
                  <span class="text-sm">Contrast ratio:</span>
                  <span id="contrast-ratio" class="text-sm font-medium">4.5:1</span>
                </div>
                <div class="flex justify-between items-center">
                  <span class="text-sm">WCAG AA (normal):</span>
                  <span id="wcag-aa-normal" class="text-sm font-medium">Pass</span>
                </div>
                <div class="flex justify-between items-center">
                  <span class="text-sm">WCAG AA (large):</span>
                  <span id="wcag-aa-large" class="text-sm font-medium">Pass</span>
                </div>
                <div class="flex justify-between items-center">
                  <span class="text-sm">WCAG AAA:</span>
                  <span id="wcag-aaa" class="text-sm font-medium">Fail</span>
                </div>
              </div>
            </div>
          </div>
        </div>
        <div class="card tool-section">
          <div class="flex justify-between items-center mb-4">
            <h3 class="text-lg font-semibold">Color Harmony</h3>
            <select id="harmony-type" class="input-field w-auto">
              <option value="complementary">Complementary</option>
              <option value="triadic">Triadic</option>
              <option value="analogous">Analogous</option>
              <option value="tetradic">Tetradic</option>
              <option value="monochromatic">Monochromatic</option>
            </select>
          </div>
          <div id="harmony-colors" class="grid grid-cols-5 gap-2 mb-4">
            <!-- Harmony colors will be inserted here -->
          </div>
          <button class="btn-secondary w-full" id="save-harmony">
            Save Harmony Palette
          </button>
        </div>
      </div>
    `

    this.setupEventListeners()
    
    // Use multiple strategies to ensure DOM is ready and values are initialized
    this.initializeColorValues()
  }

  setupEventListeners() {
    // Helper method to get elements within this container
    const getElement = (id) => this.container.querySelector(`#${id}`)
    
    // HEX input
    const hexInput = getElement('hex-input')
    if (hexInput) {
      hexInput.addEventListener('input', (e) => {
        this.currentColor = e.target.value
        
        // Add visual feedback for invalid hex
        if (this.isValidHex(this.currentColor)) {
          hexInput.classList.remove('border-red-500')
          hexInput.classList.add('border-green-500')
        } else {
          hexInput.classList.remove('border-green-500')
          hexInput.classList.add('border-red-500')
        }
        
        this.updateColorValues()
      })
    }

    // RGB inputs
    const rgbR = getElement('rgb-r')
    const rgbG = getElement('rgb-g')
    const rgbB = getElement('rgb-b')

    if (rgbR && rgbG && rgbB) {
      [rgbR, rgbG, rgbB].forEach(input => {
        input.addEventListener('input', () => {
          this.updateFromRGB()
        })
      })
    }

    // HSL inputs
    const hslH = getElement('hsl-h')
    const hslS = getElement('hsl-s')
    const hslL = getElement('hsl-l')

    if (hslH && hslS && hslL) {
      [hslH, hslS, hslL].forEach(input => {
        input.addEventListener('input', () => {
          this.updateFromHSL()
        })
      })
    }

    // HSV inputs
    const hsvH = getElement('hsv-h')
    const hsvS = getElement('hsv-s')
    const hsvV = getElement('hsv-v')

    if (hsvH && hsvS && hsvV) {
      [hsvH, hsvS, hsvV].forEach(input => {
        input.addEventListener('input', () => {
          this.updateFromHSV()
        })
      })
    }

    // CMYK inputs
    const cmykC = getElement('cmyk-c')
    const cmykM = getElement('cmyk-m')
    const cmykY = getElement('cmyk-y')
    const cmykK = getElement('cmyk-k')

    if (cmykC && cmykM && cmykY && cmykK) {
      [cmykC, cmykM, cmykY, cmykK].forEach(input => {
        input.addEventListener('input', () => {
          this.updateFromCMYK()
        })
      })
    }

    // LAB inputs
    const labL = getElement('lab-l')
    const labA = getElement('lab-a')
    const labB = getElement('lab-b')

    if (labL && labA && labB) {
      [labL, labA, labB].forEach(input => {
        input.addEventListener('input', () => {
          this.updateFromLAB()
        })
      })
    }

    // Copy buttons
    const copyHex = getElement('copy-hex')
    if (copyHex) {
      copyHex.addEventListener('click', () => {
        const hex = getElement('hex-input').value
        navigator.clipboard.writeText(hex)
        this.showToast('HEX copied!')
      })
    }

    const copyRgb = getElement('copy-rgb')
    if (copyRgb) {
      copyRgb.addEventListener('click', () => {
        const r = getElement('rgb-r').value
        const g = getElement('rgb-g').value
        const b = getElement('rgb-b').value
        navigator.clipboard.writeText(`rgb(${r}, ${g}, ${b})`)
        this.showToast('RGB copied!')
      })
    }

    const copyHsl = getElement('copy-hsl')
    if (copyHsl) {
      copyHsl.addEventListener('click', () => {
        const h = getElement('hsl-h').value
        const s = getElement('hsl-s').value
        const l = getElement('hsl-l').value
        navigator.clipboard.writeText(`hsl(${h}, ${s}%, ${l}%)`)
        this.showToast('HSL copied!')
      })
    }

    const copyHsv = getElement('copy-hsv')
    if (copyHsv) {
      copyHsv.addEventListener('click', () => {
        const h = getElement('hsv-h').value
        const s = getElement('hsv-s').value
        const v = getElement('hsv-v').value
        navigator.clipboard.writeText(`hsv(${h}, ${s}%, ${v}%)`)
        this.showToast('HSV copied!')
      })
    }

    const copyCmyk = getElement('copy-cmyk')
    if (copyCmyk) {
      copyCmyk.addEventListener('click', () => {
        const c = getElement('cmyk-c').value
        const m = getElement('cmyk-m').value
        const y = getElement('cmyk-y').value
        const k = getElement('cmyk-k').value
        navigator.clipboard.writeText(`cmyk(${c}%, ${m}%, ${y}%, ${k}%)`)
        this.showToast('CMYK copied!')
      })
    }

    const copyLab = getElement('copy-lab')
    if (copyLab) {
      copyLab.addEventListener('click', () => {
        const l = getElement('lab-l').value
        const a = getElement('lab-a').value
        const b = getElement('lab-b').value
        navigator.clipboard.writeText(`lab(${l}, ${a}, ${b})`)
        this.showToast('LAB copied!')
      })
    }

    // Action buttons
    const saveColorBtn = getElement('save-color')
    if (saveColorBtn) {
      saveColorBtn.addEventListener('click', () => {
        this.saveColor()
      })
    }

    const randomColorBtn = getElement('random-color')
    if (randomColorBtn) {
      randomColorBtn.addEventListener('click', () => {
        this.generateRandomColor()
      })
    }

    const copyShareLinkBtn = getElement('copy-share-link')
    if (copyShareLinkBtn) {
      copyShareLinkBtn.addEventListener('click', () => {
        this.copyShareLink()
      })
    }

    // Harmony controls
    const harmonyType = getElement('harmony-type')
    if (harmonyType) {
      harmonyType.addEventListener('change', () => {
        this.updateHarmonyColors()
      })
    }

    const saveHarmony = getElement('save-harmony')
    if (saveHarmony) {
      saveHarmony.addEventListener('click', () => {
        this.saveHarmonyPalette()
      })
    }

    // Delegate clicks for harmony color tiles to copy hex and toast
    const harmonyContainer = getElement('harmony-colors')
    if (harmonyContainer) {
      harmonyContainer.addEventListener('click', (e) => {
        const tile = e.target.closest('.harmony-color-tile')
        if (tile && tile.dataset.hex) {
          navigator.clipboard.writeText(tile.dataset.hex)
          this.showToast(`Copied ${tile.dataset.hex}`)
        }
      })
    }

    // Contrast checking
    const contrastColor = getElement('contrast-color')
    if (contrastColor) {
      contrastColor.addEventListener('input', () => {
        contrastColor.classList.toggle('border-red-500', !this.normalizeHex(contrastColor.value))
        this.updateAccessibilityInfo()
        this.emitShareState()
      })

      // Once editing is finished, show the color that is actually being compared.
      contrastColor.addEventListener('change', () => {
        contrastColor.value = this.contrastColor
        contrastColor.classList.remove('border-red-500')
      })
    }
  }

  updateColorPreview() {
    const preview = this.getElement('color-preview')
    if (preview) {
      preview.style.backgroundColor = this.currentColor
    }
  }

  updateColorValues() {
    if (!this.isCompleteHex(this.currentColor)) {
      // Still update accessibility info for validation display
      this.updateAccessibilityInfo()
      return
    }

    // Convert HEX to RGB and other formats
    const rgb = this.hexToRgb(this.currentColor)
    const hsl = this.rgbToHsl(rgb.r, rgb.g, rgb.b)
    const hsv = this.rgbToHsv(rgb.r, rgb.g, rgb.b)
    const cmyk = this.rgbToCmyk(rgb.r, rgb.g, rgb.b)
    const lab = this.rgbToLab(rgb.r, rgb.g, rgb.b)

    // Update RGB inputs
    const rgbR = this.getElement('rgb-r')
    const rgbG = this.getElement('rgb-g')
    const rgbB = this.getElement('rgb-b')
    
    if (rgbR) rgbR.value = rgb.r
    if (rgbG) rgbG.value = rgb.g
    if (rgbB) rgbB.value = rgb.b

    // Update HSL inputs
    const hslH = this.getElement('hsl-h')
    const hslS = this.getElement('hsl-s')
    const hslL = this.getElement('hsl-l')
    
    if (hslH) hslH.value = Math.round(hsl.h)
    if (hslS) hslS.value = Math.round(hsl.s)
    if (hslL) hslL.value = Math.round(hsl.l)

    // Update HSV inputs
    const hsvH = this.getElement('hsv-h')
    const hsvS = this.getElement('hsv-s')
    const hsvV = this.getElement('hsv-v')
    
    if (hsvH) hsvH.value = Math.round(hsv.h)
    if (hsvS) hsvS.value = Math.round(hsv.s)
    if (hsvV) hsvV.value = Math.round(hsv.v)

    // Update CMYK inputs
    const cmykC = this.getElement('cmyk-c')
    const cmykM = this.getElement('cmyk-m')
    const cmykY = this.getElement('cmyk-y')
    const cmykK = this.getElement('cmyk-k')
    
    if (cmykC) cmykC.value = Math.round(cmyk.c)
    if (cmykM) cmykM.value = Math.round(cmyk.m)
    if (cmykY) cmykY.value = Math.round(cmyk.y)
    if (cmykK) cmykK.value = Math.round(cmyk.k)

    // Update LAB inputs
    const labL = this.getElement('lab-l')
    const labA = this.getElement('lab-a')
    const labB = this.getElement('lab-b')
    
    if (labL) labL.value = Math.round(lab.l)
    if (labA) labA.value = Math.round(lab.a)
    if (labB) labB.value = Math.round(lab.b)

    this.updateColorPreview()
    this.updateHarmonyColors()
    this.updateAccessibilityInfo()
    this.emitShareState()
  }

  updateFromRGB() {
    const r = parseInt(this.getElement('rgb-r').value) || 0
    const g = parseInt(this.getElement('rgb-g').value) || 0
    const b = parseInt(this.getElement('rgb-b').value) || 0
    this.updateAllFromRgb(r, g, b)
  }

  updateFromHSL() {
    const h = parseInt(this.getElement('hsl-h').value) || 0
    const s = parseInt(this.getElement('hsl-s').value) || 0
    const l = parseInt(this.getElement('hsl-l').value) || 0

    const rgb = this.hslToRgb(h / 360, s / 100, l / 100)
    this.updateAllFromRgb(rgb.r, rgb.g, rgb.b)
  }

  updateFromHSV() {
    const h = parseInt(this.getElement('hsv-h').value) || 0
    const s = parseInt(this.getElement('hsv-s').value) || 0
    const v = parseInt(this.getElement('hsv-v').value) || 0

    const rgb = this.hsvToRgb(h / 360, s / 100, v / 100)
    this.updateAllFromRgb(rgb.r, rgb.g, rgb.b)
  }

  updateFromCMYK() {
    const c = parseInt(this.getElement('cmyk-c').value) || 0
    const m = parseInt(this.getElement('cmyk-m').value) || 0
    const y = parseInt(this.getElement('cmyk-y').value) || 0
    const k = parseInt(this.getElement('cmyk-k').value) || 0

    const rgb = this.cmykToRgb(c / 100, m / 100, y / 100, k / 100)
    this.updateAllFromRgb(rgb.r, rgb.g, rgb.b)
  }

  updateFromLAB() {
    const l = parseInt(this.getElement('lab-l').value) || 0
    const a = parseInt(this.getElement('lab-a').value) || 0
    const b = parseInt(this.getElement('lab-b').value) || 0

    const rgb = this.labToRgb(l, a, b)
    this.updateAllFromRgb(rgb.r, rgb.g, rgb.b)
  }

  updateAllFromRgb(r, g, b) {
    // Update RGB inputs
    this.getElement('rgb-r').value = r
    this.getElement('rgb-g').value = g
    this.getElement('rgb-b').value = b

    // Update HEX
    this.currentColor = this.rgbToHex(r, g, b)
    this.getElement('hex-input').value = this.currentColor

    // Update other formats
    const hsl = this.rgbToHsl(r, g, b)
    const hsv = this.rgbToHsv(r, g, b)
    const cmyk = this.rgbToCmyk(r, g, b)
    const lab = this.rgbToLab(r, g, b)

    // Only update if not the source of change
    if (document.activeElement.id.indexOf('hsl') !== 0) {
      this.getElement('hsl-h').value = Math.round(hsl.h)
      this.getElement('hsl-s').value = Math.round(hsl.s)
      this.getElement('hsl-l').value = Math.round(hsl.l)
    }

    if (document.activeElement.id.indexOf('hsv') !== 0) {
      this.getElement('hsv-h').value = Math.round(hsv.h)
      this.getElement('hsv-s').value = Math.round(hsv.s)
      this.getElement('hsv-v').value = Math.round(hsv.v)
    }

    if (document.activeElement.id.indexOf('cmyk') !== 0) {
      this.getElement('cmyk-c').value = Math.round(cmyk.c)
      this.getElement('cmyk-m').value = Math.round(cmyk.m)
      this.getElement('cmyk-y').value = Math.round(cmyk.y)
      this.getElement('cmyk-k').value = Math.round(cmyk.k)
    }

    if (document.activeElement.id.indexOf('lab') !== 0) {
      this.getElement('lab-l').value = Math.round(lab.l)
      this.getElement('lab-a').value = Math.round(lab.a)
      this.getElement('lab-b').value = Math.round(lab.b)
    }

    this.updateColorPreview()
    this.updateHarmonyColors()
    this.updateAccessibilityInfo()
    this.emitShareState()
  }

  generateRandomColor() {
    const randomHex = '#' + Math.floor(Math.random()*16777215).toString(16).padStart(6, '0')
    this.currentColor = randomHex
    this.getElement('hex-input').value = randomHex
    this.updateColorValues()
  }

  saveColor() {
    if (!this.isCompleteHex(this.currentColor)) {
      this.showToast('Enter a valid HEX color first', 'error')
      return
    }

    const colors = this.parseStoredArray('savedColors')
    const hex = this.normalizeHex(this.currentColor)
    const rgb = this.hexToRgb(hex)
    
    // Check if color already exists
    const existingColor = colors.find(c => this.normalizeHex(c.hex) === hex)
    if (existingColor) {
      existingColor.lastUsed = new Date().toISOString()
      existingColor.usageCount = (existingColor.usageCount || 0) + 1
      localStorage.setItem('savedColors', JSON.stringify(colors))
      this.showToast('Color usage updated!')
      return
    }
    
    const colorData = {
      hex,
      r: rgb.r,
      g: rgb.g,
      b: rgb.b,
      timestamp: new Date().toISOString(),
      createdAt: new Date().toISOString(),
      lastUsed: new Date().toISOString(),
      id: Date.now(),
      tags: [],
      isFavorite: false,
      usageCount: 1
    }
    
    colors.push(colorData)
    localStorage.setItem('savedColors', JSON.stringify(colors))
    
    this.showToast('Color saved successfully!')
  }

  updateAccessibilityInfo() {
    // Update validation info
    this.updateColorValidation()
    
    // Update contrast info. This runs on every keystroke, so keep the last valid
    // color while the field is incomplete and never write back to the field here.
    const contrastColorInput = this.getElement('contrast-color')
    const contrastColor = this.normalizeHex(contrastColorInput?.value) || this.contrastColor
    this.contrastColor = contrastColor
    const contrastPreview = this.getElement('contrast-preview')
    contrastPreview.style.backgroundColor = contrastColor
    
    const ratio = this.calculateContrastRatio(this.currentColor, contrastColor)
    
    this.getElement('contrast-ratio').textContent = `${ratio.toFixed(2)}:1`
    
    // WCAG compliance
    const wcagAANormal = ratio >= 4.5
    const wcagAALarge = ratio >= 3.0
    const wcagAAA = ratio >= 7.0
    
    const aaNormalEl = this.getElement('wcag-aa-normal')
    const aaLargeEl = this.getElement('wcag-aa-large')
    const aaaEl = this.getElement('wcag-aaa')

    aaNormalEl.textContent = wcagAANormal ? 'Pass' : 'Fail'
    aaLargeEl.textContent = wcagAALarge ? 'Pass' : 'Fail'
    aaaEl.textContent = wcagAAA ? 'Pass' : 'Fail'

    this.setStatusTone(aaNormalEl, wcagAANormal)
    this.setStatusTone(aaLargeEl, wcagAALarge)
    this.setStatusTone(aaaEl, wcagAAA)
  }

  updateColorValidation() {
    const hexValid = this.isValidHex(this.currentColor)
    const webSafe = this.isWebSafeColor(this.currentColor)
    const cssNamed = this.getCSSColorName(this.currentColor)
    
    const hexValidEl = this.getElement('hex-valid')
    const webSafeEl = this.getElement('web-safe')
    const cssNamedEl = this.getElement('css-named')

    hexValidEl.textContent = hexValid ? 'Valid' : 'Invalid'
    webSafeEl.textContent = webSafe ? 'Yes' : 'No'
    cssNamedEl.textContent = cssNamed || 'No'

    this.setStatusTone(hexValidEl, hexValid)
    this.setStatusTone(webSafeEl, webSafe)
    this.setStatusTone(cssNamedEl, Boolean(cssNamed))
  }

  setStatusTone(element, isPositive) {
    if (!element) return
    element.classList.toggle('text-emerald-600', isPositive)
    element.classList.toggle('text-rose-600', !isPositive)
  }

  isCompleteHex(hex) {
    return /^#([A-Fa-f0-9]{6}|[A-Fa-f0-9]{3})$/.test(hex)
  }

  isValidHex(hex) {
    // Allow partial hex inputs while typing (at least 3 characters after #)
    return /^#([A-Fa-f0-9]{6}|[A-Fa-f0-9]{3})$/.test(hex) || 
           (hex.length >= 4 && /^#[A-Fa-f0-9]+$/.test(hex))
  }

  isWebSafeColor(hex) {
    const rgb = this.hexToRgb(hex)
    const webSafeValues = [0, 51, 102, 153, 204, 255]
    return webSafeValues.includes(rgb.r) && webSafeValues.includes(rgb.g) && webSafeValues.includes(rgb.b)
  }

  getCSSColorName(hex) {
    const cssColors = {
      '#000000': 'black',
      '#ffffff': 'white',
      '#ff0000': 'red',
      '#00ff00': 'lime',
      '#0000ff': 'blue',
      '#ffff00': 'yellow',
      '#ff00ff': 'magenta',
      '#00ffff': 'cyan',
      '#800000': 'maroon',
      '#008000': 'green',
      '#000080': 'navy',
      '#808000': 'olive',
      '#800080': 'purple',
      '#008080': 'teal',
      '#c0c0c0': 'silver',
      '#808080': 'gray',
      '#ffa500': 'orange',
      '#ffc0cb': 'pink',
      '#a52a2a': 'brown',
      '#dda0dd': 'plum'
    }
    return cssColors[hex.toLowerCase()] || null
  }

  calculateContrastRatio(color1, color2) {
    const rgb1 = this.hexToRgb(color1)
    const rgb2 = this.hexToRgb(color2)
    
    const l1 = this.getRelativeLuminance(rgb1.r, rgb1.g, rgb1.b)
    const l2 = this.getRelativeLuminance(rgb2.r, rgb2.g, rgb2.b)
    
    const lighter = Math.max(l1, l2)
    const darker = Math.min(l1, l2)
    
    return (lighter + 0.05) / (darker + 0.05)
  }

  getRelativeLuminance(r, g, b) {
    // Convert to 0-1 range
    r /= 255
    g /= 255
    b /= 255
    
    // Apply gamma correction
    r = r <= 0.03928 ? r / 12.92 : Math.pow((r + 0.055) / 1.055, 2.4)
    g = g <= 0.03928 ? g / 12.92 : Math.pow((g + 0.055) / 1.055, 2.4)
    b = b <= 0.03928 ? b / 12.92 : Math.pow((b + 0.055) / 1.055, 2.4)
    
    // Calculate relative luminance
    return 0.2126 * r + 0.7152 * g + 0.0722 * b
  }

  updateHarmonyColors() {
    if (!this.isCompleteHex(this.currentColor)) return

    const harmonyType = this.getElement('harmony-type').value
    const rgb = this.hexToRgb(this.currentColor)
    const hsl = this.rgbToHsl(rgb.r, rgb.g, rgb.b)
    
    let harmonyColors = []
    
    switch (harmonyType) {
      case 'complementary':
        harmonyColors = this.generateComplementary(hsl)
        break
      case 'triadic':
        harmonyColors = this.generateTriadic(hsl)
        break
      case 'analogous':
        harmonyColors = this.generateAnalogous(hsl)
        break
      case 'tetradic':
        harmonyColors = this.generateTetradic(hsl)
        break
      case 'monochromatic':
        harmonyColors = this.generateMonochromatic(hsl)
        break
    }
    
    this.renderHarmonyColors(harmonyColors)
  }

  generateComplementary(hsl) {
    const complementaryHue = (hsl.h + 180) % 360
    return [
      this.currentColor,
      this.hslToHex(complementaryHue, hsl.s, hsl.l)
    ]
  }

  generateTriadic(hsl) {
    return [
      this.currentColor,
      this.hslToHex((hsl.h + 120) % 360, hsl.s, hsl.l),
      this.hslToHex((hsl.h + 240) % 360, hsl.s, hsl.l)
    ]
  }

  generateAnalogous(hsl) {
    return [
      this.hslToHex((hsl.h - 30) % 360, hsl.s, hsl.l),
      this.hslToHex((hsl.h - 15) % 360, hsl.s, hsl.l),
      this.currentColor,
      this.hslToHex((hsl.h + 15) % 360, hsl.s, hsl.l),
      this.hslToHex((hsl.h + 30) % 360, hsl.s, hsl.l)
    ]
  }

  generateTetradic(hsl) {
    return [
      this.currentColor,
      this.hslToHex((hsl.h + 90) % 360, hsl.s, hsl.l),
      this.hslToHex((hsl.h + 180) % 360, hsl.s, hsl.l),
      this.hslToHex((hsl.h + 270) % 360, hsl.s, hsl.l)
    ]
  }

  generateMonochromatic(hsl) {
    return [
      this.hslToHex(hsl.h, hsl.s, Math.max(10, hsl.l - 40)),
      this.hslToHex(hsl.h, hsl.s, Math.max(10, hsl.l - 20)),
      this.currentColor,
      this.hslToHex(hsl.h, hsl.s, Math.min(90, hsl.l + 20)),
      this.hslToHex(hsl.h, hsl.s, Math.min(90, hsl.l + 40))
    ]
  }

  hslToHex(h, s, l) {
    const rgb = this.hslToRgb(h / 360, s / 100, l / 100)
    return this.rgbToHex(rgb.r, rgb.g, rgb.b)
  }

  renderHarmonyColors(colors) {
    const harmonyContainer = this.getElement('harmony-colors')
    harmonyContainer.innerHTML = colors.map(color => `
      <div class="group relative">
        <button class="h-16 w-full rounded border-2 border-gray-200 cursor-pointer hover:border-gray-400 transition-colors harmony-color-tile"
                style="background-color: ${color}"
                title="Click to copy ${color}"
                data-hex="${color}">
        </button>
        <div class="text-xs text-center mt-1 font-mono">${color}</div>
      </div>
    `).join('')
  }

  saveHarmonyPalette() {
    if (!this.isCompleteHex(this.currentColor)) {
      this.showToast('Enter a valid HEX color first', 'error')
      return
    }

    const harmonyType = this.getElement('harmony-type').value
    const rgb = this.hexToRgb(this.currentColor)
    const hsl = this.rgbToHsl(rgb.r, rgb.g, rgb.b)
    
    let harmonyColors = []
    
    switch (harmonyType) {
      case 'complementary':
        harmonyColors = this.generateComplementary(hsl)
        break
      case 'triadic':
        harmonyColors = this.generateTriadic(hsl)
        break
      case 'analogous':
        harmonyColors = this.generateAnalogous(hsl)
        break
      case 'tetradic':
        harmonyColors = this.generateTetradic(hsl)
        break
      case 'monochromatic':
        harmonyColors = this.generateMonochromatic(hsl)
        break
    }

    const palettes = this.parseStoredArray('savedPalettes')
    const paletteData = {
      name: `${harmonyType.charAt(0).toUpperCase() + harmonyType.slice(1)} Harmony`,
      colors: harmonyColors.map(hex => ({
        hex,
        rgb: this.hexToRgb(hex),
        timestamp: new Date().toISOString(),
        id: Date.now() + Math.random()
      })),
      timestamp: new Date().toISOString(),
      id: Date.now()
    }
    
    palettes.push(paletteData)
    localStorage.setItem('savedPalettes', JSON.stringify(palettes))
    
    this.showToast('Harmony palette saved!')
  }

  normalizeHex(value) {
    if (!value || typeof value !== 'string') return null

    let hex = value.trim().toLowerCase()
    if (!hex.startsWith('#')) {
      hex = `#${hex}`
    }

    if (/^#[0-9a-f]{3}$/.test(hex)) {
      hex = `#${hex[1]}${hex[1]}${hex[2]}${hex[2]}${hex[3]}${hex[3]}`
    }

    return /^#[0-9a-f]{6}$/.test(hex) ? hex : null
  }

  buildShareUrl() {
    const normalizedCurrent = this.normalizeHex(this.currentColor) || '#3b82f6'
    const normalizedContrast = this.contrastColor
    const params = new URLSearchParams()

    if (normalizedCurrent !== '#3b82f6') {
      params.set('hex', normalizedCurrent)
    }

    if (normalizedContrast !== '#ffffff') {
      params.set('compare', normalizedContrast)
    }

    const query = params.toString()
    const path = this.sharePath || '/convert'
    return `${window.location.origin}${path}${query ? `?${query}` : ''}`
  }

  copyShareLink() {
    const shareUrl = this.buildShareUrl()
    navigator.clipboard.writeText(shareUrl)
    this.showToast('Share link copied!')
  }

  emitShareState() {
    if (!this.onStateChange) return

    const hex = this.normalizeHex(this.currentColor)
    const contrast = this.contrastColor
    if (!hex) return

    this.onStateChange({
      hex,
      contrast,
      sharePath: this.sharePath
    })
  }

  scrollToFocusSection() {
    if (this.focusSection !== 'contrast') return

    const contrastSection = this.getElement('contrast-checker-section')
    if (!contrastSection) return

    contrastSection.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  // Color conversion utilities
  hexToRgb(hex) {
    const normalized = this.normalizeHex(hex || '')
    if (!normalized) {
      return { r: 0, g: 0, b: 0 }
    }

    const result = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(normalized)
    return result ? {
      r: parseInt(result[1], 16),
      g: parseInt(result[2], 16),
      b: parseInt(result[3], 16)
    } : { r: 0, g: 0, b: 0 }
  }

  rgbToHex(r, g, b) {
    return '#' + [r, g, b].map(value => {
      const x = Math.max(0, Math.min(255, Math.round(value)))
      const hex = x.toString(16)
      return hex.length === 1 ? '0' + hex : hex
    }).join('')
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

  hslToRgb(h, s, l) {
    let r, g, b

    if (s === 0) {
      r = g = b = l // achromatic
    } else {
      const hue2rgb = (p, q, t) => {
        if (t < 0) t += 1
        if (t > 1) t -= 1
        if (t < 1/6) return p + (q - p) * 6 * t
        if (t < 1/2) return q
        if (t < 2/3) return p + (q - p) * (2/3 - t) * 6
        return p
      }

      const q = l < 0.5 ? l * (1 + s) : l + s - l * s
      const p = 2 * l - q

      r = hue2rgb(p, q, h + 1/3)
      g = hue2rgb(p, q, h)
      b = hue2rgb(p, q, h - 1/3)
    }

    return {
      r: Math.round(r * 255),
      g: Math.round(g * 255),
      b: Math.round(b * 255)
    }
  }

  rgbToHsv(r, g, b) {
    r /= 255
    g /= 255
    b /= 255

    const max = Math.max(r, g, b)
    const min = Math.min(r, g, b)
    const diff = max - min

    let h = 0
    const s = max === 0 ? 0 : diff / max
    const v = max

    if (diff !== 0) {
      switch (max) {
        case r: h = (g - b) / diff + (g < b ? 6 : 0); break
        case g: h = (b - r) / diff + 2; break
        case b: h = (r - g) / diff + 4; break
      }
      h /= 6
    }

    return { h: h * 360, s: s * 100, v: v * 100 }
  }

  hsvToRgb(h, s, v) {
    const c = v * s
    const x = c * (1 - Math.abs((h * 6) % 2 - 1))
    const m = v - c

    let r = 0, g = 0, b = 0

    if (h >= 0 && h < 1/6) {
      r = c; g = x; b = 0
    } else if (h >= 1/6 && h < 2/6) {
      r = x; g = c; b = 0
    } else if (h >= 2/6 && h < 3/6) {
      r = 0; g = c; b = x
    } else if (h >= 3/6 && h < 4/6) {
      r = 0; g = x; b = c
    } else if (h >= 4/6 && h < 5/6) {
      r = x; g = 0; b = c
    } else if (h >= 5/6 && h < 1) {
      r = c; g = 0; b = x
    }

    return {
      r: Math.round((r + m) * 255),
      g: Math.round((g + m) * 255),
      b: Math.round((b + m) * 255)
    }
  }

  rgbToCmyk(r, g, b) {
    r /= 255
    g /= 255
    b /= 255

    const k = 1 - Math.max(r, g, b)
    const c = k === 1 ? 0 : (1 - r - k) / (1 - k)
    const m = k === 1 ? 0 : (1 - g - k) / (1 - k)
    const y = k === 1 ? 0 : (1 - b - k) / (1 - k)

    return {
      c: c * 100,
      m: m * 100,
      y: y * 100,
      k: k * 100
    }
  }

  cmykToRgb(c, m, y, k) {
    const r = 255 * (1 - c) * (1 - k)
    const g = 255 * (1 - m) * (1 - k)
    const b = 255 * (1 - y) * (1 - k)

    return {
      r: Math.round(r),
      g: Math.round(g),
      b: Math.round(b)
    }
  }

  rgbToLab(r, g, b) {
    // Convert RGB to XYZ
    r /= 255
    g /= 255
    b /= 255

    // Apply gamma correction
    r = r > 0.04045 ? Math.pow((r + 0.055) / 1.055, 2.4) : r / 12.92
    g = g > 0.04045 ? Math.pow((g + 0.055) / 1.055, 2.4) : g / 12.92
    b = b > 0.04045 ? Math.pow((b + 0.055) / 1.055, 2.4) : b / 12.92

    // Observer. = 2°, Illuminant = D65
    let x = (r * 0.4124 + g * 0.3576 + b * 0.1805) / 0.95047
    let y = (r * 0.2126 + g * 0.7152 + b * 0.0722) / 1.00000
    let z = (r * 0.0193 + g * 0.1192 + b * 0.9505) / 1.08883

    // Apply Lab transformation
    x = x > 0.008856 ? Math.pow(x, 1/3) : (7.787 * x + 16/116)
    y = y > 0.008856 ? Math.pow(y, 1/3) : (7.787 * y + 16/116)
    z = z > 0.008856 ? Math.pow(z, 1/3) : (7.787 * z + 16/116)

    const l = (116 * y) - 16
    const a = 500 * (x - y)
    const b_lab = 200 * (y - z)

    return { l, a, b: b_lab }
  }

  labToRgb(l, a, b) {
    let y = (l + 16) / 116
    let x = a / 500 + y
    let z = y - b / 200

    const y3 = Math.pow(y, 3)
    const x3 = Math.pow(x, 3)
    const z3 = Math.pow(z, 3)

    y = y3 > 0.008856 ? y3 : (y - 16/116) / 7.787
    x = x3 > 0.008856 ? x3 : (x - 16/116) / 7.787
    z = z3 > 0.008856 ? z3 : (z - 16/116) / 7.787

    // Observer. = 2°, Illuminant = D65
    x *= 0.95047
    y *= 1.00000
    z *= 1.08883

    // Convert XYZ to RGB
    let r = x * 3.2406 + y * -1.5372 + z * -0.4986
    let g = x * -0.9689 + y * 1.8758 + z * 0.0415
    let b_rgb = x * 0.0557 + y * -0.2040 + z * 1.0570

    // Apply gamma correction
    r = r > 0.0031308 ? 1.055 * Math.pow(r, 1/2.4) - 0.055 : 12.92 * r
    g = g > 0.0031308 ? 1.055 * Math.pow(g, 1/2.4) - 0.055 : 12.92 * g
    b_rgb = b_rgb > 0.0031308 ? 1.055 * Math.pow(b_rgb, 1/2.4) - 0.055 : 12.92 * b_rgb

    return {
      r: Math.max(0, Math.min(255, Math.round(r * 255))),
      g: Math.max(0, Math.min(255, Math.round(g * 255))),
      b: Math.max(0, Math.min(255, Math.round(b_rgb * 255)))
    }
  }

  showToast(message, type = 'success') {
    const toast = document.createElement('div')
    toast.className = `toast-item fixed bottom-4 right-4 text-white px-4 py-2 rounded-lg shadow-lg z-50 animate-slide-up ${
      type === 'error' ? 'bg-red-500' : 'bg-green-500'
    }`
    toast.textContent = message
    
    document.body.appendChild(toast)
    
    setTimeout(() => {
      toast.remove()
    }, 2000)
  }

  initializeColorValues() {
    // Try multiple strategies to ensure initialization works
    const attemptInitialization = () => {
      // Check if all required DOM elements exist
      const hexInput = this.getElement('hex-input')
      const rgbR = this.getElement('rgb-r')
      const rgbG = this.getElement('rgb-g')
      const rgbB = this.getElement('rgb-b')
      
      if (hexInput && rgbR && rgbG && rgbB) {
        // All elements exist, proceed with initialization
        this.updateColorValues()
        this.updateHarmonyColors()
        this.updateAccessibilityInfo()
        this.emitShareState()
        this.scrollToFocusSection()
        return true
      }
      return false
    }

    // Try immediately
    if (attemptInitialization()) {
      return
    }

    // Try with requestAnimationFrame
    requestAnimationFrame(() => {
      if (attemptInitialization()) {
        return
      }

      // Try with a small timeout as fallback
      setTimeout(() => {
        attemptInitialization()
      }, 10)
    })
  }
}
