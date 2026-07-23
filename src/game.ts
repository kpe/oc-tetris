import { Bag, COLORS, KICKS_I, KICKS_JLSTZ, SHAPES, type PieceType } from './pieces'

export const COLS = 10
export const ROWS = 20

const LOCK_DELAY = 500
const MAX_LOCK_RESETS = 15
const CLEAR_TIME = 320
const BASE_SCORE = [0, 100, 300, 500, 800]

export type GameState = 'menu' | 'playing' | 'clearing' | 'paused' | 'over'

export interface ActivePiece {
  type: PieceType
  rot: number
  x: number
  y: number
}

export interface ClearInfo {
  count: number
  score: number
  b2b: boolean
  combo: number
  cells: { x: number; y: number; color: string }[]
}

export interface Stats {
  score: number
  lines: number
  level: number
  pieces: number
  time: number
}

export interface GameEvents {
  score(delta: number, total: number): void
  lines(total: number): void
  level(level: number): void
  clear(info: ClearInfo): void
  lock(): void
  move(): void
  rotate(): void
  hardDrop(distance: number): void
  holdChanged(held: PieceType | null): void
  gameOver(stats: Stats): void
}

const makeBoard = (): (PieceType | null)[][] =>
  Array.from({ length: ROWS }, () => Array<PieceType | null>(COLS).fill(null))

export class Game {
  board = makeBoard()
  state: GameState = 'menu'
  current: ActivePiece | null = null
  hold: PieceType | null = null
  canHold = true
  bag = new Bag()
  score = 0
  lines = 0
  level = 1
  combo = -1
  b2b = false
  pieces = 0
  elapsed = 0
  softDropping = false
  events: Partial<GameEvents> = {}

  private gravityAcc = 0
  private lockTimer = 0
  private lockResets = 0
  private clearTimer = 0
  private clearingRows: number[] = []
  private pausedFrom: GameState = 'playing'

  get dropInterval(): number {
    return Math.pow(0.8 - (this.level - 1) * 0.007, this.level - 1) * 1000
  }

  get rowsClearing(): number[] {
    return this.clearingRows
  }

  get clearProgress(): number {
    return 1 - Math.max(0, this.clearTimer) / CLEAR_TIME
  }

  get stackTop(): number {
    for (let r = 0; r < ROWS; r++) {
      if (this.board[r].some(c => c !== null)) return r
    }
    return ROWS
  }

  start(): void {
    this.board = makeBoard()
    this.bag = new Bag()
    this.score = 0
    this.lines = 0
    this.level = 1
    this.combo = -1
    this.b2b = false
    this.pieces = 0
    this.elapsed = 0
    this.hold = null
    this.canHold = true
    this.softDropping = false
    this.clearingRows = []
    this.gravityAcc = 0
    this.lockTimer = 0
    this.lockResets = 0
    this.state = 'playing'
    this.spawnNext()
  }

  pause(): boolean {
    if (this.state !== 'playing' && this.state !== 'clearing') return false
    this.pausedFrom = this.state
    this.state = 'paused'
    return true
  }

  resume(): boolean {
    if (this.state !== 'paused') return false
    this.state = this.pausedFrom
    return true
  }

  update(dt: number): void {
    if (this.state === 'playing') {
      this.elapsed += dt
      this.updateGravity(dt)
    } else if (this.state === 'clearing') {
      this.clearTimer -= dt
      if (this.clearTimer <= 0) this.finishClear()
    }
  }

  collides(type: PieceType, rot: number, x: number, y: number): boolean {
    for (const [cx, cy] of SHAPES[type][rot]) {
      const bx = x + cx
      const by = y + cy
      if (bx < 0 || bx >= COLS || by >= ROWS) return true
      if (by >= 0 && this.board[by][bx] !== null) return true
    }
    return false
  }

  ghostY(): number {
    const c = this.current
    if (!c) return 0
    let y = c.y
    while (!this.collides(c.type, c.rot, c.x, y + 1)) y++
    return y
  }

  move(dir: -1 | 1): boolean {
    const c = this.current
    if (this.state !== 'playing' || !c) return false
    if (this.collides(c.type, c.rot, c.x + dir, c.y)) return false
    c.x += dir
    this.afterShift()
    this.events.move?.()
    return true
  }

  rotate(dir: -1 | 1): boolean {
    const c = this.current
    if (this.state !== 'playing' || !c) return false
    if (c.type === 'O') {
      this.events.rotate?.()
      return true
    }
    const to = (c.rot + dir + 4) % 4
    const table = c.type === 'I' ? KICKS_I : KICKS_JLSTZ
    for (const [kx, ky] of table[`${c.rot}>${to}`]) {
      if (!this.collides(c.type, to, c.x + kx, c.y + ky)) {
        c.rot = to
        c.x += kx
        c.y += ky
        this.afterShift()
        this.events.rotate?.()
        return true
      }
    }
    return false
  }

