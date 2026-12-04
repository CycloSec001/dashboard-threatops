import { getAuthState, getRealtimeWebSocketUrl, logout, subscribeAuth } from './client'

const listeners = new Set()
let socket = null
let reconnectTimer = null
let authUnsubscribe = null
let reconnectAttempts = 0

function notify(message) {
  listeners.forEach(listener => listener(message))
}

function stopConnection() {
  if (reconnectTimer) {
    clearTimeout(reconnectTimer)
    reconnectTimer = null
  }
  if (socket) {
    const currentSocket = socket
    socket = null
    currentSocket.close(1000, 'No authenticated listeners.')
  }
}

function scheduleReconnect() {
  if (!listeners.size || !getAuthState().token || reconnectTimer) return
  const delay = Math.min(30000, 1000 * (2 ** reconnectAttempts))
  reconnectAttempts += 1
  reconnectTimer = setTimeout(() => {
    reconnectTimer = null
    connect()
  }, delay)
  notify({ type: 'connection.status', status: 'reconnecting' })
}

function connect() {
  if (!listeners.size || !getAuthState().token || socket) return
  let url
  try {
    url = getRealtimeWebSocketUrl()
  } catch {
    notify({ type: 'connection.status', status: 'error' })
    scheduleReconnect()
    return
  }
  if (!url) {
    notify({ type: 'connection.status', status: 'unconfigured' })
    return
  }

  notify({ type: 'connection.status', status: 'connecting' })
  let currentSocket
  try {
    currentSocket = new WebSocket(url)
  } catch {
    notify({ type: 'connection.status', status: 'error' })
    scheduleReconnect()
    return
  }
  socket = currentSocket
  currentSocket.onopen = () => {
    const token = getAuthState().token
    if (!token) {
      currentSocket.close(1000, 'Session ended.')
      return
    }
    currentSocket.send(JSON.stringify({ type: 'auth', token }))
  }
  currentSocket.onmessage = event => {
    try {
      const message = JSON.parse(event.data)
      if (message.type === 'connection.ready') {
        reconnectAttempts = 0
        notify({ type: 'connection.status', status: 'connected' })
      }
      notify(message)
    } catch {
      notify({ type: 'connection.status', status: 'error' })
    }
  }
  currentSocket.onerror = () => notify({ type: 'connection.status', status: 'error' })
  currentSocket.onclose = event => {
    const wasCurrentSocket = socket === currentSocket
    if (wasCurrentSocket) socket = null
    if (wasCurrentSocket && event.code === 4401 && getAuthState().token) {
      logout()
      return
    }
    if (wasCurrentSocket) scheduleReconnect()
  }
}

export function subscribeRealtime(listener) {
  listeners.add(listener)
  if (!authUnsubscribe) {
    authUnsubscribe = subscribeAuth((_user, token) => {
      if (!token) {
        stopConnection()
        notify({ type: 'connection.status', status: 'disconnected' })
        return
      }
      stopConnection()
      reconnectAttempts = 0
      connect()
    })
  }
  connect()

  return () => {
    listeners.delete(listener)
    if (!listeners.size) {
      stopConnection()
      authUnsubscribe?.()
      authUnsubscribe = null
    }
  }
}
