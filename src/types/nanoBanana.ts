import type { LandmarkPoint } from './avatar';

export type NanoBananaModelId =
  | 'gemini-nano-banana-3'
  | 'gemini-3-pro-image-preview'
  | 'gemini-2.5-flash-image';

export interface NanoBananaMultiViewRig {
  generatedAt: number;
  modelUsed: string;
  leftViewImage: HTMLImageElement | null;
  leftLandmarks: LandmarkPoint[] | null;
  rightViewImage: HTMLImageElement | null;
  rightLandmarks: LandmarkPoint[] | null;
  openMouthImage: HTMLImageElement | null;
  openMouthLandmarks: LandmarkPoint[] | null;
  depthMapCanvas: HTMLCanvasElement | null;
}

export interface NanoBananaStatusResponse {
  serverKeyConfigured: boolean;
  defaultModel: NanoBananaModelId;
}

export interface NanoBananaGenerateRequest {
  imageDataUrl: string;
  modelId: NanoBananaModelId;
  sessionApiKey?: string;
  consentGranted: boolean;
  portions: Array<'leftView' | 'rightView' | 'openMouth' | 'depthMap'>;
}

export interface NanoBananaGenerateResponse {
  modelUsed: string;
  leftViewDataUrl?: string;
  rightViewDataUrl?: string;
  openMouthDataUrl?: string;
  depthMapDataUrl?: string;
  warnings?: string[];
}
