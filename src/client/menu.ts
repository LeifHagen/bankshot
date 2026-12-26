import {
  progress,
  profile,
  store,
  campaignSize,
  temporary,
  levelName,
} from "./profile.js";
import { chapterLength, chapters } from "../campaign/index.js";
import {
  chapterMenu,
  stageMenu,
  g,
  load,
  change,
  muted,
  mute,
  tone,
  unlock,
  state,
} from "./play.js";
import { tank } from "../render/tank.js";
import { box, dot, ink, star } from "../render/primitives.js";
import { beginFrame, wall } from "../render/view.js";
import { $, element } from "../render/surface.js";
import { onlineSite } from "../multiplayer/online.js";
import { soundtrack, setMusic, musicEnabled, score } from "./music.js";
import { lan, leaveRoom } from "../multiplayer/network.js";
import { openGuide } from "./guide.js";
import { clamp } from "../simulation/geometry.js";
export function recordClear(index: number) {
  if (index === progress()) {
    if (profile.coop) profile.duoCleared++;
    else profile.cleared++;
    store();
    syncLocks();
  }
}
export function unlocked() {
  return Math.min(campaignSize() - 1, progress());
}
export function syncLocks() {
  const current = Math.floor(unlocked() / chapterLength);
  for (const option of chapterMenu.options)
    option.disabled = Number(option.value) > current;
  for (const option of stageMenu.options)
    option.disabled =
      g.chapter * chapterLength + Number(option.value) > unlocked();
}
export function page(id: string) {
  for (const name of ["front", "settings", "library", "guide", "room"])
    $("#" + name).hidden = name !== id;
  $("#theme").hidden = id !== "front";
}
export function home() {
  load(0);
  change("menu");
  document.body.classList.add("menu");
  $("#lobby").hidden = false;
  g.pits = [];
  g.walls = [];
  g.tanks = [g.player];
  const index = unlocked();
  $("#solo").setAttribute("aria-pressed", String(!profile.coop));
  $("#duo").setAttribute("aria-pressed", String(profile.coop));
  $("#modeNote").hidden = profile.coop;
  $("#modeNote").textContent = "Single-player campaign";
  $("#wifi").hidden = !profile.coop || onlineSite;
  $("#onlineButtons").hidden = !profile.coop || !onlineSite;
  $("#play").textContent = profile.coop ? "Play with CPU" : "Play";
  $("#resume").textContent =
    (temporary ? "Session only · " : "") +
    (progress() === campaignSize()
      ? `Campaign complete · ${progress()}/${campaignSize()}`
      : `${chapters[Math.floor(index / chapterLength)].name} / Level ${(index % chapterLength) + 1} · ${levelName(index)}`);
  page("front");
}
function browse(chapter: number) {
  page("library");
  $("#tabs").replaceChildren();
  $("#levels").replaceChildren();
  chapters.forEach((item, i) => {
    const button = document.createElement("button");
    button.textContent = item.name;
    button.setAttribute("aria-pressed", String(i === chapter));
    button.onclick = () => browse(i);
    $("#tabs").append(button);
  });
  for (let i = 0; i < chapterLength; i++) {
    const index = chapter * chapterLength + i,
      button = document.createElement("button");
    button.disabled = index > unlocked();
    const done = index < progress();
    const status = button.disabled ? "Locked" : done ? "Cleared" : "Next";
    button.className = button.disabled ? "" : done ? "cleared" : "current";
    button.textContent = `${i + 1} ${button.disabled ? "🔒" : done ? "✓" : "▶"}`;
    button.title = `${levelName(index)} · ${status}`;
    button.setAttribute("aria-label", `Level ${i + 1}, ${button.title}`);
    button.onclick = () => load(index);
    $("#levels").append(button);
  }
  $("#saveInfo").textContent =
    `${profile.coop ? "2P" : "1P"} · ${progress()} / ${campaignSize()} cleared · Beat a level to unlock the next.`;
}
function syncVolume() {
  soundtrack.volume = profile.music / 100;
  for (const key of ["music", "effects"] as const) {
    element("#" + key + "Level", HTMLInputElement).value = String(profile[key]);
    $("#" + key + "Pct").textContent = profile[key] + "%";
  }
}
export function initMenu() {
  $("#solo").onclick = () => {
    profile.coop = false;
    store();
    home();
  };
  $("#duo").onclick = () => {
    profile.coop = true;
    store();
    home();
  };
  $("#home").onclick = () => (lan.role ? leaveRoom() : home());
  $("#play").onclick = () => load(unlocked());
  $("#browse").onclick = () => browse(Math.floor(unlocked() / chapterLength));
  $("#compendium").onclick = openGuide;
  $("#options").onclick = () => page("settings");
  for (const b of document.querySelectorAll(".back"))
    b.addEventListener("click", () => page("front"));
  element("#difficulty", HTMLSelectElement).value = String(profile.difficulty);
  element("#difficulty", HTMLSelectElement).onchange = (e) => {
    if (!(e.target instanceof HTMLSelectElement)) return;
    profile.difficulty = Number(e.target.value);
    store();
  };
  for (const key of ["music", "effects"] as const)
    element("#" + key + "Level", HTMLInputElement).oninput = (e) => {
      if (!(e.target instanceof HTMLInputElement)) return;
      profile[key] = Number(e.target.value);
      syncVolume();
      store();
      if (muted) mute();
      if (key === "music") setMusic(true);
    };
  $("#effectsLevel").onchange = () => tone(340, 90, 0.15, 0.18, "triangle");
  $("#theme").onclick = () => {
    const enable =
      muted || !profile.music || !musicEnabled || soundtrack.paused;
    if (muted) mute();
    if (!profile.music) {
      profile.music = 72;
      syncVolume();
      store();
    }
    if (enable) unlock();
    setMusic(enable);
    score();
  };
  document.addEventListener(
    "pointerdown",
    (e) => {
      if (state === "menu" && e.target !== $("#theme")) unlock();
    },
    { capture: true },
  );
  syncVolume();
  home();
}
export function hero(now: number) {
  const c = beginFrame(g);
  const time = now / 1000,
    phase = time % 3.6;
  const scale = 4.65,
    stride = 6 * scale;
  // The camera catches up along the drive axis; the tank never reverses.
  const drive = (seconds: number) =>
    27 * (1 - 2 * Math.abs((seconds % 7.2) / 3.6 - 1));
  const kick = 5 * clamp(Math.min(phase / 0.09, (0.36 - phase) / 0.27), 0, 1);
  const offset = drive(time) - kick;
  const travel = time * 65 + offset + stride * 2;
  const turretAt = (seconds: number) => 0.32 * Math.sin(seconds * 0.8);
  c.save();
  c.beginPath();
  c.rect(0, 0, 1000, 550);
  c.clip();
  c.translate(730, 282);
  c.rotate(-0.32);
  c.translate(offset, 0);
  c.save();
  c.beginPath();
  c.rect(-400, -120, 400 - 23 * scale, 240);
  c.clip();
  for (let n = 0; n < 12; n++) {
    const x = -20 * scale - n * stride - (travel % stride);
    c.globalAlpha = clamp((x + 380) / 160, 0, 1);
    for (const y of [-21, 10])
      box(c, x, y * scale, 4 * scale, 7 * scale, 4, "#82512f38");
  }
  c.restore();
  c.save();
  c.scale(scale, scale);
  const aim = turretAt(time);
  tank(
    c,
    {
      ...g.player,
      x: 0,
      y: 0,
      angle: 0,
      treadOffset: (travel % stride) / scale,
      aim,
      recoil: Math.max(0, 1 - phase * 5),
    },
    g,
    "menu",
  );
  if (phase < 0.5) {
    c.translate((drive(time - phase) - offset) / scale, -12);
    c.rotate(turretAt(time - phase));
    const x = 34 + 150 * phase;
    box(c, x - 10, -2, 10, 4, 2, "#fff8");
    dot(c, x, 0, 4, ink);
    dot(c, x, 0, 2.5, "#ffb839");
  }
  c.restore();
  c.restore();
  c.save();
  c.translate(605, 49);
  c.rotate(0.16);
  wall(c, { x: 0, y: 0, width: 100, height: 50 });
  c.restore();
  c.save();
  c.translate(784, 469);
  c.rotate(-0.18);
  wall(c, { x: 0, y: 0, width: 100, height: 50, crate: true });
  c.restore();
  for (const [x, y, r] of [
    [504, 399, 21],
    [918, 80, 23],
    [492, 145, 13],
    [687, 475, 12],
  ])
    star(c, x, y, r, "#fff6cfaa");
}
