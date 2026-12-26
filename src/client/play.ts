import { chapters, chapterLength, duoMaps, maps } from "../campaign/index.js";
import { tracks } from "./tracks.js";
import {
  profile,
  discover,
  store,
  levelName,
  campaignSize,
} from "./profile.js";
import {
  lan,
  isGuest,
  networkTip,
  guestInput,
  leaveRoom,
  connectionName,
  hostInputs,
  hostFrame,
  guestView,
  initNetwork,
} from "../multiplayer/network.js";
import { white } from "../render/primitives.js";
import { invalidateScenery, draw } from "../render/view.js";
import { canvas, $, element, projection, resize } from "../render/surface.js";
import { clamp } from "../simulation/geometry.js";
import {
  unlocked,
  syncLocks,
  home,
  page,
  hero,
  recordClear,
  initMenu,
} from "./menu.js";
import { arena } from "../simulation/arena.js";
import { soundtrack, score, treadSound } from "./music.js";
import { bossHints } from "../simulation/bosses.js";
import { types } from "../simulation/units.js";
import { previewInputs } from "../simulation/wingman.js";
import { tick } from "../simulation/tick.js";
import type { State, Particle } from "../render/types.js";
import type { Arena, Emit } from "../simulation/model.js";
import type { Motion } from "../multiplayer/session.js";
export let g: Arena & {
    discovery?: boolean;
    lossShown?: boolean;
    wingmanLost?: boolean;
    motion?: Motion | null;
  },
  state: State,
  fx: Particle[] = [],
  audio: AudioContext | undefined,
  muted = false;
export const keys = new Set(),
  input = { x: 600, y: 275, dx: 0, dy: 0, fire: false, mine: false };
export function unlock() {
  if (window.AudioContext && !muted) {
    audio ??= new AudioContext();
    if (audio.state === "suspended") audio.resume();
  }
}
export function tone(
  start: number,
  end: number,
  duration: number,
  volume: number,
  wave: OscillatorType = "sine",
  delay = 0,
  level = profile.effects,
) {
  if (!audio || muted || !level) return;
  const osc = audio.createOscillator(),
    gain = audio.createGain(),
    now = audio.currentTime + delay;
  osc.type = wave;
  osc.frequency.setValueAtTime(start, now);
  osc.frequency.exponentialRampToValueAtTime(end, now + duration);
  gain.gain.setValueAtTime((volume * level) / 100, now);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
  osc.connect(gain).connect(audio.destination);
  osc.start(now);
  osc.stop(now + duration);
}
export function emit(...[kind, x, y, color]: Parameters<Emit>) {
  if (lan.active && !isGuest() && lan.paired && lan.events.length < 64)
    lan.events.push([kind, x, y, color]);
  const boom = kind === "boom" || kind === "eruption";
  if (kind === "hit") tone(510, 125, 0.14, 0.16, "triangle");
  else if (kind === "lob") tone(225, 790, 0.38, 0.09, "triangle");
  else if (boom) {
    tone(155, 23, 0.55, 0.35, "triangle");
    tone(95, 31, 0.34, 0.09, "sawtooth");
    if (kind === "eruption") return;
  } else if (kind === "ping") {
    tone(1350, 810, 0.16, 0.08);
    tone(2080, 1900, 0.09, 0.04);
  } else tone(320, 55, 0.19, 0.17, "triangle");
  for (let i = 0; i < (boom ? 36 : 7); i++) {
    const a = Math.random() * Math.PI * 2,
      v = Math.random() * (boom ? 205 : 95);
    fx.push({
      x,
      y,
      dx: v * Math.cos(a),
      dy: v * Math.sin(a),
      size: boom ? 21 : 17,
      life: Math.random() * (boom ? 0.54 : 0.19),
      color: i % 3 ? color : white,
    });
  }
}
export function change(next: State) {
  if (
    state === "ready" &&
    next === "playing" &&
    discover(
      profile,
      g.tanks.map((t) => t.id),
    )
  )
    store();
  if (!(isGuest() && state === "ready" && next === "playing")) keys.clear();
  state = next;
  if (next === "menu") stats.hidden = true;
  canvas.toggleAttribute("data-aiming", next === "ready" || next === "playing");
  input.fire = input.mine = false;
  element("#bars", SVGElement).setAttribute(
    "d",
    state === "paused" ? "M5 3l16 9-16 9z" : "M5 4h5v16H5zM14 4h5v16h-5z",
  );
  $("#pause").setAttribute(
    "aria-label",
    state === "paused" ? "Resume" : "Pause",
  );
}
export const chapterMenu = element("#chapter", HTMLSelectElement),
  stageMenu = element("#stage", HTMLSelectElement);
