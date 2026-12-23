const story = document.querySelector('.story')
const feelings = document.querySelector('.feelings')
const states = document.querySelector('.states')
const track = feelings.querySelector('.feelings__track')
const originals = Array.from(track.children)
const cards = [...originals]
// Два повтора за краем окна не дают карточкам исчезать в середине перехода.
for (const original of originals.slice(0, 2)) {
  const copy = original.cloneNode(true)
  copy.setAttribute('aria-hidden', 'true')
  cards.push(copy)
  track.append(copy)
}

const ring = story.querySelector('svg')
const arcs = ring.querySelectorAll('path')
const labels = story.querySelectorAll('button')
const stateButtons = states.querySelectorAll('button')
const marker = states.querySelector('.states__marker')
const descriptions = states.querySelectorAll('.states__copy p')
const stops = states.querySelectorAll('#active stop')
const dot = marker.querySelector('circle')
const count = states.querySelector('.states__copy span')

function smooth(value) {
  const x = limit(value)
  return x * x * (3 - 2 * x)
}

function showText(items, position) {
  items.forEach((item, index) => {
    const distance = Math.abs(index - position)
    const active = Math.round(position) === index
    item.style.opacity = 1 - smooth((distance - 0.12) / 0.48)
    item.style.pointerEvents = active ? 'auto' : 'none'
    item.setAttribute('aria-hidden', !active)
  })
}

function drawStory(progress) {
  const enter = smooth(progress / 0.22)
  const position = limit((progress - 0.34) / 0.21) + limit((progress - 0.68) / 0.2)
  ring.style.transform = 'rotate(' + (1 - enter) * 112 + 'deg)'
  story.querySelector('.story__content').style.opacity = smooth(progress / 0.08)
  arcs.forEach((arc, i) => {
    const accent = limit(1 - Math.abs(position - i))
    const emphasis = smooth(position * 2)
    arc.style.strokeDashoffset = 1 - smooth((progress - i * 0.035) / 0.14)
    arc.style.opacity = 1 - (1 - accent) * emphasis * 0.58
    arc.style.strokeWidth = 3.45 + 1.15 * accent * emphasis
    labels[i].style.opacity = smooth((progress - 0.18 - i * 0.025) / 0.06) * (1 - (1 - accent) * emphasis * 0.48)
    labels[i].setAttribute('aria-current', Math.round(position) === i)
  })
  showText(story.querySelectorAll('article'), position)
}

// Собираем один слой для рисунка и подписей, чтобы они изгибались вместе.
const spots = cards.map((card) => {
  const image = new Image()
  const canvas = document.createElement('canvas')
  canvas.setAttribute('aria-hidden', 'true')
  card.prepend(canvas)
  image.addEventListener('load', () => drawCards(scenes[1].progress || 0))
  image.src = card.dataset.image
  return { image, canvas, ctx: canvas.getContext('2d') }
})

function surface(w, h) {
  const layer = document.createElement('canvas')
  layer.width = Math.round(w)
  layer.height = Math.round(h)
  return layer.getContext('2d')
}

