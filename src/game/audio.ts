const regionPitch:Record<string,number>={city:196,coast:117,marsh:284,river:630,forest:820,pine:248,meadow:1640,canyon:392,mountains:465,snow:523}
import type { AudioSettings } from './settings';

/**
 * Zero-dependency Web Audio API procedural sound synthesizer for Sunmeadow Ranch (Stage 7).
 * Features 4 independent volume buses (Master, Music, Effects, Ambient), gentle storybook
 * pentatonic acoustic pluck music, farming/animal/vehicle/construction foley, and ambient wind/rain.
 */
export class AudioEngine {
  private ctx: AudioContext | null = null;
  public region='ranch'
  public cityWater=0
  private windFilter?:BiquadFilterNode
  private callTimer=0
  private masterGain: GainNode | null = null;
  private effectsGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private ambientGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  private windGain: GainNode | null = null;
  private rainGain: GainNode | null = null;
  private beeOsc: OscillatorNode | null = null;
  private beeGain: GainNode | null = null;
  private cricketTimer = 0.8;
  private ambientStarted = false;

  // Stage 4: Continuous vehicle engine oscillator rig
  private engineOscMain: OscillatorNode | null = null;
  private engineOscSub: OscillatorNode | null = null;
  private engineFilter: BiquadFilterNode | null = null;
  private engineGain: GainNode | null = null;
  private engineStarted = false;

  // Stage 7: Cozy acoustic pluck music timer
  private musicAccum = 0;
  private musicNoteIdx = 0;

  public muted = false;
  public masterVolume = 0.75;
  public musicVolume = 0.45;
  public effectsVolume = 0.8;
  public ambientVolume = 0.65;

  private ensureContext(): AudioContext | null {
    if (this.muted) return null;
    if (!this.ctx && typeof window !== 'undefined') {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        try {
          this.ctx = new AudioCtx();
          this.masterGain = this.ctx.createGain();
          this.masterGain.gain.value = this.muted ? 0 : this.masterVolume;
          this.masterGain.connect(this.ctx.destination);

          this.effectsGain = this.ctx.createGain();
          this.effectsGain.gain.value = this.effectsVolume;
          this.effectsGain.connect(this.masterGain);

          this.musicGain = this.ctx.createGain();
          this.musicGain.gain.value = this.musicVolume;
          this.musicGain.connect(this.masterGain);

          this.ambientGain = this.ctx.createGain();
          this.ambientGain.gain.value = this.ambientVolume;
          this.ambientGain.connect(this.masterGain);
        } catch {
          return null;
        }
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private getOutput(): AudioNode | null {
    const ctx = this.ensureContext();
    if (!ctx || !this.effectsGain) return null;
    return this.effectsGain;
  }

  public birdCall(species:import('./birds').Species,distance:number){
    const ctx=this.ctx;
    if(!ctx || ctx.state!=='running' || !this.ambientGain || this.muted || distance>=16)return;
    const gain=.12*(1-distance/16)**2;
    const sparrow=species==='Sparrow',crow=species==='Crow';
    for(let i=0;i<(sparrow?3:2);i++){
      const t=ctx.currentTime+i*(sparrow?.19:crow?.51:.59);
      const length=sparrow?.11:crow?.31:.46;
      const env=ctx.createGain();
      env.gain.setValueAtTime(.0001,t);
      env.gain.linearRampToValueAtTime(gain,t+length*.18);
      env.gain.exponentialRampToValueAtTime(.0001,t+length);
      env.connect(this.ambientGain);
      const osc=ctx.createOscillator();
      osc.type=crow?'sawtooth':sparrow?'sine':'triangle';
      const pitch=(sparrow?3150:crow?475:326)*(.94+Math.random()*.12);
      osc.frequency.setValueAtTime(pitch,t);
      osc.frequency.linearRampToValueAtTime(pitch*(sparrow?1.58:1.17),t+length*.34);
      osc.frequency.exponentialRampToValueAtTime(pitch*.79,t+length);
      if(crow){
        const filter=ctx.createBiquadFilter();
        filter.type='bandpass';filter.frequency.value=1300;filter.Q.value=.85;
        const noise=ctx.createBufferSource();noise.buffer=this.ensureNoiseBuffer(ctx);
        noise.connect(filter);noise.start(t);noise.stop(t+length);
        osc.connect(filter);filter.connect(env);
      }else osc.connect(env);
      osc.start(t);osc.stop(t+length);
    }
  }

  private ensureNoiseBuffer(ctx: AudioContext): AudioBuffer {
    if (this.noiseBuffer) return this.noiseBuffer;
    const len = ctx.sampleRate * 2;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    this.noiseBuffer = buf;
    return buf;
  }

  private ensureAmbientLoop(): void {
    if (this.ambientStarted || !this.ctx || !this.ambientGain) return;
    this.ambientStarted = true;
    const ctx = this.ctx;
    const noise = this.ensureNoiseBuffer(ctx);

    // Soft ambient breeze (bandpass low-mid filtered noise)
    const windSrc = ctx.createBufferSource();
    windSrc.buffer = noise;
    windSrc.loop = true;
    const windFilter = this.windFilter = ctx.createBiquadFilter();
    windFilter.type = 'bandpass';
    windFilter.frequency.value = 340;
    windFilter.Q.value = 0.85;
    this.windGain = ctx.createGain();
    this.windGain.gain.value = 0.0;
    windSrc.connect(windFilter);
    windFilter.connect(this.windGain);
    this.windGain.connect(this.ambientGain);
    windSrc.start();

    // Soft rain patter (higher bandpass filtered noise)
    const rainSrc = ctx.createBufferSource();
    rainSrc.buffer = noise;
    rainSrc.loop = true;
    const rainFilter = ctx.createBiquadFilter();
    rainFilter.type = 'bandpass';
    rainFilter.frequency.value = 1450;
    rainFilter.Q.value = 0.55;
    this.rainGain = ctx.createGain();
    this.rainGain.gain.value = 0.0;
    rainSrc.connect(rainFilter);
    rainFilter.connect(this.rainGain);
    this.rainGain.connect(this.ambientGain);
    rainSrc.start();

    // Soft spatial bee hum (modulated gently by player distance to beehive & flowers)
    this.beeOsc = ctx.createOscillator();
    this.beeOsc.type = 'sawtooth';
    this.beeOsc.frequency.value = 152;
    const beeFilter = ctx.createBiquadFilter();
    beeFilter.type = 'bandpass';
    beeFilter.frequency.value = 260;
    beeFilter.Q.value = 2.4;
    this.beeGain = ctx.createGain();
    this.beeGain.gain.value = 0;
    this.beeOsc.connect(beeFilter);
    beeFilter.connect(this.beeGain);
    this.beeGain.connect(this.ambientGain);
    this.beeOsc.start();
  }

  public applySettings(audio: AudioSettings): void {
    this.muted = audio.muted;
    this.masterVolume = Math.max(0, Math.min(1, audio.masterVolume));
    this.musicVolume = Math.max(0, Math.min(1, audio.musicVolume));
    this.effectsVolume = Math.max(0, Math.min(1, audio.effectsVolume));
    this.ambientVolume = Math.max(0, Math.min(1, audio.ambientVolume));
    if (this.ctx) {
      const now = this.ctx.currentTime;
      this.masterGain?.gain.setTargetAtTime(this.muted ? 0 : this.masterVolume, now, 0.03);
      this.musicGain?.gain.setTargetAtTime(this.musicVolume, now, 0.04);
      this.effectsGain?.gain.setTargetAtTime(this.effectsVolume, now, 0.04);
      this.ambientGain?.gain.setTargetAtTime(this.ambientVolume, now, 0.04);
    }
  }

  public setMasterVolume(vol: number): void {
    this.masterVolume = Math.max(0, Math.min(1, vol));
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(
        this.muted ? 0 : this.masterVolume,
        this.ctx.currentTime,
        0.03
      );
    }
  }

  public toggleMute(): boolean {
    this.muted = !this.muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(
        this.muted ? 0 : this.masterVolume,
        this.ctx.currentTime,
        0.03
      );
    }
    return this.muted;
  }

