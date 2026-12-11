import { useCallback, useEffect, useRef, useState } from 'react';
import { FaceTrackingEngine } from '../engines/FaceTrackingEngine';
import { getVideoFaceLandmarker } from '../services/mediaPipeService';
import type { TrackingSnapshot, WebcamCalibrationData } from '../types/animation';
import type { AvatarPoseState } from '../types/avatar';
import type { CameraControlSettings } from '../types/controls';

export function useFaceTracking(
  videoRef: React.RefObject<HTMLVideoElement | null>,
  isLive: boolean,
  settings: CameraControlSettings,
) {
  const engineRef = useRef<FaceTrackingEngine>(new FaceTrackingEngine());
  const latestSnapshotRef = useRef<TrackingSnapshot | null>(null);
  const trackingPoseRef = useRef<Partial<AvatarPoseState> | null>(null);
  const calibrationRef = useRef<WebcamCalibrationData | null>(null);
  const settingsRef = useRef<CameraControlSettings>(settings);
  settingsRef.current = settings;

  const [calibration, setCalibration] = useState<WebcamCalibrationData | null>(null);
  const [faceDetected, setFaceDetected] = useState(false);
  const [trackingError, setTrackingError] = useState<string | null>(null);
  const [initializingTracker, setInitializingTracker] = useState(false);

  const calibrate = useCallback((): boolean => {
    const snap = latestSnapshotRef.current;
    if (!snap || !snap.faceDetected) {
      return false;
    }
    const cal = engineRef.current.createCalibration(snap);
    calibrationRef.current = cal;
    setCalibration(cal);
    return true;
  }, []);

  const clearCalibration = useCallback(() => {
    calibrationRef.current = null;
    setCalibration(null);
  }, []);

  useEffect(() => {
    if (!isLive) {
      trackingPoseRef.current = null;
      latestSnapshotRef.current = null;
      setFaceDetected(false);
      engineRef.current.resetSmoothing();
      return;
    }

    let cancelled = false;
    let rafId = 0;
    let lastVideoTime = -1;
    let lastDetectedState = false;

    const startLoop = async () => {
      setInitializingTracker(true);
      setTrackingError(null);
      try {
        const landmarker = await getVideoFaceLandmarker();
        if (cancelled) return;
        setInitializingTracker(false);

        const tick = () => {
          if (cancelled) return;
          const video = videoRef.current;
          if (video && video.readyState >= 2 && video.videoWidth > 0) {
            if (video.currentTime !== lastVideoTime) {
              lastVideoTime = video.currentTime;
              const now = performance.now();
              try {
                const res = landmarker.detectForVideo(video, now);
                const snap = engineRef.current.extractTrackingSnapshot(
                  res,
                  settingsRef.current.mirror,
                  now,
                );
                latestSnapshotRef.current = snap;
                trackingPoseRef.current = engineRef.current.computeDriverPose(
                  snap,
                  calibrationRef.current,
                  settingsRef.current,
                );
                if (snap.faceDetected !== lastDetectedState) {
                  lastDetectedState = snap.faceDetected;
                  setFaceDetected(snap.faceDetected);
                }
              } catch {
                // Ignore transient video timestamp errors
              }
            }
          }
          rafId = requestAnimationFrame(tick);
        };

        rafId = requestAnimationFrame(tick);
      } catch (err) {
        if (!cancelled) {
          setInitializingTracker(false);
          setTrackingError(
            err instanceof Error ? err.message : 'Failed to initialize MediaPipe video tracker.',
          );
        }
      }
    };

    void startLoop();

    return () => {
      cancelled = true;
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [isLive, videoRef]);

  return {
    trackingPoseRef,
    faceDetected,
    calibration,
    trackingError,
    initializingTracker,
    calibrate,
    clearCalibration,
  };
}
