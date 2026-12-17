const hero = document.querySelector('.hero__art')
const hands = hero.querySelector('img')
const lightCanvas = hero.querySelector('canvas')
const light = lightCanvas.getContext('2d')
const resolution = Math.min(2, window.devicePixelRatio || 1)

// Все координаты относятся к исходному кадру 1440 × 810.
const thread = document.createElementNS('http://www.w3.org/2000/svg', 'path')
thread.setAttribute('d', 'M523 559 C569 550 605 568 665 519 S774 416 870 472 Q907 493 931 492')
const threadLength = thread.getTotalLength()
const stones = [
  {
    path: new Path2D('M364 603 C369 564 412 532 454 521 C485 512 515 528 527 550 C540 579 521 617 500 641 C484 657 451 665 420 664 C387 664 360 640 364 603Z'),
    x: 448, y: 591, contact: 660, tilt: -0.23
  },
  {
    path: new Path2D('M926 485 C930 451 966 430 1002 430 C1046 427 1083 449 1091 481 C1099 516 1074 546 1034 555 C994 564 976 563 955 545 C939 531 924 506 926 485Z'),
    x: 1009, y: 494, contact: 558, tilt: 0.02
  }
]

// Снимаем радиус по контуру каждой капсулы. По нему строим выпуклую
// поверхность, чтобы свет и отражения следовали именно её форме.
function drawPearl(stone) {
  const pearl = document.createElement('canvas')
  const scale = 2
  const w = 224
  const h = 192
  pearl.width = w * scale
  pearl.height = h * scale
  const ctx = pearl.getContext('2d')
  const samples = 240
  const radii = []
  for (let i = 0; i < samples; i++) {
    const angle = 2 * Math.PI * i / samples
    const dx = Math.cos(angle)
    const dy = Math.sin(angle)
    let low = 0
    let high = 112
    for (let n = 0; n < 13; n++) {
      const r = (low + high) / 2
      if (ctx.isPointInPath(stone.path, stone.x + r * dx, stone.y + r * dy)) low = r
      else high = r
    }
    radii.push(low + 0.7)
  }

  const image = ctx.createImageData(pearl.width, pearl.height)
  const data = image.data
  for (let row = 0; row < pearl.height; row++) {
    const y = (row + 0.5) / scale - h / 2
    for (let col = 0; col < pearl.width; col++) {
      const x = (col + 0.5) / scale - w / 2
      const angle = Math.atan2(y, x)
      const phase = (1 + angle / (2 * Math.PI)) * samples
      const i = Math.floor(phase)
      const radius = radii[i % samples] + (radii[(i + 1) % samples] - radii[i % samples]) * (phase - i)
      const distance = Math.sqrt(x * x + y * y)
      if (distance > radius + 1.2) continue
      const u = distance / radius
      const z = Math.sqrt(Math.max(0.001, 1 - u * u))
      const slope = (radii[(i + 4) % samples] - radii[(i - 4) % samples]) * samples / (16 * Math.PI * radius)
      // Нормаль к поверхности, ключевой свет сверху слева и тёплый рефлекс ладони.
      const ax = (x + slope * y) * 62 / (radius * radius)
      const ay = (y - slope * x) * 62 / (radius * radius)
      const length = Math.sqrt(ax * ax + ay * ay + z * z)
      const nx = ax / length
      const ny = ay / length
      const nz = z / length
      const diffuse = limit(0.22 - nx * 0.39 - ny * 0.62 + nz * 0.43)
      const rim = (1 - nz) ** 2.4
      const bounce = limit(ny + 0.18) ** 2 * (0.32 + 0.68 * nz)
      const grain = 1.4 * Math.sin(x * 317 + Math.sin(y * 971) * 56)
      const cloud = Math.sin(x / 14 + Math.cos(y / 11)) * Math.cos((x - y) / 15)
      const shine = Math.exp(-((nx + 0.36) ** 2 * 11 + (ny + 0.47) ** 2 * 32))
      const specular = Math.exp(-((nx + 0.36) ** 2 * 36 + (ny + 0.47 + (nx + 0.36) * 0.38) ** 2 * 420))
      const core = Math.exp(-((nx - 0.06) ** 2 + (ny - 0.08) ** 2) * 4)
      const sky = Math.exp(-((nx + 0.78) ** 2 * 53 + (ny - 0.06) ** 2 * 6))
      const edge = Math.exp(-((nx - 0.84) ** 2 * 70 + (ny + 0.16) ** 2 * 4))
      const value = 89 + 118 * diffuse + 34 * core + 34 * shine + 48 * specular
        + 58 * rim + 4.5 * cloud + grain + 26 * edge + 14 * sky
      const a = 4 * (row * pearl.width + col)
      data[a] = value + bounce * 105 + 4 * shine + 2 * sky
      data[a + 1] = value + 4 + bounce * 60 + 10 * sky
      data[a + 2] = value + 24 - 17 * diffuse + bounce * 26 + cloud * 3 + 17 * sky + 8 * edge
      data[a + 3] = 255 * limit((radius + 1.2 - distance) / 2.2)
    }
  }
  ctx.putImageData(image, 0, 0)
  return pearl
}

