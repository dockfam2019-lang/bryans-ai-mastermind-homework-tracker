// Background sound for focus sessions, generated with Web Audio: no files, works offline.
export type SoundKind = 'off' | 'brown' | 'rain' | 'soft'
export const SOUNDS: { id: SoundKind; label: string }[] = [
  { id: 'off', label: 'No sound' }, { id: 'brown', label: 'Brown noise' }, { id: 'rain', label: 'Rain' }, { id: 'soft', label: 'Soft static' },
]
const KEY = 'studyboard-focus-sound'

export function savedSound(): SoundKind {
  try { const v = localStorage.getItem(KEY) as SoundKind | null; return v && SOUNDS.some((s) => s.id === v) ? v : 'off' } catch { return 'off' }
}
export function saveSound(k: SoundKind) { try { localStorage.setItem(KEY, k) } catch { /* ignore */ } }

let ctx: AudioContext | null = null
let playing: { kind: SoundKind; src: AudioBufferSourceNode; gain: GainNode } | null = null

/** Four seconds of noise, shaped by kind, looped seamlessly. */
function buffer(c: AudioContext, kind: SoundKind): AudioBuffer {
  const len = c.sampleRate * 4
  const buf = c.createBuffer(1, len, c.sampleRate)
  const d = buf.getChannelData(0)
  let last = 0, b0 = 0, b1 = 0, b2 = 0
  for (let i = 0; i < len; i++) {
    const w = Math.random() * 2 - 1
    if (kind === 'brown') { last = (last + 0.02 * w) / 1.02; d[i] = last * 3.5 }
    else { // pink-ish (Paul Kellet's economy filter), used for rain and soft static
      b0 = 0.99765 * b0 + w * 0.099046; b1 = 0.963 * b1 + w * 0.2965164; b2 = 0.57 * b2 + w * 1.0526913
      d[i] = (b0 + b1 + b2 + w * 0.1848) * 0.11
    }
  }
  // fade the loop point so it never clicks
  const f = Math.floor(c.sampleRate * 0.05)
  for (let i = 0; i < f; i++) { const k = i / f; d[i] *= k; d[len - 1 - i] *= k }
  return buf
}

export function playSound(kind: SoundKind) {
  if (kind === 'off') { stopSound(); return }
  if (playing?.kind === kind) { void ctx?.resume(); return }
  stopSound()
  try {
    ctx ??= new AudioContext()
    void ctx.resume()
    const src = ctx.createBufferSource()
    src.buffer = buffer(ctx, kind)
    src.loop = true
    const gain = ctx.createGain()
    gain.gain.setValueAtTime(0, ctx.currentTime)
    gain.gain.linearRampToValueAtTime(kind === 'soft' ? 0.06 : 0.12, ctx.currentTime + 1.5)
    let node: AudioNode = src
    if (kind === 'rain') {
      const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 400
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2800
      node.connect(hp); hp.connect(lp); node = lp
    } else if (kind === 'soft') {
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1200
      node.connect(lp); node = lp
    }
    node.connect(gain); gain.connect(ctx.destination)
    src.start()
    playing = { kind, src, gain }
  } catch { playing = null }
}

export function stopSound() {
  if (!playing || !ctx) return
  const { src, gain } = playing
  playing = null
  try {
    gain.gain.cancelScheduledValues(ctx.currentTime)
    gain.gain.setValueAtTime(gain.gain.value, ctx.currentTime)
    gain.gain.linearRampToValueAtTime(0, ctx.currentTime + 0.4)
    src.stop(ctx.currentTime + 0.45)
  } catch { /* already stopped */ }
}
