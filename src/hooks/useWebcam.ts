import { useCallback, useEffect, useRef, useState } from 'react';

export type CameraStatus = 'idle' | 'requesting' | 'ready' | 'live' | 'denied' | 'error';

export function useWebcam() {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [status, setStatus] = useState<CameraStatus>('idle');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [deviceLabel, setDeviceLabel] = useState<string | null>(null);

  const releaseStream = useCallback(() => {
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        track.stop();
      }
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  }, []);

  const setupCamera = useCallback(async (): Promise<boolean> => {
    setErrorMessage(null);

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setStatus('error');
      setErrorMessage(
        'Webcam API is unavailable. Please open this app over HTTPS or localhost in a modern browser.',
      );
      return false;
    }

    setStatus('requesting');
    try {
      releaseStream();
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          width: { ideal: 640 },
          height: { ideal: 480 },
          facingMode: 'user',
          frameRate: { ideal: 30 },
        },
        audio: false,
      });

      streamRef.current = stream;
      const track = stream.getVideoTracks()[0];
      setDeviceLabel(track?.label || 'Webcam');

      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        videoRef.current.muted = true;
        videoRef.current.playsInline = true;
        await videoRef.current.play();
      }

      setStatus('ready');
      return true;
    } catch (err) {
      releaseStream();
      const name = err instanceof Error ? err.name : '';
      if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
        setStatus('denied');
        setErrorMessage(
          'Camera permission was denied. Please allow webcam access in your browser site settings.',
        );
      } else if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
        setStatus('error');
        setErrorMessage('No webcam device was found on this system.');
      } else if (name === 'NotReadableError' || name === 'TrackStartError') {
        setStatus('error');
        setErrorMessage('Webcam is currently in use by another application.');
      } else {
        setStatus('error');
        setErrorMessage(
          err instanceof Error ? err.message : 'Unable to initialize webcam.',
        );
      }
      return false;
    }
  }, [releaseStream]);

  const setLiveState = useCallback((live: boolean) => {
    setStatus((prev) => {
      if (live) return 'live';
      return prev === 'live' ? 'ready' : prev;
    });
  }, []);

  const stopCamera = useCallback(() => {
    releaseStream();
    setDeviceLabel(null);
    setStatus('idle');
    setErrorMessage(null);
  }, [releaseStream]);

  useEffect(() => {
    return () => {
      releaseStream();
    };
  }, [releaseStream]);

  return {
    videoRef,
    streamRef,
    status,
    errorMessage,
    deviceLabel,
    setupCamera,
    stopCamera,
    setLiveState,
  };
}
