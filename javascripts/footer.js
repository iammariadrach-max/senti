const footer = document.querySelector('footer')
const canvas = footer.querySelector('canvas')
const background = footer.querySelector('img')
const context = canvas.getContext('2d')
const { width, height } = canvas
const pixels = context.createImageData(width, height)
const pointer = { x: 0, y: 0 }
let source
let tiles
let lastPoint
let previousTime = 0
let frame = 0
let release = 0
let onLink = false
let insideFooter = false
let entrance = 0

// Небольшая сетка хранит, откуда брать цвет фона в каждой точке.
// В соседних узлах смещения разные, поэтому полоса растягивается за курсором.
const cell = 4
const cols = width / cell + 1
const rows = height / cell + 1
const pressure = new Float32Array(cols * rows)
const flowX = new Float32Array(cols * rows)
const flowY = new Float32Array(cols * rows)
const sampleX = new Float32Array(cols * rows)
const sampleY = new Float32Array(cols * rows)
const palette = [
  [245, 244, 242], ...edgePalette, [241, 238, 250], [245, 244, 246]
]

function saveBackground() {
  const copy = document.createElement('canvas')
  copy.width = width
  copy.height = height
  const ctx = copy.getContext('2d')
  ctx.drawImage(background, 0, 0, width, height)
  try {
    source = ctx.getImageData(0, 0, width, height).data
  } catch {
    // Браузер может ограничивать чтение пикселей при открытии через file://.
    source = null
    tiles = surface(width / 8, height / 8)
  }
}

function moveBands(dt, intensity) {
  const dx = lastPoint ? pointer.x - lastPoint.x : 0
  const dy = lastPoint ? pointer.y - lastPoint.y : 0
  const length = Math.hypot(dx, dy)
  const speed = length / Math.max(dt, 8)
  const drag = Math.min(1, 84 / (length || 1))
  const radius = (onLink ? 100 : 138) + Math.min(speed * 24, 40)
  const decay = Math.exp(-dt / 530)
  const fade = Math.exp(-dt / 420)
  const impulse = 1 - Math.exp(-length / (onLink ? 65 : 33))
  for (let row = 0; row < rows; row++) {
    const y = row * cell
    for (let col = 0; col < cols; col++) {
      const p = row * cols + col
      const x = col * cell
      const rx = x - pointer.x
      const ry = y - pointer.y
      const d = (rx * rx + ry * ry) / (radius * radius)
      const weight = Math.max(0, 1 - d)
      const pull = 1.08 * drag * weight ** 3
      flowX[p] = flowX[p] * decay + pull * dx
      flowY[p] = flowY[p] * decay + pull * dy
      const amount = Math.max(0, 1 - d * 1.62) ** 4
      pressure[p] = pressure[p] * fade + (1 - pressure[p]) * amount * impulse

      sampleX[p] = x - flowX[p] * intensity
      sampleY[p] = y - flowY[p] * intensity
    }
  }
  lastPoint = insideFooter ? { ...pointer } : null
}

// Если чтение пикселей запрещено, переносим фрагменты того же фона
// в уменьшенный буфер. Браузер сглаживает промежутки при увеличении.
function paintTiles(intensity) {
  const scaleX = background.naturalWidth / width
  const scaleY = background.naturalHeight / height
  for (let y = 0; y < height / 8; y++) {
    for (let x = 0; x < width / 8; x++) {
      const p = (y * 2 + 1) * cols + x * 2 + 1
      const sx = Math.max(0, Math.min(width - 8, sampleX[p] - 4))
      const sy = Math.max(0, Math.min(height - 8, sampleY[p] - 4))
      tiles.drawImage(background, sx * scaleX, sy * scaleY, 8 * scaleX, 8 * scaleY, x, y, 1, 1)
      const energy = Math.min(5.999, pressure[p] * 7.6)
      const index = Math.floor(energy)
      if (energy < 0.05) continue
      const color = palette[index].map((c, i) => c + (palette[index + 1][i] - c) * (energy - index))
      tiles.fillStyle = 'rgba(' + color.join(',') + ',' + smooth(pressure[p] / 0.48) + ')'
      tiles.fillRect(x, y, 1, 1)
    }
  }
  context.clearRect(0, 0, width, height)
  context.globalAlpha = intensity
  context.drawImage(tiles.canvas, 0, 0, width, height)
}

