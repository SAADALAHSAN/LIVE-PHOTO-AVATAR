import type {
  AnimationPresetId,
  EmotionPresetId,
  LightingPresetConfig,
  LightingPresetId,
} from '../types/animation';
import {
  type AvatarAnimationEngineAdapter,
  type AvatarPoseState,
  NEUTRAL_POSE,
} from '../types/avatar';
import type {
  AnimationControlSettings,
  FineTuneSettings,
  LifeSettings,
  ManualHeadSettings,
  MouthControlSettings,
} from '../types/controls';
import type { LipSyncSample } from './AudioLipSyncEngine';
import { fbm1D, SpringChannel } from './OneEuroFilter';

export const EMOTION_PRESETS: Record<EmotionPresetId, Partial<AvatarPoseState>> = {
  neutral: {},
  smile: {
    mouthSmile: 0.72,
    mouthWidth: 1.08,
    cheekSquint: 0.52,
    eyeOpenLeft: 0.94,
    eyeOpenRight: 0.94,
    browRaiseLeft: 0.14,
    browRaiseRight: 0.14,
  },
  laugh: {
    mouthSmile: 0.88,
    mouthOpen: 0.36,
    mouthWidth: 1.12,
    cheekSquint: 0.65,
    eyeOpenLeft: 0.92,
    eyeOpenRight: 0.92,
    browRaiseLeft: 0.24,
    browRaiseRight: 0.24,
    headPitch: -3.5,
  },
  sad: {
    mouthSmile: -0.78,
    mouthWidth: 0.9,
    browRaiseLeft: -0.35,
    browRaiseRight: -0.35,
    browFurrow: 0.28,
    eyeOpenLeft: 0.82,
    eyeOpenRight: 0.82,
    headPitch: 6,
  },
  angry: {
    mouthSmile: -0.58,
    mouthWidth: 0.92,
    mouthOpen: 0.08,
    browRaiseLeft: -0.65,
    browRaiseRight: -0.65,
    browFurrow: 0.92,
    eyeOpenLeft: 0.86,
    eyeOpenRight: 0.86,
    headPitch: 4,
  },
  surprise: {
    browRaiseLeft: 0.85,
    browRaiseRight: 0.85,
    eyeOpenLeft: 1.24,
    eyeOpenRight: 1.24,
    mouthOpen: 0.38,
    mouthWidth: 0.88,
    headPitch: -3,
  },
  shocked: {
    browRaiseLeft: 1.0,
    browRaiseRight: 1.0,
    eyeOpenLeft: 1.36,
    eyeOpenRight: 1.36,
    mouthOpen: 0.56,
    mouthWidth: 0.85,
    headPitch: -5,
  },
  thinking: {
    headRoll: -7,
    headYaw: 6,
    headPitch: -3,
    browRaiseLeft: 0.45,
    browRaiseRight: -0.22,
    browFurrow: 0.2,
    eyeOpenLeft: 0.95,
    eyeOpenRight: 0.85,
    gazeX: 0.35,
    gazeY: -0.25,
    mouthSmile: -0.1,
    mouthWidth: 0.9,
  },
  shy: {
    mouthSmile: 0.5,
    mouthWidth: 0.96,
    cheekSquint: 0.4,
    headPitch: 7,
    headYaw: -6,
    headRoll: 4,
    eyeOpenLeft: 0.86,
    eyeOpenRight: 0.86,
    gazeX: 0.35,
    gazeY: 0.2,
  },
};

