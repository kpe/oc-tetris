const STORAGE_KEY = 'tetra.muted'

export class Sfx {
  muted = localStorage.getItem(STORAGE_KEY) === '1'

  private ctx: AudioContext | null = null
  private master: GainNode | null = null

  unlock(): void {
    this.ensure()
  }

  toggle(): void {
    this.muted = !this.muted
    localStorage.setItem(STORAGE_KEY, this.muted ? '1' : '0')
  }

  private ensure(): AudioContext | null {
    if (typeof AudioContext === 'undefined') return null
    if (!this.ctx) {
      this.ctx = new AudioContext()
      this.master = this.ctx.createGain()
      this.master.gain.value = 0.4
      this.master.connect(this.ctx.destination)
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume()
    return this.ctx
  }

  private tone(
    freq: number,
    dur: number,
    type: OscillatorType = 'square',
    vol = 0.12,
    delay = 0,
    slideTo?: number,
  ): void {
    if (this.muted) return
    const ctx = this.ensure()
    if (!ctx || !this.master) return
    const t0 = ctx.currentTime + delay
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.type = type
    osc.frequency.setValueAtTime(freq, t0)
    if (slideTo !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), t0 + dur)
    }
    gain.gain.setValueAtTime(vol, t0)
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur)
    osc.connect(gain)
    gain.connect(this.master)
    osc.start(t0)
    osc.stop(t0 + dur + 0.05)
  }

  private thud(dur = 0.09, vol = 0.3, delay = 0): void {
    if (this.muted) return
    const ctx = this.ensure()
    if (!ctx || !this.master) return
    const t0 = ctx.currentTime + delay
    const len = Math.max(1, Math.floor(ctx.sampleRate * dur))
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate)
    const data = buffer.getChannelData(0)
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len)
    const src = ctx.createBufferSource()
    src.buffer = buffer
    const filter = ctx.createBiquadFilter()
    filter.type = 'lowpass'
    filter.frequency.value = 900
    const gain = ctx.createGain()
    gain.gain.setValueAtTime(vol, t0)
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur)
    src.connect(filter)
    filter.connect(gain)
    gain.connect(this.master)
    src.start(t0)
  }

  move(): void {
    this.tone(190, 0.045, 'square', 0.05)
  }

  rotate(): void {
    this.tone(300, 0.07, 'square', 0.09, 0, 430)
  }

  lock(): void {
    this.tone(150, 0.07, 'triangle', 0.14)
  }

  hold(): void {
    this.tone(500, 0.08, 'sine', 0.12, 0, 760)
  }

  hardDrop(): void {
    this.thud(0.08, 0.32)
    this.tone(95, 0.09, 'triangle', 0.16, 0, 55)
  }

  clear(n: number): void {
    if (n === 4) {
      ;[523, 659, 784, 1047, 1319].forEach((f, i) => this.tone(f, 0.14, 'square', 0.11, i * 0.055))
      this.thud(0.14, 0.24, 0.02)
    } else {
      ;[523, 659, 784].forEach((f, i) => this.tone(f, 0.11, 'square', 0.1, i * 0.06))
    }
  }

  levelUp(): void {
    ;[392, 523, 659, 784, 1047].forEach((f, i) => this.tone(f, 0.12, 'triangle', 0.13, i * 0.07))
  }

  gameOver(): void {
    ;[440, 370, 311, 262, 220].forEach((f, i) => this.tone(f, 0.22, 'sawtooth', 0.08, i * 0.16))
  }
}
