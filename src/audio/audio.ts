import cityUrl from '../assets/audio/music-city.mp3?url';
import bridgeUrl from '../assets/audio/music-bridge.mp3?url';
import leftUrl from '../assets/audio/music-left.mp3?url';
import engineUrl from '../assets/audio/engine.wav?url';
import windUrl from '../assets/audio/wind.wav?url';
import hornUrl from '../assets/audio/horn.wav?url';
import horn2Url from '../assets/audio/horn2.wav?url';
import brakeUrl from '../assets/audio/brake.wav?url';
import doorUrl from '../assets/audio/door.wav?url';
import bellUrl from '../assets/audio/bell.wav?url';
import coinUrl from '../assets/audio/coin.wav?url';
import crashUrl from '../assets/audio/crash.wav?url';
import thudUrl from '../assets/audio/thud.wav?url';
import skidUrl from '../assets/audio/skid.wav?url';
import clickUrl from '../assets/audio/click.wav?url';
import radioUrl from '../assets/audio/radio.wav?url';
import arriveUrl from '../assets/audio/arrive.wav?url';
import failUrl from '../assets/audio/fail.wav?url';
import starUrl from '../assets/audio/star.wav?url';
import whooshUrl from '../assets/audio/whoosh.wav?url';

export type MusicId = 'city' | 'bridge' | 'left';
export type SfxId =
  | 'horn'
  | 'horn2'
  | 'brake'
  | 'door'
  | 'bell'
  | 'coin'
  | 'crash'
  | 'thud'
  | 'skid'
  | 'click'
  | 'radio'
  | 'arrive'
  | 'fail'
  | 'star'
  | 'whoosh';

interface Track {
  buffer: AudioBuffer;
  source: AudioBufferSourceNode;
  gain: GainNode;
}

const URLS: Record<string, string> = {
  city: cityUrl,
  bridge: bridgeUrl,
  left: leftUrl,
  engine: engineUrl,
  wind: windUrl,
  horn: hornUrl,
  horn2: horn2Url,
  brake: brakeUrl,
  door: doorUrl,
  bell: bellUrl,
  coin: coinUrl,
  crash: crashUrl,
  thud: thudUrl,
  skid: skidUrl,
  click: clickUrl,
  radio: radioUrl,
  arrive: arriveUrl,
  fail: failUrl,
  star: starUrl,
  whoosh: whooshUrl,
};

const MUSIC_IDS: MusicId[] = ['city', 'bridge', 'left'];
const SFX_KEYS: SfxId[] = [
  'horn',
  'horn2',
  'brake',
  'door',
  'bell',
  'coin',
  'crash',
  'thud',
  'skid',
  'click',
  'radio',
  'arrive',
  'fail',
  'star',
  'whoosh',
];
// В меню нужен только городской трек. Остальные районы догружаются по пути.
const BASE_KEYS = ['city', 'engine', 'wind', ...SFX_KEYS];

export class AudioEngine {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private musicBus: GainNode | null = null;
  private sfxBus: GainNode | null = null;
  private engineBus: GainNode | null = null;
  private windBus: GainNode | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private buffers = new Map<string, AudioBuffer>();
  private tracks = new Map<MusicId, Track>();
  private musicLoading = new Map<MusicId, Promise<void>>();
  private sfx = new Map<SfxId, AudioBuffer>();
  private engineSource: AudioBufferSourceNode | null = null;
  private windSource: AudioBufferSourceNode | null = null;
  private engineFilter: BiquadFilterNode | null = null;
  private windGain: GainNode | null = null;
  private engineGain: GainNode | null = null;
  private started = false;
  private musicEnabled = true;
  private sfxEnabled = true;
  private mode: 'menu' | 'game' | 'result' = 'menu';
  private district: MusicId = 'city';
  private muted = false;
  private lastSfxAt = new Map<string, number>();

