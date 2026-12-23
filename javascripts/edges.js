const edges = document.querySelectorAll('.blur')
const stretching = new Set()
const edgePalette = [[255, 234, 205], [255, 221, 213], [250, 216, 245], [220, 210, 251]]

const verticalPalette = [[255, 222, 105], ...edgePalette]

// Карта смещений работает только в узкой полосе у границы окна.
// Внутренний край остаётся на месте, внешний сильнее вытягивает изображение.
const ns = 'http://www.w3.org/2000/svg'
const lenses = document.createElementNS(ns, 'svg')
lenses.setAttribute('width', 0)
lenses.setAttribute('height', 0)
lenses.setAttribute('aria-hidden', 'true')
lenses.style.position = 'absolute'
document.body.prepend(lenses)

// В WebKit используем растяжение самих элементов и цветные тени букв.
const useLens = CSS.supports('backdrop-filter', 'url("#lens")') && /Chrome\//.test(navigator.userAgent)
function makeLens(edge, top) {
  const name = top ? 'lens-top' : 'lens-bottom'
  const depth = edge.getBoundingClientRect().height
  const filter = document.createElementNS(ns, 'filter')
  filter.id = name
  filter.setAttribute('color-interpolation-filters', 'sRGB')
  filter.setAttribute('x', '0')
  filter.setAttribute('y', '0')
  filter.setAttribute('width', '100%')
  filter.setAttribute('height', '100%')

  // В первом канале всегда 0.5, поэтому смещение по X равно нулю.
  const map = document.createElement('canvas')
  map.width = 2
  map.height = 256
  const ctx = map.getContext('2d')
  for (let y = 0; y < map.height; y++) {
    const t = top ? 1 - y / 255 : y / 255
    // Сначала растягиваем строку. Внешняя четверть полосы читает
    // те же пиксели в обратном порядке, формируя отражение.
    const fold = 0.12 * t * t + 0.75 * t ** 4.3
    const value = Math.round(127.5 + (top ? 1 : -1) * 127 * fold)
    ctx.fillStyle = 'rgb(128,' + value + ',128)'
    ctx.fillRect(0, y, 2, 1)
  }

  // Расширяем контур по вертикали. У каждого оттенка своя длина следа.
  function displace(factor, result) {
    return `<feDisplacementMap in="SourceGraphic" in2="vertical" xChannelSelector="R" yChannelSelector="G"
      scale="${depth * 2 * factor}" result="${result}" />`
  }
  let markup = `
    <feImage href="${map.toDataURL()}" preserveAspectRatio="none" x="0" y="0" width="${innerWidth}" height="${depth}"/>
    <feColorMatrix type="matrix" values="0 0 0 0 .5  0 1 0 0 0  0 0 0 0 0  0 0 0 1 0" result="vertical"/>
    ${displace(1, 'base')}`
  let previous = 'base'
  verticalPalette.forEach(([r, g, b], i) => {
    markup += `
      ${displace([0.82, 0.89, 0.95, 1.085, 1.16][i], 'sample' + i)}
      <feColorMatrix in="sample${i}" type="matrix" values="
        0 0 0 0 ${r / 255}
        0 0 0 0 ${g / 255}
        0 0 0 0 ${b / 255}
        -.25 -.875 -.125 1 0" result="color${i}"/>
      <feBlend in="${previous}" in2="color${i}" mode="multiply" result="layer${i}" />`
    previous = 'layer' + i
  })
  // Проявляем эффект только там, где отражение меняет контур.
  // На ровном фоне и плавных градиентах сохраняем исходные пиксели.
  filter.innerHTML = markup + `
    <feGaussianBlur in="${previous}" stdDeviation="0.42 1.06" edgeMode="duplicate" result="reflection"/>
    <feBlend in="SourceGraphic" in2="base" mode="difference" result="shift"/>
    <feBlend in="sample0" in2="sample${verticalPalette.length - 1}" mode="difference" result="fringe"/>
    <feBlend in="shift" in2="fringe" mode="lighten" result="contrast"/>
    <feColorMatrix in="contrast" type="matrix" values="
      0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  3 10 2 0 -.48" result="mask"/>
    <feGaussianBlur in="mask" stdDeviation="1.45" edgeMode="duplicate"/>
    <feComponentTransfer result="softMask">
      <feFuncA type="linear" slope="3.8"/>
    </feComponentTransfer>
    <feComposite in="reflection" in2="softMask" operator="in" result="detail"/>
    <feComposite in="detail" in2="SourceGraphic" operator="over"/>`
  lenses.append(filter)
  edge.style.setProperty('--lens', 'url("#' + name + '")')
  edge.classList.add('has-lens')
}

