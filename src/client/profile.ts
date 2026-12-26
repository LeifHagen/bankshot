import * as z from 'zod/mini'

import { at } from '../at.ts'
import { duoMaps, maps } from '../campaign/index.ts'
import { clamp } from '../simulation/geometry.ts'
import { units } from '../simulation/units.ts'

const saveKey = 'bankshot.campaign.v1'
const savedProfile = z.object({
  cleared: z.catch(z.int(), 0),
  duoCleared: z.catch(z.int(), 0),
  coop: z.catch(z.boolean(), false),
  seen: z.catch(z.array(z.catch(z.int(), 0)), []),
  difficulty: z.catch(z.number(), 1),
  music: z.catch(z.number(), 72),
  effects: z.catch(z.number(), 85),
})
type Profile = z.infer<typeof savedProfile>
function readProfile(): Profile {
  let value: unknown
  try {
    value = JSON.parse(localStorage.getItem(saveKey) ?? '{}')
  } catch {}
  const saved =
    z.safeParse(savedProfile, value).data ?? z.parse(savedProfile, {})
  return {
    ...saved,
    cleared: clamp(saved.cleared, 0, maps.length),
    duoCleared: clamp(saved.duoCleared, 0, duoMaps.length),
    seen: saved.seen.filter((id) => id > 0 && id < Object.keys(units).length),
    difficulty: [0.75, 1, 1.25].includes(saved.difficulty)
      ? saved.difficulty
      : 1,
    music: clamp(saved.music, 0, 100),
    effects: clamp(saved.effects, 0, 100),
  }
}
export function discover(save: Profile, ids: number[]) {
  const known = new Set(save.seen)
  for (const id of ids) if (id) known.add(id)
  if (known.size === save.seen.length) return false
  save.seen = [...known]
  return true
}
function restoreDiscoveries(save: Profile) {
  for (const [, , enemies] of maps.slice(0, save.cleared))
    discover(
      save,
      enemies.map((e) => e[0]),
    )
  for (const m of duoMaps.slice(0, save.duoCleared))
    discover(
      save,
      m.enemies.map((e) => e[0]),
    )
}
export const profile = readProfile()
restoreDiscoveries(profile)
export let temporary = false
export function store() {
  try {
    localStorage.setItem(saveKey, JSON.stringify(profile))
  } catch {
    temporary = true
  }
}
export const progress = () =>
  profile.coop ? profile.duoCleared : profile.cleared
export const campaignSize = () => (profile.coop ? duoMaps.length : maps.length)
export const levelName = (index: number) =>
  profile.coop ? at(duoMaps, index).name : at(maps, index)[0]