  hardDrop(): number {
    const c = this.current
    if (this.state !== 'playing' || !c) return 0
    let dist = 0
    while (!this.collides(c.type, c.rot, c.x, c.y + 1)) {
      c.y++
      dist++
    }
    if (dist > 0) this.addScore(dist * 2)
    this.events.hardDrop?.(dist)
    this.lockPiece()
    return dist
  }

  holdPiece(): void {
    const c = this.current
    if (this.state !== 'playing' || !c || !this.canHold) return
    const prev = this.hold
    this.hold = c.type
    this.canHold = false
    if (prev) this.spawnType(prev)
    else this.spawnNext()
    this.events.holdChanged?.(this.hold)
  }

  private grounded(): boolean {
    const c = this.current
    return c !== null && this.collides(c.type, c.rot, c.x, c.y + 1)
  }

  private updateGravity(dt: number): void {
    const c = this.current
    if (!c) return
    const interval = this.softDropping ? Math.min(this.dropInterval, 40) : this.dropInterval
    this.gravityAcc += dt
    while (this.gravityAcc >= interval) {
      this.gravityAcc -= interval
      if (this.grounded()) {
        this.gravityAcc = 0
        break
      }
      c.y++
      if (this.softDropping) this.addScore(1)
      this.lockResets = 0
    }
    if (this.grounded()) {
      this.lockTimer += dt
      if (this.lockTimer >= LOCK_DELAY) this.lockPiece()
    } else {
      this.lockTimer = 0
    }
  }

  private afterShift(): void {
    if (this.grounded() && this.lockResets < MAX_LOCK_RESETS) {
      this.lockTimer = 0
      this.lockResets++
    }
  }

  private spawnNext(): void {
    this.spawnType(this.bag.take())
  }

  private spawnType(type: PieceType): void {
    const piece: ActivePiece = { type, rot: 0, x: type === 'O' ? 4 : 3, y: -1 }
    this.current = piece
    this.gravityAcc = 0
    this.lockTimer = 0
    this.lockResets = 0
    if (this.collides(type, 0, piece.x, piece.y)) this.gameOver()
  }

  private lockPiece(): void {
    const c = this.current
    if (!c) return
    this.current = null
    let allAbove = true
    for (const [cx, cy] of SHAPES[c.type][c.rot]) {
      const bx = c.x + cx
      const by = c.y + cy
      if (by < 0) continue
      this.board[by][bx] = c.type
      allAbove = false
    }
    this.pieces++
    this.events.lock?.()
    if (allAbove) {
      this.gameOver()
      return
    }
    const full: number[] = []
    for (let r = 0; r < ROWS; r++) {
      if (this.board[r].every(cell => cell !== null)) full.push(r)
    }
    if (full.length > 0) {
      this.beginClear(full)
    } else {
      this.combo = -1
      this.spawnNext()
    }
  }

  private beginClear(rows: number[]): void {
    const n = rows.length
    this.combo++
    const isTetris = n === 4
    const b2b = isTetris && this.b2b
    this.b2b = isTetris
    let pts = BASE_SCORE[n] * this.level
    if (b2b) pts = Math.floor(pts * 1.5)
    if (this.combo > 0) pts += 50 * this.combo * this.level

    const cells: ClearInfo['cells'] = []
    for (const r of rows) {
      for (let c = 0; c < COLS; c++) {
        const t = this.board[r][c]
        if (t) cells.push({ x: c, y: r, color: COLORS[t] })
      }
    }

    this.addScore(pts)
    this.lines += n
    this.events.lines?.(this.lines)
    this.events.clear?.({ count: n, score: pts, b2b, combo: this.combo, cells })

    const newLevel = Math.floor(this.lines / 10) + 1
    if (newLevel > this.level) {
      this.level = newLevel
      this.events.level?.(newLevel)
    }

    this.clearingRows = rows
    this.clearTimer = CLEAR_TIME
    this.state = 'clearing'
  }

  private finishClear(): void {
    const rows = new Set(this.clearingRows)
    this.board = this.board.filter((_, r) => !rows.has(r))
    while (this.board.length < ROWS) {
      this.board.unshift(Array<PieceType | null>(COLS).fill(null))
    }
    this.clearingRows = []
    this.state = 'playing'
    this.spawnNext()
  }

  private addScore(delta: number): void {
    this.score += delta
    this.events.score?.(delta, this.score)
  }

  private gameOver(): void {
    this.state = 'over'
    this.events.gameOver?.({
      score: this.score,
      lines: this.lines,
      level: this.level,
      pieces: this.pieces,
      time: this.elapsed,
    })
  }
}
