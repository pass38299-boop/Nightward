import type { ClientMessage, ServerMessage } from '../shared/types';

export type NetworkStatus = 'disconnected' | 'connecting' | 'connected';

const SERVER_URL_KEY = 'nightward_server_url_v1';

function normalizeWsUrl(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('wss://') || trimmed.startsWith('ws://')) {
    return trimmed.endsWith('/ws') ? trimmed : `${trimmed.replace(/\/+$/, '')}/ws`;
  }
  if (trimmed.startsWith('https://')) {
    const base = trimmed.replace(/^https:\/\//, 'wss://').replace(/\/+$/, '');
    return base.endsWith('/ws') ? base : `${base}/ws`;
  }
  if (trimmed.startsWith('http://')) {
    const base = trimmed.replace(/^http:\/\//, 'ws://').replace(/\/+$/, '');
    return base.endsWith('/ws') ? base : `${base}/ws`;
  }
  return `wss://${trimmed.replace(/\/+$/, '')}/ws`;
}

export class MultiplayerClient {
  private ws: WebSocket | null = null;
  private status: NetworkStatus = 'disconnected';
  private listeners = new Set<(msg: ServerMessage) => void>();
  private statusListeners = new Set<(status: NetworkStatus) => void>();
  private reconnectTimer: number | null = null;
  private closedManually = false;
  private customUrl = '';

  constructor() {
    try {
      this.customUrl = localStorage.getItem(SERVER_URL_KEY) || '';
    } catch {
      this.customUrl = '';
    }
  }

  getServerUrl(): string {
    const saved = normalizeWsUrl(this.customUrl);
    if (saved) return saved;
    const configuredWs = (import.meta.env.VITE_WS_URL as string | undefined)?.trim();
    if (configuredWs) return normalizeWsUrl(configuredWs);
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    return `${protocol}//${window.location.host}/ws`;
  }

  setServerUrl(raw: string) {
    this.customUrl = raw.trim();
    try {
      if (this.customUrl) localStorage.setItem(SERVER_URL_KEY, this.customUrl);
      else localStorage.removeItem(SERVER_URL_KEY);
    } catch {
      // ignore
    }
    this.retryNow();
  }

  connect() {
    if (this.ws && (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)) {
      return;
    }
    this.closedManually = false;
    this.setStatus('connecting');

    const url = this.getServerUrl();

    try {
      const ws = new WebSocket(url);
      this.ws = ws;

      ws.onopen = () => {
        this.setStatus('connected');
      };

      ws.onmessage = (ev) => {
        try {
          const parsed = JSON.parse(String(ev.data)) as ServerMessage;
          this.listeners.forEach((fn) => fn(parsed));
        } catch {
          // ignore malformed packet
        }
      };

      ws.onclose = () => {
        this.ws = null;
        this.setStatus('disconnected');
        if (!this.closedManually) {
          this.scheduleReconnect();
        }
      };

      ws.onerror = () => {
        ws.close();
      };
    } catch {
      this.setStatus('disconnected');
      this.scheduleReconnect();
    }
  }

  private scheduleReconnect() {
    if (this.reconnectTimer !== null) return;
    this.reconnectTimer = window.setTimeout(() => {
      this.reconnectTimer = null;
      this.connect();
    }, 3000);
  }

  retryNow() {
    if (this.reconnectTimer !== null) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.ws) {
      try {
        this.ws.close();
      } catch {
        // ignore
      }
      this.ws = null;
    }
    this.connect();
  }

  isConnected(): boolean {
    return this.status === 'connected' && this.ws?.readyState === WebSocket.OPEN;
  }

  private setStatus(status: NetworkStatus) {
    this.status = status;
    this.statusListeners.forEach((fn) => fn(status));
  }

  getStatus(): NetworkStatus {
    return this.status;
  }

  send(msg: ClientMessage): boolean {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(msg));
      return true;
    }
    return false;
  }

  onMessage(fn: (msg: ServerMessage) => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  onStatus(fn: (status: NetworkStatus) => void): () => void {
    this.statusListeners.add(fn);
    fn(this.status);
    return () => this.statusListeners.delete(fn);
  }

  dispose() {
    this.closedManually = true;
    if (this.reconnectTimer !== null) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    this.ws?.close();
    this.ws = null;
  }
}
