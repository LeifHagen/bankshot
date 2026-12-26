import { chapters } from '../campaign/chapters.ts'
import { $ } from '../render/surface.ts'
import { profile } from './profile.ts'
import type { Runtime } from './runtime.ts'
import { tracks } from './tracks.ts'
export function createMusic(runtime: Runtime) {
  const { tone, unlock } = runtime
  let musicEnabled = true,
    noiseBuffer: AudioBuffer | undefined
  const soundtrack = new Audio(tracks[chapters[0].track])
  soundtrack.loop = true
  soundtrack.volume = 0.72
  let lastPulse = -1
  function dangerPulse() {
    if (
      !runtime.game.boss ||
      !runtime.audio ||
      !Number.isFinite(soundtrack.duration) ||
      !soundtrack.duration
    )
      return
    // Each chapter loop has 32 bars of six eighths.
    const step = Math.floor(
      (soundtrack.currentTime * 192) / soundtrack.duration,
    )
    if (step === lastPulse) return
    lastPulse = step
    if (step % 3 === 0) {
      tone(
        112,
        39,
        0.27,
        step % 6 === 0 ? 0.115 : 0.074,
        'triangle',
        0,
        profile.music,
      )
      rattle(runtime.audio.currentTime, 270, 0.12, 0.08, profile.music)
    } else if (
      step % 3 === 2 &&
      runtime.game.boss.hp <= runtime.game.boss.maxHp / 2
    )
      tone(88, 41, 0.13, 0.075, 'triangle', 0, profile.music)
  }
  function score() {
    const rate = runtime.game.boss ? 1.065 : 1
    if (soundtrack.playbackRate !== rate) soundtrack.playbackRate = rate
    const menu = runtime.state === 'menu'
    if (menu) {
      const label =
        runtime.muted || !runtime.audio || !musicEnabled || !profile.music
          ? '♫ Enable music'
          : '♫ Music on'
      if ($('#theme').textContent !== label) $('#theme').textContent = label
    }
    if (
      runtime.muted ||
      !musicEnabled ||
      !profile.music ||
      (runtime.state !== 'playing' && !(menu && runtime.audio))
    ) {
      if (!soundtrack.paused) soundtrack.pause()
      lastPulse = -1
    } else if (soundtrack.paused && !soundtrack.error) {
      soundtrack.play().catch((error) => {
        if (error.name !== 'AbortError') setMusic(false)
      })
    } else if (runtime.game.boss && !soundtrack.paused) dangerPulse()
  }
  function setMusic(enabled: boolean) {
    musicEnabled = enabled
    $('#music').classList.toggle('off', !enabled)
    $('#music').setAttribute('aria-pressed', String(enabled))
  }
  $('#music').onclick = () => {
    setMusic(!musicEnabled)
    if (musicEnabled) unlock()
    score()
  }
  function rattle(
    at: number,
    center: number,
    length: number,
    level: number,
    volume = profile.effects,
  ) {
    if (!runtime.audio || !volume || runtime.muted) return
    if (!noiseBuffer) {
      noiseBuffer = runtime.audio.createBuffer(
        1,
        Math.ceil(runtime.audio.sampleRate * 0.25),
        runtime.audio.sampleRate,
      )
      const samples = noiseBuffer.getChannelData(0)
      for (let i = 0; i < samples.length; i++)
        samples[i] = Math.random() * 2 - 1
    }
    const source = runtime.audio.createBufferSource(),
      filter = runtime.audio.createBiquadFilter(),
      gain = runtime.audio.createGain()
    source.buffer = noiseBuffer
    filter.type = 'bandpass'
    filter.frequency.value = center
    filter.Q.value = 0.85
    gain.gain.setValueAtTime((level * volume) / 100, at)
    gain.gain.exponentialRampToValueAtTime(0.0001, at + length)
    source.connect(filter).connect(gain).connect(runtime.audio.destination)
    source.start(at, Math.random() * 0.04, length)
  }
  let treadDistance = 0,
    leftTread = false
  function treadSound(distanceMoved: number) {
    if (
      !runtime.audio ||
      runtime.muted ||
      runtime.state !== 'playing' ||
      !distanceMoved
    )
      return
    treadDistance += distanceMoved
    if (treadDistance < 14) return
    treadDistance %= 14
    leftTread = !leftTread
    const pitch = (leftTread ? 1 : 0.86) * (0.95 + Math.random() * 0.1)
    rattle(runtime.audio.currentTime, 570 * pitch, 0.12, 0.18)
    rattle(runtime.audio.currentTime + 0.018, 2200 * pitch, 0.046, 0.08)
    tone(146 * pitch, 68, 0.11, 0.065, 'triangle')
  }

  return {
    get musicEnabled() {
      return musicEnabled
    },
    soundtrack,
    setMusic,
    score,
    treadSound,
  }
}