  /** Smoothly drives ambient breeze, rain, spatial bee buzz, night crickets & pastoral music. */
  public updateAmbience(
    isPlaying: boolean,
    rainBlend: number,
    dt = 0.016,
    isNight = false,
    nearestBeeDist = 999
  ): void {
    if (!this.ctx || !this.masterGain) return;
    if (isPlaying && !this.ambientStarted && !this.muted) {
      this.ensureAmbientLoop();
    }
    const now = this.ctx.currentTime;
    if (this.windGain && this.rainGain) {
      const targetWind = isPlaying && !this.muted ? (isNight ? 0.018 : 0.025)+this.cityWater*.036 : 0;
      const targetRain = isPlaying && !this.muted ? 0.075 * Math.max(0, Math.min(1, rainBlend)) : 0;
      this.windGain.gain.setTargetAtTime(targetWind, now, 0.25);
      this.rainGain.gain.setTargetAtTime(targetRain, now, 0.25);
    }

    // Spatial bee buzz: louder near beehive/flowers, completely silent far away, in rain, or at night
    if (this.beeGain && this.beeOsc) {
      const maxHear = 11.5;
      const proximity =
        isPlaying && !this.muted && !isNight && rainBlend < 0.25 && nearestBeeDist < maxHear
          ? Math.pow(1 - nearestBeeDist / maxHear, 1.6)
          : 0;
      this.beeGain.gain.setTargetAtTime(proximity * 0.042, now, 0.14);
      this.beeOsc.frequency.setTargetAtTime(148 + Math.sin(now * 6.5) * 8, now, 0.08);
    }

    const pitch=(regionPitch[this.region]??340)+this.cityWater*590
    this.windFilter?.frequency.setTargetAtTime(pitch,now,.55)
    if(isPlaying&&!this.muted&&this.ambientGain&&this.region!=='ranch'&&(this.callTimer-=dt)<=0){
      const wet=this.region==='river'||this.region==='marsh'||this.cityWater>.4
      this.callTimer=wet?.25+Math.random()*.65:2+Math.random()*4
      const osc=this.ctx.createOscillator(),env=this.ctx.createGain()
      osc.frequency.value=pitch*(.85+Math.random()*.3)
      osc.frequency.exponentialRampToValueAtTime(pitch*(wet?1.64:.86),now+.18)
      env.gain.setValueAtTime(.0001,now);env.gain.linearRampToValueAtTime(.012,now+.055)
      env.gain.exponentialRampToValueAtTime(.0001,now+.32)
      osc.connect(env);env.connect(this.ambientGain);osc.start();osc.stop(now+.34)
    }
    // Gentle night crickets on clear nights
    if (isPlaying && !this.muted && isNight && rainBlend < 0.3 && this.ambientGain) {
      this.cricketTimer -= dt;
      if (this.cricketTimer <= 0) {
        this.cricketTimer = 1.6 + Math.random() * 2.4;
        for (let c = 0; c < 3; c++) {
          const t = now + c * 0.068;
          const osc = this.ctx.createOscillator();
          const g = this.ctx.createGain();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(4150 + (c % 2) * 120, t);
          g.gain.setValueAtTime(0.0004, t);
          g.gain.linearRampToValueAtTime(0.016, t + 0.012);
          g.gain.exponentialRampToValueAtTime(0.0004, t + 0.048);
          osc.connect(g);
          g.connect(this.ambientGain);
          osc.start(t);
          osc.stop(t + 0.055);
        }
      }
    }

    // Gentle storybook acoustic harp/guitar lullaby notes (softer & slower at night)
    if (isPlaying && !this.muted && this.musicVolume > 0.01 && this.musicGain) {
      this.musicAccum += dt;
      const interval = isNight ? 2.15 : 1.35;
      if (this.musicAccum >= interval) {
        this.musicAccum = 0;
        const melody = isNight
          ? [220.0, 261.63, 329.63, 293.66, 246.94, 293.66, 329.63, 261.63]
          : [261.63, 329.63, 392.0, 440.0, 392.0, 329.63, 293.66, 392.0, 523.25, 440.0, 392.0, 329.63];
        const freq = melody[this.musicNoteIdx % melody.length]*(pitch<300?.75:pitch>800?1.5:1);
        this.musicNoteIdx = (this.musicNoteIdx + 1) % melody.length;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = isNight ? 'sine' : 'triangle';
        osc.frequency.setValueAtTime(freq, now);
        gain.gain.setValueAtTime(0.0005, now);
        gain.gain.linearRampToValueAtTime(isNight ? 0.016 : 0.028, now + 0.06);
        gain.gain.exponentialRampToValueAtTime(0.0005, now + (isNight ? 1.7 : 1.15));
        osc.connect(gain);
        gain.connect(this.musicGain);
        osc.start(now);
        osc.stop(now + (isNight ? 1.8 : 1.2));
      }
    }
  }

