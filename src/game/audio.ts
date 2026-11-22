import { WeaponCategory } from './types';

class GameAudioEngine {
  private ctx: AudioContext | null = null;
  private muted = false;

  private ensureContext(): AudioContext | null {
    if (this.muted) return null;
    if (!this.ctx && typeof window !== 'undefined') {
      const AudioCtx =
        window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
  }

  public isMuted(): boolean {
    return this.muted;
  }

  private createNoiseBuffer(ctx: AudioContext, durationSec: number): AudioBuffer {
    const sampleRate = ctx.sampleRate;
    const length = Math.max(1, Math.floor(sampleRate * durationSec));
    const buffer = ctx.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  public playUiClick(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(620, t);
    osc.frequency.exponentialRampToValueAtTime(340, t + 0.055);
    gain.gain.setValueAtTime(0.08, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.06);
    osc.connect(gain).connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.065);
  }

  public playRewardClaim(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const t = ctx.currentTime;
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      const start = t + idx * 0.055;
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.09, start);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.22);
      osc.connect(gain).connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.24);
    });
  }

  // Sharp metallic clink when knife is drawn or character flourishes
  public playBladeClink(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const t = ctx.currentTime;
    const freqs = [2450, 3680, 5120];
    freqs.forEach((f, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, t);
      osc.frequency.exponentialRampToValueAtTime(f * 0.96, t + 0.2);
      gain.gain.setValueAtTime(0.045 / (i + 1), t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
      osc.connect(gain).connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.24);
    });
  }

  public playThrowWhoosh(category: WeaponCategory, powerPct: number): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const t = ctx.currentTime;
    const dur = 0.22;

    if (category === 'Firearm') {
      // Punchy launcher / laser snap
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(480 + powerPct * 3, t);
      osc.frequency.exponentialRampToValueAtTime(110, t + 0.16);
      gain.gain.setValueAtTime(0.11, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
      osc.connect(gain).connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.19);
    } else if (category === 'Mystical') {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(220, t);
      osc.frequency.exponentialRampToValueAtTime(640, t + 0.18);
      gain.gain.setValueAtTime(0.1, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
      osc.connect(gain).connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.23);
    }

    // Air whoosh noise sweep
    const noise = ctx.createBufferSource();
    noise.buffer = this.createNoiseBuffer(ctx, dur);
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.value = 2.4;
    filter.frequency.setValueAtTime(420, t);
    filter.frequency.exponentialRampToValueAtTime(1500 + powerPct * 8, t + 0.1);
    filter.frequency.exponentialRampToValueAtTime(320, t + dur);
    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(0.01, t);
    nGain.gain.linearRampToValueAtTime(0.16, t + 0.06);
    nGain.gain.exponentialRampToValueAtTime(0.001, t + dur);
    noise.connect(filter).connect(nGain).connect(ctx.destination);
    noise.start(t);
    noise.stop(t + dur + 0.02);
  }

  public playBodyHit(isHeadshot: boolean): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const t = ctx.currentTime;

    // Low thud
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(isHeadshot ? 190 : 140, t);
    osc.frequency.exponentialRampToValueAtTime(42, t + 0.16);
    gain.gain.setValueAtTime(isHeadshot ? 0.25 : 0.18, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
    osc.connect(gain).connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.19);

    if (isHeadshot) {
      // Crisp critical chime
      [980, 1470].forEach((freq, idx) => {
        const cOsc = ctx.createOscillator();
        const cGain = ctx.createGain();
        cOsc.type = 'sine';
        cOsc.frequency.setValueAtTime(freq, t + idx * 0.03);
        cGain.gain.setValueAtTime(0.11, t + idx * 0.03);
        cGain.gain.exponentialRampToValueAtTime(0.001, t + 0.25);
        cOsc.connect(cGain).connect(ctx.destination);
        cOsc.start(t + idx * 0.03);
        cOsc.stop(t + 0.27);
      });
    }
  }

  public playStoneImpact(destroyed: boolean): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const t = ctx.currentTime;

    const noise = ctx.createBufferSource();
    noise.buffer = this.createNoiseBuffer(ctx, destroyed ? 0.36 : 0.14);
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(destroyed ? 1100 : 800, t);
    filter.frequency.exponentialRampToValueAtTime(160, t + (destroyed ? 0.35 : 0.13));

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(destroyed ? 0.22 : 0.12, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + (destroyed ? 0.35 : 0.14));

    noise.connect(filter).connect(gain).connect(ctx.destination);
    noise.start(t);
    noise.stop(t + (destroyed ? 0.38 : 0.15));

    if (!destroyed) {
      // Metallic ricochet ping
      const ping = ctx.createOscillator();
      const pGain = ctx.createGain();
      ping.type = 'sine';
      ping.frequency.setValueAtTime(1750, t);
      ping.frequency.exponentialRampToValueAtTime(1120, t + 0.12);
      pGain.gain.setValueAtTime(0.05, t);
      pGain.gain.exponentialRampToValueAtTime(0.001, t + 0.13);
      ping.connect(pGain).connect(ctx.destination);
      ping.start(t);
      ping.stop(t + 0.14);
    }
  }

  public playExplosion(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const t = ctx.currentTime;

    const sub = ctx.createOscillator();
    const sGain = ctx.createGain();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(125, t);
    sub.frequency.exponentialRampToValueAtTime(28, t + 0.42);
    sGain.gain.setValueAtTime(0.28, t);
    sGain.gain.exponentialRampToValueAtTime(0.001, t + 0.44);
    sub.connect(sGain).connect(ctx.destination);
    sub.start(t);
    sub.stop(t + 0.45);

    const noise = ctx.createBufferSource();
    noise.buffer = this.createNoiseBuffer(ctx, 0.48);
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(1600, t);
    filter.frequency.exponentialRampToValueAtTime(120, t + 0.46);
    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(0.22, t);
    nGain.gain.exponentialRampToValueAtTime(0.001, t + 0.47);
    noise.connect(filter).connect(nGain).connect(ctx.destination);
    noise.start(t);
    noise.stop(t + 0.49);
  }

  public playDragonTransition(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const t = ctx.currentTime;

    // Deep dragon breath / wind swell
    const osc = ctx.createOscillator();
    const oGain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(92, t);
    osc.frequency.exponentialRampToValueAtTime(54, t + 0.6);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(260, t);
    oGain.gain.setValueAtTime(0.01, t);
    oGain.gain.linearRampToValueAtTime(0.14, t + 0.14);
    oGain.gain.exponentialRampToValueAtTime(0.001, t + 0.65);
    osc.connect(lp).connect(oGain).connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.68);
  }

  public playFinisherSlowMo(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(160, t);
    osc.frequency.exponentialRampToValueAtTime(36, t + 0.85);
    gain.gain.setValueAtTime(0.26, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.9);
    osc.connect(gain).connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.92);

    // Descending Dragon Roar + Inferno Flame Breath
    const roar = ctx.createOscillator();
    const roarLp = ctx.createBiquadFilter();
    const roarGain = ctx.createGain();
    roar.type = 'sawtooth';
    roar.frequency.setValueAtTime(135, t + 0.25);
    roar.frequency.exponentialRampToValueAtTime(48, t + 1.5);
    roarLp.type = 'lowpass';
    roarLp.frequency.setValueAtTime(420, t + 0.25);
    roarGain.gain.setValueAtTime(0.001, t + 0.25);
    roarGain.gain.linearRampToValueAtTime(0.18, t + 0.55);
    roarGain.gain.exponentialRampToValueAtTime(0.001, t + 1.65);
    roar.connect(roarLp).connect(roarGain).connect(ctx.destination);
    roar.start(t + 0.25);
    roar.stop(t + 1.7);

    const flame = ctx.createBufferSource();
    flame.buffer = this.createNoiseBuffer(ctx, 1.5);
    const flameBp = ctx.createBiquadFilter();
    flameBp.type = 'bandpass';
    flameBp.frequency.setValueAtTime(650, t + 0.45);
    flameBp.Q.value = 1.1;
    const flameGain = ctx.createGain();
    flameGain.gain.setValueAtTime(0.001, t + 0.45);
    flameGain.gain.linearRampToValueAtTime(0.22, t + 0.8);
    flameGain.gain.exponentialRampToValueAtTime(0.001, t + 1.9);
    flame.connect(flameBp).connect(flameGain).connect(ctx.destination);
    flame.start(t + 0.45);
    flame.stop(t + 1.95);
  }
}

export const gameAudio = new GameAudioEngine();