// У иллюстраций, взятых с края макета, плавно сводим обрезанную часть к белому.
function prepareCard(index, width, height) {
  const card = cards[index]
  const spot = spots[index]
  const w = 760
  const h = Math.round(w * height / width)
  const base = surface(w, h)
  const size = Number(card.dataset.height)
  const iw = w * (size === 1 ? 0.94 : 0.92)
  const ih = h * (size === 1 ? 0.86 : 0.78)
  const left = (w - iw) / 2
  const top = (h - ih) / 2
  base.drawImage(spot.image, left, top, iw, ih)
  base.globalCompositeOperation = 'destination-in'
  base.save()
  base.translate(w / 2, h / 2)
  base.scale(iw / 2, ih / 2)
  const fade = base.createRadialGradient(0, 0, 0, 0, 0, 1)
  fade.addColorStop(0.52, 'black')
  fade.addColorStop(0.65, '#000f')
  fade.addColorStop(0.79, '#000a')
  fade.addColorStop(0.93, '#0002')
  fade.addColorStop(1, 'transparent')
  base.fillStyle = fade
  base.fillRect(-2, -2, 4, 4)
  base.restore()
  base.globalCompositeOperation = 'destination-over'
  base.fillStyle = 'white'
  base.fillRect(0, 0, w, h)
  base.globalCompositeOperation = 'source-over'
  spot.plain = base.canvas
  const print = surface(w, h)
  print.drawImage(base.canvas, 0, 0)
  const captions = Array.from(card.querySelectorAll('h3, p')).map((el) => {
    const css = getComputedStyle(el)
    const scale = w / width
    const font = parseFloat(css.fontSize) * scale
    const line = parseFloat(css.lineHeight) * scale
    const y = el.matches('h3') ? h * 0.075 + line / 2 : h * 0.925 - line / 2
    return { text: el.textContent, y, font, family: css.fontFamily, color: css.color }
  })
  function lettering(ctx, dx, tint) {
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    for (const line of captions) {
      ctx.font = line.font + 'px ' + line.family
      ctx.letterSpacing = (0.015 * line.font) + 'px'
      ctx.fillStyle = tint || line.color
      ctx.fillText(line.text, w / 2 + dx, line.y + line.font * 0.05)
    }
  }
  lettering(print, 0)
  // Скругление входит в проекцию, поэтому при изгибе скругляются и углы.
  print.globalCompositeOperation = 'destination-in'
  print.beginPath()
  print.roundRect(0, 0, w, h, w * 0.055)
  print.fill()
  spot.print = print.canvas
  // Один градиент на всю строку. На изгибе цвет и форма букв
  // проецируются вместе, а центральная карточка остаётся чёткой.
  const colored = surface(w, h)
  colored.drawImage(base.canvas, 0, 0)
  lettering(colored, 0, captionInk(colored, w))
  colored.globalCompositeOperation = 'destination-in'
  colored.drawImage(spot.print, 0, 0)
  spot.colored = colored.canvas
  spot.trails = {}
  spot.lettering = lettering
}

function captionInk(ctx, width) {
  const ink = ctx.createLinearGradient(width * 0.28, 0, width * 0.72, 0)
  ink.addColorStop(0, '#a384ec')
  ink.addColorStop(0.23, '#fb819f')
  ink.addColorStop(0.39, '#ffcc6d')
  ink.addColorStop(0.56, '#a482ed')
  ink.addColorStop(0.76, '#668bff')
  ink.addColorStop(1, '#ffaad9')
  return ink
}

// Короткие смещённые экспозиции дают цветной шлейф вдоль движения.
// Кэшируем их и меняем силу смешивания для каждой вертикальной полоски.
function makeTrail(spot, side) {
  const { width: w, height: h } = spot.print
  const layer = surface(w, h)
  layer.drawImage(spot.plain, 0, 0)
  const shades = edgePalette.map((rgb) => 'rgb(' + rgb.join(',') + ')').reverse()
  for (let i = 12; i >= 1; i--) {
    layer.globalAlpha = 0.08
    layer.drawImage(spot.plain, i * side * 6, 0)
    layer.globalAlpha = 0.27 + (12 - i) * 0.02
    spot.lettering(layer, side * (i * 4.1 - 7), shades[Math.floor((i - 1) / 3)])
  }
  layer.globalAlpha = 0.4
  layer.drawImage(spot.colored, 0, 0)
  // Мягкая цветная кромка продолжается и по контуру самого пятна.
  const tint = layer.createLinearGradient(side > 0 ? 0 : w, 0, side > 0 ? w : 0, 0)
  shades.forEach((color, i) => tint.addColorStop(i / 3, color))
  layer.fillStyle = tint
  layer.globalAlpha = 0.56
  layer.globalCompositeOperation = 'color'
  layer.fillRect(0, 0, w, h)
  // На сгибе остаются тонкие цветные края букв с двух сторон.
  layer.globalCompositeOperation = 'source-over'
  const ink = captionInk(layer, w)
  layer.globalAlpha = 0.86
  spot.lettering(layer, -2 * side, ink)
  spot.lettering(layer, 3 * side, ink)
  layer.globalAlpha = 0.48
  spot.lettering(layer, 7 * side, '#ffaad9')
  spot.lettering(layer, -7 * side, '#ffc981')
  const soft = surface(w / 8, h / 6)
  soft.imageSmoothingQuality = 'high'
  soft.drawImage(layer.canvas, 0, 0, soft.canvas.width, soft.canvas.height)
  soft.globalCompositeOperation = 'destination-in'
  soft.beginPath()
  soft.roundRect(0, 0, soft.canvas.width, soft.canvas.height, soft.canvas.width * 0.055)
  soft.fill()
  return soft.canvas
}

