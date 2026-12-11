export interface RecordingResult {
  blob: Blob;
  mimeType: string;
  durationMs: number;
}

export class RecordingEngine {
  private mediaRecorder: MediaRecorder | null = null;
  private recordedChunks: Blob[] = [];
  private combinedStream: MediaStream | null = null;
  private canvasStream: MediaStream | null = null;
  private startedAt = 0;

  public static pickSupportedMimeType(withAudio: boolean): string {
    const candidates = withAudio
      ? [
          'video/webm;codecs=vp9,opus',
          'video/webm;codecs=vp8,opus',
          'video/webm;codecs=vp9',
          'video/webm',
        ]
      : ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'];

    for (const mime of candidates) {
      if (typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(mime)) {
        return mime;
      }
    }
    return '';
  }

  public startRecording(
    canvas: HTMLCanvasElement,
    audioStream: MediaStream | null,
    onStop: (result: RecordingResult) => void,
    onError: (message: string) => void,
  ): void {
    if (typeof MediaRecorder === 'undefined') {
      onError('MediaRecorder API is not supported in this browser.');
      return;
    }

    this.cleanupStreams();

    try {
      this.canvasStream = canvas.captureStream(30);
      const tracks: MediaStreamTrack[] = [...this.canvasStream.getVideoTracks()];
      let hasAudio = false;
      if (audioStream) {
        const audioTracks = audioStream.getAudioTracks();
        if (audioTracks.length > 0) {
          tracks.push(...audioTracks);
          hasAudio = true;
        }
      }

      this.combinedStream = new MediaStream(tracks);
      const mimeType = RecordingEngine.pickSupportedMimeType(hasAudio);
      const options: MediaRecorderOptions = mimeType
        ? { mimeType, videoBitsPerSecond: 4_500_000 }
        : { videoBitsPerSecond: 4_500_000 };

      this.recordedChunks = [];
      const recorder = new MediaRecorder(this.combinedStream, options);
      this.mediaRecorder = recorder;
      this.startedAt = performance.now();

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          this.recordedChunks.push(ev.data);
        }
      };

      recorder.onerror = () => {
        this.cleanupStreams();
        onError('Recording failed due to a media encoding error.');
      };

      recorder.onstop = () => {
        const durationMs = Math.max(0, performance.now() - this.startedAt);
        const finalType = mimeType || 'video/webm';
        const blob = new Blob(this.recordedChunks, { type: finalType });
        this.cleanupStreams();
        onStop({ blob, mimeType: finalType, durationMs });
      };

      recorder.start(200);
    } catch (err) {
      this.cleanupStreams();
      onError(err instanceof Error ? err.message : 'Unable to start canvas recording.');
    }
  }

  public stopRecording(): void {
    if (this.mediaRecorder && this.mediaRecorder.state !== 'inactive') {
      this.mediaRecorder.stop();
    } else {
      this.cleanupStreams();
    }
  }

  public isRecording(): boolean {
    return this.mediaRecorder !== null && this.mediaRecorder.state === 'recording';
  }

  private cleanupStreams(): void {
    if (this.canvasStream) {
      for (const track of this.canvasStream.getTracks()) {
        track.stop();
      }
      this.canvasStream = null;
    }
    this.combinedStream = null;
    this.mediaRecorder = null;
  }
}

export function captureCanvasScreenshot(
  canvas: HTMLCanvasElement,
  fileNamePrefix = 'live-photo-avatar',
): boolean {
  try {
    const dataUrl = canvas.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = `${fileNamePrefix}-${new Date().toISOString().replace(/[:.]/g, '-')}.png`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    return true;
  } catch {
    return false;
  }
}

export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}