function resizeLenses() {
  if (!useLens || reducedMotion.matches) return
  lenses.replaceChildren()
  edges.forEach((edge, i) => makeLens(edge, i === 0))
}
resizeLenses()
window.addEventListener('resize', resizeLenses)
reducedMotion.addEventListener('change', resizeLenses)

// Наблюдаем за текстами и иллюстрациями, которые сейчас видны в окне.
const edgeObserver = new IntersectionObserver((entries) => {
  for (const entry of entries) {
    if (entry.isIntersecting) stretching.add(entry.target)
    else stretching.delete(entry.target)
  }
  if (typeof scheduleUpdate === 'function') scheduleUpdate()
}, { rootMargin: '200px 0px' })

const edgeElements = [
  'main h1', 'main h2', 'main h3', 'main p', '.hero__art',
  '.shell__art', '.pair', '.light .pearl', '.consent .pearl', '.steps article > div', '.faq__answer', '.share .pearl', '.share__control',
  '.story__labels button', '.story__ring', '.states__art', '.states__list button',
  '.feelings__controls', '.plans li', '.plans button', '.reviews blockquote',
  '.reviews img', '.reviews .stars', 'footer h2', 'footer .buy', '.footer__links'
]

if (!useLens) document.querySelectorAll(edgeElements.join(',')).forEach((el) => {
  if (!el.closest('.feelings__track') && !el.matches('.steps article > div *, .faq__answer *')) edgeObserver.observe(el)
})

function resetEdge(el) {
  el.style.removeProperty('scale')
  el.style.removeProperty('translate')
  el.style.removeProperty('text-shadow')
  el.style.removeProperty('-webkit-box-reflect')
}

function updateEdges(scroll, end) {
  const strength = reducedMotion.matches ? 0 : limit(scroll / 30)
  const bottomStrength = strength * limit((end - scroll) / 58)
  edges[0].style.opacity = strength
  edges[1].style.opacity = bottomStrength

  if (useLens) return

  // Считаем расстояние до края до применения растяжения.
  const slider = feelings.querySelector('.scene__inner').getBoundingClientRect()
  const settled = scenes[1].distance ? limit(1 - Math.abs(slider.top - scenes[1].top) / 100) : 0
  const depth = edges[0].offsetHeight
  const taper = 1 - settled * 0.45
  edges[0].style.scale = '1 ' + taper
  edges[1].style.scale = '1 ' + taper
  const positions = []
  stretching.forEach((el) => {
    const rect = el.getBoundingClientRect()
    const previous = parseFloat(el.style.translate.split(' ')[1]) || 0
    const center = rect.top + rect.height / 2 - previous
    const top = center < innerHeight / 2
    const distance = top ? center : innerHeight - center
    const size = el.offsetHeight ?? el.clientHeight
    const near = limit(1 - distance / (depth + size * 0.35))
    const effect = (1 - settled) * near * (top ? strength : bottomStrength)
    positions.push({ el, effect, size, distance, direction: top ? -1 : 1 })
  })

  for (const { el, effect, size, distance, direction } of positions) {
    if (!effect) {
      if (el.style.scale) resetEdge(el)
      continue
    }
    const stretch = Math.min(2.4, depth / Math.max(size, 1))
    const offset = effect * direction * (size > depth * 0.7 ? 0.76 : 1)
    el.style.textShadow = verticalPalette.map((rgb, i) => {
      const dy = [-4.8, -3.2, -1.7, 1.8, 3.6][i] * offset
      return '0 ' + dy + 'px ' + effect * 2.6 + 'px rgb(' + rgb.join(',') + ')'
    }).join(', ')
    const scale = 1 + stretch * effect * 0.75
    const shift = effect * depth * 0.12
    el.style.scale = '1 ' + scale
    el.style.translate = '0px ' + direction * shift + 'px'
    const gap = 2 * (distance - shift - depth * 0.385) / scale - size
    if (distance > 0 && size < depth * 1.9) {
      const area = direction < 0 ? 'above' : 'below'
      const fade = direction < 0 ? 'to bottom' : 'to top'
      el.style.webkitBoxReflect = area + ' ' + Math.max(0, gap) + 'px linear-gradient(' + fade + ', #000d, #0006)'
    } else {
      el.style.removeProperty('-webkit-box-reflect')
    }
  }
}
