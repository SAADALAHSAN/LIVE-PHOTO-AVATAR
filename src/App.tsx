import React, { useCallback, useEffect, useRef, useState } from 'react';
import { BottomToolbar } from './components/BottomToolbar/BottomToolbar';
import { FineTuneModal } from './components/FineTune/FineTuneModal';
import { Header } from './components/Header/Header';
import { LeftControlPanel } from './components/LeftControlPanel/LeftControlPanel';
import { MainAvatarPreview } from './components/MainAvatarPreview/MainAvatarPreview';
import { NanoBananaRigModal } from './components/NanoBanana/NanoBananaRigModal';
import { RightControlPanel } from './components/RightControlPanel/RightControlPanel';
import { UploadDialog } from './components/UploadDialog/UploadDialog';
import { AvatarAnimationEngine } from './engines/AvatarAnimationEngine';
import { useAudioAnalysis } from './hooks/useAudioAnalysis';
import { useFaceTracking } from './hooks/useFaceTracking';
import { useRecording } from './hooks/useRecording';
import { useWebcam } from './hooks/useWebcam';
import { loadImageFromFile } from './services/imageProcessingService';
import { analyzePhotoFaces, preloadFaceLandmarkers } from './services/mediaPipeService';
import type { EmotionPresetId, LightingPresetId } from './types/animation';
import type {
  DetectedFaceInfo,
  FaceAnalysisState,
  UploadedPhotoState,
} from './types/avatar';
import type { NanoBananaMultiViewRig } from './types/nanoBanana';
import {
  DEFAULT_ANIMATION_SETTINGS,
  DEFAULT_CAMERA_SETTINGS,
  DEFAULT_FINE_TUNE_SETTINGS,
  DEFAULT_LIFE_SETTINGS,
  DEFAULT_LIP_SYNC_SETTINGS,
  DEFAULT_MANUAL_HEAD,
  DEFAULT_MOUTH_SETTINGS,
  type AnimationControlSettings,
  type CameraControlSettings,
  type FineTuneSettings,
  type LifeSettings,
  type LipSyncSettings,
  type ManualHeadSettings,
  type MouthControlSettings,
} from './types/controls';

const FINE_TUNE_STORAGE_KEY = 'live-photo-avatar:fine-tune:v1';

function loadSavedFineTune(): FineTuneSettings {
  try {
    const raw = localStorage.getItem(FINE_TUNE_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_FINE_TUNE_SETTINGS };
    return { ...DEFAULT_FINE_TUNE_SETTINGS, ...JSON.parse(raw) };
  } catch {
    return { ...DEFAULT_FINE_TUNE_SETTINGS };
  }
}

