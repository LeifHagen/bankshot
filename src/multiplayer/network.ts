import { rememberMotion, interpolate } from "./motion.js";
import type { Metrics, Session } from "./session.js";
import type { Input, Tank } from "../simulation/model.js";
import {
  readMessage,
  parseControl,
  parseGameplay,
  packFrame,
  type Frame,
  type Command,
  type Outbound,
  type Probe,
} from "./protocol.js";
import {
  fallback,
  closePeer,
  startPeer,
  acceptSignal,
  onlineSite,
  initOnline,
} from "./online.js";
import { $, element } from "../render/surface.js";
import { page, unlocked, home, recordClear } from "../client/menu.js";
import { levelName, profile } from "../client/profile.js";
import {
  chapterMenu,
  stageMenu,
  releaseFire,
  keys,
  state,
  change,
  load,
  g,
  pause,
  input,
  held,
  emit,
} from "../client/play.js";
import { clamp, distance } from "../simulation/geometry.js";

import { treadSound } from "../client/music.js";
export const lan: Session = {
  role: "",
  online: false,
  peer: null,
  channel: null,
  serial: 0,
  received: 0,
  paired: false,
  socket: null,
  round: 0,
  remote: null,
  events: [],
  lastSend: 0,
  lastHeard: 0,
  active: false,
  links: [],
  compact: false,
  metrics: freshMetrics(),
};
function freshMetrics(): Metrics {
  return {
    next: 0,
    probe: null,
    echo: null,
    receivedAt: 0,
    rtt: null,
    jitter: null,
    last: null,
  };
}
export const isGuest = () => lan.role === "join";
export function connectionName() {
  return !lan.paired
    ? "Disconnected"
    : !lan.online
      ? "Wi-Fi"
      : lan.channel?.readyState === "open"
        ? "Direct"
        : "Relay";
}
export function sampleNetwork(packet: Probe, now: number) {
  const m = lan.metrics;
  if (packet.probe !== undefined && Number.isFinite(packet.probe)) {
    m.echo = packet.probe;
    m.receivedAt = now;
  }
  if (
    m.probe === null ||
    packet.echo !== m.probe ||
    packet.wait === undefined ||
    !Number.isFinite(packet.wait)
  )
    return;
  const rtt = Math.max(0, now - m.probe - Math.max(0, packet.wait));
  m.probe = null;
  m.rtt = m.rtt === null ? rtt : m.rtt * 0.8 + rtt * 0.2;
  if (m.last !== null) {
    const diff = Math.abs(rtt - m.last);
    m.jitter = m.jitter === null ? diff : m.jitter * 0.8 + diff * 0.2;
  }
  m.last = rtt;
}
function sendPacket(packet: Outbound) {
  const ws = lan.socket;
  if (
    !lan.paired ||
    ws?.readyState !== WebSocket.OPEN ||
    ws.bufferedAmount > 192 * 1024
  )
    return false;
  const now = performance.now(),
    m = lan.metrics;
  if (now >= m.next && (m.probe === null || now - m.probe > 2500)) {
    m.next = now + 500;
    packet.probe = m.probe = now;
  }
  if (m.echo !== null) {
    packet.echo = m.echo;
    packet.wait = now - m.receivedAt;
    m.echo = null;
  }
  const wire =
    packet.type === "frame" && lan.compact ? packFrame(packet) : packet;
  const data = JSON.stringify({ ...wire, v: 1, seq: ++lan.serial });
  if (lan.channel?.readyState === "open" && data.length < 60000) {
    if (lan.channel.bufferedAmount > 192 * 1024) return false;
    try {
      lan.channel.send(data);
      return true;
    } catch {
      fallback(lan.peer);
    }
  }
  ws.send(data);
  return true;
}
export function receiveGameplay(raw: unknown) {
  if (!lan.paired) return;
  const packet = parseGameplay(raw, isGuest());
  if (!packet || packet.seq <= lan.received) return;
  if (packet.type === "input") {
    if (!lan.active || packet.round !== lan.round) return;
    receiveInput(packet);
  } else {
    if (
      lan.active &&
      (packet.round < lan.round ||
        (packet.round === lan.round && packet.index !== g.index))
    )
      return;
    receiveFrame(packet);
  }
  sampleNetwork(packet, performance.now());
  lan.received = packet.seq;
}
export function roomStatus(text: string) {
  $("#roomStatus").textContent = text;
  element("#launch", HTMLButtonElement).disabled = !lan.paired;
}
export function showRoom() {
  page("room");
  element("#launch", HTMLButtonElement).hidden = lan.role !== "host";
  $("#invite").hidden = lan.role !== "host";
  $("#joinRoom").hidden = true;
  $("#onlineInvite").hidden = true;
  $("#links").replaceChildren();
  $("#roomTitle").textContent = isGuest()
    ? "P2 · White tank"
    : lan.online
      ? "Host Game · P1 Blue"
      : "Wi-Fi co-op";
  $("#manualHost").hidden = !!lan.role || location.protocol !== "file:";
  $("#connect").hidden = true;
  element("#roomLevel", HTMLSelectElement).replaceChildren();
  if (lan.role === "host") {
    for (let i = 0; i <= unlocked(); i++)
      element("#roomLevel", HTMLSelectElement).add(
        new Option(
          `${Math.floor(i / 15) + 1} · ${(i % 15) + 1} — ${levelName(i)}`,
          String(i),
        ),
      );
    element("#roomLevel", HTMLSelectElement).value = String(unlocked());
  }
  roomStatus(
    !lan.role
      ? "Run lan/Start Wi-Fi.command on Mac or node lan/host.cjs. If the lobby doesn’t open, paste the private host link here. P2 opens the guest link in a browser."
      : lan.paired
        ? isGuest()
          ? "Connected. Waiting for the host to start."
          : "White tank connected. Pick a level to start."
        : "Waiting for the other tank…",
  );
}
export function leaveRoom() {
  closePeer();
  const socket = lan.socket;
  lan.socket = null;
  socket?.close();
  lan.role = "";
  lan.paired = false;
  lan.active = false;
  lan.remote = null;
  lan.events = [];
  chapterMenu.disabled = stageMenu.disabled = false;
  $("#home").textContent = "Home";
  if (location.hash)
    history.replaceState(null, "", location.href.split("#")[0]);
  home();
}
function disconnected(reason: string) {
  closePeer();
  lan.paired = false;
  lan.remote = null;
  releaseFire();
  keys.clear();
  if (lan.active) {
    if (state === "playing") change("paused");
    if (isGuest()) lan.round = -1;
    $("#tip").textContent = reason;
  } else roomStatus(reason);
}
export function connectRoom(role: "host" | "join", url: string, key: string) {
  profile.coop = true;
  lan.role = role;
  showRoom();
  roomStatus("Connecting…");
  const socket = new WebSocket(url);
  lan.socket = socket;
  socket.onopen = () => socket.send(key);
  socket.onclose = (e) => {
    if (lan.socket !== socket) return;
    disconnected(
      e.code === 4002
        ? "That tank is already connected. Close its old tab, then reload."
        : e.code === 4001
          ? "Expired invite. Ask the host for a new link."
          : lan.online
            ? e.code === 4003
              ? "Host closed the room. Leave to join another game."
              : "Connection lost. Leave and try again."
            : "Connection lost. Check the host helper and reload this page.",
    );
  };
  socket.onmessage = (e) => {
    if (lan.socket !== socket) return;
    const raw = readMessage(e.data);
    if (!raw || typeof raw !== "object" || !("type" in raw)) return;
    if (raw.type === "input" || raw.type === "frame")
      return receiveGameplay(raw);
    const packet = parseControl(raw);
    if (!packet) return;
    if (packet.type === "welcome") {
      if (lan.online && !packet.code) return;
      if (lan.online && !isGuest()) {
        $("#onlineInvite").hidden = false;
        $("#roomCode").textContent = packet.code ?? "";
        $("#copyInvite").textContent = "Copy link";
      }
      lan.links = lan.online
        ? isGuest()
          ? []
          : [`${location.origin}/#room=${packet.code}`]
        : (packet.links ?? []);
      $("#links").replaceChildren(
        ...lan.links.map((link) => {
          const field = document.createElement("input");
          field.readOnly = true;
          field.value = link;
          field.onclick = () => field.select();
          field.setAttribute("aria-label", "Guest link");
          return field;
        }),
      );
      roomStatus(
        isGuest()
          ? "Waiting for the host…"
          : lan.online
            ? "Share this code or link with a trusted player. Direct play shares your network address."
            : "Share the guest link with one player on your Wi-Fi.",
      );
    } else if (packet.type === "paired") {
      lan.paired = true;
      lan.received = lan.serial = 0;
      lan.compact = false;
      lan.metrics = freshMetrics();
      if (lan.online) startPeer();
      lan.lastSend = 0;
      lan.lastHeard = performance.now();
      roomStatus(
        isGuest()
          ? "Connected. Waiting for the host to start."
          : "White tank connected. Pick a level to start.",
      );
      if (lan.active) networkTip();
    } else if (packet.type === "left")
      disconnected(
        isGuest()
          ? "Host left. Waiting for the host to return."
          : "Partner left. Reopen the guest link to reconnect.",
      );
    else if (packet.type === "signal" && lan.online && lan.paired)
      acceptSignal(packet);
  };
}
export function initNetwork() {
  $("#wifi").onclick = showRoom;
  $("#exitRoom").onclick = leaveRoom;
  element("#launch", HTMLButtonElement).onclick = () => {
    if (lan.paired) {
      lan.active = true;
      load(Number(element("#roomLevel", HTMLSelectElement).value));
    }
  };
  lan.online = onlineSite;
  if (onlineSite) {
    initOnline();
    return;
  }
  const hostPattern = /#host=(\d{1,5}):([a-f0-9]{48})$/;
  $("#manualHost").onsubmit = (e) => {
    e.preventDefault();
    const field = element("#hostLink", HTMLInputElement),
      match = hostPattern.exec(field.value.trim());
    if (!match || Number(match[1]) > 65535 || !Number(match[1])) {
      roomStatus("Paste the private file:/// link, not the guest link.");
      return;
    }
    field.value = "";
    connectRoom("host", `ws://127.0.0.1:${match[1]}/host`, match[2]);
  };
  const host = hostPattern.exec(location.hash);
  const guest = /^#join=([a-f0-9]{32})$/.exec(location.hash);
  if (host && Number(host[1]) <= 65535 && location.protocol === "file:")
    connectRoom("host", `ws://127.0.0.1:${host[1]}/host`, host[2]);
  if (guest && location.protocol === "http:") {
    lan.role = "join";
    showRoom();
    roomStatus(
      "Join the blue tank on this Wi-Fi? The host chooses levels and difficulty.",
    );
    $("#connect").hidden = false;
    $("#connect").onclick = () =>
      connectRoom("join", `ws://${location.host}/join`, guest[1]);
  }
}
export function networkTip() {
  const slot = Number(isGuest());
  $("#tip").textContent =
    `${connectionName()} · ${slot ? "P2 White" : "P1 Blue"} · ` +
    (!g.players[slot].alive
      ? "Tank down — watching your partner."
      : !g.players[1 - slot].alive
        ? "Partner down — finish the arena solo."
        : (g.mission?.brief ?? ""));
}
export function receiveInput(packet: Command) {
  if (!lan.active || packet.round !== lan.round) return;
  if (![packet.dx, packet.dy, packet.x, packet.y].every(Number.isFinite))
    return;
  lan.lastHeard = performance.now();
  lan.compact = packet.compact === 1;
  if (packet.pause && state === "playing") {
    pause();
    return;
  }
  if (state !== "playing" && state !== "ready") return;
  lan.remote = {
    stamp: packet.stamp ?? null,
    dx: clamp(packet.dx, -1, 1),
    dy: clamp(packet.dy, -1, 1),
    x: clamp(packet.x, -100, g.width + 100),
    y: clamp(packet.y, -100, g.height + 100),
    fire: packet.fire === true || !!lan.remote?.fire,
    mine: packet.mine === true || !!lan.remote?.mine,
  };
  if (
    state === "ready" &&
    (lan.remote.dx || lan.remote.dy || lan.remote.fire || lan.remote.mine)
  )
    change("playing");
}
export function guestInput(pause = false, now = performance.now()) {
  const sent = sendPacket({
    type: "input",
    compact: 1,
    round: lan.round,
    stamp: now,
    ...input,
    fire: held || input.fire,
    pause,
  });
  if (sent) {
    input.mine = input.fire = false;
    lan.lastSend = now;
  }
}
export function hostInputs(): [Input, Input | null] {
  const second = lan.remote;
  if (second?.mine || second?.fire)
    lan.remote = { ...second, mine: false, fire: false };
  return [input, second];
}
export function hostFrame(now: number) {
  if (state === "menu" || !lan.active || !lan.paired || isGuest()) return;
  if (state === "playing" && now - lan.lastHeard > 1500) {
    lan.remote = null;
    pause();
  }
  if (
    now - lan.lastSend < (state === "playing" ? 30 : 150) &&
    state === lan.sentState
  )
    return;
  const owned = <T extends { owner: Tank }>(items: T[]) =>
    items.map(({ owner, ...item }) => ({
      ...item,
      owner: g.tanks.indexOf(owner),
    }));
  const packet: Omit<Frame, "seq"> = {
    type: "frame",
    round: lan.round,
    stamp: lan.remote?.stamp,
    state,
    index: g.index,
    time: g.time,
    walls: g.walls,
    zones: g.zones,
    tanks: lan.compact
      ? g.tanks
      : g.tanks.map(({ focus, target, plan, mark, waypoint, ...tank }) => tank),
    shots: owned(g.shots),
    mines: owned(g.mines),
    events: lan.events,
  };
  if (sendPacket(packet)) {
    lan.sentState = state;
    lan.lastSend = now;
    lan.events = [];
  }
}
export function guestView(now: number) {
  return interpolate(g, input, state, now);
}
export function receiveFrame(packet: Frame) {
  if (!lan.active || lan.round !== packet.round) {
    lan.active = true;
    lan.round = packet.round;
    load(packet.index);
  }
  const shots = packet.shots.map((s) => ({
    ...s,
    owner: g.tanks[s.owner],
    armed: false,
    travel: 0,
    nextEmber: 40,
  }));
  rememberMotion(g, state, packet, shots, performance.now());
  const previous = g.time;
  g.time = packet.time;
  g.walls = packet.walls;
  g.zones = packet.zones;
  for (let i = 0; i < g.tanks.length; i++) {
    const t = g.tanks[i],
      next = packet.tanks[i],
      travel = distance(t, next);
    if (travel > 0 && travel < 40) {
      if (i === 1) treadSound(travel);
      if (next.tread < t.tread || travel >= 8)
        g.tracks.push({
          x: next.x,
          y: next.y,
          angle: next.angle,
          time: g.time,
        });
    }
    Object.assign(t, next);
  }
  if (previous !== g.time)
    g.tracks = g.tracks.filter((m) => g.time - m.time < 12);
  g.shots = shots;
  g.mines = packet.mines.map((m) => ({
    ...m,
    owner: g.tanks[m.owner],
    arm: 0,
  }));
  for (const [kind, x, y, color] of packet.events) emit(kind, x, y, color);
  if (state !== packet.state) {
    change(packet.state);
    if (state === "won") recordClear(g.index);
  }
  if (!g.lossShown && !g.players.every((t) => t.alive)) {
    networkTip();
    g.lossShown = true;
  }
}
