import type { ClientMessage, ServerMessage } from '../shared/types';

export interface VoiceCallbacks {
  sendSignal: (msg: ClientMessage) => void;
  onMicLevel?: (level: number, speaking: boolean) => void;
  onStatusChange?: (status: 'off' | 'active' | 'denied') => void;
}

const RTC_CONFIG: RTCConfiguration = {
  iceServers: [{ urls: 'stun:stun.l.google.com:19302' }],
};

export class ProximityVoiceManager {
  private stream: MediaStream | null = null;
  private audioCtx: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private dataArray: Uint8Array<ArrayBuffer> | null = null;
  private peers = new Map<string, RTCPeerConnection>();
  private audioEls = new Map<string, HTMLAudioElement>();
  private enabled = false;
  private pushToTalk = true;
  private pttHeld = false;
  private level = 0;
  private speaking = false;
  private callbacks: VoiceCallbacks;

  constructor(callbacks: VoiceCallbacks) {
    this.callbacks = callbacks;
  }

  async enable(): Promise<boolean> {
    if (this.stream) {
      this.enabled = true;
      this.updateTrackMute();
      this.callbacks.onStatusChange?.('active');
      return true;
    }
    if (!navigator.mediaDevices?.getUserMedia) {
      this.callbacks.onStatusChange?.('denied');
      return false;
    }
    try {
      this.stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
        video: false,
      });
      this.enabled = true;
      this.audioCtx = new AudioContext();
      const src = this.audioCtx.createMediaStreamSource(this.stream);
      this.analyser = this.audioCtx.createAnalyser();
      this.analyser.fftSize = 256;
      src.connect(this.analyser);
      this.dataArray = new Uint8Array(new ArrayBuffer(this.analyser.frequencyBinCount));
      this.updateTrackMute();
      this.callbacks.onStatusChange?.('active');
      return true;
    } catch {
      this.enabled = false;
      this.callbacks.onStatusChange?.('denied');
      return false;
    }
  }

  disable() {
    this.enabled = false;
    this.speaking = false;
    this.level = 0;
    this.updateTrackMute();
    this.callbacks.onStatusChange?.('off');
    this.callbacks.onMicLevel?.(0, false);
  }

  setPushToTalk(ptt: boolean) {
    this.pushToTalk = ptt;
    this.updateTrackMute();
  }

  setPttHeld(held: boolean) {
    this.pttHeld = held;
    this.updateTrackMute();
  }

  private updateTrackMute() {
    if (!this.stream) return;
    const transmit = this.enabled && (!this.pushToTalk || this.pttHeld);
    for (const track of this.stream.getAudioTracks()) {
      track.enabled = transmit;
    }
  }

  sampleMicLevel(): { level: number; speaking: boolean } {
    if (!this.enabled || !this.analyser || !this.dataArray) {
      this.level = 0;
      this.speaking = false;
      return { level: 0, speaking: false };
    }
    const transmit = !this.pushToTalk || this.pttHeld;
    if (!transmit) {
      this.level = 0;
      this.speaking = false;
      return { level: 0, speaking: false };
    }
    this.analyser.getByteFrequencyData(this.dataArray);
    let sum = 0;
    for (let i = 0; i < this.dataArray.length; i++) sum += this.dataArray[i];
    const avg = sum / this.dataArray.length / 128;
    this.level = Math.min(1, avg);
    this.speaking = this.level > 0.08;
    this.callbacks.onMicLevel?.(this.level, this.speaking);
    return { level: this.level, speaking: this.speaking };
  }

  private ensurePeer(peerId: string): RTCPeerConnection {
    const existing = this.peers.get(peerId);
    if (existing) return existing;

    const pc = new RTCPeerConnection(RTC_CONFIG);
    if (this.stream) {
      for (const track of this.stream.getTracks()) {
        pc.addTrack(track, this.stream);
      }
    }

    pc.onicecandidate = (ev) => {
      if (ev.candidate) {
        this.callbacks.sendSignal({
          type: 'rtc:ice',
          targetId: peerId,
          candidate: ev.candidate.toJSON(),
        });
      }
    };

    pc.ontrack = (ev) => {
      let el = this.audioEls.get(peerId);
      if (!el) {
        el = document.createElement('audio');
        el.autoplay = true;
        el.setAttribute('playsinline', 'true');
        this.audioEls.set(peerId, el);
      }
      el.srcObject = ev.streams[0];
    };

    this.peers.set(peerId, pc);
    return pc;
  }

  async connectToPeer(peerId: string) {
    if (!this.stream) return;
    try {
      const pc = this.ensurePeer(peerId);
      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      this.callbacks.sendSignal({
        type: 'rtc:offer',
        targetId: peerId,
        sdp: offer,
      });
    } catch {
      // Ignore signaling error if peer closed
    }
  }

  async handleSignal(msg: Extract<ServerMessage, { type: 'rtc:offer' | 'rtc:answer' | 'rtc:ice' }>) {
    try {
      const pc = this.ensurePeer(msg.fromId);
      if (msg.type === 'rtc:offer') {
        await pc.setRemoteDescription(new RTCSessionDescription(msg.sdp));
        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        this.callbacks.sendSignal({
          type: 'rtc:answer',
          targetId: msg.fromId,
          sdp: answer,
        });
      } else if (msg.type === 'rtc:answer') {
        await pc.setRemoteDescription(new RTCSessionDescription(msg.sdp));
      } else if (msg.type === 'rtc:ice') {
        await pc.addIceCandidate(new RTCIceCandidate(msg.candidate));
      }
    } catch {
      // Ignore invalid ICE timing
    }
  }

  updateSpatialVolume(peerId: string, distance: number) {
    const el = this.audioEls.get(peerId);
    if (!el) return;
    const maxHear = 20;
    const vol = Math.max(0, Math.min(1, 1 - distance / maxHear));
    el.volume = vol * vol;
  }

  removePeer(peerId: string) {
    const pc = this.peers.get(peerId);
    if (pc) {
      pc.close();
      this.peers.delete(peerId);
    }
    const el = this.audioEls.get(peerId);
    if (el) {
      el.pause();
      el.srcObject = null;
      this.audioEls.delete(peerId);
    }
  }

  dispose() {
    for (const id of Array.from(this.peers.keys())) {
      this.removePeer(id);
    }
    if (this.stream) {
      this.stream.getTracks().forEach((t) => t.stop());
      this.stream = null;
    }
    this.audioCtx?.close().catch(() => {});
    this.audioCtx = null;
  }
}
