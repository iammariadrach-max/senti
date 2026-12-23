const hero = document.querySelector('.hero__art')
const hands = hero.querySelector('img')
const lightCanvas = hero.querySelector('canvas')
const light = lightCanvas.getContext('2d')
const resolution = Math.min(2, window.devicePixelRatio || 1)

// Все координаты относятся к исходному кадру 1440 × 810.
const thread = document.createElementNS('http://www.w3.org/2000/svg', 'path')
thread.setAttribute('d', 'M523 559 C569 550 605 568 665 519 S774 416 870 472 Q907 493 931 492')
const threadLength = thread.getTotalLength()
const [leftPearl, rightPearl] = hero.querySelectorAll('.pearl')

function illuminate(pearl, value) {
  const phase = value * value * (3 - 2 * value)
  pearl.style.setProperty('--power', 0.16 + phase * 0.82)
  pearl.style.setProperty('--core', 0.62 + phase * 0.53)
  pearl.style.setProperty('--arrival', phase)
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
  const start = performance.now()

  function draw(time) {
    const t = (time - start) / 1000
    light.clearRect(0, 0, 1440, 810)
    if (t >= 4.25 || reducedMotion.matches) {
      illuminate(leftPearl, 1)
      illuminate(rightPearl, 1)
      return
    }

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

    illuminate(leftPearl, charge)
    illuminate(rightPearl, limit(arrival * 1.32))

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

// Запускаем передачу, когда и фотография, и обе оболочки уже готовы.
const pearlImage = new Image()
pearlImage.src = './images/pearl.webp'
const tintImage = new Image()
tintImage.src = './images/capsule.webp'
Promise.all([hands.decode(), pearlImage.decode(), tintImage.decode()]).then(startLight).catch(() => {
  hero.classList.add('is-ready')
})
