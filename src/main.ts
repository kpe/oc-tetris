import { Game } from './game'
import { Renderer } from './renderer'
import { Sfx } from './audio'
import { initUi } from './ui'
import { registerSW } from 'virtual:pwa-register'
import './style.css'

interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

const game = new Game()
const renderer = new Renderer(
  document.querySelector<HTMLCanvasElement>('#boardCanvas')!,
  document.querySelector<HTMLCanvasElement>('#holdCanvas')!,
  document.querySelector<HTMLCanvasElement>('#nextCanvas')!,
)
const sfx = new Sfx()
const ui = initUi(game, renderer, sfx)

let last = performance.now()
function frame(now: number): void {
  const dt = Math.min(now - last, 100)
  last = now
  game.update(dt)
  ui.update(now)
  renderer.draw(game, dt)
  requestAnimationFrame(frame)
}
requestAnimationFrame(frame)

const installBtn = document.querySelector<HTMLButtonElement>('#installBtn')!
let installEvent: BeforeInstallPromptEvent | null = null
const isStandalone =
  matchMedia('(display-mode: standalone)').matches ||
  (navigator as Navigator & { standalone?: boolean }).standalone === true

window.addEventListener('beforeinstallprompt', e => {
  e.preventDefault()
  installEvent = e as BeforeInstallPromptEvent
  if (!isStandalone) installBtn.hidden = false
})

installBtn.addEventListener('click', async () => {
  if (!installEvent) return
  installBtn.hidden = true
  await installEvent.prompt()
  await installEvent.userChoice
  installEvent = null
})

window.addEventListener('appinstalled', () => {
  installBtn.hidden = true
})

const toast = document.querySelector<HTMLElement>('#toast')!
const toastMsg = document.querySelector<HTMLElement>('#toastMsg')!
const toastBtn = document.querySelector<HTMLButtonElement>('#toastBtn')!
let toastTimer = 0

function hideToast(): void {
  toast.classList.remove('show')
}

function showToast(msg: string, btnLabel?: string, onBtn?: () => void): void {
  toastMsg.textContent = msg
  if (btnLabel && onBtn) {
    toastBtn.textContent = btnLabel
    toastBtn.hidden = false
    toastBtn.onclick = () => {
      onBtn()
      hideToast()
    }
  } else {
    toastBtn.hidden = true
  }
  toast.classList.add('show')
  window.clearTimeout(toastTimer)
  toastTimer = window.setTimeout(hideToast, 5000)
}

const updateSW = registerSW({
  onNeedRefresh() {
    showToast('New version ready', 'RELOAD', () => void updateSW(true))
  },
  onOfflineReady() {
    showToast('TETRA is ready to play offline')
  },
})