  public playFootstep(sprinting: boolean): void {
    const out = this.getOutput();
    if (!out || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    const jitter = 0.92 + Math.random() * 0.16;
    osc.type = 'triangle';
    osc.frequency.setValueAtTime((sprinting ? 145 : 118) * jitter, now);
    osc.frequency.exponentialRampToValueAtTime(52, now + 0.055);
    gain.gain.setValueAtTime(sprinting ? 0.055 : 0.036, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
    osc.connect(gain);
    gain.connect(out);
    osc.start(now);
    osc.stop(now + 0.065);
  }

  /** Dull earthy thud + dirt crunch for Iron Hoe. */
  public playHoeThud(): void {
    const out = this.getOutput();
    if (!out || !this.ctx) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(145 * (0.94 + Math.random() * 0.12), now);
    osc.frequency.exponentialRampToValueAtTime(48, now + 0.14);
    gain.gain.setValueAtTime(0.22, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    osc.connect(gain);
    gain.connect(out);
    osc.start(now);
    osc.stop(now + 0.17);

    // Short earthy noise crunch
    const src = ctx.createBufferSource();
    src.buffer = this.ensureNoiseBuffer(ctx);
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 520;
    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(0.11, now);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
    src.connect(filter);
    filter.connect(nGain);
    nGain.connect(out);
    src.start(now);
    src.stop(now + 0.12);
  }

  /** Soft pattering scatter for planting seeds. */
  public playSeedScatter(): void {
    const out = this.getOutput();
    if (!out || !this.ctx) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    [520, 610, 480, 660].forEach((freq, idx) => {
      const t = now + idx * 0.042;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq * (0.95 + Math.random() * 0.1), t);
      osc.frequency.exponentialRampToValueAtTime(freq * 0.65, t + 0.045);
      gain.gain.setValueAtTime(0.065, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.05);
      osc.connect(gain);
      gain.connect(out);
      osc.start(t);
      osc.stop(t + 0.055);
    });
  }

  /** Splashy water pour for watering plots & refilling at well/pond. */
  public playWaterSplash(): void {
    const out = this.getOutput();
    if (!out || !this.ctx) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;

    const src = ctx.createBufferSource();
    src.buffer = this.ensureNoiseBuffer(ctx);
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(900, now);
    filter.frequency.linearRampToValueAtTime(1650, now + 0.24);
    filter.Q.value = 1.2;
    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(0.001, now);
    nGain.gain.linearRampToValueAtTime(0.14, now + 0.04);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
    src.connect(filter);
    filter.connect(nGain);
    nGain.connect(out);
    src.start(now);
    src.stop(now + 0.32);

    // Bubble droplet plips
    [520, 740, 640].forEach((f, i) => {
      const t = now + 0.03 + i * 0.065;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, t);
      osc.frequency.exponentialRampToValueAtTime(f * 1.38, t + 0.06);
      gain.gain.setValueAtTime(0.055, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.07);
      osc.connect(gain);
      gain.connect(out);
      osc.start(t);
      osc.stop(t + 0.075);
    });
  }

  /** Crisp leaf rustle + bright harvest snip for Sickle. */
  public playSickleHarvest(): void {
    const out = this.getOutput();
    if (!out || !this.ctx) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;

    const src = ctx.createBufferSource();
    src.buffer = this.ensureNoiseBuffer(ctx);
    const filter = ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.value = 1800;
    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(0.14, now);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    src.connect(filter);
    filter.connect(nGain);
    nGain.connect(out);
    src.start(now);
    src.stop(now + 0.17);

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(620, now + 0.04);
    osc.frequency.exponentialRampToValueAtTime(920, now + 0.14);
    gain.gain.setValueAtTime(0.08, now + 0.04);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    osc.connect(gain);
    gain.connect(out);
    osc.start(now + 0.04);
    osc.stop(now + 0.17);
  }

  /** Pop chime for picking up world items. */
  public playPickup(): void {
    const out = this.getOutput();
    if (!out || !this.ctx) return;
    const now = this.ctx.currentTime;
    const notes = [440, 622.25];
    notes.forEach((freq, idx) => {
      const osc = this.ctx!.createOscillator();
      const gain = this.ctx!.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq * (0.97 + Math.random() * 0.06), now + idx * 0.055);
      gain.gain.setValueAtTime(0.001, now + idx * 0.055);
      gain.gain.linearRampToValueAtTime(0.12, now + idx * 0.055 + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.055 + 0.14);
      osc.connect(gain);
      gain.connect(out);
      osc.start(now + idx * 0.055);
      osc.stop(now + idx * 0.055 + 0.15);
    });
  }

