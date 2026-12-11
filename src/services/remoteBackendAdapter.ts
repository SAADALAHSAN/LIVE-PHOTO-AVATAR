import type {
  AvatarAnimationEngineAdapter,
  GenerativeBackendAdapterConfig,
} from '../types/avatar';

/**
 * Clean abstraction for an optional future generative portrait animation backend
 * (such as a self-hosted LivePortrait FastAPI/WebSocket worker).
 *
 * PRIVACY RULE: Never transmit user photographs or audio to any remote endpoint
 * unless the user explicitly enables the adapter and grants consent.
 */
export interface GenerativeAnimationRequest {
  sourceImageBlob: Blob;
  drivingMotionPayload: {
    yaw: number;
    pitch: number;
    roll: number;
    blinkLeft: number;
    blinkRight: number;
    mouthOpen: number;
    smile: number;
  };
  userConsentGranted: boolean;
}

export class OptionalLivePortraitAdapter implements AvatarAnimationEngineAdapter {
  public readonly id = 'remote-liveportrait-adapter';
  public readonly displayName = 'LivePortrait Remote Adapter (Optional)';
  public readonly mode = 'remote-generative' as const;
  public readonly supportsRealtimeWebcam = false;
  public readonly description =
    'Optional GPU backend adapter for neural portrait reenactment (requires explicit user consent and local/self-hosted server).';

  private config: GenerativeBackendAdapterConfig;

  constructor(config?: Partial<GenerativeBackendAdapterConfig>) {
    this.config = {
      id: this.id,
      name: this.displayName,
      endpointUrl: config?.endpointUrl ?? '',
      enabled: config?.enabled ?? false,
      requiresConsent: true,
    };
  }

  public isReady(): boolean {
    return Boolean(this.config.enabled && this.config.endpointUrl.trim().length > 0);
  }

  public async animateFrame(request: GenerativeAnimationRequest): Promise<Blob> {
    if (!this.isReady()) {
      throw new Error(
        'Remote LivePortrait backend is not configured. Using local WebGL 2D mesh engine.',
      );
    }
    if (this.config.requiresConsent && !request.userConsentGranted) {
      throw new Error(
        'Explicit user consent is required before uploading a portrait to a remote backend.',
      );
    }

    const form = new FormData();
    form.append('source_image', request.sourceImageBlob, 'portrait.png');
    form.append('motion_json', JSON.stringify(request.drivingMotionPayload));

    const response = await fetch(`${this.config.endpointUrl.replace(/\/$/, '')}/animate`, {
      method: 'POST',
      body: form,
    });
    if (!response.ok) {
      throw new Error(`Remote LivePortrait backend returned HTTP ${response.status}`);
    }
    return await response.blob();
  }
}