chapters.forEach(({ name }, i) =>
  chapterMenu.add(new Option(`Chapter ${i + 1} · ${name}`, String(i))),
);
for (let i = 0; i < chapterLength; i++)
  stageMenu.add(
    new Option(
      `Level ${i + 1}` +
        (i === chapterLength - 1
          ? " · Boss"
          : i === chapterLength - 2
            ? " · Challenge"
            : ""),
      String(i),
    ),
  );
let lastCount: number | null | undefined;
function encounterHud() {
  const value = g.boss
    ? g.boss.hp
    : g.challenge
      ? g.tanks.filter((t) => t.id && t.alive).length
      : null;
  if (value === lastCount) return;
  lastCount = value;
  if (g.boss) {
    element("#health", HTMLProgressElement).max = g.boss.maxHp;
    element("#health", HTMLProgressElement).value = g.boss.hp;
  }
  $("#count").textContent = g.boss
    ? `${value} / ${g.boss.maxHp}`
    : g.challenge
      ? `${value} remaining`
      : "";
}
chapterMenu.onchange = () => {
  load(Number(chapterMenu.value) * chapterLength);
  chapterMenu.blur();
};
stageMenu.onchange = () => {
  load(g.chapter * chapterLength + Number(stageMenu.value));
  stageMenu.blur();
};
function sizeArena() {
  const width = g.width + 40,
    height = g.height + 45;
  const scale =
    lan.active && isGuest()
      ? clamp((canvas.clientWidth * devicePixelRatio * 1.15) / width, 1, 1.5)
      : 2;
  if (!resize(width, height, scale)) return;
  invalidateScenery();
}
window.addEventListener("resize", () => {
  if (lan.active && isGuest()) sizeArena();
});
export function load(index: number) {
  if (
    index > (lan.active && isGuest() ? duoMaps.length - 1 : unlocked()) ||
    index < 0 ||
    !Number.isInteger(index)
  )
    return;
  if (lan.active && !isGuest()) {
    lan.round++;
    lan.remote = null;
    lan.lastSend = 0;
    lan.events = [];
    lan.lastHeard = performance.now();
  }
  document.body.classList.remove("menu");
  $("#lobby").hidden = true;
  const previous = g?.chapter;
  g = arena(index, profile.difficulty, profile.coop);
  syncLocks();
  const chapter = chapters[g.chapter],
    stage = index % chapterLength;
  sizeArena();
  if (previous !== g.chapter) {
    soundtrack.src = tracks[g.chapter];
    document.body.dataset.zone = String(g.chapter);
  }
  const shortcut = [
    "The Switchback",
    "Hedge Maze",
    "Stone Serpent",
    "Furnace Doors",
  ].includes(levelName(index));
  $("#tip").textContent = g.mission
    ? `2P · CPU wingman — ${g.mission.brief}`
    : g.boss
      ? bossHints[g.chapter]
      : shortcut
        ? "Mine the orange gates to cut across the switchbacks."
        : chapter.tip;
  if (lan.active) {
    chapterMenu.disabled = stageMenu.disabled = isGuest();
    $("#home").textContent = "Leave";
    networkTip();
  }
  element("#health", HTMLProgressElement).hidden = !g.boss;
  lastCount = undefined;
  encounterHud();
  held = false;
  chapterMenu.value = String(g.chapter);
  stageMenu.value = String(stage);
  fx = [];
  change("ready");
  const name = levelName(index);
  const id = g.tanks[g.players.length].id;
  const fresh = g.mission
    ? !duoMaps.slice(0, index).some((m) => m.enemies.some((e) => e[0] === id))
    : !maps.slice(0, index).some((map) => map[2].some((e) => e[0] === id));
  $(".level").textContent =
    `${g.mission ? "2P · " : ""}LEVEL ${String(stage + 1).padStart(2, "0")} / ${chapterLength}`;
  $("h2").textContent = name;
  $("small").textContent = g.boss
    ? "BOSS"
    : g.challenge
      ? "CHALLENGE"
      : fresh
        ? "NEW FOE"
        : "IN PLAY";
  $("i").hidden = g.challenge;
  $("i").style.background = types[id][1];
  $("#intel").textContent = g.challenge ? "" : types[id][0];
  g.discovery = fresh;
  if (fresh) {
    tone(265, 480, 0.17, 0.1);
    tone(450 + id * 80, 450 + id * 80, 0.32, 0.1, "triangle", 0.12);
  }
}
export function pause() {
  if (lan.active) {
    if (!lan.paired) return;
    if (isGuest()) {
      if (state === "playing") guestInput(true);
      return;
    }
    lan.remote = null;
    lan.lastHeard = performance.now();
    held = false;
  }
  if (state === "playing" || state === "paused")
    change(state === "playing" ? "paused" : "playing");
}
export function mute() {
  muted = !muted;
  $("#sound").setAttribute("aria-label", muted ? "Enable sound" : "Mute sound");
  element("#waves", SVGElement).setAttribute(
    "d",
    muted ? "M16 9l6 6m0-6-6 6" : "M16 8q4 4 0 8M19 5q7 7 0 14",
  );
  if (!muted) unlock();
}
$("#sound").onclick = mute;
$("#pause").onclick = pause;
function aim(e: PointerEvent) {
  const b = canvas.getBoundingClientRect();
  const point = projection.inverse().transformPoint({
    x: ((e.clientX - b.left) * canvas.width) / b.width,
    y: ((e.clientY - b.top) * canvas.height) / b.height,
  });
  input.x = point.x;
  input.y = point.y + 9;
}
canvas.onpointermove = aim;
canvas.onpointerdown = (e) => {
  if (e.button !== 0) return;
  unlock();
  aim(e);
  if (state === "menu") return;
  if (lan.active && !lan.paired) return;
  if (isGuest()) {
    if (state === "playing" || state === "ready") {
      held = true;
      input.fire = true;
      guestInput();
    }
    return;
  }
  if (state === "lost") load(g.index);
  else if (state === "won") {
    if (g.index === campaignSize() - 1) lan.active ? leaveRoom() : home();
    else load(g.index + 1);
  } else if (state === "paused") pause();
  else {
    if (state === "ready") change("playing");
    input.fire = true;
    held = true;
  }
};
export let held = false;
window.onpointerup = window.onpointercancel = () => {
  held = false;
};
window.onblur = () => {
  held = false;
  keys.clear();
  input.fire = input.mine = false;
  if (state === "playing") pause();
};
window.onkeydown = (e) => {
  if (state === "menu") {
    unlock();
    if (e.key === "Escape") lan.role ? leaveRoom() : page("front");
    return;
  }
  if (e.target instanceof HTMLSelectElement) return;
  const k = e.key.toLowerCase();
  if (k === " ") e.preventDefault();
  if (e.repeat) return;
  unlock();
  if (k === "escape") pause();
  if (k === "m") mute();
  if (k === "p") {
    stats.hidden = !stats.hidden;
    statsStart = performance.now();
    framesDrawn = 0;
    stats.textContent = "Measuring…";
  }
  if (lan.active && !lan.paired) return;
  if (k === "r" && !isGuest()) load(g.index);
  if (["w", "a", "s", "d", " "].includes(k)) {
    if (state === "ready" && !isGuest()) change("playing");
    if (state !== "playing" && state !== "ready") return;
    keys.add(k);
    if (k === " ") input.mine = true;
  }
};
window.onkeyup = (e) => keys.delete(e.key.toLowerCase());
const stats = $("#performanceStats");
let statsStart = 0,
  framesDrawn = 0;
