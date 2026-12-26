import { bossIds, unitHealth, types } from "../simulation/units.js";
import { tank } from "../render/tank.js";
import { page } from "./menu.js";
import { maps } from "../campaign/index.js";
import { profile } from "./profile.js";
import { bossTraits, tactics } from "./traits.js";
import { bossHints } from "../simulation/bosses.js";
import { context, $, element } from "../render/surface.js";
import { arena } from "../simulation/arena.js";
import type { Tank } from "../simulation/model.js";
function unitPortrait(id: number, base: Tank) {
  const image = document.createElement("canvas");
  image.width = image.height = 288;
  const boss = bossIds.includes(id);
  const unit = {
    ...base,
    id,
    x: 0,
    y: 0,
    angle: -0.35,
    aim: -0.55,
    recoil: 0,
    hp: unitHealth(id),
    shield: id === 13,
  };
  const c = context(image);
  c.translate(136, 164);
  const scale = boss ? 2.75 : 3.3;
  c.scale(scale, scale);
  tank(
    c,
    unit,
    { boss: boss ? unit : null, players: [], walls: [], width: 0, height: 0 },
    "ready",
  );
  return image.toDataURL();
}
export function openGuide() {
  page("guide");
  const roster = $("#roster");
  roster.replaceChildren();
  const order = [
    ...new Set(maps.flatMap(([, , enemies]) => enemies.map((e) => e[0]))),
  ];
  $("#guideCount").textContent =
    `${profile.seen.length} / ${order.length} discovered`;
  const base = arena(0).player;
  const entries = order.map((id, i) => {
    const known = profile.seen.includes(id),
      boss = bossIds.indexOf(id);
    const [name, trait] = types[id][0].split(" · ");
    const button = document.createElement("button"),
      image = new Image();
    image.alt = "";
    image.src = unitPortrait(id, base);
    button.append(image);
    button.classList.toggle("unknown", !known);
    button.title = known ? name : `Undiscovered unit ${i + 1}`;
    button.setAttribute("aria-label", button.title);
    button.onclick = () => {
      for (const tile of roster.children)
        tile.setAttribute("aria-pressed", String(tile === button));
      $("#entry").classList.toggle("unknown", !known);
      element("#entry img", HTMLImageElement).src = image.src;
      $("#entry h4").textContent = known ? name : "Undiscovered";
      $("#stats").textContent = !known
        ? "LOCKED"
        : boss < 0
          ? `${unitHealth(id)} HP · ${types[id][2] ? "Mobile" : "Stationary"}`
          : `BOSS · ${unitHealth(id)} HP solo / ${unitHealth(id, true)} HP co-op`;
      $("#trait").textContent = known
        ? (trait ?? bossTraits[boss])
        : "Start a battle against this unit to reveal its traits and health.";
      $("#counter").textContent = known
        ? (tactics[id] ?? bossHints[boss])
        : "Discoveries count in both campaigns.";
    };
    roster.append(button);
    return button;
  });
  entries[
    Math.max(
      0,
      order.findIndex((id) => profile.seen.includes(id)),
    )
  ].click();
}
