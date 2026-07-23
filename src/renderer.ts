import { COLS, ROWS, type Game } from './game'
import { COLORS, SHAPES, type PieceType } from './pieces'

interface Particle {
  x: number
  y: number
  vx: number
  vy: number
  life: number
  max: number
  size: number
  color: string
}

const SHAKE_TIME = 220

export class Renderer {
  private ctx: CanvasRenderingContext2D
  private holdCtx: CanvasRenderingContext2D
  private nextCtx: CanvasRenderingContext2D
  private cell = 20
  private offX = 0
  private dpr = 1
  private particles: Particle[] = []
  private shakeT = 0
  private reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches

  constructor(
    private boardCanvas: HTMLCanvasElement,
    private holdCanvas: HTMLCanvasElement,
    private nextCanvas: HTMLCanvasElement,
  ) {
    this.ctx = boardCanvas.getContext('2d')!
    this.holdCtx = holdCanvas.getContext('2d')!
    this.nextCtx = nextCanvas.getContext('2d')!
    const ro = new ResizeObserver(() => this.resize())
    ro.observe(boardCanvas)
    ro.observe(holdCanvas)
    ro.observe(nextCanvas)
    this.resize()
  }

  burst(cells: { x: number; y: number; color: string }[]): void {
    const cell = this.cell
    for (const c of cells) {
      for (let i = 0; i < 3; i++) {
        const life = 420 + Math.random() * 380
        this.particles.push({
          x: this.offX + (c.x + 0.5) * cell,
          y: (c.y + 0.5) * cell,
          vx: (Math.random() - 0.5) * 0.28 * this.dpr,
          vy: -(Math.random() * 0.22 + 0.06) * this.dpr,
          life,
          max: life,
          size: cell * (0.1 + Math.random() * 0.14),
          color: c.color,
        })
      }
    }
    if (this.particles.length > 420) this.particles.splice(0, this.particles.length - 420)
  }

  shake(): void {
    if (!this.reduceMotion) this.shakeT = SHAKE_TIME
  }

  draw(game: Game, dt: number): void {
    const ctx = this.ctx
    const cv = this.boardCanvas
    ctx.clearRect(0, 0, cv.width, cv.height)
    ctx.save()
    if (this.shakeT > 0) {
      this.shakeT = Math.max(0, this.shakeT - dt)
      const k = (this.shakeT / SHAKE_TIME) * 5 * this.dpr
      ctx.translate((Math.random() - 0.5) * 2 * k, (Math.random() - 0.5) * 2 * k)
    }
    this.drawGrid()
    this.drawStack(game)
    if (game.state === 'clearing') this.drawClearFlash(game)
    const c = game.current
    if (c && game.state !== 'over' && game.state !== 'menu') {
      this.drawGhost(game)
      for (const [cx, cy] of SHAPES[c.type][c.rot]) {
        if (c.y + cy >= 0) this.drawCell(this.ctx, c.x + cx, c.y + cy, COLORS[c.type], true)
      }
    }
    this.drawParticles(dt)
    this.drawDanger(game)
    ctx.restore()
    this.drawHold(game)
    this.drawNext(game)
  }

  private sizeCanvas(cv: HTMLCanvasElement): number {
    const dpr = Math.min(window.devicePixelRatio || 1, 2)
    const w = Math.max(1, Math.round(cv.clientWidth * dpr))
    const h = Math.max(1, Math.round(cv.clientHeight * dpr))
    if (cv.width !== w || cv.height !== h) {
      cv.width = w
      cv.height = h
    }
    return dpr
  }

  private resize(): void {
    this.dpr = this.sizeCanvas(this.boardCanvas)
    this.sizeCanvas(this.holdCanvas)
    this.sizeCanvas(this.nextCanvas)
    this.cell = Math.min(this.boardCanvas.width / COLS, this.boardCanvas.height / ROWS)
    this.offX = (this.boardCanvas.width - this.cell * COLS) / 2
  }

