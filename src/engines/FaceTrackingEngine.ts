import type { FaceLandmarkerResult } from '@mediapipe/tasks-vision';
import type { TrackingSnapshot, WebcamCalibrationData } from '../types/animation';
import type { AvatarPoseState } from '../types/avatar';
import type { CameraControlSettings } from '../types/controls';
import { OneEuroFilter } from './OneEuroFilter';

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function softClamp(v: number, limit: number): number {
  if (limit <= 0.0001) return 0;
  return Math.tanh(v / limit) * limit;
}

function radToDeg(rad: number): number {
  return (rad * 180) / Math.PI;
}

// Smooth S-curve for natural complete eye closure from MediaPipe blink scores
function shapeBlinkScore(raw: number): number {
  const scaled = clamp((raw - 0.06) / 0.62, 0, 1);
  return scaled * scaled * (3 - 2 * scaled);
}

export class FaceTrackingEngine {
  private filters: Record<keyof AvatarPoseState, OneEuroFilter>;

  constructor() {
    this.filters = {
      headYaw: new OneEuroFilter(1.2, 0.45),
      headPitch: new OneEuroFilter(1.2, 0.45),
      headRoll: new OneEuroFilter(1.2, 0.45),
      headX: new OneEuroFilter(1.4, 0.35),
      headY: new OneEuroFilter(1.4, 0.35),
      eyeOpenLeft: new OneEuroFilter(3.5, 1.2), // Fast cutoff so blinks stay crisp
      eyeOpenRight: new OneEuroFilter(3.5, 1.2),
      gazeX: new OneEuroFilter(1.8, 0.5),
      gazeY: new OneEuroFilter(1.8, 0.5),
      browRaiseLeft: new OneEuroFilter(1.8, 0.5),
      browRaiseRight: new OneEuroFilter(1.8, 0.5),
      browFurrow: new OneEuroFilter(1.8, 0.5),
      mouthOpen: new OneEuroFilter(3.2, 1.1),
      mouthSmile: new OneEuroFilter(2.0, 0.6),
      mouthWidth: new OneEuroFilter(2.0, 0.6),
      cheekSquint: new OneEuroFilter(1.8, 0.5),
    };
  }

  public extractTrackingSnapshot(
    result: FaceLandmarkerResult,
    mirror: boolean,
    timestamp: number,
  ): TrackingSnapshot {
    const landmarks = result.faceLandmarks?.[0];
    if (!landmarks || landmarks.length < 468) {
      return {
        faceDetected: false,
        yaw: 0,
        pitch: 0,
        roll: 0,
        noseX: 0.5,
        noseY: 0.5,
        blendshapes: {},
        timestamp,
      };
    }

    let yaw = 0;
    let pitch = 0;
    let roll = 0;

    const matrix = result.facialTransformationMatrixes?.[0]?.data;
    if (matrix && matrix.length >= 16) {
      const m00 = matrix[0];
      const m02 = matrix[8];
      const m10 = matrix[1];
      const m11 = matrix[5];
      const m12 = matrix[9];
      const m22 = matrix[10];

      const sy = Math.sqrt(m00 * m00 + m10 * m10);
      if (sy >= 1e-6) {
        pitch = radToDeg(Math.atan2(m12, m22));
        yaw = radToDeg(Math.atan2(-m02, sy));
        roll = radToDeg(Math.atan2(m10, m00));
      } else {
        pitch = radToDeg(Math.atan2(-matrix[6], m11));
        yaw = radToDeg(Math.atan2(-m02, sy));
        roll = 0;
      }
      if (Math.abs(yaw) > 85) yaw = 0;
      if (Math.abs(pitch) > 85) pitch = 0;
      if (Math.abs(roll) > 85) roll = 0;
    } else {
      const leftEye = landmarks[33];
      const rightEye = landmarks[263];
      const nose = landmarks[1];
      const eyeMidX = (leftEye.x + rightEye.x) * 0.5;
      const eyeMidY = (leftEye.y + rightEye.y) * 0.5;
      const eyeDist = Math.hypot(rightEye.x - leftEye.x, rightEye.y - leftEye.y) || 0.1;
      roll = radToDeg(Math.atan2(rightEye.y - leftEye.y, rightEye.x - leftEye.x));
      yaw = ((nose.x - eyeMidX) / eyeDist) * 55;
      pitch = ((nose.y - eyeMidY) / eyeDist - 0.35) * 45;
    }

    const noseTip = landmarks[1];
    const noseX = mirror ? 1 - noseTip.x : noseTip.x;
    const noseY = noseTip.y;

    if (mirror) {
      yaw = -yaw;
      roll = -roll;
    }

    const blendshapes: Record<string, number> = {};
    const categories = result.faceBlendshapes?.[0]?.categories;
    if (categories) {
      for (const cat of categories) {
        blendshapes[cat.categoryName] = cat.score;
      }
    }

    return {
      faceDetected: true,
      yaw,
      pitch,
      roll,
      noseX,
      noseY,
      blendshapes,
      timestamp,
    };
  }