function refreshStats(now: number) {
  framesDrawn++;
  const elapsed = now - statsStart;
  if (elapsed < 500) return;
  const fps = Math.round((framesDrawn * 1000) / elapsed);
  const ms = (value: number | null) =>
    value === null ? "—" : `${Math.round(value)} ms`;
  const lines = [`${fps} FPS`];
  if (lan.active) {
    lines.push(connectionName());
    if (lan.paired)
      lines.push(
        `Ping ${ms(lan.metrics.rtt)}`,
        `Jitter ${ms(lan.metrics.jitter)}`,
      );
  }
  stats.textContent = lines.join(" · ");
  statsStart = now;
  framesDrawn = 0;
}
let prev = performance.now(),
  remaining = 0;
function frame(now: number) {
  const dt = Math.min(0.05, (now - prev) / 1000);
  prev = now;
  if (state === "menu") {
    hero(now);
    score();
    requestAnimationFrame(frame);
    return;
  }
  input.dx = Number(keys.has("d")) - Number(keys.has("a"));
  input.dy = Number(keys.has("s")) - Number(keys.has("w"));
  if (isGuest()) {
    const whiteTank = g.players[1];
    if (state === "ready" || state === "playing")
      whiteTank.aim = Math.atan2(input.y - whiteTank.y, input.x - whiteTank.x);
    if (now - lan.lastSend >= 16) guestInput(false, now);
  } else if (state === "ready")
    g.player.aim = Math.atan2(input.y - g.player.y, input.x - g.player.x);
  if (state === "playing" && !isGuest()) {
    remaining += dt;
    while (remaining >= 1 / 120) {
      const active = lan.active || g.player.alive ? g.player : g.players[1];
      const { x, y } = active;
      const [first, second] = lan.active
        ? hostInputs()
        : previewInputs(g, input);
      const result = tick(g, first, 1 / 120, emit, second);
      treadSound(Math.hypot(active.x - x, active.y - y));
      if (lan.active) {
        if (!g.players.every((t) => t.alive) && !g.lossShown) {
          networkTip();
          g.lossShown = true;
        }
      } else if (g.mission && !active.alive && result === "playing")
        $("#tip").textContent = "P1 down · You now control the white tank.";
      if (
        g.mission &&
        !lan.active &&
        !g.players[1].alive &&
        g.player.alive &&
        g.wingmanLost !== true
      ) {
        g.wingmanLost = true;
        $("#tip").textContent = "Wingman down · Finish the arena solo.";
      }
      input.fire = held;
      input.mine = false;
      remaining -= 1 / 120;
      if (result !== "playing") {
        held = false;
        change(result);
        remaining = 0;
        if (result === "won") {
          recordClear(g.index);
          tone(440, 660, 0.28, 0.1, "triangle", 0.16);
          tone(880, 880, 0.45, 0.1, "triangle", 0.34);
        }
        break;
      }
    }
  } else if (!isGuest() || (state !== "playing" && state !== "ready"))
    held = false;
  hostFrame(now);
  if (!stats.hidden) refreshStats(now);
  if (state !== "paused") {
    for (const f of fx) {
      f.x += f.dx * dt;
      f.y += f.dy * dt;
      f.life -= dt;
    }
    fx = fx.filter((f) => f.life > 0);
  }
  if (g.boss || g.challenge) encounterHud();
  score();
  const guest = isGuest();
  draw(
    guest ? guestView(now) : g,
    state,
    fx,
    g,
    lan.active,
    guest,
    campaignSize(),
  );
  requestAnimationFrame(frame);
}
initMenu();
initNetwork();
requestAnimationFrame(frame);

export function releaseFire() {
  held = false;
}
