// The microphone at 16 kHz, in pieces of 40 ms, for src/voice.ts. Adapted from TinyASR's demo (Apache-2.0,
// assets/tinyasr-license.txt). It takes the device's own rate, because some microphones give silence at another one.
class Mic extends AudioWorkletProcessor {
  constructor() {
    super()
    this.step = sampleRate / 16000
    this.at = 0
    this.before = 0
    this.smoothed = 0
    this.out = []
  }
  process([[sound]]) {
    if (!sound) return true
    const n = sound.length
    const smooth = new Float32Array(n)
    for (let i = 0; i < n; i++) {
      const left = i ? sound[i - 1] : this.before
      const right = i + 1 < n ? sound[i + 1] : sound[i]
      smooth[i] = this.step >= 2 ? (left + sound[i] + right) / 3 : sound[i]
    }
    let at = this.at
    for (; at < n - 1; at += this.step) {
      const i = Math.floor(at)
      const a = i < 0 ? this.smoothed : smooth[i]
      this.out.push(a + (smooth[i + 1] - a) * (at - i))
    }
    this.at = at - n
    this.before = sound[n - 1]
    this.smoothed = smooth[n - 1]
    if (this.out.length >= 640) {
      const piece = Float32Array.from(this.out)
      this.out = []
      this.port.postMessage(piece, [piece.buffer])
    }
    return true
  }
}
registerProcessor('mic', Mic)
