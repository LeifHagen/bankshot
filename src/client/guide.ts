import { at } from '../at.ts'
import { maps } from '../campaign/index.ts'
import { Unit, type UnitId } from '../campaign/unit-id.ts'
import { $, context, element } from '../render/surface.ts'
import { drawTank } from '../render/tank.ts'
import { arena } from '../simulation/arena.ts'
import type { Tank } from '../simulation/model.ts'
import { unitHealth, units } from '../simulation/units.ts'
import { profile } from './profile.ts'
function unitPortrait(id: UnitId, base: Tank) {
  const image = document.createElement('canvas')
  image.width = image.height = 288
  const boss = units[id].boss
  const unit = {
    ...base,
    id,
    x: 0,
    y: 0,
    angle: -0.35,
    aim: -0.55,
    recoil: 0,
    hp: unitHealth(id),
    shield: id === Unit.Ironbark,
  }
  const ctx = context(image)
  ctx.translate(136, 164)
  const scale = boss ? 2.75 : 3.3
  ctx.scale(scale, scale)
  drawTank(
    ctx,
    unit,
    { boss: boss ? unit : null, players: [], walls: [], width: 0, height: 0 },
    'ready',
  )
  return image.toDataURL()
}
export function openGuide() {
  const roster = $('#roster')
  roster.replaceChildren()
  const order = [
    ...new Set(maps.flatMap(([, , enemies]) => enemies.map((e) => e[0]))),
  ]
  $('#guideCount').textContent =
    `${profile.seen.length} / ${order.length} discovered`
  const base = arena(0).player
  const entries = order.map((id, i) => {
    const known = profile.seen.includes(id),
      { name, trait, counter, boss } = units[id]

    const button = document.createElement('button'),
      image = new Image()
    image.alt = ''
    image.src = unitPortrait(id, base)
    button.append(image)
    button.classList.toggle('unknown', !known)
    button.title = known ? name : `Undiscovered unit ${i + 1}`
    button.setAttribute('aria-label', button.title)
    button.onclick = () => {
      for (const tile of roster.children)
        tile.setAttribute('aria-pressed', String(tile === button))
      $('#entry').classList.toggle('unknown', !known)
      element('#entry img', HTMLImageElement).src = image.src
      $('#entry h4').textContent = known ? name : 'Undiscovered'
      $('#stats').textContent = !known
        ? 'LOCKED'
        : !boss
          ? `${unitHealth(id)} HP · ${units[id].speed ? 'Mobile' : 'Stationary'}`
          : `BOSS · ${unitHealth(id)} HP solo / ${unitHealth(id, true)} HP co-op`
      $('#trait').textContent = known
        ? trait
        : 'Start a battle against this unit to reveal its traits and health.'
      $('#counter').textContent = known
        ? counter
        : 'Discoveries count in both campaigns.'
    }
    roster.append(button)
    return button
  })
  at(
    entries,
    Math.max(
      0,
      order.findIndex((id) => profile.seen.includes(id)),
    ),
  ).click()
}
