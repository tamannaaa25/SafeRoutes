// SafeRoutes 2.0 - Real-Time WebSocket Client & Event Dispatcher
import { authService } from './authService';

class WebSocketService {
  constructor() {
    this.socket = null;
    this.listeners = new Map(); // event -> Set of callbacks
    this.reconnectTimer = null;
    this.reconnectAttempts = 0;
    this.maxReconnectDelay = 10000;
    this.heartbeatTimer = null;
    this.isConnected = false;
  }

  getWebSocketUrl() {
    const rawApiBase = (import.meta.env?.VITE_API_BASE_URL || '/api').trim();
    const token = authService.getToken();
    const role = authService.getUserRole() || 'citizen';

    let wsBase;
    if (rawApiBase.startsWith('http://')) {
      wsBase = rawApiBase.replace('http://', 'ws://');
    } else if (rawApiBase.startsWith('https://')) {
      wsBase = rawApiBase.replace('https://', 'wss://');
    } else {
      const loc = window.location;
      const proto = loc.protocol === 'https:' ? 'wss:' : 'ws:';
      // In Vite dev on port 3000, backend is proxy on port 8000
      if (loc.port === '3000') {
        wsBase = `${proto}//${loc.hostname}:8000/api`;
      } else {
        wsBase = `${proto}//${loc.host}/api`;
      }
    }

    // Strip trailing slash
    wsBase = wsBase.replace(/\/+$/, '');
    const url = `${wsBase}/ws?role=${encodeURIComponent(role)}${token ? `&token=${encodeURIComponent(token)}` : ''}`;
    return url;
  }

  connect() {
    if (this.socket && (this.socket.readyState === WebSocket.OPEN || this.socket.readyState === WebSocket.CONNECTING)) {
      return;
    }

    try {
      const url = this.getWebSocketUrl();
      this.socket = new WebSocket(url);

      this.socket.onopen = () => {
        this.isConnected = true;
        this.reconnectAttempts = 0;
        console.log('[SafeRoutes WS] Connected successfully to real-time event broker.');
        this.startHeartbeat();
        this.emitLocal('connection_status', { connected: true });
      };

      this.socket.onmessage = (event) => {
        try {
          const payload = JSON.parse(event.data);
          if (payload.event && payload.event !== 'pong') {
            this.emitLocal(payload.event, payload.data);
          }
        } catch (e) {
          console.warn('[SafeRoutes WS] Parse error:', e);
        }
      };

      this.socket.onclose = () => {
        this.isConnected = false;
        this.stopHeartbeat();
        this.emitLocal('connection_status', { connected: false });
        this.scheduleReconnect();
      };

      this.socket.onerror = (err) => {
        console.warn('[SafeRoutes WS] Error on socket:', err);
      };
    } catch (e) {
      console.warn('[SafeRoutes WS] Connection attempt failed:', e);
      this.scheduleReconnect();
    }
  }

  scheduleReconnect() {
    if (this.reconnectTimer) return;
    this.reconnectAttempts += 1;
    const delay = Math.min(1000 * Math.pow(1.5, this.reconnectAttempts), this.maxReconnectDelay);
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      this.connect();
    }, delay);
  }

  startHeartbeat() {
    this.stopHeartbeat();
    this.heartbeatTimer = setInterval(() => {
      if (this.socket && this.socket.readyState === WebSocket.OPEN) {
        this.socket.send('ping');
      }
    }, 25000);
  }

  stopHeartbeat() {
    if (this.heartbeatTimer) {
      clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
  }

  disconnect() {
    this.stopHeartbeat();
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.socket) {
      this.socket.close();
      this.socket = null;
    }
    this.isConnected = false;
  }

  subscribe(event, callback) {
    if (!this.listeners.has(event)) {
      this.listeners.set(event, new Set());
    }
    this.listeners.get(event).add(callback);

    // Return cleanup unsubscribe function
    return () => {
      const set = this.listeners.get(event);
      if (set) {
        set.delete(callback);
      }
    };
  }

  emitLocal(event, data) {
    const set = this.listeners.get(event);
    if (set) {
      set.forEach((cb) => {
        try {
          cb(data);
        } catch (e) {
          console.error(`[SafeRoutes WS] Error in listener for ${event}:`, e);
        }
      });
    }
  }
}

export const wsService = new WebSocketService();