// Проекция привязана к краям окна. В центре координаты совпадают с макетом,
// у края скорость выборки убывает до нуля, а затем меняет знак.
// Так контур карточки, буквы и рисунок отражаются на одном изгибе.
function bendCard(card, index, distance, width, height, movement) {
  const spot = spots[index]
  const half = innerWidth / 2
  const side = Math.sign(distance)
  const stride = mobile.matches ? width * 1.16 : Math.max(width * 1.27, half * 0.692)
  const center = distance * stride
  const amount = smooth((Math.abs(distance) - 0.09) / 0.27)
  card.hidden = Math.abs(center) > half + width * 0.52
  if (card.hidden || !spot.image.naturalWidth) return
  const { canvas, ctx } = spot
  if (!spot.plain) prepareCard(index, width, height)
  const curved = amount > 0
  card.classList.toggle('is-curved', curved)

  const outer = (Math.abs(center) + width / 2) / half
  const inner = (Math.abs(center) - width / 2) / half
  const extension = mobile.matches ? 0 : width * 0.18 * smooth((outer - 0.73) / 0.2)
  const left = center - width / 2 - (side < 0 ? extension : 0)
  const w = width + extension
  const heightGain = Math.min(0.94, half / height * 0.55)
  const h = height * (1 + amount * heightGain)
  card.style.width = w + 'px'
  card.style.height = h + 'px'
  card.style.transform = 'translate(' + (left + width / 2) + 'px,' + ((height - h) / 2) + 'px)'

  const cw = Math.round(width) * 2
  const ch = Math.round(height) * 2
  if (canvas.width !== cw) canvas.width = cw
  if (canvas.height !== ch) canvas.height = ch
  ctx.clearRect(0, 0, cw, ch)
  if (!curved) {
    ctx.drawImage(spot.plain, 0, 0, cw, ch)
    return
  }

  if (!spot.trails[side]) spot.trails[side] = makeTrail(spot, side)
  const trail = spot.trails[side]
  const edgeStart = mobile.matches ? 0.7 : 0.54
  const reach = 1 - edgeStart
  const fold = half * reach * 0.73 * amount * smooth((0.82 - inner) / 0.31)
  const step = 2
  function project(x) {
    const t = limit((Math.abs(x) / half - edgeStart) / reach)
    const u = (x - left) / w
    // Держим внешнюю кромку непрерывной, даже когда в кадре только угол.
    const inset = Math.min(u, 1 - u)
    const weight = smooth((inset - 0.02) / 0.115)
    return u - Math.sign(x) * weight * fold * t ** 3.55 / w
  }

  let from = project(left)
  for (let x = 0; x < cw; x += step) {
    const screen = left + (x + step) * w / cw
    const to = project(screen)
    const src = Math.min(from, to)
    const span = Math.max(0.00006, Math.abs(to - from))
    from = to
    if (Math.abs(screen) > half + 2 || src < 0 || src + span > 1) continue
    const position = Math.abs(screen) / half
    const t = limit((position - edgeStart) / reach)
    const curve = smooth((t - 0.04) / 1.04)
    const stretch = 1 + amount * (curve ** 1.65 * heightGain * (0.96 + 0.06 * movement) - 0.072 * position ** 2)
    const size = height * stretch * ch / h
    const y = (ch - size) / 2
    const blur = smooth((t - 0.13) / 0.58) * amount * (0.93 + 0.07 * movement)

    const colorMix = smooth((position - edgeStart + 0.15) / 0.19) * amount
    const sx = src * spot.print.width
    const sw = span * spot.print.width
    if (colorMix < 1) ctx.drawImage(spot.print, sx, 0, sw, spot.print.height, x, y, step, size)
    if (colorMix > 0) {
      ctx.globalAlpha = colorMix
      ctx.drawImage(spot.colored, sx, 0, sw, spot.colored.height, x, y, step, size)
      ctx.globalAlpha = 1
    }
    if (blur > 0.005) {
      ctx.globalAlpha = blur
      ctx.drawImage(trail, src * trail.width, 0, span * trail.width, trail.height, x, y, step, size)
      ctx.globalAlpha = 1
    }
  }
}