export const LIGHTING_PRESETS: Record<LightingPresetId, LightingPresetConfig> = {
  neutral: {
    id: 'neutral',
    label: 'Neutral',
    brightness: 1.0,
    contrast: 1.0,
    saturation: 1.0,
    warmth: 0.0,
    vignette: 0.0,
  },
  studio: {
    id: 'studio',
    label: 'Studio Key',
    brightness: 1.06,
    contrast: 1.1,
    saturation: 1.04,
    warmth: 0.05,
    vignette: 0.18,
  },
  warm: {
    id: 'warm',
    label: 'Warm Golden',
    brightness: 1.04,
    contrast: 1.05,
    saturation: 1.1,
    warmth: 0.65,
    vignette: 0.14,
  },
  cool: {
    id: 'cool',
    label: 'Cool Cyan',
    brightness: 1.02,
    contrast: 1.06,
    saturation: 0.96,
    warmth: -0.65,
    vignette: 0.2,
  },
  dramatic: {
    id: 'dramatic',
    label: 'Dramatic',
    brightness: 0.96,
    contrast: 1.24,
    saturation: 0.92,
    warmth: -0.1,
    vignette: 0.38,
  },
  soft: {
    id: 'soft',
    label: 'Soft Portrait',
    brightness: 1.08,
    contrast: 0.94,
    saturation: 1.05,
    warmth: 0.22,
    vignette: 0.1,
  },
};

export const LOCAL_MESH_ADAPTER: AvatarAnimationEngineAdapter = {
  id: 'local-webgl-mesh-v1',
  displayName: 'Local 2D Mesh Engine',
  mode: 'local-2d-mesh',
  supportsRealtimeWebcam: true,
  description:
    'In-browser WebGL triangulated portrait mesh deformation driven by MediaPipe landmarks & blendshapes.',
};

interface EyeImpulse {
  type: 'blink' | 'leftWink' | 'rightWink' | 'openWide';
  startedAt: number;
  durationMs: number;
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

// Asymmetric biological blink curve: fast closure (~30%), brief hold, gentle natural reopen (~60%)
function biologicalBlinkCurve(progress: number): number {
  const p = clamp(progress, 0, 1);
  if (p < 0.28) {
    const t = p / 0.28;
    return t * t * (3 - 2 * t);
  }
  if (p < 0.38) {
    return 1.0;
  }
  const t = (p - 0.38) / 0.62;
  return 1 - (1 - Math.pow(1 - t, 2.2));
}

export class AvatarAnimationEngine {
  private currentPose: AvatarPoseState = { ...NEUTRAL_POSE };
  private emotionBlend: AvatarPoseState = { ...NEUTRAL_POSE };
  private activeImpulse: EyeImpulse | null = null;

  // Biological blink scheduler (supports occasional natural double-blinks)
  private nextAutoBlinkAt = 0;
  private autoBlinkStartAt = -1;
  private pendingDoubleBlink = false;

  // Human saccadic gaze fixation engine
  private gazeCurrentX = 0;
  private gazeCurrentY = 0;
  private gazeTargetX = 0;
  private gazeTargetY = 0;
  private nextSaccadeAt = 0;

  // Second-order spring physics for natural neck & jaw momentum
  private springs = {
    headYaw: new SpringChannel(0),
    headPitch: new SpringChannel(0),
    headRoll: new SpringChannel(0),
    headX: new SpringChannel(0),
    headY: new SpringChannel(0),
    mouthOpen: new SpringChannel(0),
  };

  private lastTimeMs = 0;
  private animationStartMs = 0;
  private lastPreset: AnimationPresetId = 'none';

  public triggerEyeImpulse(type: EyeImpulse['type'], blinkSpeed = 1.0): void {
    const baseMs = type === 'openWide' ? 700 : 260;
    this.activeImpulse = {
      type,
      startedAt: performance.now(),
      durationMs: Math.round(baseMs / clamp(blinkSpeed, 0.4, 2.0)),
    };
  }

  private triggerNaturalBlink(nowMs: number, allowDouble = true): void {
    this.autoBlinkStartAt = nowMs;
    if (allowDouble && Math.random() < 0.16) {
      this.pendingDoubleBlink = true;
    }
  }