function restOnPalm(stone, pearl, alpha) {
  if (!alpha) return
  light.save()
  light.globalAlpha = alpha
  light.translate(stone.x, stone.contact)
  light.rotate(stone.tilt)
  light.scale(1, 0.24)
  const shade = light.createRadialGradient(0, 0, 0, 0, 0, 78)
  shade.addColorStop(0, '#552829b8')
  shade.addColorStop(0.53, '#8a433860')
  shade.addColorStop(1, '#bb6c4800')
  light.fillStyle = shade
  light.fillRect(-78, -78, 156, 156)
  light.restore()
  light.globalAlpha = alpha
  light.drawImage(pearl, stone.x - 112, stone.y - 96, 224, 192)
  light.globalAlpha = 1
}

function glow(x, y, radius, strength) {
  const gradient = light.createRadialGradient(x, y, 0, x, y, radius)
  gradient.addColorStop(0, 'white')
  gradient.addColorStop(0.35, '#fff5ceaa')
  gradient.addColorStop(1, '#fff3d300')
  light.globalAlpha = limit(strength)
  light.fillStyle = gradient
  light.fillRect(x - radius, y - radius, radius * 2, radius * 2)
  light.globalAlpha = 1
}

function coverThread() {
  // Прикрываем только свет между ладонями, оставляя кончики пальцев открытыми.
  const cover = document.createElement('canvas')
  cover.width = 1440
  cover.height = 810
  const ctx = cover.getContext('2d')
  const shade = ctx.createLinearGradient(510, 0, 946, 0)
  shade.addColorStop(0, '#f3d2f3')
  shade.addColorStop(0.4, '#e3d2fa')
  shade.addColorStop(0.8, '#e0d2f9')
  shade.addColorStop(1, '#e7d6fa')
  ctx.save()
  ctx.clip(new Path2D('M487 501 L515 600 Q563 565 585 581 L592 591 Q622 554 644 574 L693 581 L813 557 Q844 502 919 514 L940 514 L970 458 L870 369 L622 379Z'))
  ctx.strokeStyle = 'black'
  ctx.lineCap = 'round'
  const curve = new Path2D(thread.getAttribute('d'))
  // Несколько проходов смягчают обе границы маски.
  for (let width = 134; width >= 22; width -= 4) {
    ctx.globalAlpha = Math.min(1, 4 / (width - 18)) ** 0.64
    ctx.lineWidth = width
    ctx.stroke(curve)
  }
  ctx.restore()
  ctx.globalCompositeOperation = 'destination-out'
  stones.forEach((stone) => ctx.fill(stone.path))
  const soft = document.createElement('canvas')
  soft.width = 288
  soft.height = 162
  soft.getContext('2d').drawImage(cover, 0, 0, soft.width, soft.height)
  // Накладываем цвет один раз, чтобы при уменьшении не появлялась сетка.
  ctx.clearRect(0, 0, cover.width, cover.height)
  ctx.globalCompositeOperation = 'source-over'
  ctx.drawImage(soft, 0, 0, cover.width, cover.height)
  ctx.globalCompositeOperation = 'source-in'
  ctx.fillStyle = shade
  ctx.fillRect(0, 0, cover.width, cover.height)
  return cover
}

function startLight() {
  if (reducedMotion.matches || !light) {
    hero.classList.add('is-ready')
    return
  }

  lightCanvas.width = 1440 * resolution
  lightCanvas.height = 810 * resolution
  light.scale(resolution, resolution)
  const cover = coverThread()
  const pearls = stones.map(drawPearl)
  const start = performance.now()

  function draw(time) {
    const t = (time - start) / 1000
    light.clearRect(0, 0, 1440, 810)
    if (t >= 4.25 || reducedMotion.matches) return

    const travel = limit((t - 1.05) / 1.65)
    const point = thread.getPointAtLength(travel * threadLength)
    const arrival = limit((t - 2.7) / 1.55)
    const charge = limit((t - 0.30) / 0.78)

    // Продолжаем вести край маски внутрь капсулы, пока нить полностью не открыта.
    const tip = point.x + 230 * arrival - 70 * (1 - charge)
    light.drawImage(cover, 0, 0, 1440, 810)
    light.globalCompositeOperation = 'destination-out'
    const reveal = light.createLinearGradient(tip - 48, 0, tip + 10, 0)
    reveal.addColorStop(0, 'black')
    reveal.addColorStop(1, 'transparent')
    light.fillStyle = reveal
    light.fillRect(400, 300, 600, 400)
    light.globalCompositeOperation = 'source-over'

    restOnPalm(stones[0], pearls[0], 1 - charge * charge * (3 - 2 * charge))
    const fill = limit(arrival * 1.72)
    restOnPalm(stones[1], pearls[1], 1 - fill * fill * (3 - 2 * fill))

    glow(420 + charge * 103, 602 - charge * 43, 102, Math.sin(Math.PI * charge) * 0.72)
    const power = limit((t - 0.82) / 0.28) * (1 - limit(arrival * 3))
    if (power > 0) {
      for (let i = 5; i >= 0; i--) {
        const tail = thread.getPointAtLength(Math.max(0, travel * threadLength - i * 11))
        glow(tail.x, tail.y, 43 - 3 * i, power * (1 - i / 6) * 0.64)
      }
    }
    glow(931 + 115 * Math.sin(arrival * Math.PI / 2), 492, 115, Math.sin(Math.PI * arrival) * 0.65)
    requestAnimationFrame(draw)
  }

  draw(start)
  hero.classList.add('is-ready')
}

if (hands.complete) startLight()
else hands.addEventListener('load', startLight, { once: true })