function drawCards(progress) {
  const last = originals.length - 1
  const step = limit((progress - 0.05) / 0.9) * last
  const fraction = step % 1
  const position = Math.floor(step) + smooth((fraction - 0.05) / 0.9)
  const active = Math.round(position) + 1
  const movement = reducedMotion.matches ? 0 : Math.abs(Math.sin(position * Math.PI)) ** 0.65
  const { width, height } = track.getBoundingClientRect()

  track.style.setProperty('--side-blur', (8 + movement * 13) + 'px')
  cards.forEach((card, index) => {
    card.setAttribute('aria-current', index === active)
    card.setAttribute('aria-hidden', index !== active)
    bendCard(card, index, index - 1 - position, width, height, movement)
  })
}

// Цвета начала дуги, конца и маркера для пяти состояний.
const palettes = [
  ['#cab6ed', '#8e9aca', '#a597dd'],
  ['#fba9cd', '#febca6', '#febca6'],
  ['#88baff', '#a384ec', '#a384ec'],
  ['#ffc981', '#cab6ed', '#cab6ed'],
  ['#8ccad6', '#b795df', '#ac94df']
]

function mixColor(from, to, amount) {
  const values = [1, 3, 5].map((i) => {
    const start = parseInt(from.slice(i, i + 2), 16)
    const end = parseInt(to.slice(i, i + 2), 16)
    return Math.round(start + (end - start) * amount)
  })
  return 'rgb(' + values.join(', ') + ')'
}

// В активных фазах усиливаем цвет оболочки и ореола.
const lights = [
  { phase: 'rest', transmission: 0.68, core: 0.87, angle: -4, glow: '#cdf9f9', bloom: '#ebe0ae', pulse: 0.48, speed: 5, strength: 0 },
  { phase: 'response', transmission: 0.78, core: 1.12, angle: 6, glow: '#faddcd', bloom: '#fba9cd', pulse: 1, speed: 1.5, strength: 0.91 },
  { phase: 'waiting', transmission: 0.78, core: 1.14, angle: 0, glow: '#c2f7f9', bloom: '#a3c2e2', pulse: 0.94, speed: 2.4, strength: 0.84 },
  { phase: 'sending', transmission: 0.84, core: 1.2, angle: 9, glow: '#faf7b9', bloom: '#fac7be', pulse: 1, speed: 0.72, strength: 1 },
  { phase: 'end', transmission: 0.26, core: 0.76, angle: -3, glow: '#fae9fa', bloom: '#dacde2', pulse: 0.19, speed: 4.5, strength: 0 }
]

function drawStates(progress) {
  const step = limit((progress - 0.08) / 0.84) * 4
  const first = Math.floor(step)
  const next = Math.min(4, first + 1)
  const change = smooth((step - first - 0.24) / 0.52)
  const position = first + change
  const index = Math.round(position)

  marker.style.transform = 'rotate(' + (position - 2) * 72 + 'deg)'
  stateButtons.forEach((button, i) => button.setAttribute('aria-current', i === index))
  count.textContent = '0' + (index + 1) + ' / 05'
  showText(descriptions, position)

  const colors = palettes[first].map((color, i) => mixColor(color, palettes[next][i], change))
  // Оболочка и дуга меняют оба оттенка синхронно.
  stops.forEach((stop, i) => {
    stop.setAttribute('stop-color', colors[i])
    states.style.setProperty('--shell-' + i, colors[i])
  })
  dot.setAttribute('fill', colors[2])
  marker.style.setProperty('--marker-color', colors[2])
  const h = descriptions[first].offsetHeight
  const gap = descriptions[next].offsetHeight - h
  states.style.setProperty('--copy-height', h + gap * change + 'px')

  const from = lights[first]
  const to = lights[next]
  states.dataset.phase = lights[index].phase
  for (const key of ['glow', 'bloom']) {
    states.style.setProperty('--' + key, mixColor(from[key], to[key], change))
  }
  for (const key of ['core', 'pulse', 'speed', 'angle', 'transmission', 'strength']) {
    const value = from[key] + (to[key] - from[key]) * change
    const unit = key === 'angle' ? 'deg' : key === 'speed' ? 's' : ''
    states.style.setProperty('--' + key, value + unit)
  }
}

const scenes = [
  { section: story, draw: drawStory, stops: [0.31, 0.61, 0.94], duration: 2.4 },
  { section: feelings, draw: drawCards, stops: [0.05, 0.23, 0.41, 0.59, 0.77, 0.95], duration: 3.9 },
  { section: states, draw: drawStates, stops: [0.08, 0.29, 0.5, 0.71, 0.92], duration: 3.2 }
]

let scheduled = false