  public evaluateFrame(params: {
    nowMs: number;
    webcamActive: boolean;
    webcamPose: Partial<AvatarPoseState> | null;
    manualHead: ManualHeadSettings;
    life: LifeSettings;
    emotion: EmotionPresetId;
    mouthControl: MouthControlSettings;
    animation: AnimationControlSettings;
    lipSyncSample: LipSyncSample;
    lipSyncActive: boolean;
    fineTune: FineTuneSettings;
  }): AvatarPoseState {
    const dt =
      this.lastTimeMs > 0 ? Math.min(0.05, (params.nowMs - this.lastTimeMs) / 1000) : 0.016;
    this.lastTimeMs = params.nowMs;
    const t = params.nowMs / 1000;

    if (params.animation.activePreset !== this.lastPreset) {
      this.lastPreset = params.animation.activePreset;
      this.animationStartMs = params.nowMs;
    }

    // 1. Emotion baseline blend
    const emoTarget: AvatarPoseState = {
      ...NEUTRAL_POSE,
      ...(EMOTION_PRESETS[params.emotion] ?? {}),
    };
    const emoLerp = clamp(dt * 7.5 * params.fineTune.transitionSpeed, 0.04, 1);
    (Object.keys(this.emotionBlend) as Array<keyof AvatarPoseState>).forEach((k) => {
      this.emotionBlend[k] += (emoTarget[k] - this.emotionBlend[k]) * emoLerp;
    });

    const target: AvatarPoseState = { ...this.emotionBlend };

    // 2. Alive Mode — organic human biomechanics (non-sinusoidal fBm + saccades + biological blinks)
    if (params.life.aliveMode) {
      const idleScale =
        params.life.animationIntensity *
        params.fineTune.idleIntensity *
        (params.webcamActive ? 0.2 : 1.0);
      const spd = params.life.idleMovementSpeed;

      // Subtle physiological breathing (inhale ~1.8s, exhale ~2.6s asymmetric rhythm)
      if (params.life.breathingMovement) {
        const breathPhase = (t * 0.24) % 1;
        const breath =
          breathPhase < 0.42
            ? Math.sin((breathPhase / 0.42) * Math.PI * 0.5)
            : Math.cos(((breathPhase - 0.42) / 0.58) * Math.PI * 0.5);
        target.headY += (breath - 0.5) * 0.0045 * idleScale;
        target.headPitch += (breath - 0.5) * 0.75 * idleScale;
      }

      // Layered multi-octave fBm postural micro-sway + saccadic eye fixations
      if (params.life.idleMovement && !params.webcamActive) {
        const st = t * 0.38 * spd;
        const yawNoise = fbm1D(st + 1.3, 3);
        const pitchNoise = fbm1D(st * 0.83 + 17.7, 3);
        const rollNoise = fbm1D(st * 0.71 + 41.2, 3);

        target.headYaw += yawNoise * 8.5 * idleScale;
        target.headPitch += pitchNoise * 5.2 * idleScale;
        target.headRoll += rollNoise * 4.0 * idleScale;
        target.headX += yawNoise * 0.007 * idleScale;

        // Saccadic eye gaze fixation engine
        if (params.nowMs >= this.nextSaccadeAt) {
          // Mostly small natural gaze shifts around camera lens, occasional glancing
          const wideGlance = Math.random() < 0.22 ? 0.45 : 0.16;
          this.gazeTargetX = clamp(
            (Math.random() * 2 - 1) * wideGlance * idleScale + yawNoise * 0.18,
            -0.65,
            0.65,
          );
          this.gazeTargetY = clamp(
            (Math.random() * 2 - 1) * (wideGlance * 0.55) * idleScale,
            -0.4,
            0.4,
          );
          this.nextSaccadeAt = params.nowMs + (1100 + Math.random() * 2400) / Math.max(0.4, spd);

          // Real human blink-gaze coupling on larger eye shifts
          if (
            params.life.naturalBlinking &&
            Math.abs(this.gazeTargetX - this.gazeCurrentX) > 0.28 &&
            this.autoBlinkStartAt < 0
          ) {
            this.triggerNaturalBlink(params.nowMs, false);
          }
        }

        // Fast saccadic snap (~45ms) + tiny ocular micro-tremor
        const saccadeLerp = clamp(dt * 24, 0.1, 1);
        this.gazeCurrentX += (this.gazeTargetX - this.gazeCurrentX) * saccadeLerp;
        this.gazeCurrentY += (this.gazeTargetY - this.gazeCurrentY) * saccadeLerp;

        target.gazeX += this.gazeCurrentX + fbm1D(t * 2.4, 2) * 0.04 * idleScale;
        target.gazeY += this.gazeCurrentY + fbm1D(t * 2.1 + 9, 2) * 0.03 * idleScale;
      }

      // Organic micro-expressions (gentle brow awareness & faint lip warmth)
      if (params.life.microExpressions && !params.webcamActive) {
        const browPulse = Math.max(0, fbm1D(t * 0.28 + 5.1, 3));
        const lipMicro = fbm1D(t * 0.22 + 23.4, 2);
        target.browRaiseLeft += browPulse * 0.16 * idleScale;
        target.browRaiseRight += browPulse * 0.14 * idleScale;
        target.mouthSmile += lipMicro * 0.07 * idleScale;
      }

      // Asymmetric biological blinking + occasional natural double-blink
      if (params.life.naturalBlinking && !params.webcamActive) {
        if (this.nextAutoBlinkAt === 0) {
          this.nextAutoBlinkAt = params.nowMs + 1800;
        }
        if (params.nowMs >= this.nextAutoBlinkAt && this.autoBlinkStartAt < 0) {
          this.triggerNaturalBlink(params.nowMs, true);
          const freq = clamp(params.fineTune.blinkFrequency, 0.2, 2.0);
          this.nextAutoBlinkAt = params.nowMs + (2400 + Math.random() * 2800) / freq;
        }
        if (this.autoBlinkStartAt > 0) {
          const blinkDur = 230 / clamp(params.fineTune.blinkSpeed, 0.4, 2.0);
          const elapsed = params.nowMs - this.autoBlinkStartAt;
          if (elapsed <= blinkDur) {
            const closeAmt = biologicalBlinkCurve(elapsed / blinkDur);
            target.eyeOpenLeft *= 1 - closeAmt * 0.97;
            target.eyeOpenRight *= 1 - closeAmt * 0.97;
          } else {
            this.autoBlinkStartAt = -1;
            if (this.pendingDoubleBlink) {
              this.pendingDoubleBlink = false;
              this.autoBlinkStartAt = params.nowMs + 95;
            }
          }
        }
      }
    }

    // 3. Organic laugh cadence
    if (params.emotion === 'laugh') {
      const chuckle = Math.max(0, fbm1D(t * 4.5, 2) * 0.5 + 0.5) * 0.12;
      target.mouthOpen += chuckle;
      target.headPitch += fbm1D(t * 3.8 + 4, 2) * 2.2;
    }

    // 4. Interruptible Animation Presets (humanized curves instead of metronome sine)
    if (params.animation.activePreset !== 'none') {
      const elapsedS = (params.nowMs - this.animationStartMs) / 1000;
      const spd = params.animation.speed;
      const inten = params.animation.intensity;

      switch (params.animation.activePreset) {
        case 'nod': {
          // Natural double-beat conversational nod with ease-out pause
          const cycle = (elapsedS * 0.72 * spd) % 1;
          const nodWave =
            cycle < 0.75
              ? Math.sin((cycle / 0.75) * Math.PI * 2) * Math.sin((cycle / 0.75) * Math.PI)
              : 0;
          target.headPitch += nodWave * 10.5 * inten;
          target.headY += nodWave * 0.011 * inten;
          target.browRaiseLeft += Math.max(0, -nodWave) * 0.12 * inten;
          target.browRaiseRight += Math.max(0, -nodWave) * 0.12 * inten;
          break;
        }
        case 'shake': {
          const cycle = (elapsedS * 0.68 * spd) % 1;
          const shakeWave =
            cycle < 0.8
              ? Math.sin((cycle / 0.8) * Math.PI * 2) * Math.sin((cycle / 0.8) * Math.PI)
              : 0;
          target.headYaw += shakeWave * 13.5 * inten;
          target.headRoll += shakeWave * 2.4 * inten;
          // Vestibulo-ocular stabilization (eyes stay slightly anchored toward viewer)
          target.gazeX -= (shakeWave * 0.25) * inten;
          break;
        }
        case 'lookAround': {
          const lt = elapsedS * 0.48 * spd;
          const lookX = fbm1D(lt + 3.1, 3);
          const lookY = fbm1D(lt * 0.8 + 11.4, 3);
          target.headYaw += lookX * 19 * inten;
          target.headPitch += lookY * 9 * inten;
          target.headRoll += lookX * 3.5 * inten;
          // Eyes lead the head slightly
          target.gazeX += clamp(fbm1D(lt + 3.22, 2) * 0.85 * inten, -0.85, 0.85);
          target.gazeY += clamp(fbm1D(lt * 0.8 + 11.5, 2) * 0.45 * inten, -0.5, 0.5);
          break;
        }
        case 'talk': {
          const tt = elapsedS * spd;
          const syllable =
            Math.max(0, fbm1D(tt * 3.4, 3) * 0.65 + 0.38) *
            Math.max(0, Math.sin(tt * 2.1) * 0.35 + 0.72);
          target.mouthOpen = Math.max(target.mouthOpen, clamp(syllable * 0.58 * inten, 0, 0.85));
          target.mouthWidth *= 1 + fbm1D(tt * 2.7 + 8, 2) * 0.08 * inten;
          // Conversational head & eyebrow emphasis
          target.headPitch += fbm1D(tt * 1.15 + 2, 2) * 3.8 * inten;
          target.headYaw += fbm1D(tt * 0.75 + 15, 2) * 4.2 * inten;
          target.headRoll += fbm1D(tt * 0.85 + 29, 2) * 2.6 * inten;
          target.browRaiseLeft += Math.max(0, fbm1D(tt * 1.4 + 6, 2)) * 0.22 * inten;
          target.browRaiseRight += Math.max(0, fbm1D(tt * 1.4 + 6, 2)) * 0.22 * inten;
          break;
        }
      }
    }

    // 5. Webcam Face Tracking Overlay
    if (params.webcamActive && params.webcamPose) {
      const wp = params.webcamPose;
      if (wp.headYaw !== undefined) target.headYaw += wp.headYaw;
      if (wp.headPitch !== undefined) target.headPitch += wp.headPitch;
      if (wp.headRoll !== undefined) target.headRoll += wp.headRoll;
      if (wp.headX !== undefined) target.headX += wp.headX;
      if (wp.headY !== undefined) target.headY += wp.headY;

      if (wp.eyeOpenLeft !== undefined) target.eyeOpenLeft = wp.eyeOpenLeft;
      if (wp.eyeOpenRight !== undefined) target.eyeOpenRight = wp.eyeOpenRight;
      if (wp.gazeX !== undefined) target.gazeX = wp.gazeX;
      if (wp.gazeY !== undefined) target.gazeY = wp.gazeY;
      if (wp.browRaiseLeft !== undefined) target.browRaiseLeft += wp.browRaiseLeft;
      if (wp.browRaiseRight !== undefined) target.browRaiseRight += wp.browRaiseRight;
      if (wp.browFurrow !== undefined) target.browFurrow = Math.max(target.browFurrow, wp.browFurrow);
      if (wp.mouthOpen !== undefined) target.mouthOpen = Math.max(target.mouthOpen, wp.mouthOpen);
      if (wp.mouthSmile !== undefined) {
        target.mouthSmile = clamp(target.mouthSmile * 0.5 + wp.mouthSmile, -1, 1);
      }
      if (wp.mouthWidth !== undefined) target.mouthWidth = wp.mouthWidth;
      if (wp.cheekSquint !== undefined) {
        target.cheekSquint = Math.max(target.cheekSquint, wp.cheekSquint);
      }
    }

    // 6. Manual Head Controls
    target.headYaw += params.manualHead.yawOffset;
    target.headPitch += params.manualHead.pitchOffset;
    target.headRoll += params.manualHead.rollOffset;
    target.headX += params.manualHead.xOffset;
    target.headY += params.manualHead.yOffset;

    // 7. Manual Mouth Controls
    if (params.mouthControl.manualOpenState === 'open') {
      const pulse =
        0.54 +
        fbm1D(t * 2.2 * params.mouthControl.mouthSpeed, 2) *
          0.12 *
          params.mouthControl.mouthIntensity;
      target.mouthOpen = Math.max(target.mouthOpen, pulse * params.mouthControl.mouthIntensity);
    } else if (params.mouthControl.manualOpenState === 'closed') {
      target.mouthOpen = 0;
    }
    target.mouthWidth *= params.mouthControl.mouthSize;

    // 8. Viseme-coupled Audio Lip-Sync + Vocal Head/Brow Emphasis
    if (params.lipSyncActive) {
      const ls = params.lipSyncSample;
      const scaledLip = ls.opening * params.fineTune.lipMovementSensitivity;
      target.mouthOpen = Math.max(target.mouthOpen, scaledLip);
      target.mouthWidth *= ls.widthScale;
      target.mouthSmile = clamp(target.mouthSmile + ls.smileBias, -1, 1);
      target.cheekSquint = Math.max(target.cheekSquint, scaledLip * 0.28);

      // Subtle natural vocal emphasis when speaking (if webcam isn't already driving head)
      if (!params.webcamActive && ls.headPulse > 0.02) {
        target.headPitch += ls.headPulse * (fbm1D(t * 2.1, 2) * 2.8 - 0.8);
        target.headRoll += ls.headPulse * fbm1D(t * 1.4 + 9, 2) * 1.8;
        target.browRaiseLeft += ls.headPulse * 0.18;
        target.browRaiseRight += ls.headPulse * 0.18;
      }
    }

    // 9. Eye Manual Trigger Impulse (Open / Blink / Left Wink / Right Wink)
    if (this.activeImpulse) {
      const elapsed = params.nowMs - this.activeImpulse.startedAt;
      if (elapsed <= this.activeImpulse.durationMs) {
        const progress = elapsed / this.activeImpulse.durationMs;
        const phase =
          this.activeImpulse.type === 'openWide'
            ? Math.sin(progress * Math.PI)
            : biologicalBlinkCurve(progress);
        switch (this.activeImpulse.type) {
          case 'blink':
            target.eyeOpenLeft = Math.min(target.eyeOpenLeft, 1 - phase * 0.97);
            target.eyeOpenRight = Math.min(target.eyeOpenRight, 1 - phase * 0.97);
            break;
          case 'leftWink':
            target.eyeOpenLeft = Math.min(target.eyeOpenLeft, 1 - phase * 0.97);
            break;
          case 'rightWink':
            target.eyeOpenRight = Math.min(target.eyeOpenRight, 1 - phase * 0.97);
            break;
          case 'openWide':
            target.eyeOpenLeft = Math.max(target.eyeOpenLeft, 1 + phase * 0.36);
            target.eyeOpenRight = Math.max(target.eyeOpenRight, 1 + phase * 0.36);
            break;
        }
      } else {
        this.activeImpulse = null;
      }
    }

    // Safe anatomical clamps
    target.headYaw = clamp(target.headYaw, -60, 60);
    target.headPitch = clamp(target.headPitch, -40, 40);
    target.headRoll = clamp(target.headRoll, -40, 40);
    target.headX = clamp(target.headX, -0.25, 0.25);
    target.headY = clamp(target.headY, -0.22, 0.22);
    target.eyeOpenLeft = clamp(target.eyeOpenLeft, 0, 1.4);
    target.eyeOpenRight = clamp(target.eyeOpenRight, 0, 1.4);
    target.mouthOpen = clamp(target.mouthOpen, 0, 1.3);
    target.mouthSmile = clamp(target.mouthSmile, -1, 1);
    target.mouthWidth = clamp(target.mouthWidth, 0.65, 1.45);

    // 10. Second-order spring dynamics for head/jaw + crisp exponential blend for eyes/brows
    const speedScale = clamp(params.fineTune.transitionSpeed, 0.3, 2.0);
    const dampScale = 1 + params.fineTune.smoothing * 0.7;
    const headStiff = (params.webcamActive ? 220 : 115) * speedScale;
    const headDamp = (params.webcamActive ? 28 : 20) * dampScale;

    this.currentPose.headYaw = this.springs.headYaw.step(target.headYaw, dt, headStiff, headDamp);
    this.currentPose.headPitch = this.springs.headPitch.step(target.headPitch, dt, headStiff, headDamp);
    this.currentPose.headRoll = this.springs.headRoll.step(target.headRoll, dt, headStiff, headDamp);
    this.currentPose.headX = this.springs.headX.step(target.headX, dt, headStiff, headDamp);
    this.currentPose.headY = this.springs.headY.step(target.headY, dt, headStiff, headDamp);
    this.currentPose.mouthOpen = this.springs.mouthOpen.step(
      target.mouthOpen,
      dt,
      360 * speedScale,
      34 * dampScale,
    );

    const eyeAlpha = clamp(dt * 34 * speedScale, 0.25, 1);
    this.currentPose.eyeOpenLeft += (target.eyeOpenLeft - this.currentPose.eyeOpenLeft) * eyeAlpha;
    this.currentPose.eyeOpenRight += (target.eyeOpenRight - this.currentPose.eyeOpenRight) * eyeAlpha;
    this.currentPose.gazeX += (target.gazeX - this.currentPose.gazeX) * clamp(dt * 24, 0.15, 1);
    this.currentPose.gazeY += (target.gazeY - this.currentPose.gazeY) * clamp(dt * 24, 0.15, 1);

    const exprAlpha = clamp(
      (1 - params.fineTune.smoothing * 0.75) * clamp(dt * 16 * speedScale, 0.1, 1),
      0.08,
      1,
    );
    this.currentPose.browRaiseLeft += (target.browRaiseLeft - this.currentPose.browRaiseLeft) * exprAlpha;
    this.currentPose.browRaiseRight += (target.browRaiseRight - this.currentPose.browRaiseRight) * exprAlpha;
    this.currentPose.browFurrow += (target.browFurrow - this.currentPose.browFurrow) * exprAlpha;
    this.currentPose.mouthSmile += (target.mouthSmile - this.currentPose.mouthSmile) * exprAlpha;
    this.currentPose.mouthWidth += (target.mouthWidth - this.currentPose.mouthWidth) * exprAlpha;
    this.currentPose.cheekSquint += (target.cheekSquint - this.currentPose.cheekSquint) * exprAlpha;

    return { ...this.currentPose };
  }

  public reset(): void {
    this.currentPose = { ...NEUTRAL_POSE };
    this.emotionBlend = { ...NEUTRAL_POSE };
    this.activeImpulse = null;
    this.springs.headYaw.reset(0);
    this.springs.headPitch.reset(0);
    this.springs.headRoll.reset(0);
    this.springs.headX.reset(0);
    this.springs.headY.reset(0);
    this.springs.mouthOpen.reset(0);
  }
}