  async init(onProgress?: (loaded: number, total: number) => void): Promise<void> {
    const Ctor: typeof AudioContext | undefined =
      window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return;
    this.ctx = new Ctor();
    const ctx = this.ctx;
    this.master = ctx.createGain();
    this.master.gain.value = 0.9;
    this.compressor = ctx.createDynamicsCompressor();
    this.compressor.threshold.value = -16;
    this.compressor.knee.value = 18;
    this.compressor.ratio.value = 3;
    this.compressor.attack.value = 0.008;
    this.compressor.release.value = 0.24;
    this.master.connect(this.compressor);
    this.compressor.connect(ctx.destination);

    this.musicBus = ctx.createGain();
    this.musicBus.gain.value = 0.8;
    this.musicBus.connect(this.master);
    this.sfxBus = ctx.createGain();
    this.sfxBus.gain.value = 0.8;
    this.sfxBus.connect(this.master);
    this.engineBus = ctx.createGain();
    this.engineBus.gain.value = 0.0;
    this.engineBus.connect(this.master);
    this.windBus = ctx.createGain();
    this.windBus.gain.value = 0.0;
    this.windBus.connect(this.master);

    const keys = BASE_KEYS;
    let done = 0;
    const total = keys.length;
    await Promise.all(
      keys.map(async (key) => {
        try {
          const res = await fetch(URLS[key]);
          if (!res.ok) throw new Error(String(res.status));
          const data = await res.arrayBuffer();
          const buffer = await ctx.decodeAudioData(data.slice(0));
          this.buffers.set(key, buffer);
        } catch {
          /* Звук не критичен для игры. */
        }
        done += 1;
        onProgress?.(done, total);
      }),
    );

    for (const id of MUSIC_IDS) {
      const b = this.buffers.get(id);
      if (!b) continue;
      this.createTrack(id, b);
    }
    for (const key of SFX_KEYS) {
      const b = this.buffers.get(key);
      if (b) this.sfx.set(key, b);
    }
    this.prepareLoops();
  }

  private createTrack(id: MusicId, buffer: AudioBuffer): void {
    const ctx = this.ctx;
    if (!ctx || !this.musicBus || this.tracks.has(id)) return;
    const gain = ctx.createGain();
    gain.gain.value = 0;
    gain.connect(this.musicBus);
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    source.connect(gain);
    this.tracks.set(id, { buffer, source, gain });
    if (this.started) {
      try {
        source.start(0);
      } catch {
        /* already started */
      }
    }
  }

  /** Догрузка музыки района без блокировки старта игры. */
  ensureMusic(id: MusicId): Promise<void> {
    if (!this.ctx) return Promise.resolve();
    if (this.tracks.has(id)) return Promise.resolve();
    const pending = this.musicLoading.get(id);
    if (pending) return pending;
    const ctx = this.ctx;
    const task = (async () => {
      try {
        const res = await fetch(URLS[id]);
        if (!res.ok) throw new Error(String(res.status));
        const data = await res.arrayBuffer();
        const buffer = await ctx.decodeAudioData(data.slice(0));
        this.buffers.set(id, buffer);
        this.createTrack(id, buffer);
        this.applyMix(1.2);
      } catch {
        /* трек не загрузился — играем без него */
      } finally {
        this.musicLoading.delete(id);
      }
    })();
    this.musicLoading.set(id, task);
    return task;
  }

  private prepareLoops(): void {
    const ctx = this.ctx;
    if (!ctx || !this.engineBus || !this.windBus) return;
    const engine = this.buffers.get('engine');
    if (engine) {
      const g = ctx.createGain();
      g.gain.value = 0.0;
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 600;
      const source = ctx.createBufferSource();
      source.buffer = engine;
      source.loop = true;
      source.connect(filter);
      filter.connect(g);
      g.connect(this.engineBus);
      this.engineSource = source;
      this.engineFilter = filter;
      this.engineGain = g;
    }
    const wind = this.buffers.get('wind');
    if (wind) {
      const g = ctx.createGain();
      g.gain.value = 0;
      const source = ctx.createBufferSource();
      source.buffer = wind;
      source.loop = true;
      source.connect(g);
      g.connect(this.windBus);
      this.windSource = source;
      this.windGain = g;
    }
  }

  async unlock(): Promise<void> {
    if (!this.ctx) return;
    try {
      await this.ctx.resume();
    } catch {
      /* ignore */
    }
    if (this.started) return;
    this.started = true;
    for (const track of this.tracks.values()) {
      try {
        track.source.start(0);
      } catch {
        /* already started */
      }
    }
    try {
      this.engineSource?.start(0);
      this.windSource?.start(0);
    } catch {
      /* ignore */
    }
    this.applyMix(1.4);
  }