  private drawGrid(): void {
    const ctx = this.ctx
    const { cell, offX } = this
    ctx.fillStyle = 'rgba(148, 190, 255, 0.028)'
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        if ((r + c) % 2 === 0) ctx.fillRect(offX + c * cell, r * cell, cell, cell)
      }
    }
    ctx.strokeStyle = 'rgba(148, 190, 255, 0.05)'
    ctx.lineWidth = 1
    ctx.beginPath()
    for (let c = 1; c < COLS; c++) {
      ctx.moveTo(offX + c * cell + 0.5, 0)
      ctx.lineTo(offX + c * cell + 0.5, ROWS * cell)
    }
    for (let r = 1; r < ROWS; r++) {
      ctx.moveTo(offX, r * cell + 0.5)
      ctx.lineTo(offX + COLS * cell, r * cell + 0.5)
    }
    ctx.stroke()
  }

  private drawStack(game: Game): void {
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        const t = game.board[r][c]
        if (t) this.drawCell(this.ctx, c, r, COLORS[t])
      }
    }
  }

  private drawCell(
    ctx: CanvasRenderingContext2D,
    gx: number,
    gy: number,
    color: string,
    glow = false,
  ): void {
    this.drawCellAt(ctx, this.offX + gx * this.cell, gy * this.cell, this.cell, color, glow)
  }

  private drawCellAt(
    ctx: CanvasRenderingContext2D,
    px: number,
    py: number,
    size: number,
    color: string,
    glow = false,
  ): void {
    const pad = size * 0.07
    const s = size - pad * 2
    const rad = size * 0.16
    ctx.save()
    if (glow) {
      ctx.shadowColor = color
      ctx.shadowBlur = size * 0.45
    }
    ctx.fillStyle = color
    ctx.beginPath()
    ctx.roundRect(px + pad, py + pad, s, s, rad)
    ctx.fill()
    ctx.shadowBlur = 0
    ctx.fillStyle = 'rgba(255, 255, 255, 0.25)'
    ctx.beginPath()
    ctx.roundRect(px + pad + s * 0.1, py + pad + s * 0.08, s * 0.8, s * 0.3, rad * 0.7)
    ctx.fill()
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.4)'
    ctx.lineWidth = Math.max(1, size * 0.04)
    ctx.beginPath()
    ctx.roundRect(px + pad, py + pad, s, s, rad)
    ctx.stroke()
    ctx.restore()
  }

  private drawGhost(game: Game): void {
    const c = game.current!
    const gy = game.ghostY()
    if (gy <= c.y) return
    const ctx = this.ctx
    const cell = this.cell
    ctx.save()
    ctx.globalAlpha = 0.4
    ctx.strokeStyle = COLORS[c.type]
    ctx.lineWidth = Math.max(1.5, cell * 0.07)
    for (const [cx, cy] of SHAPES[c.type][c.rot]) {
      const y = gy + cy
      if (y < 0) continue
      const pad = cell * 0.12
      ctx.beginPath()
      ctx.roundRect(
        this.offX + (c.x + cx) * cell + pad,
        y * cell + pad,
        cell - pad * 2,
        cell - pad * 2,
        cell * 0.16,
      )
      ctx.stroke()
    }
    ctx.restore()
  }

  private drawClearFlash(game: Game): void {
    const ctx = this.ctx
    const alpha = Math.abs(Math.sin(game.clearProgress * Math.PI * 2.5)) * 0.85
    ctx.fillStyle = `rgba(255, 255, 255, ${alpha})`
    for (const r of game.rowsClearing) {
      ctx.fillRect(this.offX, r * this.cell, COLS * this.cell, this.cell)
    }
  }

  private drawDanger(game: Game): void {
    if (game.state === 'menu' || game.state === 'over') return
    const top = game.stackTop
    if (top > 5) return
    const severity = 1 - top / 5
    const pulse = 0.5 + 0.5 * Math.sin(performance.now() / 180)
    const grad = this.ctx.createLinearGradient(0, 0, 0, this.cell * 7)
    grad.addColorStop(0, `rgba(255, 60, 80, ${0.16 * severity * (0.6 + 0.4 * pulse)})`)
    grad.addColorStop(1, 'rgba(255, 60, 80, 0)')
    this.ctx.fillStyle = grad
    this.ctx.fillRect(this.offX, 0, COLS * this.cell, this.cell * 7)
  }

  private drawParticles(dt: number): void {
    const ctx = this.ctx
    const g = 0.0011 * this.dpr
    this.particles = this.particles.filter(p => (p.life -= dt) > 0)
    for (const p of this.particles) {
      p.vy += g * dt
      p.x += p.vx * dt
      p.y += p.vy * dt
      ctx.globalAlpha = Math.max(0, p.life / p.max)
      ctx.fillStyle = p.color
      ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size)
    }
    ctx.globalAlpha = 1
  }

  private drawHold(game: Game): void {
    const cv = this.holdCanvas
    this.holdCtx.clearRect(0, 0, cv.width, cv.height)
    if (game.hold) this.drawMini(this.holdCtx, cv, game.hold, 0, 1, game.canHold ? 1 : 0.3)
  }

  private drawNext(game: Game): void {
    const cv = this.nextCanvas
    this.nextCtx.clearRect(0, 0, cv.width, cv.height)
    const upcoming = game.bag.peek(3)
    for (let i = 0; i < upcoming.length; i++) {
      this.drawMini(this.nextCtx, cv, upcoming[i], i, 3, i === 0 ? 1 : 0.6 - i * 0.12)
    }
  }

  private drawMini(
    ctx: CanvasRenderingContext2D,
    cv: HTMLCanvasElement,
    type: PieceType,
    index: number,
    total: number,
    alpha: number,
  ): void {
    const slotH = cv.height / total
    const cells = SHAPES[type][0]
    let minX = 9
    let maxX = 0
    let minY = 9
    let maxY = 0
    for (const [x, y] of cells) {
      minX = Math.min(minX, x)
      maxX = Math.max(maxX, x)
      minY = Math.min(minY, y)
      maxY = Math.max(maxY, y)
    }
    const w = maxX - minX + 1
    const h = maxY - minY + 1
    const cell = Math.min(cv.width / 5.2, slotH / 3.4)
    const ox = (cv.width - w * cell) / 2 - minX * cell
    const oy = index * slotH + (slotH - h * cell) / 2 - minY * cell
    ctx.save()
    ctx.globalAlpha = alpha
    for (const [x, y] of cells) {
      this.drawCellAt(ctx, ox + x * cell, oy + y * cell, cell, COLORS[type])
    }
    ctx.restore()
  }
}
