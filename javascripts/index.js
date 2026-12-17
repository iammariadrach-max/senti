const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)')
const mobile = window.matchMedia('(max-width: 767px)')
const menuButton = document.querySelector('.menu-button')
const header = document.querySelector('.home-sections')

requestAnimationFrame(() => document.documentElement.classList.add('ready'))

function limit(number) {
  return Math.min(1, Math.max(0, number))
}

function toggleMenu(open) {
  menuButton.setAttribute('aria-expanded', open)
  menuButton.setAttribute('aria-label', open ? 'Закрыть меню' : 'Открыть меню')
}

menuButton.addEventListener('click', () => {
  toggleMenu(menuButton.getAttribute('aria-expanded') !== 'true')
})

document.addEventListener('click', (event) => {
  if (!menuButton.contains(event.target)) toggleMenu(false)
})

document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && menuButton.getAttribute('aria-expanded') === 'true') {
    toggleMenu(false)
    menuButton.focus()
  }
})

header.addEventListener('focusout', (event) => {
  if (!header.contains(event.relatedTarget)) toggleMenu(false)
})

mobile.addEventListener('change', () => toggleMenu(false))

const range = document.querySelector('#amount')
const sender = document.querySelector('.sender')
const receiver = document.querySelector('.receiver')

function changeAmount() {
  const value = Number(range.value)
  const difference = (value - 30) / 20
  const fill = (value - 10) / 40

  const offset = (0.5 - fill) * 22
  range.style.setProperty('--fill', 'calc(' + fill * 100 + '% + ' + offset + 'rem)')
  range.setAttribute('aria-valuetext', value + '%')
  document.querySelector('.share output').value = value + '%'
  sender.querySelector('span').textContent = 100 - value + '%'
  receiver.querySelector('span').textContent = value + '%'

  sender.style.setProperty('--size', 1 - difference * 0.21)
  receiver.style.setProperty('--size', 1 + difference * 0.29)
  sender.style.setProperty('--light', 1 - difference * 0.1)
  receiver.style.setProperty('--light', 1 + difference * 0.13)
}

range.addEventListener('input', changeAmount)
changeAmount()

function choosePlan(event) {
  // Здесь подключается оформление подписки на выбранный срок.
  const button = event.currentTarget
  const months = Number(button.dataset.months)
  button.dispatchEvent(new CustomEvent('senti:plan', { bubbles: true, detail: { months } }))
}

document.querySelectorAll('.plans button').forEach((button) => {
  button.addEventListener('click', choosePlan)
})

document.querySelectorAll('.faq button').forEach((button) => {
  const answer = document.getElementById(button.getAttribute('aria-controls'))

  button.addEventListener('click', () => {
    const open = button.getAttribute('aria-expanded') === 'true'
    button.setAttribute('aria-expanded', !open)
    answer.setAttribute('aria-hidden', open)
  })
})