// Между узлами плавно интерполируем координаты и силу воздействия.
function paintBands(intensity) {
  if (!source) return paintTiles(intensity)
  const data = pixels.data
  for (let y = 0; y < height; y++) {
    const row = Math.floor(y / cell)
    const v = y / cell - row
    for (let x = 0; x < width; x++) {
      const col = Math.floor(x / cell)
      const p = row * cols + col
      const u = x / cell - col
      const a = (1 - u) * (1 - v)
      const b = u * (1 - v)
      const c = (1 - u) * v
      const d = u * v
      const q = p + cols
      const sx = a * sampleX[p] + b * sampleX[p + 1] + c * sampleX[q] + d * sampleX[q + 1]
      const sy = a * sampleY[p] + b * sampleY[p + 1] + c * sampleY[q] + d * sampleY[q + 1]
      const force = a * pressure[p] + b * pressure[p + 1] + c * pressure[q] + d * pressure[q + 1]
      const dest = 4 * (y * width + x)
      const src = 4 * (Math.max(0, Math.min(height - 1, Math.round(sy))) * width +
        Math.max(0, Math.min(width - 1, Math.round(sx))))
      const energy = Math.min(5.999, force * 7.6)
      const index = Math.floor(energy)
      const blend = energy - index
      const glow = smooth(force / 0.48)
      for (let channel = 0; channel < 3; channel++) {
        const color = palette[index][channel] * (1 - blend) + palette[index + 1][channel] * blend
        const base = source[src + channel]
        data[dest + channel] = base + (color - base) * glow
      }
      data[dest + 3] = 255 * intensity
    }
  }
  context.putImageData(pixels, 0, 0)
}

function drawFooter(time) {
  const dt = Math.max(0, time - previousTime)
  const age = Math.max(0, time - release)
  if (age >= (insideFooter ? 2600 : 1350) || reducedMotion.matches || footer.getBoundingClientRect().top >= innerHeight) {
    pressure.fill(0)
    flowX.fill(0)
    flowY.fill(0)
    context.clearRect(0, 0, width, height)
    frame = 0
    lastPoint = insideFooter ? { ...pointer } : null
    return
  }
  frame = requestAnimationFrame(drawFooter)
  if (dt < (age < 900 ? 14 : 32)) return
  previousTime = time
  const tail = insideFooter ? smooth((age - 1550) / 1050) : smooth(age / 1350)
  const intensity = smooth((time - entrance) / 300) * (1 - tail)
  moveBands(dt, intensity)
  paintBands(intensity)
}

function followPointer(event) {
  if (event.pointerType !== 'mouse' || reducedMotion.matches || !background.naturalWidth) return
  if (source === undefined) saveBackground()
  const rect = canvas.getBoundingClientRect()
  pointer.x = (event.clientX - rect.left) * width / rect.width
  pointer.y = (event.clientY - rect.top) * height / rect.height
  onLink = !!event.target.closest('a, button')
  insideFooter = true
  release = performance.now()
  if (!frame) {
    previousTime = release
    if (!lastPoint) {
      entrance = release
      lastPoint = { ...pointer }
    }
    frame = requestAnimationFrame(drawFooter)
  }
}

function leaveFooter() {
  insideFooter = false
  lastPoint = null
  release = performance.now()
}

footer.addEventListener('pointerenter', followPointer)
footer.addEventListener('pointermove', followPointer)
footer.addEventListener('pointerleave', leaveFooter)
window.addEventListener('blur', leaveFooter)
