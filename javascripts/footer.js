const footer = document.querySelector('footer')
const canvas = footer.querySelector('canvas')
const context = canvas.getContext('2d', { alpha: false })
const pointer = { x: 0, y: 0 }
let width, height, pixels, field, wake
let cursor = null
let previousTime = 0
let frame = 0
let release = 0
let leaveTime = 0

// Один уровень света даёт один цвет. На стыке двух пятен остаётся
// общий светлый центр, а сиреневый контур обходит их снаружи.
const colors = [
  [0, 248, 247, 247], [0.09, 250, 244, 238], [0.19, 255, 236, 218],
  [0.32, 255, 224, 225], [0.44, 251, 216, 248], [0.55, 231, 211, 255],
  [0.64, 218, 210, 255], [0.76, 240, 238, 255], [0.88, 247, 246, 250],
  [1, 247, 247, 249]
]
const shades = new Uint8ClampedArray(1024 * 3)
for (let i = 0; i < 1024; i++) {
  const value = i / 1023
  const stop = colors.findIndex(([level]) => level >= value)
  const a = colors[Math.max(0, stop - 1)]
  const b = colors[stop]
  const mix = (value - a[0]) / (b[0] - a[0] || 1)
  for (let c = 1; c <= 3; c++) shades[3 * i + c - 1] = a[c] + (b[c] - a[c]) * mix
}

function prepareFooter() {
  const box = canvas.getBoundingClientRect()
  if (!box.width || !box.height) return
  const scale = 460 / Math.max(box.width, box.height)
  width = canvas.width = Math.round(box.width * scale)
  height = canvas.height = Math.round(box.height * scale)
  pixels = context.createImageData(width, height)
  field = new Float32Array(width * height)
  wake = new Float32Array(field.length)
  // Контуры остаются неподвижными, пока курсор не движется.
  // Все координаты нормированы относительно фона, в том числе на телефоне.
  for (let y = 0; y < height; y++) {
    const v = y / height
    for (let x = 0; x < width; x++) {
      const u = x / width
      const p = y * width + x
      const a = u + 0.014 * Math.sin(14 * v + 4 * u) + 0.008 * Math.cos(24 * v - 10 * u)
      const b = v + 0.017 * Math.cos(12 * u - 3 * v) + 0.01 * Math.sin(28 * u + 9 * v)
      const blob = (cx, cy, rx, ry, tilt) =>
        Math.exp(-(((a - cx - (b - cy) * tilt) / rx) ** 2 + ((b - cy) / ry) ** 2))
      const left = 1.65 * blob(0.018, 0.79, 0.21, 0.26, 0.54)
        + 0.59 * blob(0.19, 0.87, 0.09, 0.102, 0.4)
      const upper = 0.71 * blob(0.106, 0.376, 0.098, 0.128, -0.29)
        + 1.15 * blob(0.33, 0.158, 0.095, 0.156, 0.24)
      const right = 1.42 * blob(0.97, 0.29, 0.205, 0.265, -0.23)
        + 1.16 * blob(0.838, 0.56, 0.078, 0.17, -0.25)
        + 0.61 * blob(1.015, 0.875, 0.083, 0.122, -0.64)
      field[p] = left + upper + right
    }
  }
  cursor = null
  paintFooter()
}

// Кисть движется с инерцией. При резком повороте вытягивается участок
// между двумя положениями, а оставленный след постепенно сужается.
function moveLight(dt, strength) {
  const dx = (pointer.x - cursor.x) * (1 - Math.exp(-dt / 58))
  const dy = (pointer.y - cursor.y) * (1 - Math.exp(-dt / 58))
  const length = Math.hypot(dx, dy)
  const speed = limit(length / dt * 2.4)
  const radius = Math.min(width * 0.085, height * 0.16)
  const rx = radius * (1.07 + 0.17 * speed)
  const ry = radius * (0.73 + 0.14 * speed)
  const startX = Math.max(0, Math.floor(cursor.x + Math.min(dx, 0) - 2.8 * rx))
  const endX = Math.min(width, Math.ceil(cursor.x + Math.max(dx, 0) + 2.8 * rx))
  const startY = Math.max(0, Math.floor(cursor.y + Math.min(dy, 0) - 2.8 * ry))
  const endY = Math.min(height, Math.ceil(cursor.y + Math.max(dy, 0) + 2.8 * ry))
  const span = dx * dx / (rx * rx) + dy * dy / (ry * ry) || 1
  for (let y = startY; y < endY; y++) {
    for (let x = startX; x < endX; x++) {
      const u = (x - cursor.x) / rx
      const v = (y - cursor.y) / ry
      const t = limit((u * dx / rx + v * dy / ry) / span)
      const a = u - t * dx / rx
      const b = v - t * dy / ry
      const energy = strength * Math.exp(-(a * a + b * b) * (1 + 0.15 * Math.cos(a * 3 + b * 4)))
      const p = y * width + x
      wake[p] = Math.max(wake[p], energy * (1 - 0.12 * speed * (1 - t)))
    }
  }
  cursor.x += dx
  cursor.y += dy
}

function paintFooter() {
  const data = pixels.data
  for (let p = 0; p < field.length; p++) {
    const level = field[p] + wake[p]
    const i = Math.min(1023, Math.round(level * 1023)) * 3
    data[p * 4] = shades[i]
    data[p * 4 + 1] = shades[i + 1]
    data[p * 4 + 2] = shades[i + 2]
    data[p * 4 + 3] = 255
  }
  context.putImageData(pixels, 0, 0)
}

function drawFooter(time) {
  const dt = Math.max(1, time - previousTime)
  const idle = Math.max(0, time - release)
  if (idle > 2600 || reducedMotion.matches || !cursor || footer.getBoundingClientRect().top >= innerHeight) {
    wake.fill(0)
    paintFooter()
    frame = 0
    cursor = null
    return
  }
  previousTime = time
  const fade = 1 - smooth((idle - 380) / 1600)
  const exit = leaveTime ? 1 - smooth((time - leaveTime) / 690) : 1
  const target = fade * exit * 1.32
  cursor.power += (target - cursor.power) * (1 - Math.exp(-dt / (target > cursor.power ? 115 : 225)))
  const decay = Math.exp(-dt / (340 - 280 * smooth((idle - 2050) / 500)))
  for (let p = 0; p < wake.length; p++) wake[p] *= decay
  moveLight(dt, cursor.power)
  paintFooter()
  frame = requestAnimationFrame(drawFooter)
}

function followPointer(event) {
  if (event.pointerType !== 'mouse' || reducedMotion.matches || !field) return
  const rect = canvas.getBoundingClientRect()
  pointer.x = (event.clientX - rect.left) * width / rect.width
  pointer.y = (event.clientY - rect.top) * height / rect.height
  release = performance.now()
  if (!cursor || leaveTime) cursor = { ...pointer, power: 0 }
  leaveTime = 0
  if (!frame) {
    previousTime = release
    frame = requestAnimationFrame(drawFooter)
  }
}

function leaveFooter() {
  leaveTime = performance.now()
}

new ResizeObserver(prepareFooter).observe(canvas)
footer.addEventListener('pointerenter', followPointer)
footer.addEventListener('pointermove', followPointer)
footer.addEventListener('pointerleave', leaveFooter)
window.addEventListener('blur', leaveFooter)