  setMode(mode: 'menu' | 'game' | 'result'): void {
    this.mode = mode;
    this.applyMix(1.6);
  }

  setDistrict(id: MusicId): void {
    if (this.district === id) return;
    this.district = id;
    this.applyMix(2.2);
  }

  setMusicEnabled(v: boolean): void {
    this.musicEnabled = v;
    this.applyMix(0.4);
  }

  setSfxEnabled(v: boolean): void {
    this.sfxEnabled = v;
    this.applyMix(0.3);
  }

  setMuted(v: boolean): void {
    this.muted = v;
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(v ? 0 : 0.9, this.ctx.currentTime, 0.08);
    }
  }

  private applyMix(time = 1.2): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const now = ctx.currentTime;
    const menu = this.mode === 'menu';
    const result = this.mode === 'result';
    for (const [id, track] of this.tracks) {
      let target = 0;
      if (this.musicEnabled) {
        if (id === this.district) target = result ? 0.45 : menu ? 0.52 : 0.7;
        else target = 0;
      }
      track.gain.gain.cancelScheduledValues(now);
      track.gain.gain.setTargetAtTime(target, now, Math.max(0.2, time / 3));
    }
    if (this.engineBus) this.engineBus.gain.setTargetAtTime(this.mode === 'game' && this.sfxEnabled ? 0.55 : 0, now, 0.4);
    if (this.windBus) this.windBus.gain.setTargetAtTime(this.mode === 'game' && this.sfxEnabled ? 0.5 : 0, now, 0.6);
  }

  update(speedKmh: number, bridgeMix: number): void {
    const ctx = this.ctx;
    if (!ctx || !this.engineGain || !this.engineFilter || !this.engineSource) return;
    if (this.mode !== 'game' || !this.sfxEnabled) return;
    const now = ctx.currentTime;
    const norm = Math.min(1, speedKmh / 90);
    this.engineSource.playbackRate.setTargetAtTime(0.62 + norm * 0.8, now, 0.2);
    this.engineGain.gain.setTargetAtTime(0.05 + norm * 0.1, now, 0.18);
    this.engineFilter.frequency.setTargetAtTime(280 + speedKmh * 14, now, 0.2);
    if (this.windGain) {
      this.windGain.gain.setTargetAtTime(0.02 + bridgeMix * 0.18 + norm * 0.02, now, 0.8);
    }
  }

  play(name: SfxId, opts: { volume?: number; pan?: number; rate?: number } = {}): void {
    if (!this.ctx || !this.sfxEnabled || this.muted) return;
    const ctx = this.ctx;
    const buffer = this.sfx.get(name);
    if (!buffer) return;
    const now = ctx.currentTime;
    const last = this.lastSfxAt.get(name) ?? -10;
    if (now - last < 0.045) return;
    this.lastSfxAt.set(name, now);
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.playbackRate.value = opts.rate ?? 1;
    const gain = ctx.createGain();
    gain.gain.value = opts.volume ?? 0.7;
    const pan = ctx.createStereoPanner();
    pan.pan.value = Math.max(-1, Math.min(1, opts.pan ?? 0));
    source.connect(gain);
    gain.connect(pan);
    pan.connect(this.sfxBus ?? this.master ?? ctx.destination);
    source.start(now);
    source.stop(now + buffer.duration / Math.max(0.3, source.playbackRate.value) + 0.05);
  }

  async pause(): Promise<void> {
    if (!this.ctx) return;
    try {
      await this.ctx.suspend();
    } catch {
      /* ignore */
    }
  }

  async resume(): Promise<void> {
    if (!this.ctx) return;
    try {
      await this.ctx.resume();
    } catch {
      /* ignore */
    }
  }

  destroy(): void {
    for (const t of this.tracks.values()) {
      try {
        t.source.stop();
      } catch {
        /* ignore */
      }
    }
    try {
      this.engineSource?.stop();
      this.windSource?.stop();
    } catch {
      /* ignore */
    }
    void this.ctx?.close();
  }
}
