import { WeaponCategory, WeaponThrowStyle } from './types';

class GameAudioEngine {
  private ctx: AudioContext | null = null;
  private masterOut: AudioNode | null = null;
  private muted = false;
  private lastTickTime = 0;

  private ensureContext(): { ctx: AudioContext; out: AudioNode } | null {
    if (this.muted) return null;
    if (!this.ctx && typeof window !== 'undefined') {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        const ctx = new AudioCtx();
        const compressor = ctx.createDynamicsCompressor();
        compressor.threshold.setValueAtTime(-14, ctx.currentTime);
        compressor.knee.setValueAtTime(14, ctx.currentTime);
        compressor.ratio.setValueAtTime(6, ctx.currentTime);
        compressor.attack.setValueAtTime(0.004, ctx.currentTime);
        compressor.release.setValueAtTime(0.18, ctx.currentTime);

        const masterGain = ctx.createGain();
        masterGain.gain.setValueAtTime(0.92, ctx.currentTime);
        compressor.connect(masterGain).connect(ctx.destination);

        this.ctx = ctx;
        this.masterOut = compressor;
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    if (!this.ctx || !this.masterOut) return null;
    return { ctx: this.ctx, out: this.masterOut };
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
    const audio = this.ensureContext();
    if (!audio) return;
    const { ctx, out } = audio;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(640, t);
    osc.frequency.exponentialRampToValueAtTime(340, t + 0.05);
    gain.gain.setValueAtTime(0.08, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.055);
    osc.connect(gain).connect(out);
    osc.start(t);
    osc.stop(t + 0.06);
  }

  public playAimTensionTick(powerPct: number): void {
    const now = performance.now();
    if (now - this.lastTickTime < 55) return;
    this.lastTickTime = now;

    const audio = this.ensureContext();
    if (!audio) return;
    const { ctx, out } = audio;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    const baseFreq = 260 + powerPct * 2.4;
    osc.frequency.setValueAtTime(baseFreq, t);
    osc.frequency.exponentialRampToValueAtTime(baseFreq * 0.72, t + 0.025);
    gain.gain.setValueAtTime(0.032, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.028);
    osc.connect(gain).connect(out);
    osc.start(t);
    osc.stop(t + 0.03);
  }

  public playRewardClaim(): void {
    const audio = this.ensureContext();
    if (!audio) return;
    const { ctx, out } = audio;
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
      osc.connect(gain).connect(out);
      osc.start(start);
      osc.stop(start + 0.24);
    });
  }

  public playBladeClink(): void {
    const audio = this.ensureContext();
    if (!audio) return;
    const { ctx, out } = audio;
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
      osc.connect(gain).connect(out);
      osc.start(t);
      osc.stop(t + 0.24);
    });
  }

  public playThrowCharge(category: WeaponCategory, throwStyle: WeaponThrowStyle = 'aura'): void {
    const audio = this.ensureContext();
    if (!audio) return;
    const { ctx, out } = audio;
    const t = ctx.currentTime;

    if (throwStyle === 'knife') {
      // Crisp metallic sheath draw "shing"
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(1420, t);
      osc.frequency.exponentialRampToValueAtTime(3400, t + 0.14);
      gain.gain.setValueAtTime(0.004, t);
      gain.gain.linearRampToValueAtTime(0.085, t + 0.05);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.24);
      osc.connect(gain).connect(out);
      osc.start(t);
      osc.stop(t + 0.25);

      const noise = ctx.createBufferSource();
      noise.buffer = this.createNoiseBuffer(ctx, 0.2);
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.Q.value = 5.5;
      filter.frequency.setValueAtTime(2200, t);
      filter.frequency.exponentialRampToValueAtTime(4800, t + 0.16);
      const nGain = ctx.createGain();
      nGain.gain.setValueAtTime(0.004, t);
      nGain.gain.linearRampToValueAtTime(0.08, t + 0.04);
      nGain.gain.exponentialRampToValueAtTime(0.001, t + 0.2);
      noise.connect(filter).connect(nGain).connect(out);
      noise.start(t);
      noise.stop(t + 0.22);
      return;
    }

    if (throwStyle === 'spear' || throwStyle === 'heavy') {
      const dur = throwStyle === 'heavy' ? 0.54 : 0.44;
      const noise = ctx.createBufferSource();
      noise.buffer = this.createNoiseBuffer(ctx, dur);
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.Q.value = 2.0;
      filter.frequency.setValueAtTime(throwStyle === 'heavy' ? 160 : 240, t);
      filter.frequency.exponentialRampToValueAtTime(throwStyle === 'heavy' ? 420 : 680, t + dur);
      const nGain = ctx.createGain();
      nGain.gain.setValueAtTime(0.004, t);
      nGain.gain.linearRampToValueAtTime(0.1, t + dur * 0.72);
      nGain.gain.exponentialRampToValueAtTime(0.001, t + dur);
      noise.connect(filter).connect(nGain).connect(out);
      noise.start(t);
      noise.stop(t + dur + 0.02);
      return;
    }

    if (throwStyle === 'ordnance') {
      const click = ctx.createOscillator();
      const cGain = ctx.createGain();
      click.type = 'square';
      click.frequency.setValueAtTime(580, t);
      click.frequency.exponentialRampToValueAtTime(210, t + 0.09);
      cGain.gain.setValueAtTime(0.06, t);
      cGain.gain.exponentialRampToValueAtTime(0.001, t + 0.11);
      click.connect(cGain).connect(out);
      click.start(t);
      click.stop(t + 0.12);
      return;
    }

    const dur = 0.68;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = category === 'Mystical' ? 'sine' : 'triangle';
    const startFreq = category === 'Mystical' ? 190 : 140;
    const endFreq = category === 'Mystical' ? 760 : 520;
    osc.frequency.setValueAtTime(startFreq, t);
    osc.frequency.exponentialRampToValueAtTime(endFreq, t + dur);
    gain.gain.setValueAtTime(0.005, t);
    gain.gain.linearRampToValueAtTime(0.09, t + dur * 0.78);
    gain.gain.exponentialRampToValueAtTime(0.001, t + dur + 0.04);
    osc.connect(gain).connect(out);
    osc.start(t);
    osc.stop(t + dur + 0.05);

    const sub = ctx.createOscillator();
    const sGain = ctx.createGain();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(95, t);
    sub.frequency.exponentialRampToValueAtTime(240, t + dur);
    sGain.gain.setValueAtTime(0.004, t);
    sGain.gain.linearRampToValueAtTime(0.07, t + dur * 0.7);
    sGain.gain.exponentialRampToValueAtTime(0.001, t + dur);
    sub.connect(sGain).connect(out);
    sub.start(t);
    sub.stop(t + dur + 0.02);
  }

  public playThrowWhoosh(category: WeaponCategory, powerPct: number): void {
    const audio = this.ensureContext();
    if (!audio) return;
    const { ctx, out } = audio;
    const t = ctx.currentTime;
    const dur = 0.24;

    if (category === 'Firearm') {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(520 + powerPct * 3.2, t);
      osc.frequency.exponentialRampToValueAtTime(95, t + 0.17);
      gain.gain.setValueAtTime(0.12, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.19);
      osc.connect(gain).connect(out);
      osc.start(t);
      osc.stop(t + 0.2);
    } else if (category === 'Mystical') {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(210, t);
      osc.frequency.exponentialRampToValueAtTime(680, t + 0.2);
      gain.gain.setValueAtTime(0.11, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.24);
      osc.connect(gain).connect(out);
      osc.start(t);
      osc.stop(t + 0.25);
    }

    const noise = ctx.createBufferSource();
    noise.buffer = this.createNoiseBuffer(ctx, dur);
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.value = 2.2;
    filter.frequency.setValueAtTime(380, t);
    filter.frequency.exponentialRampToValueAtTime(1650 + powerPct * 9, t + 0.1);
    filter.frequency.exponentialRampToValueAtTime(280, t + dur);
    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(0.01, t);
    nGain.gain.linearRampToValueAtTime(0.18, t + 0.06);
    nGain.gain.exponentialRampToValueAtTime(0.001, t + dur);
    noise.connect(filter).connect(nGain).connect(out);
    noise.start(t);
    noise.stop(t + dur + 0.02);
  }

  public playBodyHit(isHeadshot: boolean): void {
    const audio = this.ensureContext();
    if (!audio) return;
    const { ctx, out } = audio;
    const t = ctx.currentTime;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(isHeadshot ? 210 : 145, t);
    osc.frequency.exponentialRampToValueAtTime(38, t + 0.18);
    gain.gain.setValueAtTime(isHeadshot ? 0.28 : 0.2, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.2);
    osc.connect(gain).connect(out);
    osc.start(t);
    osc.stop(t + 0.21);

    const crunch = ctx.createBufferSource();
    crunch.buffer = this.createNoiseBuffer(ctx, 0.1);
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(isHeadshot ? 1900 : 1200, t);
    const cGain = ctx.createGain();
    cGain.gain.setValueAtTime(0.12, t);
    cGain.gain.exponentialRampToValueAtTime(0.001, t + 0.09);
    crunch.connect(bp).connect(cGain).connect(out);
    crunch.start(t);
    crunch.stop(t + 0.1);

    if (isHeadshot) {
      [980, 1470].forEach((freq, idx) => {
        const cOsc = ctx.createOscillator();
        const chGain = ctx.createGain();
        cOsc.type = 'sine';
        cOsc.frequency.setValueAtTime(freq, t + idx * 0.03);
        chGain.gain.setValueAtTime(0.12, t + idx * 0.03);
        chGain.gain.exponentialRampToValueAtTime(0.001, t + 0.28);
        cOsc.connect(chGain).connect(out);
        cOsc.start(t + idx * 0.03);
        cOsc.stop(t + 0.3);
      });
    }
  }

  public playStoneImpact(destroyed: boolean): void {
    const audio = this.ensureContext();
    if (!audio) return;
    const { ctx, out } = audio;
    const t = ctx.currentTime;

    const noise = ctx.createBufferSource();
    noise.buffer = this.createNoiseBuffer(ctx, destroyed ? 0.42 : 0.16);
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(destroyed ? 1250 : 840, t);
    filter.frequency.exponentialRampToValueAtTime(140, t + (destroyed ? 0.4 : 0.15));

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(destroyed ? 0.26 : 0.13, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + (destroyed ? 0.4 : 0.16));

    noise.connect(filter).connect(gain).connect(out);
    noise.start(t);
    noise.stop(t + (destroyed ? 0.43 : 0.17));

    if (!destroyed) {
      const ping = ctx.createOscillator();
      const pGain = ctx.createGain();
      ping.type = 'sine';
      ping.frequency.setValueAtTime(1820, t);
      ping.frequency.exponentialRampToValueAtTime(1080, t + 0.13);
      pGain.gain.setValueAtTime(0.055, t);
      pGain.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
      ping.connect(pGain).connect(out);
      ping.start(t);
      ping.stop(t + 0.15);
    }
  }

  public playExplosion(): void {
    const audio = this.ensureContext();
    if (!audio) return;
    const { ctx, out } = audio;
    const t = ctx.currentTime;

    const sub = ctx.createOscillator();
    const sGain = ctx.createGain();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(140, t);
    sub.frequency.exponentialRampToValueAtTime(24, t + 0.48);
    sGain.gain.setValueAtTime(0.34, t);
    sGain.gain.exponentialRampToValueAtTime(0.001, t + 0.5);
    sub.connect(sGain).connect(out);
    sub.start(t);
    sub.stop(t + 0.52);

    const noise = ctx.createBufferSource();
    noise.buffer = this.createNoiseBuffer(ctx, 0.55);
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(1850, t);
    filter.frequency.exponentialRampToValueAtTime(110, t + 0.52);
    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(0.26, t);
    nGain.gain.exponentialRampToValueAtTime(0.001, t + 0.54);
    noise.connect(filter).connect(nGain).connect(out);
    noise.start(t);
    noise.stop(t + 0.56);
  }

  public playElectricZap(): void {
    const audio = this.ensureContext();
    if (!audio) return;
    const { ctx, out } = audio;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(1480, t);
    osc.frequency.exponentialRampToValueAtTime(240, t + 0.16);
    gain.gain.setValueAtTime(0.14, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
    osc.connect(gain).connect(out);
    osc.start(t);
    osc.stop(t + 0.19);
  }

  public playIceShatter(): void {
    const audio = this.ensureContext();
    if (!audio) return;
    const { ctx, out } = audio;
    const t = ctx.currentTime;
    [2200, 3150, 4120].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t + idx * 0.02);
      osc.frequency.exponentialRampToValueAtTime(freq * 0.65, t + 0.18);
      gain.gain.setValueAtTime(0.08, t + idx * 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.2);
      osc.connect(gain).connect(out);
      osc.start(t + idx * 0.02);
      osc.stop(t + 0.22);
    });
  }

  public playMagmaSplash(): void {
    const audio = this.ensureContext();
    if (!audio) return;
    const { ctx, out } = audio;
    const t = ctx.currentTime;
    const noise = ctx.createBufferSource();
    noise.buffer = this.createNoiseBuffer(ctx, 0.35);
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(950, t);
    bp.frequency.exponentialRampToValueAtTime(320, t + 0.32);
    bp.Q.value = 1.6;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.16, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.34);
    noise.connect(bp).connect(gain).connect(out);
    noise.start(t);
    noise.stop(t + 0.36);
  }

  public playDragonTransition(): void {
    const audio = this.ensureContext();
    if (!audio) return;
    const { ctx, out } = audio;
    const t = ctx.currentTime;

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
    osc.connect(lp).connect(oGain).connect(out);
    osc.start(t);
    osc.stop(t + 0.68);
  }

  public playFinisherSlowMo(): void {
    const audio = this.ensureContext();
    if (!audio) return;
    const { ctx, out } = audio;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(160, t);
    osc.frequency.exponentialRampToValueAtTime(36, t + 0.85);
    gain.gain.setValueAtTime(0.28, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.9);
    osc.connect(gain).connect(out);
    osc.start(t);
    osc.stop(t + 0.92);

    const roar = ctx.createOscillator();
    const roarLp = ctx.createBiquadFilter();
    const roarGain = ctx.createGain();
    roar.type = 'sawtooth';
    roar.frequency.setValueAtTime(135, t + 0.25);
    roar.frequency.exponentialRampToValueAtTime(48, t + 1.5);
    roarLp.type = 'lowpass';
    roarLp.frequency.setValueAtTime(420, t + 0.25);
    roarGain.gain.setValueAtTime(0.001, t + 0.25);
    roarGain.gain.linearRampToValueAtTime(0.2, t + 0.55);
    roarGain.gain.exponentialRampToValueAtTime(0.001, t + 1.65);
    roar.connect(roarLp).connect(roarGain).connect(out);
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
    flameGain.gain.linearRampToValueAtTime(0.24, t + 0.8);
    flameGain.gain.exponentialRampToValueAtTime(0.001, t + 1.9);
    flame.connect(flameBp).connect(flameGain).connect(out);
    flame.start(t + 0.45);
    flame.stop(t + 1.95);
  }
}

export const gameAudio = new GameAudioEngine();
