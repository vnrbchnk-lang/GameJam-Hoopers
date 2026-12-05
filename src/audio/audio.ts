import cityAUrl from '../assets/audio/music-city-a.mp3?url';
import cityBUrl from '../assets/audio/music-city-b.mp3?url';
import bridgeAUrl from '../assets/audio/music-bridge-a.mp3?url';
import bridgeBUrl from '../assets/audio/music-bridge-b.mp3?url';
import leftAUrl from '../assets/audio/music-left-a.mp3?url';
import leftBUrl from '../assets/audio/music-left-b.mp3?url';
import garageUrl from '../assets/audio/music-garage.mp3?url';
import engineUrl from '../assets/audio/engine-loop.wav?url';
import windUrl from '../assets/audio/wind-loop.wav?url';
import hornUrl from '../assets/audio/horn.mp3?url';
import horn2Url from '../assets/audio/horn2.mp3?url';
import brakeUrl from '../assets/audio/brake.mp3?url';
import doorUrl from '../assets/audio/door.mp3?url';
import bellUrl from '../assets/audio/bell.mp3?url';
import coinUrl from '../assets/audio/coin.mp3?url';
import crashUrl from '../assets/audio/crash.mp3?url';
import thudUrl from '../assets/audio/thud.mp3?url';
import skidUrl from '../assets/audio/skid.mp3?url';
import clickUrl from '../assets/audio/click.mp3?url';
import radioUrl from '../assets/audio/radio.mp3?url';
import arriveUrl from '../assets/audio/arrive.mp3?url';
import failUrl from '../assets/audio/fail.mp3?url';
import starUrl from '../assets/audio/star.mp3?url';
import whooshUrl from '../assets/audio/whoosh.mp3?url';

export type MusicId = 'city' | 'bridge' | 'left' | 'garage';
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

/** Одна аранжировка района. У города, моста и Левого берега их две. */
interface Arrangement {
  buffer: AudioBuffer;
  source: AudioBufferSourceNode | null;
  fade: GainNode;
  level: GainNode;
  variant: number;
  startedAt: number;
  duration: number;
}

interface TrackGroup {
  tracks: Arrangement[];
  active: number;
  nextSwitchAt: number;
}

