import type { Game } from './game'
import type { Renderer } from './renderer'
import type { Sfx } from './audio'
import { COLORS, PIECE_TYPES, SHAPES } from './pieces'

const DAS = 140
const ARR = 35

const $ = <T extends HTMLElement = HTMLElement>(sel: string): T => document.querySelector<T>(sel)!

export interface Ui {
  update(now: number): void
}

export function initUi(game: Game, renderer: Renderer, sfx: Sfx): Ui {
  const scoreEl = $('#score')
  const levelEl = $('#level')
  const linesEl = $('#lines')
  const timeEl = $('#time')
  const piecesEl = $('#pieces')
  const bestEl = $('#best')
  const overlay = $('#overlay')
  const overlayTitle = $('#overlayTitle')
  const overlaySub = $('#overlaySub')
  const overlayBtn = $('#overlayBtn')
  const popupsEl = $('#popups')
  const soundBtn = $('#soundBtn')

  let high = Number(localStorage.getItem('tetra.high') ?? 0)
  let lastSecond = -1

  const fmt = (n: number): string => String(n).padStart(7, '0')
  const fmtTime = (ms: number): string => {
    const s = Math.floor(ms / 1000)
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
  }

  bestEl.textContent = fmt(high)

  function pop(el: HTMLElement): void {
    el.classList.remove('bump')
    void el.offsetWidth
    el.classList.add('bump')
  }

  function popup(text: string, cls = ''): void {
    const el = document.createElement('div')
    el.className = `popup ${cls}`.trim()
    el.textContent = text
    el.style.setProperty('--dx', `${Math.round((Math.random() - 0.5) * 44)}px`)
    popupsEl.appendChild(el)
    el.addEventListener('animationend', () => el.remove())
  }

  function showOverlay(title: string, sub: string, btn: string): void {
    overlayTitle.textContent = title
    overlaySub.innerHTML = sub
    overlayBtn.textContent = btn
    overlay.classList.remove('hidden')
  }

  function hideOverlay(): void {
    overlay.classList.add('hidden')
  }

  function showMenu(): void {
    showOverlay(
      'TETRA',
      'Stack the falling tetrominoes.<br>Clear lines to score &mdash; four at once is a <b>TETRIS</b>.',
      'START GAME',
    )
  }

  function startGame(): void {
    game.start()
    scoreEl.textContent = fmt(0)
    levelEl.textContent = '1'
    linesEl.textContent = '0'
    piecesEl.textContent = '0'
    timeEl.textContent = '0:00'
    lastSecond = -1
    hideOverlay()
    sfx.unlock()
  }

  function togglePause(): void {
    if (game.pause()) {
      showOverlay('PAUSED', 'Take a breath &mdash; the stack will wait.', 'RESUME')
    } else if (game.resume()) {
      hideOverlay()
    }
  }

  showMenu()

  overlayBtn.addEventListener('click', () => {
    overlayBtn.blur()
    if (game.state === 'paused') {
      game.resume()
      hideOverlay()
    } else {
      startGame()
    }
  })

  game.events = {
    score: (delta, total) => {
      scoreEl.textContent = fmt(total)
      if (delta >= 100) pop(scoreEl)
    },
    lines: total => {
      linesEl.textContent = String(total)
    },
    level: lv => {
      levelEl.textContent = String(lv)
      popup(`LEVEL ${lv}`, 'level')
      sfx.levelUp()
    },
    clear: info => {
      renderer.burst(info.cells)
      const names = ['', 'SINGLE', 'DOUBLE', 'TRIPLE', 'TETRIS!']
      popup(`${names[info.count]} +${info.score}`, info.count === 4 ? 'tetris' : 'clear')
      if (info.b2b) popup('BACK-TO-BACK', 'b2b')
      if (info.combo > 0) popup(`COMBO ×${info.combo + 1}`, 'combo')
      if (info.count === 4) renderer.shake()
      sfx.clear(info.count)
    },
    lock: () => sfx.lock(),
    move: () => sfx.move(),
    rotate: () => sfx.rotate(),
    hardDrop: dist => {
      sfx.hardDrop()
      if (dist > 2) renderer.shake()
    },
    holdChanged: () => sfx.hold(),
    gameOver: stats => {
      const isBest = stats.score > high
      if (isBest) {
        high = stats.score
        localStorage.setItem('tetra.high', String(high))
        bestEl.textContent = fmt(high)
        pop(bestEl)
      }
      showOverlay(
        'GAME OVER',
        `SCORE ${fmt(stats.score)}<br>LINES ${stats.lines} &middot; LEVEL ${stats.level} &middot; ${fmtTime(stats.time)}` +
          (isBest ? '<br><span class="newbest">NEW BEST!</span>' : ''),
        'PLAY AGAIN',
      )
      sfx.gameOver()
    },
  }

  const heldDirs: (-1 | 1)[] = []
  let dirPressedAt = 0
  let lastArrAt = 0

  function pressDir(d: -1 | 1): void {
    heldDirs.push(d)
    dirPressedAt = performance.now()
    lastArrAt = 0
    game.move(d)
  }

  function releaseDir(d: -1 | 1): void {
    const i = heldDirs.lastIndexOf(d)
    if (i >= 0) heldDirs.splice(i, 1)
    if (heldDirs.length > 0) {
      dirPressedAt = performance.now()
      lastArrAt = 0
    }
  }

  window.addEventListener('keydown', e => {
    const code = e.code
    if (['ArrowLeft', 'ArrowRight', 'ArrowDown', 'ArrowUp', 'Space'].includes(code)) {
      e.preventDefault()
    }
    if (e.repeat) return
    switch (code) {
      case 'ArrowLeft':
        pressDir(-1)
        break
      case 'ArrowRight':
        pressDir(1)
        break
      case 'ArrowDown':
        game.softDropping = true
        break
      case 'ArrowUp':
      case 'KeyX':
        game.rotate(1)
        break
      case 'KeyZ':
        game.rotate(-1)
        break
      case 'Space':
        game.hardDrop()
        break
      case 'KeyC':
      case 'ShiftLeft':
      case 'ShiftRight':
        game.holdPiece()
        break
      case 'KeyP':
      case 'Escape':
        togglePause()
        break
      case 'KeyM':
        toggleSound()
        break
      case 'KeyR':
        if (game.state !== 'menu') startGame()
        break
      case 'Enter':
        if (game.state === 'paused') {
          game.resume()
          hideOverlay()
        } else if (game.state !== 'playing' && game.state !== 'clearing') {
          startGame()
        }
        break
    }
  })

  window.addEventListener('keyup', e => {
    switch (e.code) {
      case 'ArrowLeft':
        releaseDir(-1)
        break
      case 'ArrowRight':
        releaseDir(1)
        break
      case 'ArrowDown':
        game.softDropping = false
        break
    }
  })

  function update(now: number): void {
    const d = heldDirs[heldDirs.length - 1]
    if (
      d !== undefined &&
      game.state === 'playing' &&
      now - dirPressedAt >= DAS &&
      now - lastArrAt >= ARR
    ) {
      lastArrAt = now
      game.move(d)
    }
    if (game.state === 'playing' || game.state === 'clearing') {
      const sec = Math.floor(game.elapsed / 1000)
      if (sec !== lastSecond) {
        lastSecond = sec
        timeEl.textContent = fmtTime(game.elapsed)
        piecesEl.textContent = String(game.pieces)
      }
    }
  }

  document.querySelectorAll<HTMLButtonElement>('.touch button').forEach(btn => {
    const act = btn.dataset.act as string
    let repeat: number | undefined
    let delay: number | undefined
    const fire = (): void => {
      switch (act) {
        case 'left':
          game.move(-1)
          break
        case 'right':
          game.move(1)
          break
        case 'rotateL':
          game.rotate(-1)
          break
        case 'rotateR':
          game.rotate(1)
          break
        case 'hardDrop':
          game.hardDrop()
          break
        case 'hold':
          game.holdPiece()
          break
      }
    }
    btn.addEventListener('pointerdown', e => {
      e.preventDefault()
      btn.setPointerCapture(e.pointerId)
      if (act === 'down') {
        game.softDropping = true
        return
      }
      fire()
      if (act === 'left' || act === 'right') {
        delay = window.setTimeout(() => {
          repeat = window.setInterval(fire, ARR)
        }, DAS)
      }
    })
    const stop = (): void => {
      window.clearTimeout(delay)
      window.clearInterval(repeat)
      repeat = undefined
      delay = undefined
      if (act === 'down') game.softDropping = false
    }
    btn.addEventListener('pointerup', stop)
    btn.addEventListener('pointercancel', stop)
    btn.addEventListener('contextmenu', e => e.preventDefault())
  })

  function renderSoundBtn(): void {
    soundBtn.textContent = sfx.muted ? 'SND·OFF' : 'SND·ON'
  }

  function toggleSound(): void {
    sfx.toggle()
    renderSoundBtn()
  }

  soundBtn.addEventListener('click', () => {
    toggleSound()
    soundBtn.blur()
  })
  renderSoundBtn()

  function spawnDrifters(): void {
    const host = $('#drifters')
    for (let i = 0; i < 12; i++) {
      const type = PIECE_TYPES[i % PIECE_TYPES.length]
      const el = document.createElement('div')
      el.className = 'drifter'
      el.style.color = COLORS[type]
      el.style.setProperty('--x', `${Math.round(Math.random() * 96)}vw`)
      el.style.setProperty('--dur', `${Math.round(28 + Math.random() * 40)}s`)
      el.style.setProperty('--delay', `${Math.round(-Math.random() * 60)}s`)
      el.style.setProperty('--s', (0.5 + Math.random()).toFixed(2))
      el.style.setProperty('--rot', `${Math.random() > 0.5 ? 360 : -360}deg`)
      el.style.setProperty('--o', (0.05 + Math.random() * 0.08).toFixed(3))
      for (const [cx, cy] of SHAPES[type][0]) {
        const cellEl = document.createElement('i')
        cellEl.style.transform = `translate(${cx * 100}%, ${cy * 100}%)`
        el.appendChild(cellEl)
      }
      host.appendChild(el)
    }
  }
  spawnDrifters()

  return { update }
}