  /** Sparkling coin chime for buying/selling. */
  public playCoinChime(): void {
    const out = this.getOutput();
    if (!out || !this.ctx) return;
    const now = this.ctx.currentTime;
    [987.77, 1318.51].forEach((freq, idx) => {
      const t = now + idx * 0.075;
      const osc = this.ctx!.createOscillator();
      const gain = this.ctx!.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.14, t + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.28);
      osc.connect(gain);
      gain.connect(out);
      osc.start(t);
      osc.stop(t + 0.3);
    });
  }

  /** Joyful 4-note major arpeggio fanfare for leveling up & unlocking land. */
  public playLevelUpFanfare(): void {
    const out = this.getOutput();
    if (!out || !this.ctx) return;
    const now = this.ctx.currentTime;
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((freq, idx) => {
      const t = now + idx * 0.09;
      const osc = this.ctx!.createOscillator();
      const gain = this.ctx!.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.14, t + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, t + (idx === 3 ? 0.45 : 0.22));
      osc.connect(gain);
      gain.connect(out);
      osc.start(t);
      osc.stop(t + (idx === 3 ? 0.48 : 0.24));
    });
  }

  public playDrop(): void {
    const out = this.getOutput();
    if (!out || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(220, now);
    osc.frequency.exponentialRampToValueAtTime(88, now + 0.11);
    gain.gain.setValueAtTime(0.12, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
    osc.connect(gain);
    gain.connect(out);
    osc.start(now);
    osc.stop(now + 0.13);
  }

  public playTalk(): void {
    const out = this.getOutput();
    if (!out || !this.ctx) return;
    const now = this.ctx.currentTime;
    const base = 330 + Math.random() * 80;
    [1, 1.22, 1.08].forEach((mult, idx) => {
      const osc = this.ctx!.createOscillator();
      const gain = this.ctx!.createGain();
      osc.type = 'sine';
      const t = now + idx * 0.055;
      osc.frequency.setValueAtTime(base * mult, t);
      gain.gain.setValueAtTime(0.075, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.065);
      osc.connect(gain);
      gain.connect(out);
      osc.start(t);
      osc.stop(t + 0.07);
    });
  }

  public playHop(): void {
    const out = this.getOutput();
    if (!out || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(240, now);
    osc.frequency.exponentialRampToValueAtTime(520, now + 0.14);
    gain.gain.setValueAtTime(0.11, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    osc.connect(gain);
    gain.connect(out);
    osc.start(now);
    osc.stop(now + 0.19);
  }

  public playUiClick(): void {
    const out = this.getOutput();
    if (!out || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(520, now);
    osc.frequency.exponentialRampToValueAtTime(380, now + 0.045);
    gain.gain.setValueAtTime(0.07, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
    osc.connect(gain);
    gain.connect(out);
    osc.start(now);
    osc.stop(now + 0.055);
  }

  // --- Stage 4: Vehicle Engine, Horn, Refuel & Attachment Audio ---

  private ensureEngineLoop(): void {
    if (this.engineStarted || !this.ctx || !this.masterGain) return;
    this.engineStarted = true;
    const ctx = this.ctx;

    this.engineOscMain = ctx.createOscillator();
    this.engineOscMain.type = 'sawtooth';
    this.engineOscMain.frequency.value = 60;

    this.engineOscSub = ctx.createOscillator();
    this.engineOscSub.type = 'triangle';
    this.engineOscSub.frequency.value = 30;

    this.engineFilter = ctx.createBiquadFilter();
    this.engineFilter.type = 'lowpass';
    this.engineFilter.frequency.value = 220;
    this.engineFilter.Q.value = 2.0;

    this.engineGain = ctx.createGain();
    this.engineGain.gain.value = 0;

    this.engineOscMain.connect(this.engineFilter);
    this.engineOscSub.connect(this.engineFilter);
    this.engineFilter.connect(this.engineGain);
    this.engineGain.connect(this.masterGain);

    this.engineOscMain.start();
    this.engineOscSub.start();
  }

  /** Smoothly updates continuous oscillator engine pitch & volume based on speed & throttle. */
  public updateEngine(
    active: boolean,
    speedNorm: number,
    throttle: number,
    basePitch: number,
    hasFuel: boolean
  ): void {
    if (!this.ctx || !this.masterGain) return;
    if (active && hasFuel && basePitch > 0 && !this.engineStarted && !this.muted) {
      this.ensureEngineLoop();
    }
    if (!this.engineGain || !this.engineOscMain || !this.engineOscSub || !this.engineFilter) return;
    const now = this.ctx.currentTime;
    if (!active || !hasFuel || basePitch <= 0 || this.muted) {
      this.engineGain.gain.setTargetAtTime(0, now, 0.08);
      return;
    }
    const clampedSpeed = Math.max(0, Math.min(1.4, speedNorm));
    const clampedThrottle = Math.max(0, Math.min(1, throttle));
    const targetFreq = basePitch * (0.85 + clampedSpeed * 0.95 + clampedThrottle * 0.35);
    this.engineOscMain.frequency.setTargetAtTime(targetFreq, now, 0.06);
    this.engineOscSub.frequency.setTargetAtTime(targetFreq * 0.5, now, 0.06);
    this.engineFilter.frequency.setTargetAtTime(175 + clampedSpeed * 260 + clampedThrottle * 160, now, 0.07);
    this.engineGain.gain.setTargetAtTime(0.045 + clampedThrottle * 0.045 + clampedSpeed * 0.025, now, 0.07);
  }

  public playEngineStart(basePitch = 64): void {
    const out = this.getOutput();
    if (!out || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();
    osc.type = 'sawtooth';
    filter.type = 'lowpass';
    filter.frequency.value = 340;
    osc.frequency.setValueAtTime(basePitch * 0.45, now);
    osc.frequency.exponentialRampToValueAtTime(basePitch * 1.45, now + 0.24);
    osc.frequency.exponentialRampToValueAtTime(basePitch * 0.9, now + 0.42);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.14, now + 0.08);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.46);
    osc.connect(filter);
    filter.connect(gain);
    gain.connect(out);
    osc.start(now);
    osc.stop(now + 0.48);
  }

  public playEngineStop(basePitch = 64): void {
    const out = this.getOutput();
    if (!out || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();
    osc.type = 'sawtooth';
    filter.type = 'lowpass';
    filter.frequency.value = 260;
    osc.frequency.setValueAtTime(basePitch * 0.9, now);
    osc.frequency.exponentialRampToValueAtTime(22, now + 0.34);
    gain.gain.setValueAtTime(0.12, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.36);
    osc.connect(filter);
    filter.connect(gain);
    gain.connect(out);
    osc.start(now);
    osc.stop(now + 0.38);
  }

  public playEngineSputter(): void {
    const out = this.getOutput();
    if (!out || !this.ctx) return;
    const now = this.ctx.currentTime;
    [0, 0.14].forEach((offset) => {
      const osc = this.ctx!.createOscillator();
      const gain = this.ctx!.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(74, now + offset);
      osc.frequency.exponentialRampToValueAtTime(34, now + offset + 0.09);
      gain.gain.setValueAtTime(0.12, now + offset);
      gain.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.1);
      osc.connect(gain);
      gain.connect(out);
      osc.start(now + offset);
      osc.stop(now + offset + 0.11);
    });
  }

  /** Cheerful twin-tone vehicle horn (B key). */
  public playHorn(pitchScale = 1): void {
    const out = this.getOutput();
    if (!out || !this.ctx) return;
    const now = this.ctx.currentTime;
    const freqs = [310 * pitchScale, 392 * pitchScale];
    for (const f of freqs) {
      const osc = this.ctx.createOscillator();
      const filter = this.ctx.createBiquadFilter();
      const gain = this.ctx.createGain();
      osc.type = 'sawtooth';
      filter.type = 'lowpass';
      filter.frequency.value = 1100;
      osc.frequency.setValueAtTime(f, now);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.1, now + 0.02);
      gain.gain.setValueAtTime(0.1, now + 0.22);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.32);
      osc.connect(filter);
      filter.connect(gain);
      gain.connect(out);
      osc.start(now);
      osc.stop(now + 0.34);
    }
  }

  public playAttachClank(): void {
    const out = this.getOutput();
    if (!out || !this.ctx) return;
    const now = this.ctx.currentTime;
    [190, 290].forEach((freq, idx) => {
      const t = now + idx * 0.06;
      const osc = this.ctx!.createOscillator();
      const gain = this.ctx!.createGain();
      osc.type = 'square';
      osc.frequency.setValueAtTime(freq, t);
      osc.frequency.exponentialRampToValueAtTime(freq * 0.55, t + 0.08);
      gain.gain.setValueAtTime(0.08, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.09);
      osc.connect(gain);
      gain.connect(out);
      osc.start(t);
      osc.stop(t + 0.1);
    });
  }

  public playRefuelGlug(): void {
    const out = this.getOutput();
    if (!out || !this.ctx) return;
    const now = this.ctx.currentTime;
    [320, 410, 520].forEach((f, idx) => {
      const t = now + idx * 0.09;
      const osc = this.ctx!.createOscillator();
      const gain = this.ctx!.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, t);
      osc.frequency.exponentialRampToValueAtTime(f * 1.35, t + 0.075);
      gain.gain.setValueAtTime(0.09, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.085);
      osc.connect(gain);
      gain.connect(out);
      osc.start(t);
      osc.stop(t + 0.09);
    });
  }

  public playHorseHoof(): void {
    const out = this.getOutput();
    if (!out || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    const jitter = 0.9 + Math.random() * 0.2;
    osc.frequency.setValueAtTime(195 * jitter, now);
    osc.frequency.exponentialRampToValueAtTime(75, now + 0.05);
    gain.gain.setValueAtTime(0.06, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.055);
    osc.connect(gain);
    gain.connect(out);
    osc.start(now);
    osc.stop(now + 0.06);
  }

  // --- Stage 5: 3D Positional Animal Sounds & Livestock Care Foley ---

  private createSpatialOut(
    listenerX: number,
    listenerZ: number,
    srcX: number,
    srcZ: number
  ): { node: AudioNode; distAtten: number } | null {
    const out = this.getOutput();
    if (!out || !this.ctx) return null;
    const dx = srcX - listenerX;
    const dz = srcZ - listenerZ;
    const dist = Math.hypot(dx, dz);
    if (dist > 34) return null;
    const distAtten = Math.max(0.06, Math.min(1, 1 - dist / 34));

    if (typeof this.ctx.createPanner === 'function') {
      try {
        const panner = this.ctx.createPanner();
        panner.panningModel = 'equalpower';
        panner.distanceModel = 'inverse';
        panner.refDistance = 5;
        panner.maxDistance = 36;
        panner.rolloffFactor = 1.1;
        if (panner.positionX) {
          panner.positionX.setValueAtTime(dx, this.ctx.currentTime);
          panner.positionY.setValueAtTime(0, this.ctx.currentTime);
          panner.positionZ.setValueAtTime(dz, this.ctx.currentTime);
        } else {
          panner.setPosition(dx, 0, dz);
        }
        panner.connect(out);
        return { node: panner, distAtten: 1 };
      } catch {
        // Fallback to manual gain attenuation
      }
    }
    return { node: out, distAtten };
  }

  /** Synthesized 3D positional animal calls with random pitch variation. */
  public playAnimalSound(
    species: 'chicken' | 'sheep' | 'cow' | 'pig' | 'horse' | 'dog' | 'goat' | 'duck',
    listenerX: number,
    listenerZ: number,
    srcX: number,
    srcZ: number
  ): void {
    const spatial = this.createSpatialOut(listenerX, listenerZ, srcX, srcZ);
    if (!spatial || !this.ctx) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const pitch = 0.88 + Math.random() * 0.24;
    const vol = spatial.distAtten;

    if (species === 'chicken'||species==='duck') {
      // Quick cheerful 2-3 note cluck-cluck
      const notes = [0, 0.095, 0.19];
      notes.forEach((off, idx) => {
        const t = now + off;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        const base = (idx === 1 ? 660 : 540) * pitch * (species==='duck'?.58:1);
        osc.frequency.setValueAtTime(base, t);
        osc.frequency.exponentialRampToValueAtTime(base * 1.32, t + 0.035);
        osc.frequency.exponentialRampToValueAtTime(base * 0.78, t + 0.07);
        gain.gain.setValueAtTime(0.001, t);
        gain.gain.linearRampToValueAtTime(0.09 * vol, t + 0.012);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.075);
        osc.connect(gain);
        gain.connect(spatial.node);
        osc.start(t);
        osc.stop(t + 0.08);
      });
    } else if (species === 'sheep'||species==='goat') {
      // Soft bleating "baaaa" with vibrato
      const osc = ctx.createOscillator();
      const lfo = ctx.createOscillator();
      const lfoGain = ctx.createGain();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(285 * pitch, now);
      osc.frequency.linearRampToValueAtTime(250 * pitch, now + 0.42);
      lfo.frequency.value = 14;
      lfoGain.gain.value = 16;
      lfo.connect(lfoGain);
      lfoGain.connect(osc.frequency);
      filter.type = 'bandpass';
      filter.frequency.value = 820;
      filter.Q.value = 1.6;
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.1 * vol, now + 0.04);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.46);
      osc.connect(filter);
      filter.connect(gain);
      gain.connect(spatial.node);
      osc.start(now);
      lfo.start(now);
      osc.stop(now + 0.48);
      lfo.stop(now + 0.48);
    } else if (species === 'cow') {
      // Deep mellow "moooo"
      const osc = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(118 * pitch, now);
      osc.frequency.linearRampToValueAtTime(138 * pitch, now + 0.25);
      osc.frequency.linearRampToValueAtTime(102 * pitch, now + 0.72);
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(380, now);
      filter.frequency.linearRampToValueAtTime(520, now + 0.28);
      filter.frequency.linearRampToValueAtTime(280, now + 0.72);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.13 * vol, now + 0.09);
      gain.gain.setValueAtTime(0.11 * vol, now + 0.45);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.76);
      osc.connect(filter);
      filter.connect(gain);
      gain.connect(spatial.node);
      osc.start(now);
      osc.stop(now + 0.78);
    } else if (species === 'pig') {
      // Snorty double "oink-oink"
      [0, 0.16].forEach((off) => {
        const t = now + off;
        const osc = ctx.createOscillator();
        const filter = ctx.createBiquadFilter();
        const gain = ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(190 * pitch, t);
        osc.frequency.exponentialRampToValueAtTime(295 * pitch, t + 0.07);
        osc.frequency.exponentialRampToValueAtTime(155 * pitch, t + 0.12);
        filter.type = 'bandpass';
        filter.frequency.value = 520;
        filter.Q.value = 2.0;
        gain.gain.setValueAtTime(0.001, t);
        gain.gain.linearRampToValueAtTime(0.12 * vol, t + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.13);
        osc.connect(filter);
        filter.connect(gain);
        gain.connect(spatial.node);
        osc.start(t);
        osc.stop(t + 0.14);
      });
    } else if (species === 'horse') {
      // Bright descending whinny / neigh
      const osc = ctx.createOscillator();
      const lfo = ctx.createOscillator();
      const lfoGain = ctx.createGain();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(620 * pitch, now);
      osc.frequency.exponentialRampToValueAtTime(760 * pitch, now + 0.12);
      osc.frequency.exponentialRampToValueAtTime(290 * pitch, now + 0.56);
      lfo.frequency.value = 18;
      lfoGain.gain.value = 34;
      lfo.connect(lfoGain);
      lfoGain.connect(osc.frequency);
      filter.type = 'bandpass';
      filter.frequency.value = 1150;
      filter.Q.value = 1.4;
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.11 * vol, now + 0.05);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.58);
      osc.connect(filter);
      filter.connect(gain);
      gain.connect(spatial.node);
      osc.start(now);
      lfo.start(now);
      osc.stop(now + 0.6);
      lfo.stop(now + 0.6);
    } else {
      // Friendly double farm-dog "woof-woof"
      [0, 0.18].forEach((off, idx) => {
        const t = now + off;
        const osc = ctx.createOscillator();
        const filter = ctx.createBiquadFilter();
        const gain = ctx.createGain();
        osc.type = 'sawtooth';
        const base = (idx === 0 ? 310 : 350) * pitch;
        osc.frequency.setValueAtTime(base, t);
        osc.frequency.exponentialRampToValueAtTime(160 * pitch, t + 0.12);
        filter.type = 'lowpass';
        filter.frequency.value = 900;
        gain.gain.setValueAtTime(0.001, t);
        gain.gain.linearRampToValueAtTime(0.12 * vol, t + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.13);
        osc.connect(filter);
        filter.connect(gain);
        gain.connect(spatial.node);
        osc.start(t);
        osc.stop(t + 0.14);
      });
    }
  }

  public playShearSnip(): void {
    const out = this.getOutput();
    if (!out || !this.ctx) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    [0, 0.11].forEach((off) => {
      const t = now + off;
      const src = ctx.createBufferSource();
      src.buffer = this.ensureNoiseBuffer(ctx);
      const filter = ctx.createBiquadFilter();
      filter.type = 'highpass';
      filter.frequency.value = 2600;
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.13, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.075);
      src.connect(filter);
      filter.connect(gain);
      gain.connect(out);
      src.start(t);
      src.stop(t + 0.08);
    });
  }

  public playMilkSplash(): void {
    const out = this.getOutput();
    if (!out || !this.ctx) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    [340, 440, 560].forEach((f, idx) => {
      const t = now + idx * 0.08;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, t);
      osc.frequency.exponentialRampToValueAtTime(f * 1.45, t + 0.06);
      gain.gain.setValueAtTime(0.08, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.07);
      osc.connect(gain);
      gain.connect(out);
      osc.start(t);
      osc.stop(t + 0.075);
    });
  }

  public playHeartChime(): void {
    const out = this.getOutput();
    if (!out || !this.ctx) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    [659.25, 880, 1174.66].forEach((f, idx) => {
      const t = now + idx * 0.055;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, t);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.09, t + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
      osc.connect(gain);
      gain.connect(out);
      osc.start(t);
      osc.stop(t + 0.24);
    });
  }

  public playGateCreak(): void {
    const out = this.getOutput();
    if (!out || !this.ctx) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(210, now);
    osc.frequency.linearRampToValueAtTime(290, now + 0.14);
    osc.frequency.linearRampToValueAtTime(175, now + 0.26);
    gain.gain.setValueAtTime(0.07, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
    osc.connect(gain);
    gain.connect(out);
    osc.start(now);
    osc.stop(now + 0.29);
  }

  // --- Stage 6: Construction, Resource Gathering & Build Tool SFX ---

  /** Crisp wooden hammer knock during construction. */
  public playHammerKnock(): void {
    const out = this.getOutput();
    if (!out || !this.ctx) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const pitch = 0.9 + Math.random() * 0.2;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(240 * pitch, now);
    osc.frequency.exponentialRampToValueAtTime(85 * pitch, now + 0.065);
    gain.gain.setValueAtTime(0.14, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.075);
    osc.connect(gain);
    gain.connect(out);
    osc.start(now);
    osc.stop(now + 0.08);

    const src = ctx.createBufferSource();
    src.buffer = this.ensureNoiseBuffer(ctx);
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 1400 * pitch;
    filter.Q.value = 2.0;
    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(0.09, now);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.045);
    src.connect(filter);
    filter.connect(nGain);
    nGain.connect(out);
    src.start(now);
    src.stop(now + 0.05);
  }

  /** Short rasping wood-saw stroke during construction. */
  public playSawRasp(): void {
    const out = this.getOutput();
    if (!out || !this.ctx) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.ensureNoiseBuffer(ctx);
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(950, now);
    filter.frequency.linearRampToValueAtTime(1750, now + 0.16);
    filter.Q.value = 3.2;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.085, now + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.19);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(out);
    src.start(now);
    src.stop(now + 0.21);
  }

  /** Bright bell chime when a building or upgrade completes. */
  public playBuildCompleteBell(): void {
    const out = this.getOutput();
    if (!out || !this.ctx) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    [587.33, 880, 1174.66].forEach((freq, idx) => {
      const t = now + idx * 0.075;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.14, t + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.42);
      osc.connect(gain);
      gain.connect(out);
      osc.start(t);
      osc.stop(t + 0.45);
    });
  }

  /** Deep timber thunk for Axe chopping trees. */
  public playAxeChop(): void {
    const out = this.getOutput();
    if (!out || !this.ctx) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(165 * (0.92 + Math.random() * 0.16), now);
    osc.frequency.exponentialRampToValueAtTime(52, now + 0.11);
    gain.gain.setValueAtTime(0.22, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
    osc.connect(gain);
    gain.connect(out);
    osc.start(now);
    osc.stop(now + 0.13);
  }

  /** Metallic clink for Pickaxe mining rocks. */
  public playPickaxeMine(): void {
    const out = this.getOutput();
    if (!out || !this.ctx) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const pitch = 0.92 + Math.random() * 0.18;
    [1280 * pitch, 1920 * pitch].forEach((freq) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now);
      osc.frequency.exponentialRampToValueAtTime(freq * 0.72, now + 0.12);
      gain.gain.setValueAtTime(0.11, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
      osc.connect(gain);
      gain.connect(out);
      osc.start(now);
      osc.stop(now + 0.15);
    });
  }

  /** Rumbling crumble sound for demolition. */
  public playDemolishCrumble(): void {
    const out = this.getOutput();
    if (!out || !this.ctx) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.ensureNoiseBuffer(ctx);
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(420, now);
    filter.frequency.exponentialRampToValueAtTime(110, now + 0.35);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.18, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.38);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(out);
    src.start(now);
    src.stop(now + 0.4);
  }

  /** Soft brush swoosh for Paint tool. */
  public playPaintBrush(): void {
    const out = this.getOutput();
    if (!out || !this.ctx) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.ensureNoiseBuffer(ctx);
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1100, now);
    filter.frequency.linearRampToValueAtTime(1900, now + 0.14);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.09, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(out);
    src.start(now);
    src.stop(now + 0.18);
  }

  // --- Stage 8: Digging, Forestry, Chainsaw & Land Purchase SFX ---

  /** Earthy shovel bite & gravel crunch when digging ground or tree stumps. */
  public playShovelDig(): void {
    const out = this.getOutput();
    if (!out || !this.ctx) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;

    const src = ctx.createBufferSource();
    src.buffer = this.ensureNoiseBuffer(ctx);
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(620, now);
    filter.frequency.linearRampToValueAtTime(340, now + 0.18);
    filter.Q.value = 1.1;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.18, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.21);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(out);
    src.start(now);
    src.stop(now + 0.22);

    const osc = ctx.createOscillator();
    const og = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(125, now);
    osc.frequency.exponentialRampToValueAtTime(58, now + 0.12);
    og.gain.setValueAtTime(0.16, now);
    og.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
    osc.connect(og);
    og.connect(out);
    osc.start(now);
    osc.stop(now + 0.14);
  }

  /** Soft soil pat when filling a dug hole back in. */
  public playSoilFill(): void {
    const out = this.getOutput();
    if (!out || !this.ctx) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.ensureNoiseBuffer(ctx);
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 460;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.12, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(out);
    src.start(now);
    src.stop(now + 0.18);
  }

  /** Creaking timber snap + leafy ground thump when a tree falls. */
  public playTreeFallCrash(): void {
    const out = this.getOutput();
    if (!out || !this.ctx) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;

    // Creak & crack
    const creak = ctx.createOscillator();
    const cg = ctx.createGain();
    creak.type = 'sawtooth';
    creak.frequency.setValueAtTime(140, now);
    creak.frequency.exponentialRampToValueAtTime(72, now + 0.35);
    cg.gain.setValueAtTime(0.08, now);
    cg.gain.exponentialRampToValueAtTime(0.001, now + 0.38);
    creak.connect(cg);
    cg.connect(out);
    creak.start(now);
    creak.stop(now + 0.4);

    // Delayed heavy crash + leaf brush
    const crashT = now + 0.72;
    const src = ctx.createBufferSource();
    src.buffer = this.ensureNoiseBuffer(ctx);
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(850, crashT);
    filter.frequency.exponentialRampToValueAtTime(160, crashT + 0.48);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, crashT);
    gain.gain.linearRampToValueAtTime(0.24, crashT + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.001, crashT + 0.52);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(out);
    src.start(crashT);
    src.stop(crashT + 0.55);
  }

  /** Snappy two-stroke petrol chainsaw motor rattle. */
  public playChainsawBuzz(): void {
    const out = this.getOutput();
    if (!out || !this.ctx) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(92, now);
    osc.frequency.linearRampToValueAtTime(168, now + 0.1);
    osc.frequency.linearRampToValueAtTime(112, now + 0.26);
    filter.type = 'bandpass';
    filter.frequency.value = 620;
    filter.Q.value = 1.6;
    gain.gain.setValueAtTime(0.14, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
    osc.connect(filter);
    filter.connect(gain);
    gain.connect(out);
    osc.start(now);
    osc.stop(now + 0.3);
  }

  /** Warm celebratory brass/harp chord fanfare when buying a new land plot. */
  public playLandBuyFanfare(): void {
    const out = this.getOutput();
    if (!out || !this.ctx) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const notes = [392.0, 493.88, 587.33, 783.99, 987.77];
    notes.forEach((freq, idx) => {
      const t = now + idx * 0.08;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.14, t + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.48);
      osc.connect(gain);
      gain.connect(out);
      osc.start(t);
      osc.stop(t + 0.52);
    });
  }
}