const URLS: Record<string, string> = {
  'city:0': cityAUrl,
  'city:1': cityBUrl,
  'bridge:0': bridgeAUrl,
  'bridge:1': bridgeBUrl,
  'left:0': leftAUrl,
  'left:1': leftBUrl,
  'garage:0': garageUrl,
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

const MUSIC_IDS: MusicId[] = ['city', 'bridge', 'left', 'garage'];
/** Сколько секунд занимает перекрёстный переход между аранжировками. */
const ARRANGE_FADE = 3.6;
/** Сколько секунд занимает смена района. */
const DISTRICT_FADE = 2.8;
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
/** В меню грузим только одну аранжировку города и клик. Остальное — после него. */
const MENU_KEYS: string[] = ['city:0', 'click'];

export class AudioEngine {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private musicBus: GainNode | null = null;
  private sfxBus: GainNode | null = null;
  private engineBus: GainNode | null = null;
  private windBus: GainNode | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private buffers = new Map<string, AudioBuffer>();
  private groups = new Map<MusicId, TrackGroup>();
  private musicLoading = new Map<MusicId, Promise<void>>();
  private loads = new Map<string, Promise<AudioBuffer | null>>();
  private sfx = new Map<SfxId, AudioBuffer>();
  private coreWarmed = false;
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

    // Меню не ждёт двигатель, ветер и весь набор SFX: только одна аранжировка
    // города. Остальное догружается после того, как экран уже живой.
    let done = 0;
    const total = MENU_KEYS.length;
    await Promise.all(
      MENU_KEYS.map(async (key) => {
        await this.loadKey(key);
        done += 1;
        onProgress?.(done, total);
      }),
    );
    for (const id of MUSIC_IDS) this.createGroup(id);
    for (const key of SFX_KEYS) {
      const b = this.buffers.get(key);
      if (b) this.sfx.set(key, b);
    }
    // Первый экран не ждёт даже короткие звуки: прогреваем их после отрисовки меню.
    window.setTimeout(() => void this.warmCore(), 1400);
  }

  private variantsFor(id: MusicId): number[] {
    return id === 'garage' ? [0] : [0, 1];
  }

  /** Один сетевой запрос и декод на ключ, с дедупликацией. */
  private loadKey(key: string): Promise<AudioBuffer | null> {
    const existing = this.buffers.get(key);
    if (existing) return Promise.resolve(existing);
    const pending = this.loads.get(key);
    if (pending) return pending;
    const ctx = this.ctx;
    if (!ctx) return Promise.resolve(null);
    const url = URLS[key];
    if (!url) return Promise.resolve(null);
    const task = (async () => {
      try {
        const res = await fetch(url);
        if (!res.ok) throw new Error(String(res.status));
        const data = await res.arrayBuffer();
        const buffer = await ctx.decodeAudioData(data.slice(0));
        this.buffers.set(key, buffer);
        return buffer;
      } catch {
        return null;
      } finally {
        this.loads.delete(key);
      }
    })();
    this.loads.set(key, task);
    return task;
  }

  private async loadSfx(name: SfxId): Promise<void> {
    if (this.sfx.has(name)) return;
    const buffer = await this.loadKey(name);
    if (buffer) this.sfx.set(name, buffer);
  }

  /**
   * После меню: вторая аранжировка города и все короткие звуки. Это ~100 КБ
   * и не мешает первому экрану. Двигатель и ветер — отдельно, к старту рейса.
   */
  warmCore(): Promise<void> {
    if (this.coreWarmed) return Promise.resolve();
    this.coreWarmed = true;
    return Promise.all(SFX_KEYS.map((key) => this.loadSfx(key))).then(() => undefined);
  }

  /** Всё, что нужно на трассе: лупы двигателя и ветра. */
  async prepareRunAudio(): Promise<void> {
    await Promise.all([this.loadKey('engine'), this.loadKey('wind')]);
    this.prepareLoops();
    void this.warmCore();
  }

  /** Создаёт или дополняет группу аранжировок по уже загруженным буферам. */
  private createGroup(id: MusicId): void {
    const ctx = this.ctx;
    if (!ctx || !this.musicBus) return;
    const group = this.groups.get(id);
    const tracks: Arrangement[] = [];
    for (const variant of this.variantsFor(id)) {
      const existing = group?.tracks.find((t) => t.variant === variant);
      if (existing) {
        tracks.push(existing);
        continue;
      }
      const buffer = this.buffers.get(`${id}:${variant}`);
      if (!buffer) continue;
      const fade = ctx.createGain();
      fade.gain.value = 0;
      const level = ctx.createGain();
      level.gain.value = 0;
      fade.connect(level);
      level.connect(this.musicBus);
      tracks.push({
        buffer,
        source: null,
        fade,
        level,
        variant,
        startedAt: 0,
        duration: buffer.duration,
      });
    }
    if (tracks.length === 0) return;
    if (group) {
      group.tracks = tracks;
      group.active = Math.min(group.active, tracks.length - 1);
      group.nextSwitchAt = tracks.length > 1 ? group.nextSwitchAt : Number.POSITIVE_INFINITY;
    } else {
      this.groups.set(id, { tracks, active: 0, nextSwitchAt: Number.POSITIVE_INFINITY });
    }
    this.applyMix(1.2);
  }

  /** Догрузка района без блокировки старта игры. */
  ensureMusic(id: MusicId): Promise<void> {
    if (!this.ctx) return Promise.resolve();
    const pending = this.musicLoading.get(id);
    if (pending) return pending;
    const variants = this.variantsFor(id);
    if (variants.every((v) => this.groups.get(id)?.tracks.some((t) => t.variant === v))) {
      return Promise.resolve();
    }
    const task = (async () => {
      try {
        await Promise.all(variants.map((variant) => this.loadKey(`${id}:${variant}`)));
        this.createGroup(id);
        if (this.started && this.district === id) this.fadeInGroup(id, DISTRICT_FADE);
      } finally {
        this.musicLoading.delete(id);
      }
    })();
    this.musicLoading.set(id, task);
    return task;
  }

  /** Стартует выбранную аранжировку и планирует следующий переход. */
  private startArrangement(
    track: Arrangement,
    when: number,
    fadeIn = 0,
    offset = 0,
  ): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const source = ctx.createBufferSource();
    source.buffer = track.buffer;
    source.loop = true;
    source.connect(track.fade);
    source.onended = () => {
      if (track.source === source) track.source = null;
    };
    track.source = source;
    track.startedAt = when;
    track.fade.gain.cancelScheduledValues(when);
    if (fadeIn > 0) {
      track.fade.gain.setValueAtTime(0, when);
      track.fade.gain.linearRampToValueAtTime(1, when + fadeIn);
    } else {
      track.fade.gain.setValueAtTime(1, when);
    }
    try {
      // Смещение держит входящую аранжировку в той же точке прогрессии,
      // чтобы перекрёстный переход не сталкивал разные аккорды.
      source.start(when, offset % Math.max(0.001, track.duration));
    } catch {
      /* уже запущен */
    }
  }

  private fadeInGroup(id: MusicId, fade: number): void {
    const group = this.groups.get(id);
    if (!group || !this.ctx) return;
    const now = this.ctx.currentTime;
    const active = group.tracks[group.active] ?? group.tracks[0];
    if (!active.source) this.startArrangement(active, now, fade);
    else {
      active.fade.gain.cancelScheduledValues(now);
      active.fade.gain.setValueAtTime(Math.max(0.001, active.fade.gain.value), now);
      active.fade.gain.linearRampToValueAtTime(1, now + fade);
    }
    group.nextSwitchAt = now + active.duration - ARRANGE_FADE;
  }

  /** Плавно меняет аранжировку внутри района. */
  private switchArrangement(id: MusicId): void {
    const group = this.groups.get(id);
    const ctx = this.ctx;
    if (!group || !ctx || group.tracks.length < 2) {
      if (group) group.nextSwitchAt = Number.POSITIVE_INFINITY;
      return;
    }
    const now = ctx.currentTime;
    const current = group.tracks[group.active];
    const nextIndex = (group.active + 1) % group.tracks.length;
    const next = group.tracks[nextIndex];
    const offset = current.source
      ? (now - current.startedAt) % Math.max(0.001, current.duration)
      : 0;
    this.startArrangement(next, now, ARRANGE_FADE, offset);
    current.fade.gain.cancelScheduledValues(now);
    current.fade.gain.setValueAtTime(Math.max(0.001, current.fade.gain.value), now);
    current.fade.gain.linearRampToValueAtTime(0, now + ARRANGE_FADE);
    const oldSource = current.source;
    current.source = null;
    try {
      oldSource?.stop(now + ARRANGE_FADE + 0.08);
    } catch {
      /* уже остановлен */
    }
    group.active = nextIndex;
    // Если входящая стартовала ближе к концу петли, даём ей доиграть
    // полный круг и только потом снова меняем аранжировку.
    const delta = (next.duration - ARRANGE_FADE - offset + next.duration) % next.duration;
    group.nextSwitchAt = now + (delta < 0.05 ? next.duration : delta);
  }

  private stopGroup(id: MusicId, when: number): void {
    const group = this.groups.get(id);
    if (!group) return;
    for (const track of group.tracks) {
      const source = track.source;
      track.source = null;
      try {
        source?.stop(when);
      } catch {
        /* уже остановлен */
      }
    }
  }

  /** Вызывается из кадрового цикла: следит за сменой аранжировок. */
  tick(): void {
    const ctx = this.ctx;
    const group = this.groups.get(this.district);
    if (!ctx || !group || !this.started) return;
    if (ctx.currentTime >= group.nextSwitchAt) this.switchArrangement(this.district);
  }

  private prepareLoops(): void {
    const ctx = this.ctx;
    if (!ctx || !this.engineBus || !this.windBus || this.engineSource) return;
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
    // Если рейс уже начался, а лупы догрузились позже — включаем их сразу.
    if (this.started) {
      try {
        this.engineSource?.start(0);
        this.windSource?.start(0);
      } catch {
        /* уже запущены */
      }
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
    this.fadeInGroup(this.district, 1.2);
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
    this.tick();
  }

  setDistrict(id: MusicId): void {
    if (this.district === id) return;
    const previous = this.district;
    this.district = id;
    void this.ensureMusic(id);
    if (this.ctx && this.started) {
      const now = this.ctx.currentTime;
      this.stopGroup(previous, now + DISTRICT_FADE + 0.1);
      this.fadeInGroup(id, DISTRICT_FADE);
    }
    this.applyMix(DISTRICT_FADE);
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
    const base = result ? 0.4 : menu ? 0.46 : 0.6;
    const districtLevel =
      this.district === 'bridge' || this.district === 'garage' ? base * 0.88 : base;
    for (const [id, group] of this.groups) {
      const target = this.musicEnabled && id === this.district ? districtLevel : 0;
      for (const track of group.tracks) {
        track.level.gain.cancelScheduledValues(now);
        track.level.gain.setTargetAtTime(target, now, Math.max(0.2, time / 3));
      }
    }
    if (this.engineBus) this.engineBus.gain.setTargetAtTime(this.mode === 'game' && this.sfxEnabled ? 0.72 : 0, now, 0.4);
    if (this.windBus) this.windBus.gain.setTargetAtTime(this.mode === 'game' && this.sfxEnabled ? 0.5 : 0, now, 0.6);
  }

  update(speedKmh: number, bridgeMix: number): void {
    const ctx = this.ctx;
    if (!ctx || !this.engineGain || !this.engineFilter || !this.engineSource) return;
    if (this.mode !== 'game' || !this.sfxEnabled) return;
    const now = ctx.currentTime;
    const norm = Math.min(1, speedKmh / 90);
    this.engineSource.playbackRate.setTargetAtTime(0.62 + norm * 0.8, now, 0.2);
    this.engineGain.gain.setTargetAtTime(0.08 + norm * 0.16, now, 0.18);
    this.engineFilter.frequency.setTargetAtTime(240 + speedKmh * 16, now, 0.2);
    if (this.windGain) {
      this.windGain.gain.setTargetAtTime(0.02 + bridgeMix * 0.18 + norm * 0.02, now, 0.8);
    }
  }

  play(name: SfxId, opts: { volume?: number; pan?: number; rate?: number } = {}): void {
    if (!this.ctx || !this.sfxEnabled || this.muted) return;
    const ctx = this.ctx;
    const buffer = this.sfx.get(name);
    if (!buffer) {
      void this.loadSfx(name);
      return;
    }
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
    for (const group of this.groups.values()) {
      for (const track of group.tracks) {
        try {
          track.source?.stop();
        } catch {
          /* ignore */
        }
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
