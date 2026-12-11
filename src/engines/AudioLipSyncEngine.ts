import type { AudioToVisemeAdapter, VisemeFrame } from '../types/animation';

export interface LipSyncSample {
  opening: number;
  widthScale: number;
  smileBias: number;
  headPulse: number;
  level: number;
  viseme: VisemeFrame['estimatedViseme'];
}

/**
 * Browser-local audio-reactive envelope & spectral energy analyzer.
 * Implements AudioToVisemeAdapter so a future phoneme/viseme ML backend
 * (e.g., Rhubarb / Wav2Vec2 / Audio2Face) can drop in without changing UI or engine code.
 */
export class AudioReactiveEnvelopeAdapter implements AudioToVisemeAdapter {
  public readonly id = 'browser-rms-envelope-v1';
  public readonly label = 'Audio-Reactive Envelope (Local Web Audio)';
  public readonly isPhonemeLevel = false;

  public analyzeAudioFrame(
    timeDomain: Float32Array,
    frequencyData: Uint8Array,
    sampleRate: number,
  ): VisemeFrame {
    let sumSq = 0;
    for (let i = 0; i < timeDomain.length; i++) {
      const sample = timeDomain[i];
      sumSq += sample * sample;
    }
    const rms = Math.sqrt(sumSq / Math.max(1, timeDomain.length));

    // Focus energy on human speech formants (~120 Hz - 3400 Hz)
    const binHz = sampleRate / 2 / Math.max(1, frequencyData.length);
    const lowBin = Math.max(1, Math.floor(120 / binHz));
    const midBin = Math.min(frequencyData.length - 1, Math.floor(950 / binHz));
    const highBin = Math.min(frequencyData.length - 1, Math.floor(3400 / binHz));

    let lowEnergy = 0;
    for (let i = lowBin; i <= midBin; i++) lowEnergy += frequencyData[i];
    lowEnergy /= Math.max(1, midBin - lowBin + 1) * 255;

    let highEnergy = 0;
    for (let i = midBin + 1; i <= highBin; i++) highEnergy += frequencyData[i];
    highEnergy /= Math.max(1, highBin - midBin) * 255;

    const speechEnergy = lowEnergy * 0.64 + highEnergy * 0.36;
    const rawAmp = Math.min(1, rms * 5.4 + speechEnergy * 0.48);
    const speechActivity = rawAmp > 0.035 ? Math.min(1, (rawAmp - 0.035) / 0.62) : 0;

    let estimatedViseme: VisemeFrame['estimatedViseme'] = 'sil';
    if (speechActivity > 0.1) {
      if (lowEnergy > highEnergy * 1.42) {
        estimatedViseme = 'oh';
      } else if (highEnergy > lowEnergy * 1.18) {
        estimatedViseme = 'ee';
      } else {
        estimatedViseme = 'aa';
      }
    }

    return {
      timestampMs: performance.now(),
      amplitude: rawAmp,
      speechActivity,
      estimatedViseme,
    };
  }
}

export class AudioLipSyncEngine {
  private audioCtx: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private timeBuffer: Float32Array<ArrayBuffer> = new Float32Array(1024);
  private freqBuffer: Uint8Array<ArrayBuffer> = new Uint8Array(512);

  private micStream: MediaStream | null = null;
  private micSource: MediaStreamAudioSourceNode | null = null;

  private audioEl: HTMLAudioElement | null = null;
  private fileSource: MediaElementAudioSourceNode | null = null;
  private fileDestStream: MediaStreamAudioDestinationNode | null = null;

  private smoothedMouth = 0;
  private smoothedWidth = 1.0;
  private smoothedSmile = 0;
  private smoothedHeadPulse = 0;
  private adapter: AudioToVisemeAdapter = new AudioReactiveEnvelopeAdapter();

  public getAdapterInfo(): AudioToVisemeAdapter {
    return this.adapter;
  }

  public setAdapter(adapter: AudioToVisemeAdapter): void {
    this.adapter = adapter;
  }

  private ensureContext(): AudioContext {
    if (!this.audioCtx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.audioCtx = new AudioCtx();
    }
    if (this.audioCtx.state === 'suspended') {
      void this.audioCtx.resume();
    }
    if (!this.analyser) {
      this.analyser = this.audioCtx.createAnalyser();
      this.analyser.fftSize = 1024;
      this.analyser.smoothingTimeConstant = 0.52;
      this.timeBuffer = new Float32Array(this.analyser.fftSize);
      this.freqBuffer = new Uint8Array(this.analyser.frequencyBinCount);
    }
    return this.audioCtx;
  }