  public createCalibration(snapshot: TrackingSnapshot): WebcamCalibrationData {
    return {
      capturedAt: Date.now(),
      neutralYaw: snapshot.yaw,
      neutralPitch: snapshot.pitch,
      neutralRoll: snapshot.roll,
      neutralNoseX: snapshot.noseX,
      neutralNoseY: snapshot.noseY,
      neutralBlendshapes: { ...snapshot.blendshapes },
    };
  }

  public computeDriverPose(
    snapshot: TrackingSnapshot | null,
    calibration: WebcamCalibrationData | null,
    settings: CameraControlSettings,
  ): Partial<AvatarPoseState> | null {
    if (!snapshot || !snapshot.faceDetected) {
      return null;
    }

    const refYaw = calibration?.neutralYaw ?? 0;
    const refPitch = calibration?.neutralPitch ?? 0;
    const refRoll = calibration?.neutralRoll ?? 0;
    const refNoseX = calibration?.neutralNoseX ?? 0.5;
    const refNoseY = calibration?.neutralNoseY ?? 0.5;
    const refBs = calibration?.neutralBlendshapes ?? {};

    const strength = settings.motionStrength;
    const maxTurn = settings.maxHeadTurn;

    const rawYaw = (snapshot.yaw - refYaw) * strength;
    const rawPitch = (snapshot.pitch - refPitch) * strength;
    const rawRoll = (snapshot.roll - refRoll) * strength;

    const headYaw = softClamp(rawYaw, maxTurn);
    const headPitch = softClamp(rawPitch, Math.min(35, maxTurn * 0.85));
    const headRoll = softClamp(rawRoll, Math.min(35, maxTurn * 0.9));

    const headX = clamp((snapshot.noseX - refNoseX) * 0.52 * strength, -0.18, 0.18);
    const headY = clamp((snapshot.noseY - refNoseY) * 0.42 * strength, -0.15, 0.15);

    const bs = snapshot.blendshapes;
    const delta = (name: string, weight = 1) =>
      ((bs[name] ?? 0) - (refBs[name] ?? 0) * 0.6) * weight;

    const rawBlinkL = bs[settings.mirror ? 'eyeBlinkRight' : 'eyeBlinkLeft'] ?? 0;
    const rawBlinkR = bs[settings.mirror ? 'eyeBlinkLeft' : 'eyeBlinkRight'] ?? 0;
    const blinkL = shapeBlinkScore(rawBlinkL);
    const blinkR = shapeBlinkScore(rawBlinkR);
    const wideL = clamp(bs[settings.mirror ? 'eyeWideRight' : 'eyeWideLeft'] ?? 0, 0, 1);
    const wideR = clamp(bs[settings.mirror ? 'eyeWideLeft' : 'eyeWideRight'] ?? 0, 0, 1);

    const eyeOpenLeft = clamp(1 - blinkL + wideL * 0.36, 0, 1.38);
    const eyeOpenRight = clamp(1 - blinkR + wideR * 0.36, 0, 1.38);

    const lookInL = bs[settings.mirror ? 'eyeLookInRight' : 'eyeLookInLeft'] ?? 0;
    const lookOutL = bs[settings.mirror ? 'eyeLookOutRight' : 'eyeLookOutLeft'] ?? 0;
    const lookUp = ((bs.eyeLookUpLeft ?? 0) + (bs.eyeLookUpRight ?? 0)) * 0.5;
    const lookDown = ((bs.eyeLookDownLeft ?? 0) + (bs.eyeLookDownRight ?? 0)) * 0.5;
    const gazeX = clamp((lookOutL - lookInL) * (settings.mirror ? -1 : 1) * 1.4, -1, 1);
    const gazeY = clamp((lookDown - lookUp) * 1.4, -1, 1);

    const browInnerUp = delta('browInnerUp', 1.25);
    const browOuterL = delta(settings.mirror ? 'browOuterUpRight' : 'browOuterUpLeft', 1.15);
    const browOuterR = delta(settings.mirror ? 'browOuterUpLeft' : 'browOuterUpRight', 1.15);
    const browDownL = bs[settings.mirror ? 'browDownRight' : 'browDownLeft'] ?? 0;
    const browDownR = bs[settings.mirror ? 'browDownLeft' : 'browDownRight'] ?? 0;

    const browRaiseLeft = clamp((browInnerUp * 0.6 + browOuterL * 0.6 - browDownL * 0.9) * strength, -1, 1);
    const browRaiseRight = clamp((browInnerUp * 0.6 + browOuterR * 0.6 - browDownR * 0.9) * strength, -1, 1);
    const browFurrow = clamp((browDownL + browDownR) * 0.55 * strength, 0, 1);

    const jawOpen = clamp((bs.jawOpen ?? 0) * 1.45 * strength, 0, 1.25);
    const smile = ((bs.mouthSmileLeft ?? 0) + (bs.mouthSmileRight ?? 0)) * 0.5;
    const frown = ((bs.mouthFrownLeft ?? 0) + (bs.mouthFrownRight ?? 0)) * 0.5;
    const mouthSmile = clamp((smile - frown * 0.9) * 1.38 * strength, -1, 1);

    const pucker = bs.mouthPucker ?? 0;
    const stretch = ((bs.mouthStretchLeft ?? 0) + (bs.mouthStretchRight ?? 0)) * 0.5;
    const mouthWidth = clamp(1 + stretch * 0.35 - pucker * 0.35 + smile * 0.16, 0.65, 1.35);

    const cheekSquint = clamp(
      (((bs.cheekSquintLeft ?? 0) + (bs.cheekSquintRight ?? 0)) * 0.5 + smile * 0.42) * strength,
      0,
      1,
    );

    const target: AvatarPoseState = {
      headYaw,
      headPitch,
      headRoll,
      headX,
      headY,
      eyeOpenLeft,
      eyeOpenRight,
      gazeX,
      gazeY,
      browRaiseLeft,
      browRaiseRight,
      browFurrow,
      mouthOpen: jawOpen,
      mouthSmile,
      mouthWidth,
      cheekSquint,
    };

    // Scale 1€ Filter responsiveness using smoothness slider (0 = ultra crisp zero-jitter, 1 = silky slow)
    const smoothFactor = 1 - settings.smoothness * 0.85;
    const headCutoff = 0.25 + smoothFactor * 1.35;
    const faceCutoff = 0.45 + smoothFactor * 2.2;
    const fastCutoff = 1.1 + smoothFactor * 3.4;

    this.filters.headYaw.setParams(headCutoff, 0.35 * smoothFactor);
    this.filters.headPitch.setParams(headCutoff, 0.35 * smoothFactor);
    this.filters.headRoll.setParams(headCutoff, 0.35 * smoothFactor);
    this.filters.headX.setParams(headCutoff, 0.25 * smoothFactor);
    this.filters.headY.setParams(headCutoff, 0.25 * smoothFactor);

    this.filters.eyeOpenLeft.setParams(fastCutoff, 1.1 * smoothFactor);
    this.filters.eyeOpenRight.setParams(fastCutoff, 1.1 * smoothFactor);
    this.filters.mouthOpen.setParams(fastCutoff, 1.0 * smoothFactor);

    this.filters.gazeX.setParams(faceCutoff, 0.45 * smoothFactor);
    this.filters.gazeY.setParams(faceCutoff, 0.45 * smoothFactor);
    this.filters.browRaiseLeft.setParams(faceCutoff, 0.45 * smoothFactor);
    this.filters.browRaiseRight.setParams(faceCutoff, 0.45 * smoothFactor);
    this.filters.browFurrow.setParams(faceCutoff, 0.45 * smoothFactor);
    this.filters.mouthSmile.setParams(faceCutoff, 0.55 * smoothFactor);
    this.filters.mouthWidth.setParams(faceCutoff, 0.55 * smoothFactor);
    this.filters.cheekSquint.setParams(faceCutoff, 0.45 * smoothFactor);

    const filtered: AvatarPoseState = { ...target };
    (Object.keys(target) as Array<keyof AvatarPoseState>).forEach((key) => {
      filtered[key] = this.filters[key].filter(target[key], snapshot.timestamp);
    });

    return filtered;
  }

  public resetSmoothing(): void {
    (Object.keys(this.filters) as Array<keyof AvatarPoseState>).forEach((key) => {
      this.filters[key].reset();
    });
  }
}
