import { readMessage, type Signal } from "./protocol.js";
import {
  connectRoom,
  lan,
  showRoom,
  roomStatus,
  networkTip,
  isGuest,
  receiveGameplay,
} from "./network.js";
import { profile } from "../client/profile.js";
import { $, element } from "../render/surface.js";
export const onlineSite = !!document.querySelector(
  'meta[name="bankshot-online"]',
);
const validCode = /^[A-HJ-NP-Z2-9]{6}$/;
function onlineConnect(role: "host" | "join", key: string) {
  const url = new URL("/rooms/v1", location.href);
  url.protocol = location.protocol === "https:" ? "wss:" : "ws:";
  connectRoom(role, url.href, key);
}
function joinPrompt(code = "") {
  profile.coop = true;
  lan.role = "join";
  showRoom();
  $("#joinRoom").hidden = false;
  element("#codeInput", HTMLInputElement).value = code;
  roomStatus(
    "Enter the six-character code from your host. Only join people you trust: direct connections share your network address.",
  );
  element("#codeInput", HTMLInputElement).focus();
}
export function initOnline() {
  $("#createGame").onclick = () => onlineConnect("host", "new");
  $("#joinGame").onclick = () => joinPrompt();
  $("#joinRoom").onsubmit = (e) => {
    e.preventDefault();
    const code = element("#codeInput", HTMLInputElement)
      .value.trim()
      .toUpperCase();
    if (!validCode.test(code)) {
      roomStatus("Use six letters or numbers, excluding I, O, 0 and 1.");
      return;
    }
    history.replaceState(null, "", "#room=" + code);
    onlineConnect("join", code);
  };
  $("#copyInvite").onclick = async () => {
    const field = element("#links input", HTMLInputElement);
    if (!field) return;
    try {
      await navigator.clipboard.writeText(field.value);
      $("#copyInvite").textContent = "Copied!";
    } catch {
      field.select();
      $("#copyInvite").textContent = "Press Ctrl/Cmd+C";
    }
  };
  const invite = location.hash.match(/^#room=(.+)$/)?.[1]?.toUpperCase();
  if (invite && validCode.test(invite)) joinPrompt(invite);
}
export function closePeer() {
  const peer = lan.peer;
  lan.peer = null;
  lan.channel = null;
  peer?.close();
}
function peerSignal(
  info: { relay: true } | { description: RTCSessionDescription | null },
) {
  if (lan.socket?.readyState === WebSocket.OPEN)
    lan.socket.send(JSON.stringify({ type: "signal", ...info }));
}
export function fallback(peer: RTCPeerConnection | null | undefined) {
  if (!peer || lan.peer !== peer) return;
  closePeer();
  peerSignal({ relay: true });
  if (lan.active) networkTip();
}
// Relay immediately during negotiation. Switch transports only once the data channel opens.
export async function startPeer() {
  closePeer();
  if (!window.RTCPeerConnection) return;
  let peer: RTCPeerConnection | undefined;
  try {
    const local = ["localhost", "127.0.0.1"].includes(location.hostname);
    peer = new RTCPeerConnection({
      iceServers: local ? [] : [{ urls: "stun:stun.cloudflare.com:3478" }],
    });
    lan.peer = peer;
    const channel = peer.createDataChannel("bankshot-v1", {
      negotiated: true,
      id: 0,
    });
    lan.channel = channel;
    channel.onopen = () => {
      if (lan.active) networkTip();
    };
    channel.onclose = channel.onerror = () => fallback(peer);
    channel.onmessage = (e) => {
      if (
        lan.peer !== peer ||
        typeof e.data !== "string" ||
        e.data.length > (isGuest() ? 262144 : 512)
      )
        return;
      receiveGameplay(readMessage(e.data));
    };
    peer.onconnectionstatechange = () => {
      if (peer && ["failed", "disconnected"].includes(peer.connectionState))
        fallback(peer);
    };
    if (!isGuest()) await describePeer(peer);
  } catch {
    fallback(peer);
  }
}
async function describePeer(peer: RTCPeerConnection) {
  await peer.setLocalDescription();
  if (peer.iceGatheringState !== "complete")
    await new Promise((resolve) => {
      const finish = () => {
        clearTimeout(timer);
        peer.onicegatheringstatechange = null;
        resolve(null);
      };
      const timer = setTimeout(finish, 3500);
      peer.onicegatheringstatechange = () => {
        if (peer.iceGatheringState === "complete") finish();
      };
    });
  if (lan.peer === peer) peerSignal({ description: peer.localDescription });
}
export async function acceptSignal(packet: Signal) {
  const peer = lan.peer;
  if (!peer) return;
  if (packet.relay) {
    closePeer();
    if (lan.active) networkTip();
    return;
  }
  if (packet.description?.type !== (isGuest() ? "offer" : "answer")) return;
  try {
    await peer.setRemoteDescription(packet.description);
    if (isGuest() && lan.peer === peer) await describePeer(peer);
  } catch {
    fallback(peer);
  }
}