  public async startMicrophone(): Promise<void> {
    this.stopMicrophone();
    if (!navigator.mediaDevices?.getUserMedia) {
      throw new Error('Microphone access is not supported in this browser.');
    }

    const stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
      },
    });

    const ctx = this.ensureContext();
    this.micStream = stream;
    this.micSource = ctx.createMediaStreamSource(stream);
    if (this.analyser) {
      this.micSource.connect(this.analyser);
    }
  }

  public stopMicrophone(): void {
    if (this.micSource) {
      try {
        this.micSource.disconnect();
      } catch {
        // ignore
      }
      this.micSource = null;
    }
    if (this.micStream) {
      for (const track of this.micStream.getTracks()) {
        track.stop();
      }
      this.micStream = null;
    }
    this.smoothedMouth = 0;
    this.smoothedWidth = 1;
    this.smoothedSmile = 0;
    this.smoothedHeadPulse = 0;
  }

  public attachAudioElement(audioEl: HTMLAudioElement): void {
    if (this.audioEl === audioEl && this.fileSource) return;

    this.detachAudioElement();
    const ctx = this.ensureContext();
    this.audioEl = audioEl;
    this.fileSource = ctx.createMediaElementSource(audioEl);
    this.fileDestStream = ctx.createMediaStreamDestination();

    if (this.analyser) {
      this.fileSource.connect(this.analyser);
      this.analyser.connect(ctx.destination);
      this.fileSource.connect(this.fileDestStream);
    } else {
      this.fileSource.connect(ctx.destination);
      this.fileSource.connect(this.fileDestStream);
    }
  }

  public detachAudioElement(): void {
    if (this.fileSource) {
      try {
        this.fileSource.disconnect();
      } catch {
        // ignore
      }
      this.fileSource = null;
    }
    if (this.analyser) {
      try {
        this.analyser.disconnect();
      } catch {
        // ignore
      }
    }
    this.fileDestStream = null;
    this.audioEl = null;
  }

  public getActiveAudioStreamForRecording(): MediaStream | null {
    if (this.micStream && this.micStream.getAudioTracks().length > 0) {
      return this.micStream;
    }
    if (
      this.audioEl &&
      !this.audioEl.paused &&
      this.fileDestStream &&
      this.fileDestStream.stream.getAudioTracks().length > 0
    ) {
      return this.fileDestStream.stream;
    }
    return null;
  }

  public sampleMouthOpening(mouthSize: number, sensitivity: number): LipSyncSample {
    if (!this.analyser || !this.audioCtx) {
      this.smoothedMouth *= 0.82;
      this.smoothedWidth += (1 - this.smoothedWidth) * 0.2;
      this.smoothedSmile *= 0.85;
      this.smoothedHeadPulse *= 0.85;
      return {
        opening: this.smoothedMouth,
        widthScale: this.smoothedWidth,
        smileBias: this.smoothedSmile,
        headPulse: this.smoothedHeadPulse,
        level: 0,
        viseme: 'sil',
      };
    }

    this.analyser.getFloatTimeDomainData(this.timeBuffer);
    this.analyser.getByteFrequencyData(this.freqBuffer);

    const frame = this.adapter.analyzeAudioFrame(
      this.timeBuffer,
      this.freqBuffer,
      this.audioCtx.sampleRate,
    );

    const scaledActivity = Math.min(1.15, frame.speechActivity * sensitivity);
    const targetOpening = Math.min(1.12, scaledActivity * mouthSize * 0.92);

    // Viseme-coupled horizontal lip shape & corner tension
    let targetWidth = 1.0;
    let targetSmile = 0.0;
    switch (frame.estimatedViseme) {
      case 'oh':
        targetWidth = 0.84 - scaledActivity * 0.08;
        targetSmile = -0.05;
        break;
      case 'ee':
        targetWidth = 1.12 + scaledActivity * 0.08;
        targetSmile = 0.18 * scaledActivity;
        break;
      case 'aa':
        targetWidth = 1.0 + scaledActivity * 0.04;
        targetSmile = 0.06 * scaledActivity;
        break;
      default:
        targetWidth = 1.0;
        targetSmile = 0;
        break;
    }

    const rate = targetOpening > this.smoothedMouth ? 0.52 : 0.26;
    this.smoothedMouth += (targetOpening - this.smoothedMouth) * rate;
    this.smoothedWidth += (targetWidth - this.smoothedWidth) * 0.28;
    this.smoothedSmile += (targetSmile - this.smoothedSmile) * 0.24;

    // Gentle vocal-stress emphasis for subtle natural head/brow movement while talking
    const targetPulse = Math.max(0, scaledActivity - 0.22) * 1.15;
    this.smoothedHeadPulse += (targetPulse - this.smoothedHeadPulse) * 0.14;

    return {
      opening: this.smoothedMouth,
      widthScale: this.smoothedWidth,
      smileBias: this.smoothedSmile,
      headPulse: this.smoothedHeadPulse,
      level: Math.min(1, frame.amplitude * sensitivity),
      viseme: frame.estimatedViseme,
    };
  }

  public dispose(): void {
    this.stopMicrophone();
    this.detachAudioElement();
    if (this.audioCtx) {
      void this.audioCtx.close();
      this.audioCtx = null;
    }
    this.analyser = null;
  }
}
