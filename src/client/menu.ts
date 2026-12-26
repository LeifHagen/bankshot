import { at } from '../at.ts'
import { chapterLength, chapters } from '../campaign/index.ts'
import { onlineSite } from '../multiplayer/online.ts'
import { ink } from '../render/palette.ts'
import { box, dot, star } from '../render/primitives.ts'
import { $, element } from '../render/surface.ts'
import { drawTank } from '../render/tank.ts'
import { beginFrame, wall } from '../render/view.ts'
import { clamp } from '../simulation/geometry.ts'
import { openGuide } from './guide.ts'
import type { createMusic } from './music.ts'
import {
  campaignSize,
  levelName,
  profile,
  progress,
  store,
  temporary,
} from './profile.ts'
import type { Runtime } from './runtime.ts'
export function createMenu(
  runtime: Runtime,
  music: ReturnType<typeof createMusic>,
  onHome: () => void,
) {
  const { soundtrack, setMusic, score } = music
  const { load, change, chapterMenu, stageMenu, unlock, tone, mute } = runtime
  function recordClear(index: number) {
    if (index === progress()) {
      if (profile.coop) profile.duoCleared++
      else profile.cleared++
      store()
      syncLocks()
    }
  }
  function unlocked() {
    return Math.min(campaignSize() - 1, progress())
  }
  function syncLocks() {
    const current = Math.floor(unlocked() / chapterLength)
    for (const option of chapterMenu.options)
      option.disabled = Number(option.value) > current
    for (const option of stageMenu.options)
      option.disabled =
        runtime.game.chapter * chapterLength + Number(option.value) > unlocked()
  }
  function page(id: 'guide' | 'settings' | 'library' | 'front' | 'room') {
    for (const name of ['front', 'settings', 'library', 'guide', 'room'])
      $('#' + name).hidden = name !== id
    $('#theme').hidden = id !== 'front'
  }
  function home() {
    load(0)
    change('menu')
    document.body.classList.add('menu')
    $('#lobby').hidden = false
    runtime.game.pits = []
    runtime.game.walls = []
    runtime.game.tanks = [runtime.game.player]
    const index = unlocked()
    $('#solo').setAttribute('aria-pressed', String(!profile.coop))
    $('#duo').setAttribute('aria-pressed', String(profile.coop))
    $('#modeNote').hidden = profile.coop
    $('#modeNote').textContent = 'Single-player campaign'
    $('#wifi').hidden = !profile.coop || onlineSite
    $('#onlineButtons').hidden = !profile.coop || !onlineSite
    $('#play').textContent = profile.coop ? 'Play with CPU' : 'Play'
    $('#resume').textContent =
      (temporary ? 'Session only · ' : '') +
      (progress() === campaignSize()
        ? `Campaign complete · ${progress()}/${campaignSize()}`
        : `${at(chapters, Math.floor(index / chapterLength)).name} / Level ${(index % chapterLength) + 1} · ${levelName(index)}`)
    page('front')
  }
  function browse(chapter: number) {
    page('library')
    $('#tabs').replaceChildren()
    $('#levels').replaceChildren()
    chapters.forEach((item, i) => {
      const button = document.createElement('button')
      button.textContent = item.name
      button.setAttribute('aria-pressed', String(i === chapter))
      button.onclick = () => browse(i)
      $('#tabs').append(button)
    })
    for (let i = 0; i < chapterLength; i++) {
      const index = chapter * chapterLength + i,
        button = document.createElement('button')
      button.disabled = index > unlocked()
      const done = index < progress()
      const status = button.disabled ? 'Locked' : done ? 'Cleared' : 'Next'
      button.className = button.disabled ? '' : done ? 'cleared' : 'current'
      button.textContent = `${i + 1} ${button.disabled ? '🔒' : done ? '✓' : '▶'}`
      button.title = `${levelName(index)} · ${status}`
      button.setAttribute('aria-label', `Level ${i + 1}, ${button.title}`)
      button.onclick = () => load(index)
      $('#levels').append(button)
    }
    $('#saveInfo').textContent =
      `${profile.coop ? '2P' : '1P'} · ${progress()} / ${campaignSize()} cleared · Beat a level to unlock the next.`
  }
  function syncVolume() {
    soundtrack.volume = profile.music / 100
    for (const key of ['music', 'effects'] as const) {
      element('#' + key + 'Level', HTMLInputElement).value = String(
        profile[key],
      )
      $('#' + key + 'Pct').textContent = profile[key] + '%'
    }
  }
  function initMenu() {
    $('#solo').onclick = () => {
      profile.coop = false
      store()
      home()
    }
    $('#duo').onclick = () => {
      profile.coop = true
      store()
      home()
    }
    $('#home').onclick = onHome
    $('#play').onclick = () => load(unlocked())
    $('#browse').onclick = () => browse(Math.floor(unlocked() / chapterLength))
    $('#compendium').onclick = () => {
      page('guide')
      openGuide()
    }
    $('#options').onclick = () => page('settings')
    for (const b of document.querySelectorAll('.back'))
      b.addEventListener('click', () => page('front'))
    element('#difficulty', HTMLSelectElement).value = String(profile.difficulty)
    element('#difficulty', HTMLSelectElement).onchange = (e) => {
      if (!(e.target instanceof HTMLSelectElement)) return
      profile.difficulty = Number(e.target.value)
      store()
    }
    for (const key of ['music', 'effects'] as const)
      element('#' + key + 'Level', HTMLInputElement).oninput = (e) => {
        if (!(e.target instanceof HTMLInputElement)) return
        profile[key] = Number(e.target.value)
        syncVolume()
        store()
        if (runtime.muted) mute()
        if (key === 'music') setMusic(true)
      }
    $('#effectsLevel').onchange = () => tone(340, 90, 0.15, 0.18, 'triangle')
    $('#theme').onclick = () => {
      const enable =
        runtime.muted ||
        !profile.music ||
        !music.musicEnabled ||
        soundtrack.paused
      if (runtime.muted) mute()
      if (!profile.music) {
        profile.music = 72
        syncVolume()
        store()
      }
      if (enable) unlock()
      setMusic(enable)
      score()
    }
    document.addEventListener(
      'pointerdown',
      (e) => {
        if (runtime.state === 'menu' && e.target !== $('#theme')) unlock()
      },
      { capture: true },
    )
    syncVolume()
    home()
  }
  function hero(now: number) {
    const ctx = beginFrame(runtime.game)
    const time = now / 1000,
      phase = time % 3.6
    const scale = 4.65,
      stride = 6 * scale
    // The camera catches up along the drive axis; the tank never reverses.
    const drive = (seconds: number) =>
      27 * (1 - 2 * Math.abs((seconds % 7.2) / 3.6 - 1))
    const kick = 5 * clamp(Math.min(phase / 0.09, (0.36 - phase) / 0.27), 0, 1)
    const offset = drive(time) - kick
    const travel = time * 65 + offset + stride * 2
    const turretAt = (seconds: number) => 0.32 * Math.sin(seconds * 0.8)
    ctx.save()
    ctx.beginPath()
    ctx.rect(0, 0, 1000, 550)
    ctx.clip()
    ctx.translate(730, 282)
    ctx.rotate(-0.32)
    ctx.translate(offset, 0)
    ctx.save()
    ctx.beginPath()
    ctx.rect(-400, -120, 400 - 23 * scale, 240)
    ctx.clip()
    for (let n = 0; n < 12; n++) {
      const x = -20 * scale - n * stride - (travel % stride)
      ctx.globalAlpha = clamp((x + 380) / 160, 0, 1)
      for (const y of [-21, 10])
        box(ctx, x, y * scale, 4 * scale, 7 * scale, 4, '#82512f38')
    }
    ctx.restore()
    ctx.save()
    ctx.scale(scale, scale)
    const aim = turretAt(time)
    drawTank(
      ctx,
      {
        ...runtime.game.player,
        x: 0,
        y: 0,
        angle: 0,
        treadOffset: (travel % stride) / scale,
        aim,
        recoil: Math.max(0, 1 - phase * 5),
      },
      runtime.game,
      'menu',
    )
    if (phase < 0.5) {
      ctx.translate((drive(time - phase) - offset) / scale, -12)
      ctx.rotate(turretAt(time - phase))
      const x = 34 + 150 * phase
      box(ctx, x - 10, -2, 10, 4, 2, '#fff8')
      dot(ctx, x, 0, 4, ink)
      dot(ctx, x, 0, 2.5, '#ffb839')
    }
    ctx.restore()
    ctx.restore()
    ctx.save()
    ctx.translate(605, 49)
    ctx.rotate(0.16)
    wall(ctx, { x: 0, y: 0, width: 100, height: 50 })
    ctx.restore()
    ctx.save()
    ctx.translate(784, 469)
    ctx.rotate(-0.18)
    wall(ctx, { x: 0, y: 0, width: 100, height: 50, crate: true })
    ctx.restore()
    for (const [x, y, r] of [
      [504, 399, 21],
      [918, 80, 23],
      [492, 145, 13],
      [687, 475, 12],
    ] as const)
      star(ctx, x, y, r, '#fff6cfaa')
  }

  return { recordClear, unlocked, syncLocks, page, home, initMenu, hero }
}