function updateScenes() {
  scheduled = false
  const y = window.scrollY
  const end = document.documentElement.scrollHeight - window.innerHeight
  updateEdges(y, end)

  scenes.forEach((scene) => {
    const rect = scene.section.getBoundingClientRect()
    const visible = rect.bottom > 0 && rect.top < window.innerHeight
    scene.section.classList.toggle('is-visible', visible)
    if (!scene.distance) return

    const offset = scene.top - rect.top - scene.padding
    let progress = limit(offset / scene.distance)
    if (scene.section === story) {
      // Начало сборки видно ещё до закрепления кольца.
      const entrance = window.innerHeight * 0.56
      if (offset < 0) progress = 0.14 * limit((offset + entrance) / entrance)
      else if (progress < 0.31) progress = 0.14 + progress * (0.17 / 0.31)
    }
    if (scene.progress === progress) return
    scene.progress = progress
    scene.draw(progress)
  })
}

function scheduleUpdate() {
  if (scheduled) return
  scheduled = true
  requestAnimationFrame(updateScenes)
}

function measureScenes() {
  spots.forEach((spot) => { spot.plain = null })
  scenes.forEach((scene) => {
    const { section, duration } = scene
    section.classList.remove('is-pinned')
    const normal = section.getBoundingClientRect().height
    const height = section.firstElementChild.getBoundingClientRect().height
    const headerSpace = header.getBoundingClientRect().bottom + 14
    scene.padding = parseFloat(getComputedStyle(section).paddingTop)
    const lowerEdge = Math.min(headerSpace, window.innerHeight * 0.085)
    scene.top = Math.max(headerSpace, (window.innerHeight - height + headerSpace - lowerEdge) / 2)
    if (section === feelings) {
      const room = window.innerHeight - height
      const unit = parseFloat(getComputedStyle(document.documentElement).fontSize)
      const inset = mobile.matches ? 14 : 22
      scene.top = Math.max(headerSpace, Math.min(scene.top + inset * unit, room - window.innerHeight * 0.061))
    }
    const fits = height + headerSpace + 18 <= window.innerHeight
    scene.distance = fits && !reducedMotion.matches ? window.innerHeight * duration : 0
    section.style.setProperty('--top', scene.top + 'px')
    section.style.setProperty('--distance', scene.distance + 'px')
    section.style.setProperty('--normal-height', normal + 'px')
    section.classList.toggle('is-pinned', scene.distance > 0)
    const saved = scene.progress ?? 0
    scene.progress = null
    if (!scene.distance) {
      scene.progress = scene.stops.reduce((a, b) => Math.abs(b - saved) < Math.abs(a - saved) ? b : a)
      scene.draw(scene.progress)
    }
  })
  updateScenes()
}

// Стрелки, свайп и подписи переходят к той же позиции, что и обычный скролл.
function goToStep(scene, index) {
  const target = scene.stops[index]
  if (!scene.distance) {
    scene.progress = target
    scene.draw(target)
    return
  }

  const start = window.scrollY + scene.section.getBoundingClientRect().top + scene.padding - scene.top
  window.scrollTo({ top: start + target * scene.distance, behavior: 'smooth' })
}

labels.forEach((label, index) => label.addEventListener('click', () => goToStep(scenes[0], index)))
stateButtons.forEach((button, index) => button.addEventListener('click', () => goToStep(scenes[2], index)))

function moveCard(direction) {
  const active = cards.findIndex((card) => card.getAttribute('aria-current') === 'true')
  const total = originals.length
  const current = (active + total - 1) % total
  goToStep(scenes[1], (current + direction + total) % total)
}

feelings.querySelectorAll('button').forEach((button, index) => {
  button.addEventListener('click', () => moveCard(index ? 1 : -1))
})

let touchStart
track.addEventListener('touchstart', (event) => {
  touchStart = event.touches[0]
}, { passive: true })

track.addEventListener('touchend', (event) => {
  if (!touchStart) return
  const x = event.changedTouches[0].clientX - touchStart.clientX
  const y = event.changedTouches[0].clientY - touchStart.clientY
  if (Math.abs(x) > 40 && Math.abs(x) > Math.abs(y) * 1.4) moveCard(x < 0 ? 1 : -1)
  touchStart = null
}, { passive: true })

window.addEventListener('scroll', scheduleUpdate, { passive: true })
window.addEventListener('resize', measureScenes)
window.addEventListener('pageshow', measureScenes)
reducedMotion.addEventListener('change', measureScenes)
document.fonts.ready.then(measureScenes)
measureScenes()
