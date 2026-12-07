import { CharacterId } from '../shared/types';

class SoundEngine {
  private ctx: AudioContext | null = null;
  private muted = false;
  private noiseBuffer: AudioBuffer | null = null;
  private lastShotAt = 0;
  private lastHitAt = 0;

  private ensureContext(): AudioContext | null {
    if (this.muted) return null;
    if (!this.ctx && typeof window !== 'undefined') {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    if (this.ctx && !this.noiseBuffer) {
      const sampleRate = this.ctx.sampleRate;
      const length = sampleRate * 1.5;
      const buffer = this.ctx.createBuffer(1, length, sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < length; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      this.noiseBuffer = buffer;
    }
    return this.ctx;
  }

  public unlock() {
    this.ensureContext();
  }

  public setMuted(m: boolean) {
    this.muted = m;
  }

  public isMuted(): boolean {
    return this.muted;
  }

  private playTone(
    freqStart: number,
    freqEnd: number,
    duration: number,
    type: OscillatorType = 'sine',
    gainVal = 0.14,
    delay = 0
  ) {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(20, freqStart), now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), now + duration);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(gainVal, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  private playNoise(
    duration: number,
    filterType: BiquadFilterType,
    freqStart: number,
    freqEnd: number,
    gainVal = 0.14,
    delay = 0,
    q = 2
  ) {
    const ctx = this.ensureContext();
    if (!ctx || !this.noiseBuffer) return;

    const now = ctx.currentTime + delay;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = ctx.createBiquadFilter();
    filter.type = filterType;
    filter.Q.value = q;
    filter.frequency.setValueAtTime(Math.max(40, freqStart), now);
    filter.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), now + duration);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(gainVal, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.start(now);
    src.stop(now + duration + 0.02);
  }

  public playShoot(charId: CharacterId) {
    const nowMs = performance.now();
    if (nowMs - this.lastShotAt < 70) return;
    this.lastShotAt = nowMs;

    switch (charId) {
      case 'skibidi':
        this.playTone(320, 140, 0.09, 'triangle', 0.09);
        break;
      case 'tung_tung':
        this.playTone(210, 95, 0.11, 'sine', 0.14);
        break;
      case 'ballerina':
        this.playTone(620, 420, 0.06, 'sine', 0.07);
        break;
      case 'john_pork':
        this.playTone(720, 880, 0.07, 'sine', 0.08);
        break;
      case 'freddy':
        this.playTone(170, 75, 0.12, 'sawtooth', 0.09);
        break;
      case 'verity':
        this.playTone(740, 320, 0.07, 'triangle', 0.08);
        break;
      case 'tralalelo':
        this.playTone(390, 210, 0.08, 'square', 0.07);
        break;
      case 'rizzler':
        this.playTone(540, 760, 0.08, 'triangle', 0.08);
        break;
      case 'carti':
        this.playTone(150, 55, 0.12, 'sawtooth', 0.09);
        break;
      case 'pattinson':
        this.playTone(1120, 1480, 0.07, 'sine', 0.07);
        break;
      case 'homer':
        this.playTone(240, 150, 0.12, 'square', 0.07);
        break;
      case 'thatcher':
        this.playTone(880, 540, 0.08, 'triangle', 0.08);
        break;
      case 'stooges':
        this.playTone(460, 220, 0.07, 'square', 0.07);
        break;
      case 'flat_stanley':
        this.playNoise(0.06, 'highpass', 1800, 3200, 0.08, 0, 1.2);
        break;
      default:
        this.playTone(380, 190, 0.07, 'triangle', 0.08);
        break;
    }
  }

  public playHit(crit = false) {
    const nowMs = performance.now();
    if (nowMs - this.lastHitAt < 45) return;
    this.lastHitAt = nowMs;

    if (crit) {
      this.playTone(1450, 920, 0.065, 'triangle', 0.11);
    } else {
      this.playTone(1180, 780, 0.045, 'sine', 0.075);
    }
  }

  public playLevelUp() {
    this.playTone(523.25, 523.25, 0.09, 'triangle', 0.13, 0);
    this.playTone(659.25, 659.25, 0.09, 'triangle', 0.13, 0.08);
    this.playTone(783.99, 1046.5, 0.18, 'triangle', 0.15, 0.16);
  }

  public playEvolve() {
    const notes = [440, 554.37, 659.25, 880];
    notes.forEach((n, idx) => {
      this.playTone(n, n * 1.02, 0.2, 'triangle', 0.14, idx * 0.07);
    });
  }

  public playJumpscare() {
    this.playNoise(0.45, 'bandpass', 1100, 2600, 0.28, 0, 2.5);
    this.playTone(580, 1180, 0.36, 'sawtooth', 0.22, 0);
    this.playTone(430, 890, 0.36, 'square', 0.18, 0.02);
  }

  public playDazzle() {
    this.playTone(1240, 1860, 0.35, 'sine', 0.16, 0);
    this.playTone(1560, 2240, 0.32, 'triangle', 0.14, 0.05);
  }

  public playAbility(charId: CharacterId) {
    switch (charId) {
      case 'skibidi':
        this.playNoise(0.55, 'bandpass', 900, 220, 0.16, 0, 3);
        break;
      case 'john_pork':
        this.playTone(660, 880, 0.12, 'sine', 0.15, 0);
        this.playTone(880, 660, 0.12, 'sine', 0.15, 0.14);
        this.playTone(660, 880, 0.14, 'sine', 0.15, 0.28);
        break;
      case 'freddy':
        this.playJumpscare();
        break;
      case 'verity':
        this.playTone(780, 240, 0.22, 'triangle', 0.15, 0);
        this.playTone(240, 960, 0.18, 'sine', 0.13, 0.1);
        break;
      case 'tralalelo':
        this.playNoise(0.42, 'bandpass', 700, 1800, 0.16, 0, 2);
        break;
      case 'tung_tung':
        this.playTone(230, 140, 0.12, 'triangle', 0.18, 0);
        this.playTone(230, 140, 0.12, 'triangle', 0.18, 0.13);
        this.playTone(250, 110, 0.18, 'triangle', 0.2, 0.26);
        break;
      case 'ballerina':
        this.playTone(660, 1180, 0.28, 'sine', 0.13, 0);
        break;
      case 'carti':
        this.playTone(110, 42, 0.45, 'sawtooth', 0.2, 0);
        this.playTone(580, 290, 0.22, 'square', 0.11, 0.05);
        break;
      case 'pattinson':
        this.playDazzle();
        break;
      case 'homer':
        this.playTone(175, 95, 0.35, 'sawtooth', 0.15, 0);
        this.playNoise(0.35, 'bandpass', 500, 180, 0.12, 0.05, 4);
        break;
      case 'thatcher':
        this.playTone(740, 480, 0.22, 'triangle', 0.14, 0);
        this.playNoise(0.24, 'highpass', 1400, 2800, 0.1, 0.05, 1.5);
        break;
      case 'stooges':
        this.playTone(380, 960, 0.14, 'sine', 0.14, 0);
        this.playTone(960, 320, 0.18, 'sine', 0.14, 0.14);
        break;
      case 'flat_stanley':
        this.playNoise(0.22, 'bandpass', 1200, 3400, 0.15, 0, 1.8);
        break;
      case 'dr_kanady':
      case 'dr_weinstein':
        this.playTone(520, 780, 0.12, 'triangle', 0.14, 0);
        this.playTone(660, 990, 0.12, 'triangle', 0.14, 0.09);
        this.playTone(880, 1320, 0.18, 'sine', 0.16, 0.18);
        break;
      default:
        this.playTone(440, 880, 0.2, 'triangle', 0.14, 0);
        break;
    }
  }

  public playSignatureDeath(charId: CharacterId) {
    switch (charId) {
      case 'skibidi':
        this.playNoise(0.75, 'bandpass', 1400, 220, 0.2, 0, 5);
        this.playTone(310, 110, 0.35, 'sine', 0.16, 0.25);
        this.playTone(150, 75, 0.18, 'sine', 0.18, 0.55);
        break;

      case 'ballerina':
        this.playTone(987, 987, 0.11, 'sine', 0.14, 0);
        this.playTone(880, 880, 0.12, 'sine', 0.14, 0.11);
        this.playTone(740, 587, 0.22, 'sine', 0.14, 0.23);
        this.playNoise(0.32, 'highpass', 2200, 3800, 0.12, 0.36, 1.5);
        break;

      case 'john_pork':
        // Declined phone hang-up + comedic pig squeal drop!
        this.playTone(480, 480, 0.12, 'sine', 0.16, 0);
        this.playTone(380, 380, 0.12, 'sine', 0.16, 0.14);
        this.playTone(920, 260, 0.34, 'sawtooth', 0.14, 0.28);
        break;

      case 'freddy':
        // Toreador power-down music box melody + static burst
        this.playTone(587, 587, 0.16, 'sine', 0.16, 0);
        this.playTone(659, 659, 0.16, 'sine', 0.16, 0.18);
        this.playTone(493, 392, 0.28, 'sine', 0.16, 0.36);
        this.playNoise(0.28, 'bandpass', 900, 300, 0.14, 0.58, 1.5);
        break;

      case 'verity':
        // Page rip + haunting descending whisper chord
        this.playNoise(0.22, 'highpass', 2400, 1200, 0.16, 0, 1.4);
        this.playTone(523, 277, 0.42, 'triangle', 0.15, 0.12);
        break;

      case 'tralalelo':
        // Ocean splash + triple sneaker squeak
        this.playNoise(0.35, 'bandpass', 1500, 400, 0.16, 0, 1.5);
        this.playTone(1400, 1800, 0.06, 'sine', 0.14, 0.15);
        this.playTone(1300, 1700, 0.06, 'sine', 0.14, 0.24);
        this.playTone(1100, 750, 0.1, 'sine', 0.14, 0.33);
        break;

      case 'tung_tung':
        this.playTone(320, 210, 0.11, 'triangle', 0.22, 0);
        this.playTone(255, 165, 0.11, 'triangle', 0.22, 0.12);
        this.playTone(190, 95, 0.24, 'triangle', 0.24, 0.24);
        break;

      case 'rizzler':
        this.playTone(523, 523, 0.16, 'triangle', 0.13, 0);
        this.playTone(659, 659, 0.16, 'triangle', 0.12, 0.02);
        this.playTone(420, 85, 0.22, 'sawtooth', 0.16, 0.16);
        break;

      case 'homer':
        this.playTone(245, 220, 0.12, 'sawtooth', 0.16, 0);
        this.playTone(195, 92, 0.34, 'sawtooth', 0.18, 0.12);
        this.playTone(1600, 1400, 0.03, 'square', 0.08, 0.48);
        break;

      case 'thatcher':
        // Porcelain teacup shatter + Big Ben chime
        this.playNoise(0.18, 'highpass', 3200, 5000, 0.18, 0, 3);
        this.playTone(659, 659, 0.18, 'triangle', 0.14, 0.16);
        this.playTone(587, 440, 0.32, 'triangle', 0.15, 0.34);
        break;

      case 'carti':
        // Distorted 808 sub drop + bat screech
        this.playTone(125, 36, 0.48, 'sawtooth', 0.22, 0);
        this.playTone(1600, 720, 0.18, 'triangle', 0.14, 0.08);
        break;

      case 'pattinson':
        // Sparkling crystal shatter + sad Twilight piano notes
        this.playNoise(0.22, 'highpass', 3000, 5500, 0.16, 0, 4);
        this.playTone(880, 880, 0.16, 'sine', 0.13, 0.12);
        this.playTone(784, 587, 0.3, 'sine', 0.14, 0.28);
        break;

      case 'stooges':
        this.playNoise(0.08, 'bandpass', 1800, 900, 0.22, 0, 1.5);
        this.playTone(180, 480, 0.14, 'sine', 0.16, 0.09);
        this.playTone(620, 1250, 0.16, 'sine', 0.14, 0.22);
        this.playTone(1250, 340, 0.24, 'sine', 0.15, 0.38);
        break;

      case 'flat_stanley':
        // Paper crumple + descending flutter
        this.playNoise(0.26, 'bandpass', 2200, 900, 0.18, 0, 1.2);
        this.playTone(540, 180, 0.28, 'sine', 0.12, 0.14);
        break;

      case 'dr_kanady':
      case 'dr_weinstein':
        // Quantum / dial-up server shutdown power-down
        this.playTone(920, 460, 0.12, 'square', 0.12, 0);
        this.playTone(680, 260, 0.16, 'sawtooth', 0.12, 0.11);
        this.playTone(340, 85, 0.3, 'sine', 0.16, 0.24);
        break;

      default:
        this.playTone(340, 90, 0.28, 'triangle', 0.16, 0);
        break;
    }
  }
}

export const audioEngine = new SoundEngine();
