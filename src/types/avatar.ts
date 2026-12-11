export interface LandmarkPoint {
  x: number;
  y: number;
  z: number;
}

export interface DetectedFaceInfo {
  index: number;
  landmarks: LandmarkPoint[];
  boundingBox: {
    xMin: number;
    yMin: number;
    width: number;
    height: number;
  };
  confidence: number;
}

export interface UploadedPhotoState {
  id: string;
  fileName: string;
  fileSize: number;
  mimeType: string;
  objectUrl: string;
  width: number;
  height: number;
  imageElement: HTMLImageElement;
}

export type FaceAnalysisStatus =
  | 'idle'
  | 'analyzing'
  | 'ready'
  | 'multiple-faces'
  | 'no-face'
  | 'error';

export interface FaceAnalysisState {
  status: FaceAnalysisStatus;
  faces: DetectedFaceInfo[];
  selectedFaceIndex: number;
  errorMessage: string | null;
}

export interface AvatarPoseState {
  headYaw: number; // degrees (-60 to 60)
  headPitch: number; // degrees (-45 to 45)
  headRoll: number; // degrees (-45 to 45)
  headX: number; // normalized offset (-0.3 to 0.3)
  headY: number; // normalized offset (-0.3 to 0.3)
  eyeOpenLeft: number; // 0 (closed) to 1.4 (wide), neutral 1.0
  eyeOpenRight: number; // 0 (closed) to 1.4 (wide), neutral 1.0
  gazeX: number; // -1 to 1
  gazeY: number; // -1 to 1
  browRaiseLeft: number; // -1 (lowered) to 1 (raised)
  browRaiseRight: number; // -1 (lowered) to 1 (raised)
  browFurrow: number; // 0 to 1
  mouthOpen: number; // 0 to 1.3
  mouthSmile: number; // -1 (frown) to 1 (smile)
  mouthWidth: number; // 0.6 to 1.4, neutral 1.0
  cheekSquint: number; // 0 to 1
}

export const NEUTRAL_POSE: AvatarPoseState = {
  headYaw: 0,
  headPitch: 0,
  headRoll: 0,
  headX: 0,
  headY: 0,
  eyeOpenLeft: 1,
  eyeOpenRight: 1,
  gazeX: 0,
  gazeY: 0,
  browRaiseLeft: 0,
  browRaiseRight: 0,
  browFurrow: 0,
  mouthOpen: 0,
  mouthSmile: 0,
  mouthWidth: 1,
  cheekSquint: 0,
};

export interface GenerativeBackendAdapterConfig {
  id: string;
  name: string;
  endpointUrl: string;
  enabled: boolean;
  requiresConsent: boolean;
}

export interface AvatarAnimationEngineAdapter {
  readonly id: string;
  readonly displayName: string;
  readonly mode: 'local-2d-mesh' | 'remote-generative';
  readonly supportsRealtimeWebcam: boolean;
  readonly description: string;
}