export const App: React.FC = () => {
  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const previewContainerRef = useRef<HTMLDivElement | null>(null);
  const animationEngineRef = useRef<AvatarAnimationEngine>(new AvatarAnimationEngine());

  // MediaPipe model state
  const [modelStatus, setModelStatus] = useState<'uninitialized' | 'loading' | 'ready' | 'error'>(
    'loading',
  );

  // Uploaded photo & face analysis state
  const [photo, setPhoto] = useState<UploadedPhotoState | null>(null);
  const [faceAnalysis, setFaceAnalysis] = useState<FaceAnalysisState>({
    status: 'idle',
    faces: [],
    selectedFaceIndex: 0,
    errorMessage: null,
  });

  // Modals & Preview view state
  const [uploadModalOpen, setUploadModalOpen] = useState(false);
  const [fineTuneOpen, setFineTuneOpen] = useState(false);
  const [nanoBananaOpen, setNanoBananaOpen] = useState(false);
  const [nanoBananaRig, setNanoBananaRig] = useState<NanoBananaMultiViewRig | null>(null);
  const [zoom, setZoom] = useState(1.0);
  const [lightingPreset, setLightingPreset] = useState<LightingPresetId>('neutral');
  const [showMeshOverlay, setShowMeshOverlay] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [includeAudioInRecording, setIncludeAudioInRecording] = useState(true);
  const [isMakingVideo, setIsMakingVideo] = useState(false);
  const [toast, setToast] = useState<{ kind: 'info' | 'error'; text: string } | null>(null);

  // Control slices
  const [cameraSettings, setCameraSettings] =
    useState<CameraControlSettings>(DEFAULT_CAMERA_SETTINGS);
  const [manualHead, setManualHead] = useState<ManualHeadSettings>(DEFAULT_MANUAL_HEAD);
  const [lifeSettings, setLifeSettings] = useState<LifeSettings>(DEFAULT_LIFE_SETTINGS);
  const [activeEmotion, setActiveEmotion] = useState<EmotionPresetId>('neutral');
  const [mouthSettings, setMouthSettings] = useState<MouthControlSettings>(DEFAULT_MOUTH_SETTINGS);
  const [lipSyncSettings, setLipSyncSettings] =
    useState<LipSyncSettings>(DEFAULT_LIP_SYNC_SETTINGS);
  const [animationSettings, setAnimationSettings] =
    useState<AnimationControlSettings>(DEFAULT_ANIMATION_SETTINGS);
  const [fineTune, setFineTune] = useState<FineTuneSettings>(loadSavedFineTune);

  // Hooks
  const webcam = useWebcam();
  const isWebcamLive = webcam.status === 'live';
  const tracking = useFaceTracking(webcam.videoRef, isWebcamLive, cameraSettings);
  const audio = useAudioAnalysis(lipSyncSettings.mouthSize, lipSyncSettings.micSensitivity);
  const recording = useRecording();

  const showToast = useCallback((text: string, kind: 'info' | 'error' = 'info') => {
    setToast({ text, kind });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 3500);
    return () => window.clearTimeout(t);
  }, [toast]);

  // Surface recording feedback
  useEffect(() => {
    if (recording.lastExportMessage) {
      showToast(recording.lastExportMessage, 'info');
    } else if (recording.recordingError) {
      showToast(recording.recordingError, 'error');
    }
  }, [recording.lastExportMessage, recording.recordingError, showToast]);

  // Preload MediaPipe image landmarker
  useEffect(() => {
    let mounted = true;
    setModelStatus('loading');
    preloadFaceLandmarkers()
      .then(() => {
        if (mounted) setModelStatus('ready');
      })
      .catch(() => {
        if (mounted) setModelStatus('error');
      });
    return () => {
      mounted = false;
    };
  }, []);

  // Track browser fullscreen events
  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  // Stop Make Video recording automatically when audio playback finishes
  useEffect(() => {
    audio.onPlaybackEndedRef.current = () => {
      if (isMakingVideo) {
        setIsMakingVideo(false);
        if (recording.isRecording) {
          recording.stopRecording();
        }
      }
    };
  }, [audio.onPlaybackEndedRef, isMakingVideo, recording]);

  // Keep lipSyncSettings.micActive synced with actual hook state
  useEffect(() => {
    setLipSyncSettings((prev) =>
      prev.micActive === audio.micActive ? prev : { ...prev, micActive: audio.micActive },
    );
  }, [audio.micActive]);

  // Cleanup object URL on photo change/unmount
  useEffect(() => {
    return () => {
      if (photo?.objectUrl) {
        URL.revokeObjectURL(photo.objectUrl);
      }
    };
  }, [photo]);

  const handleConfirmUploadedPhoto = useCallback(
    (
      loadedPhoto: UploadedPhotoState,
      faces: DetectedFaceInfo[],
      selectedFaceIndex: number,
    ) => {
      setPhoto(loadedPhoto);
      setNanoBananaRig(null);
      setFaceAnalysis({
        status: 'ready',
        faces,
        selectedFaceIndex,
        errorMessage: null,
      });
      setModelStatus('ready');
      animationEngineRef.current.reset();
      showToast(`Loaded portrait "${loadedPhoto.fileName}"`, 'info');
    },
    [showToast],
  );

  // Direct drag-and-drop onto central preview
  const handleDropImageOnPreview = useCallback(
    async (file: File) => {
      try {
        const loaded = await loadImageFromFile(file);
        setPhoto(loaded);
        setNanoBananaRig(null);
        setFaceAnalysis({
          status: 'analyzing',
          faces: [],
          selectedFaceIndex: 0,
          errorMessage: null,
        });

        const faces = await analyzePhotoFaces(loaded.imageElement);
        setModelStatus('ready');

        if (faces.length === 0) {
          setFaceAnalysis({
            status: 'no-face',
            faces: [],
            selectedFaceIndex: 0,
            errorMessage:
              'No human face was detected in this portrait. Please upload a clearer front-facing photo.',
          });
          return;
        }

        setFaceAnalysis({
          status: 'ready',
          faces,
          selectedFaceIndex: 0,
          errorMessage: null,
        });
        animationEngineRef.current.reset();
        showToast(
          faces.length > 1
            ? `Detected ${faces.length} faces — click Face badge to switch`
            : `Portrait ready (${loaded.fileName})`,
        );
      } catch (err) {
        setFaceAnalysis({
          status: 'error',
          faces: [],
          selectedFaceIndex: 0,
          errorMessage:
            err instanceof Error ? err.message : 'Unable to analyze dropped image.',
        });
      }
    },
    [showToast],
  );

  const handleRemovePhoto = useCallback(() => {
    setPhoto(null);
    setNanoBananaRig(null);
    setFaceAnalysis({
      status: 'idle',
      faces: [],
      selectedFaceIndex: 0,
      errorMessage: null,
    });
    animationEngineRef.current.reset();
  }, []);

  const handleResetAvatar = useCallback(() => {
    setManualHead(DEFAULT_MANUAL_HEAD);
    setZoom(1.0);
    setActiveEmotion('neutral');
    setMouthSettings(DEFAULT_MOUTH_SETTINGS);
    setAnimationSettings(DEFAULT_ANIMATION_SETTINGS);
    setLightingPreset('neutral');
    tracking.clearCalibration();
    animationEngineRef.current.reset();
    showToast('Avatar pose and expressions reset to neutral');
  }, [showToast, tracking]);

  const handleSetupCamera = useCallback(async () => {
    const ok = await webcam.setupCamera();
    if (ok) {
      showToast('Webcam initialized. Press START LIVE to track your face.');
    }
  }, [webcam, showToast]);

  const handleToggleLive = useCallback(async () => {
    if (webcam.status === 'live') {
      webcam.setLiveState(false);
      showToast('Live webcam tracking paused');
      return;
    }

    if (webcam.status !== 'ready') {
      const ok = await webcam.setupCamera();
      if (!ok) return;
    }
    webcam.setLiveState(true);
    showToast('Live webcam tracking started');
  }, [webcam, showToast]);

  const handleCalibrate = useCallback(() => {
    const ok = tracking.calibrate();
    if (ok) {
      showToast('Neutral facial calibration captured');
    } else {
      showToast('Look directly at the webcam so your face is detected before calibrating', 'error');
    }
  }, [tracking, showToast]);

  const handleChangeZoom = useCallback((deltaOrValue: number, isAbsolute = false) => {
    setZoom((prev) => {
      const next = isAbsolute ? deltaOrValue : prev + deltaOrValue;
      return Math.max(0.6, Math.min(2.0, Number(next.toFixed(2))));
    });
  }, []);

  const handleToggleFullscreen = useCallback(async () => {
    const container = previewContainerRef.current;
    if (!container) return;
    try {
      if (!document.fullscreenElement) {
        await container.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch {
      showToast('Fullscreen mode was blocked by browser permissions', 'error');
    }
  }, [showToast]);

  const handleToggleRecord = useCallback(() => {
    if (recording.isRecording) {
      setIsMakingVideo(false);
      recording.stopRecording();
      return;
    }
    const audioStream = includeAudioInRecording
      ? audio.getRecordingAudioStream()
      : null;
    recording.startRecording(previewCanvasRef.current, audioStream);
  }, [audio, includeAudioInRecording, recording]);

  const handleMakeLipSyncVideo = useCallback(async () => {
    if (!audio.audioFile || faceAnalysis.status !== 'ready') return;
    const played = await audio.playAudio(true);
    if (!played) return;

    setIsMakingVideo(true);
    const stream = audio.getRecordingAudioStream();
    recording.startRecording(previewCanvasRef.current, stream);
    showToast('Recording lip-synced video until audio finishes…');
  }, [audio, faceAnalysis.status, recording, showToast]);

  const handleStopLipSync = useCallback(() => {
    audio.stopMic();
    audio.stopAudio();
    if (isMakingVideo) {
      setIsMakingVideo(false);
      if (recording.isRecording) {
        recording.stopRecording();
      }
    }
  }, [audio, isMakingVideo, recording]);

  const handleSaveFineTune = useCallback(
    (next: FineTuneSettings) => {
      setFineTune(next);
      try {
        localStorage.setItem(FINE_TUNE_STORAGE_KEY, JSON.stringify(next));
        showToast('Fine-tune settings saved locally');
      } catch {
        showToast('Applied settings (localStorage unavailable)', 'error');
      }
    },
    [showToast],
  );

  const hasReadyAvatar = Boolean(photo && faceAnalysis.status === 'ready');
  const lipSyncActive = audio.micActive || audio.isPlayingFile;

  return (
    <div className="h-screen w-screen flex flex-col bg-[#F4F6F9] text-[#0F172A] overflow-hidden">
      {/* Fixed Top Navigation */}
      <Header
        photo={photo}
        faceAnalysis={faceAnalysis}
        modelStatus={modelStatus}
        cameraStatus={webcam.status}
        isRecording={recording.isRecording}
        hasNanoBananaRig={Boolean(nanoBananaRig)}
        onOpenUpload={() => setUploadModalOpen(true)}
        onOpenNanoBanana={() => setNanoBananaOpen(true)}
        onRemovePhoto={handleRemovePhoto}
        onResetAvatar={handleResetAvatar}
      />

      {/* Main Three-Section Desktop Studio Workspace */}
      <main className="flex-1 min-h-0 flex flex-col lg:flex-row overflow-y-auto lg:overflow-hidden">
        {/* LEFT PANEL */}
        <LeftControlPanel
          videoRef={webcam.videoRef}
          cameraStatus={webcam.status}
          cameraError={webcam.errorMessage}
          trackingError={tracking.trackingError}
          initializingTracker={tracking.initializingTracker}
          faceDetected={tracking.faceDetected}
          calibration={tracking.calibration}
          cameraSettings={cameraSettings}
          manualHead={manualHead}
          lifeSettings={lifeSettings}
          zoom={zoom}
          hasPhoto={hasReadyAvatar}
          onSetupCamera={handleSetupCamera}
          onToggleLive={handleToggleLive}
          onCalibrate={handleCalibrate}
          onChangeCameraSettings={(patch) =>
            setCameraSettings((prev) => ({ ...prev, ...patch }))
          }
          onChangeManualHead={(updater) => setManualHead(updater)}
          onCenterHead={() => setManualHead(DEFAULT_MANUAL_HEAD)}
          onChangeZoom={handleChangeZoom}
          onResetHeadAndZoom={() => {
            setManualHead(DEFAULT_MANUAL_HEAD);
            setZoom(1.0);
          }}
          onChangeLifeSettings={(patch) =>
            setLifeSettings((prev) => ({ ...prev, ...patch }))
          }
        />

        {/* CENTER PANEL + BOTTOM TOOLBAR */}
        <div className="flex-1 min-w-0 min-h-[380px] flex flex-col overflow-hidden">
          <MainAvatarPreview
            canvasRef={previewCanvasRef}
            previewContainerRef={previewContainerRef}
            photo={photo}
            faceAnalysis={faceAnalysis}
            animationEngine={animationEngineRef.current}
            trackingPoseRef={tracking.trackingPoseRef}
            webcamLive={isWebcamLive}
            cameraSettings={cameraSettings}
            manualHead={manualHead}
            lifeSettings={lifeSettings}
            activeEmotion={activeEmotion}
            mouthSettings={mouthSettings}
            animationSettings={animationSettings}
            lipSyncActive={lipSyncActive}
            sampleLipSyncFrame={audio.sampleLipSyncFrame}
            fineTune={fineTune}
            zoom={zoom}
            lightingPreset={lightingPreset}
            showMeshOverlay={showMeshOverlay}
            isRecording={recording.isRecording}
            recordingElapsedMs={recording.elapsedMs}
            isFullscreen={isFullscreen}
            nanoBananaRig={nanoBananaRig}
            onToggleMeshOverlay={() => setShowMeshOverlay((v) => !v)}
            onToggleFullscreen={handleToggleFullscreen}
            onOpenUpload={() => setUploadModalOpen(true)}
            onOpenNanoBanana={() => setNanoBananaOpen(true)}
            onDropImageFile={handleDropImageOnPreview}
            onSelectFaceIndex={(idx) =>
              setFaceAnalysis((prev) => ({ ...prev, selectedFaceIndex: idx }))
            }
          />

          <BottomToolbar
            zoom={zoom}
            lightingPreset={lightingPreset}
            isRecording={recording.isRecording}
            recordingElapsedMs={recording.elapsedMs}
            includeAudioInRecording={includeAudioInRecording}
            hasPhoto={hasReadyAvatar}
            onChangeZoom={(z) => handleChangeZoom(z, true)}
            onScreenshot={() => recording.takeScreenshot(previewCanvasRef.current)}
            onToggleRecord={handleToggleRecord}
            onToggleIncludeAudio={setIncludeAudioInRecording}
            onChangeLighting={setLightingPreset}
            onToggleFullscreen={handleToggleFullscreen}
            onOpenFineTune={() => setFineTuneOpen(true)}
          />
        </div>

        {/* RIGHT PANEL */}
        <RightControlPanel
          mouthSettings={mouthSettings}
          activeEmotion={activeEmotion}
          lipSyncSettings={lipSyncSettings}
          animationSettings={animationSettings}
          micStatus={audio.micStatus}
          micError={audio.micError}
          audioFile={audio.audioFile}
          isPlayingFile={audio.isPlayingFile}
          currentTimeSec={audio.currentTimeSec}
          audioError={audio.audioError}
          audioLevel={audio.audioLevel}
          isMakingVideo={isMakingVideo}
          hasPhoto={hasReadyAvatar}
          onTriggerEye={(type) =>
            animationEngineRef.current.triggerEyeImpulse(type, fineTune.blinkSpeed)
          }
          onChangeMouthSettings={(patch) =>
            setMouthSettings((prev) => ({ ...prev, ...patch }))
          }
          onSelectEmotion={setActiveEmotion}
          onToggleMic={() => void audio.toggleMic()}
          onUploadAudio={audio.loadAudioFile}
          onPlayAudio={() => void audio.playAudio(false)}
          onPauseAudio={audio.pauseAudio}
          onMakeVideo={() => void handleMakeLipSyncVideo()}
          onStopLipSync={handleStopLipSync}
          onChangeLipSyncSettings={(patch) =>
            setLipSyncSettings((prev) => ({ ...prev, ...patch }))
          }
          onChangeAnimationSettings={(patch) =>
            setAnimationSettings((prev) => ({ ...prev, ...patch }))
          }
        />
      </main>

      {/* Modals */}
      <UploadDialog
        isOpen={uploadModalOpen}
        currentPhoto={photo}
        onClose={() => setUploadModalOpen(false)}
        onConfirmPhoto={handleConfirmUploadedPhoto}
        onRemoveCurrent={handleRemovePhoto}
        onResetCurrent={handleResetAvatar}
      />

      <FineTuneModal
        isOpen={fineTuneOpen}
        settings={fineTune}
        onChangeLive={setFineTune}
        onSaveLocal={handleSaveFineTune}
        onClose={() => setFineTuneOpen(false)}
      />

      <NanoBananaRigModal
        isOpen={nanoBananaOpen}
        photo={photo}
        activeRig={nanoBananaRig}
        onApplyRig={(rig) => {
          setNanoBananaRig(rig);
          showToast(
            rig
              ? `Applied Multi-View 3D Rig (${rig.modelUsed})`
              : 'Reverted to local single-photo 3D mesh',
          );
        }}
        onClose={() => setNanoBananaOpen(false)}
      />

      {/* Non-blocking Toast Notification */}
      {toast && (
        <div
          role="status"
          className={`fixed bottom-14 left-1/2 -translate-x-1/2 z-40 px-3 py-1.5 rounded border text-[11px] font-medium shadow-lg ${
            toast.kind === 'error'
              ? 'bg-[#FEF2F2] border-[#EF4444] text-[#DC2626]'
              : 'bg-[#FFFFFF]/95 border-[#0891B2] text-[#0F172A]'
          }`}
        >
          {toast.text}
        </div>
      )}
    </div>
  );
};

export default App;
