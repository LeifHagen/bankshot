import { profile } from '../client/profile.ts'
import { $, element } from '../render/surface.ts'
import { channelName, roomPath } from './constants.ts'
import { readMessage, type Signal } from './protocol.ts'
export const onlineSite = !!document.querySelector(
  'meta[name="bankshot-online"]',
)
import type { Session } from './session.ts'
interface RoomActions {
  connection: Session
  connectRoom(role: 'host' | 'join', url: string, key: string): void
  showRoom(): void
  roomStatus(text: string): void
  networkTip(): void
  isGuest(): boolean
  receiveGameplay(raw: unknown): void
}
export function createOnline({
  connection,
  connectRoom,
  showRoom,
  roomStatus,
  networkTip,
  isGuest,
  receiveGameplay,
}: RoomActions) {
  const validCode = /^[A-HJ-NP-Z2-9]{6}$/
  function onlineConnect(role: 'host' | 'join', key: string) {
    const url = new URL(roomPath, location.href)
    url.protocol = location.protocol === 'https:' ? 'wss:' : 'ws:'
    connectRoom(role, url.href, key)
  }
  function joinPrompt(code = '') {
    profile.coop = true
    connection.role = 'join'
    showRoom()
    $('#joinRoom').hidden = false
    element('#codeInput', HTMLInputElement).value = code
    roomStatus(
      'Enter the six-character code from your host. Only join people you trust: direct connections share your network address.',
    )
    element('#codeInput', HTMLInputElement).focus()
  }
  function initOnline() {
    $('#createGame').onclick = () => onlineConnect('host', 'new')
    $('#joinGame').onclick = () => joinPrompt()
    $('#joinRoom').onsubmit = (e) => {
      e.preventDefault()
      const code = element('#codeInput', HTMLInputElement)
        .value.trim()
        .toUpperCase()
      if (!validCode.test(code)) {
        roomStatus('Use six letters or numbers, excluding I, O, 0 and 1.')
        return
      }
      history.replaceState(null, '', '#room=' + code)
      onlineConnect('join', code)
    }
    $('#copyInvite').onclick = async () => {
      const field = element('#links input', HTMLInputElement)
      if (!field) return
      try {
        await navigator.clipboard.writeText(field.value)
        $('#copyInvite').textContent = 'Copied!'
      } catch {
        field.select()
        $('#copyInvite').textContent = 'Press Ctrl/Cmd+C'
      }
    }
    const invite = location.hash.match(/^#room=(.+)$/)?.[1]?.toUpperCase()
    if (invite && validCode.test(invite)) joinPrompt(invite)
  }
  function closePeer() {
    const peer = connection.peer
    connection.peer = null
    connection.channel = null
    peer?.close()
  }
  function peerSignal(
    info: { relay: true } | { description: RTCSessionDescription | null },
  ) {
    if (connection.socket?.readyState === WebSocket.OPEN)
      connection.socket.send(JSON.stringify({ type: 'signal', ...info }))
  }
  function fallback(peer: RTCPeerConnection | null | undefined) {
    if (!peer || connection.peer !== peer) return
    closePeer()
    peerSignal({ relay: true })
    if (connection.active) networkTip()
  }
  // Relay immediately during negotiation. Switch transports only once the data channel opens.
  async function startPeer() {
    closePeer()
    if (!window.RTCPeerConnection) return
    let peer: RTCPeerConnection | undefined
    try {
      const local = ['localhost', '127.0.0.1'].includes(location.hostname)
      peer = new RTCPeerConnection({
        iceServers: local ? [] : [{ urls: 'stun:stun.cloudflare.com:3478' }],
      })
      connection.peer = peer
      const channel = peer.createDataChannel(channelName, {
        negotiated: true,
        id: 0,
      })
      connection.channel = channel
      channel.onopen = () => {
        if (connection.active) networkTip()
      }
      channel.onclose = channel.onerror = () => fallback(peer)
      channel.onmessage = (e) => {
        if (
          connection.peer !== peer ||
          typeof e.data !== 'string' ||
          e.data.length > (isGuest() ? 262144 : 512)
        )
          return
        receiveGameplay(readMessage(e.data))
      }
      peer.onconnectionstatechange = () => {
        if (peer && ['failed', 'disconnected'].includes(peer.connectionState))
          fallback(peer)
      }
      if (!isGuest()) await describePeer(peer)
    } catch {
      fallback(peer)
    }
  }
  async function describePeer(peer: RTCPeerConnection) {
    await peer.setLocalDescription()
    if (peer.iceGatheringState !== 'complete')
      await new Promise((resolve) => {
        const finish = () => {
          clearTimeout(timer)
          peer.onicegatheringstatechange = null
          resolve(null)
        }
        const timer = setTimeout(finish, 3500)
        peer.onicegatheringstatechange = () => {
          if (peer.iceGatheringState === 'complete') finish()
        }
      })
    if (connection.peer === peer)
      peerSignal({ description: peer.localDescription })
  }
  async function acceptSignal(packet: Signal) {
    const peer = connection.peer
    if (!peer) return
    if (packet.relay) {
      closePeer()
      if (connection.active) networkTip()
      return
    }
    if (packet.description?.type !== (isGuest() ? 'offer' : 'answer')) return
    try {
      await peer.setRemoteDescription(packet.description)
      if (isGuest() && connection.peer === peer) await describePeer(peer)
    } catch {
      fallback(peer)
    }
  }

  return { initOnline, closePeer, fallback, startPeer, acceptSignal }
}
