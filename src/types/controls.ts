import type { AnimationPresetId, EmotionPresetId, LightingPresetId } from './animation';

export interface CameraControlSettings {
  mirror: boolean;
  smoothness: number; // 0..1, default 0.00
  motionStrength: number; // 0..2, default 1.00
  maxHeadTurn: number; // 0..60 degrees, default 27
  bodyFollow: number; // 0..1, default 0.80
}

export interface ManualHeadSettings {
  yawOffset: number;
  pitchOffset: number;
  rollOffset: number;
  xOffset: number;
  yOffset: number;
}

export interface LifeSettings {
  aliveMode: boolean;
  idleMovement: boolean;
  naturalBlinking: boolean;
  microExpressions: boolean;
  breathingMovement: boolean;
  animationIntensity: number; // 0..2
  idleMovementSpeed: number; // 0.2..2
}

export interface MouthControlSettings {
  manualOpenState: 'neutral' | 'open' | 'closed';
  mouthSize: number; // 0.5..1.6
  mouthIntensity: number; // 0..2
  mouthSpeed: number; // 0.3..2
}

export interface LipSyncSettings {
  micActive: boolean;
  mouthSize: number; // default 1.00
  micSensitivity: number; // default 1.0
}

export interface AnimationControlSettings {
  activePreset: AnimationPresetId;
  speed: number; // 0.3..2.0
  intensity: number; // 0..2.0
}

export interface FineTuneSettings {
  // FACE
  faceScale: number; // 0.85..1.15, default 1.0
  facePosX: number; // -0.1..0.1, default 0
  facePosY: number; // -0.1..0.1, default 0
  deformIntensity: number; // 0.3..1.8, default 1.0
  headRotationSensitivity: number; // 0.2..2.0, default 1.0
  // EYES
  eyeMovementIntensity: number; // 0.2..2.0, default 1.0
  blinkSpeed: number; // 0.4..2.0, default 1.0
  blinkFrequency: number; // 0.2..2.0, default 1.0
  // MOUTH
  mouthWidth: number; // 0.7..1.3, default 1.0
  mouthOpeningIntensity: number; // 0.3..1.8, default 1.0
  lipMovementSensitivity: number; // 0.3..2.0, default 1.0
  // ANIMATION
  transitionSpeed: number; // 0.3..2.0, default 1.0
  smoothing: number; // 0..0.95, default 0.25
  idleIntensity: number; // 0..2.0, default 1.0
}

export const DEFAULT_CAMERA_SETTINGS: CameraControlSettings = {
  mirror: true,
  smoothness: 0.0,
  motionStrength: 1.0,
  maxHeadTurn: 27,
  bodyFollow: 0.8,
};

export const DEFAULT_MANUAL_HEAD: ManualHeadSettings = {
  yawOffset: 0,
  pitchOffset: 0,
  rollOffset: 0,
  xOffset: 0,
  yOffset: 0,
};

export const DEFAULT_LIFE_SETTINGS: LifeSettings = {
  aliveMode: true,
  idleMovement: true,
  naturalBlinking: true,
  microExpressions: true,
  breathingMovement: true,
  animationIntensity: 0.75,
  idleMovementSpeed: 0.85,
};

export const DEFAULT_MOUTH_SETTINGS: MouthControlSettings = {
  manualOpenState: 'neutral',
  mouthSize: 1.0,
  mouthIntensity: 1.0,
  mouthSpeed: 1.0,
};

export const DEFAULT_LIP_SYNC_SETTINGS: LipSyncSettings = {
  micActive: false,
  mouthSize: 1.0,
  micSensitivity: 1.0,
};

export const DEFAULT_ANIMATION_SETTINGS: AnimationControlSettings = {
  activePreset: 'none',
  speed: 1.0,
  intensity: 1.0,
};

export const DEFAULT_FINE_TUNE_SETTINGS: FineTuneSettings = {
  faceScale: 1.0,
  facePosX: 0.0,
  facePosY: 0.0,
  deformIntensity: 1.0,
  headRotationSensitivity: 1.0,
  eyeMovementIntensity: 1.0,
  blinkSpeed: 1.0,
  blinkFrequency: 1.0,
  mouthWidth: 1.0,
  mouthOpeningIntensity: 1.0,
  lipMovementSensitivity: 1.0,
  transitionSpeed: 1.0,
  smoothing: 0.25,
  idleIntensity: 1.0,
};

export interface StudioStatusIndicators {
  modelStatus: 'uninitialized' | 'loading' | 'ready' | 'error';
  modelError: string | null;
  cameraStatus: 'idle' | 'requesting' | 'ready' | 'live' | 'denied' | 'error';
  cameraError: string | null;
  micStatus: 'idle' | 'requesting' | 'active' | 'denied' | 'error';
  micError: string | null;
  activeEmotion: EmotionPresetId;
  lightingPreset: LightingPresetId;
  zoom: number;
  showMeshOverlay: boolean;
}
