export type EmotionPresetId =
  | 'neutral'
  | 'smile'
  | 'laugh'
  | 'sad'
  | 'angry'
  | 'surprise'
  | 'shocked'
  | 'thinking'
  | 'shy';

export type AnimationPresetId = 'none' | 'nod' | 'shake' | 'lookAround' | 'talk';

export type LightingPresetId =
  | 'neutral'
  | 'studio'
  | 'warm'
  | 'cool'
  | 'dramatic'
  | 'soft';

export interface LightingPresetConfig {
  id: LightingPresetId;
  label: string;
  brightness: number;
  contrast: number;
  saturation: number;
  warmth: number; // -1 cool to +1 warm
  vignette: number; // 0 to 0.5
}

export interface VisemeFrame {
  timestampMs: number;
  amplitude: number; // 0..1
  speechActivity: number; // 0..1
  estimatedViseme: 'sil' | 'aa' | 'ee' | 'oh' | 'mbp';
}

export interface AudioToVisemeAdapter {
  readonly id: string;
  readonly label: string;
  readonly isPhonemeLevel: boolean;
  analyzeAudioFrame(
    timeDomain: Float32Array,
    frequencyData: Uint8Array,
    sampleRate: number,
  ): VisemeFrame;
}

export interface WebcamCalibrationData {
  capturedAt: number;
  neutralYaw: number;
  neutralPitch: number;
  neutralRoll: number;
  neutralNoseX: number;
  neutralNoseY: number;
  neutralBlendshapes: Record<string, number>;
}

export interface TrackingSnapshot {
  faceDetected: boolean;
  yaw: number;
  pitch: number;
  roll: number;
  noseX: number;
  noseY: number;
  blendshapes: Record<string, number>;
  timestamp: number;
}
