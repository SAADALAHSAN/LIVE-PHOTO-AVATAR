import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Eye,
  Grid,
  ImagePlus,
  Loader2,
  Maximize2,
  Minimize2,
  ShieldCheck,
  Users,
} from 'lucide-react';
import type { LipSyncSample } from '../../engines/AudioLipSyncEngine';
import { AvatarAnimationEngine, LIGHTING_PRESETS } from '../../engines/AvatarAnimationEngine';
import { Three3DAvatarEngine } from '../../engines/Three3DAvatarEngine';
import { segmentPortraitPerson } from '../../services/mediaPipeService';
import { preparePortraitLayers } from '../../services/portrait3DService';
import type { AnimationPresetId, EmotionPresetId, LightingPresetId } from '../../types/animation';
import type {
  AvatarPoseState,
  FaceAnalysisState,
  UploadedPhotoState,
} from '../../types/avatar';
import type {
  AnimationControlSettings,
  CameraControlSettings,
  FineTuneSettings,
  LifeSettings,
  ManualHeadSettings,
  MouthControlSettings,
} from '../../types/controls';
import type { NanoBananaMultiViewRig } from '../../types/nanoBanana';

interface MainAvatarPreviewProps {
  canvasRef: React.RefObject<HTMLCanvasElement | null>;
  previewContainerRef: React.RefObject<HTMLDivElement | null>;
  photo: UploadedPhotoState | null;
  faceAnalysis: FaceAnalysisState;
  animationEngine: AvatarAnimationEngine;
  trackingPoseRef: React.RefObject<Partial<AvatarPoseState> | null>;
  webcamLive: boolean;
  cameraSettings: CameraControlSettings;
  manualHead: ManualHeadSettings;
  lifeSettings: LifeSettings;
  activeEmotion: EmotionPresetId;
  mouthSettings: MouthControlSettings;
  animationSettings: AnimationControlSettings;
  lipSyncActive: boolean;
  sampleLipSyncFrame: () => LipSyncSample;
  fineTune: FineTuneSettings;
  zoom: number;
  lightingPreset: LightingPresetId;
  showMeshOverlay: boolean;
  isRecording: boolean;
  recordingElapsedMs: number;
  isFullscreen: boolean;
  nanoBananaRig: NanoBananaMultiViewRig | null;
  onToggleMeshOverlay: () => void;
  onToggleFullscreen: () => void;
  onOpenUpload: () => void;
  onOpenNanoBanana: () => void;
  onDropImageFile: (file: File) => void;
  onSelectFaceIndex: (idx: number) => void;
}

function formatTimer(ms: number): string {
  const totalSec = Math.floor(ms / 1000);
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
}

export const MainAvatarPreview: React.FC<MainAvatarPreviewProps> = ({
  canvasRef,
  previewContainerRef,
  photo,
  faceAnalysis,
  animationEngine,
  trackingPoseRef,
  webcamLive,
  cameraSettings,
  manualHead,
  lifeSettings,
  activeEmotion,
  mouthSettings,
  animationSettings,
  lipSyncActive,
  sampleLipSyncFrame,
  fineTune,
  zoom,
  lightingPreset,
  showMeshOverlay,
  isRecording,
  recordingElapsedMs,
  isFullscreen,
  nanoBananaRig,
  onToggleMeshOverlay,
  onToggleFullscreen,
  onOpenUpload,
  onOpenNanoBanana,
  onDropImageFile,
  onSelectFaceIndex,
}) => {
  const engine3DRef = useRef<Three3DAvatarEngine>(new Three3DAvatarEngine());
  const [dragOver, setDragOver] = useState(false);
  const [building3D, setBuilding3D] = useState(false);
  const [meshReadyVersion, setMeshReadyVersion] = useState(0);

  const stateRef = useRef({
    webcamLive,
    cameraSettings,
    manualHead,
    lifeSettings,
    activeEmotion,
    mouthSettings,
    animationSettings,
    lipSyncActive,
    sampleLipSyncFrame,
    fineTune,
    zoom,
    lightingPreset,
    showMeshOverlay,
  });
  stateRef.current = {
    webcamLive,
    cameraSettings,
    manualHead,
    lifeSettings,
    activeEmotion,
    mouthSettings,
    animationSettings,
    lipSyncActive,
    sampleLipSyncFrame,
    fineTune,
    zoom,
    lightingPreset,
    showMeshOverlay,
  };

  // Segment portrait + inpaint background + build true 3D Three.js head/body mesh
  useEffect(() => {
    const canvas = canvasRef.current;
    const engine3D = engine3DRef.current;
    if (!photo || faceAnalysis.status !== 'ready') {
      return;
    }

    const selectedFace =
      faceAnalysis.faces[faceAnalysis.selectedFaceIndex] ?? faceAnalysis.faces[0];
    if (!selectedFace) return;

    let cancelled = false;
    setBuilding3D(true);

    const buildAsync = async () => {
      try {
        const seg = await segmentPortraitPerson(photo.imageElement);
        if (cancelled) return;
        const layers = preparePortraitLayers(
          photo.imageElement,
          selectedFace.landmarks,
          seg,
        );
        if (cancelled) return;
        engine3D.buildFromPortrait(layers, selectedFace.landmarks);
        if (canvas) {
          engine3D.bindCanvas(canvas);
        }
        setMeshReadyVersion((v) => v + 1);
      } finally {
        if (!cancelled) setBuilding3D(false);
      }
    };

    void buildAsync();

    return () => {
      cancelled = true;
    };
  }, [photo, faceAnalysis, canvasRef]);

  // Apply or clear Nano Banana 3 Multi-View Rig on the active 3D mesh
  useEffect(() => {
    if (!engine3DRef.current.hasMesh()) return;
    engine3DRef.current.applyNanoBananaRig(nanoBananaRig);
  }, [nanoBananaRig, meshReadyVersion]);

  // 60fps Three.js 3D Animation & Render Loop
  useEffect(() => {
    if (!photo || faceAnalysis.status !== 'ready' || !engine3DRef.current.hasMesh()) return;

    let rafId = 0;

    const renderLoop = (nowMs: number) => {
      const canvas = canvasRef.current;
      const engine3D = engine3DRef.current;
      const s = stateRef.current;

      if (canvas && engine3D.hasMesh()) {
        engine3D.bindCanvas(canvas);

        const lipSyncSample = s.lipSyncActive
          ? s.sampleLipSyncFrame()
          : {
              opening: 0,
              widthScale: 1,
              smileBias: 0,
              headPulse: 0,
              level: 0,
              viseme: 'sil' as const,
            };

        const pose = animationEngine.evaluateFrame({
          nowMs,
          webcamActive: s.webcamLive,
          webcamPose: trackingPoseRef.current,
          manualHead: s.manualHead,
          life: s.lifeSettings,
          emotion: s.activeEmotion,
          mouthControl: s.mouthSettings,
          animation: s.animationSettings,
          lipSyncSample,
          lipSyncActive: s.lipSyncActive,
          fineTune: s.fineTune,
        });

        engine3D.updateDeformation(pose, s.cameraSettings.bodyFollow, s.fineTune);
        engine3D.render(
          canvas,
          s.zoom,
          LIGHTING_PRESETS[s.lightingPreset] ?? LIGHTING_PRESETS.neutral,
          pose,
          s.showMeshOverlay,
        );
      }

      rafId = requestAnimationFrame(renderLoop);
    };

    rafId = requestAnimationFrame(renderLoop);
    return () => {
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [photo, faceAnalysis.status, meshReadyVersion, animationEngine, canvasRef, trackingPoseRef]);

  useEffect(() => {
    const eng = engine3DRef.current;
    return () => eng.dispose();
  }, []);

  const handleDrop = useCallback(
    (e: React.DragEvent<HTMLDivElement>) => {
      e.preventDefault();
      e.stopPropagation();
      setDragOver(false);
      const file = e.dataTransfer.files?.[0];
      if (file) onDropImageFile(file);
    },
    [onDropImageFile],
  );

  const activeDrivers: string[] = [];
  if (webcamLive) activeDrivers.push('Webcam');
  if (lipSyncActive) activeDrivers.push('Lip Sync');
  if (activeEmotion !== 'neutral') activeDrivers.push(activeEmotion);
  if ((animationSettings.activePreset as AnimationPresetId) !== 'none') {
    activeDrivers.push(animationSettings.activePreset);
  }
  if (lifeSettings.aliveMode && !webcamLive) activeDrivers.push('Alive');

  return (
    <div
      ref={previewContainerRef}
      onDragOver={(e) => {
        e.preventDefault();
        setDragOver(true);
      }}
      onDragLeave={() => setDragOver(false)}
      onDrop={handleDrop}
      className={`relative flex-1 min-h-[280px] preview-backdrop overflow-hidden flex items-center justify-center ${
        dragOver ? 'ring-2 ring-inset ring-[#0891B2]' : ''
      }`}
    >
      {/* Top Preview HUD */}
      {photo && faceAnalysis.status === 'ready' && (
        <div className="absolute top-2.5 left-2.5 right-2.5 flex items-center justify-between pointer-events-none z-10">
          <div className="flex items-center gap-1.5 pointer-events-auto">
            <button
              type="button"
              onClick={onOpenNanoBanana}
              className={`px-2 py-0.5 rounded border text-[10px] font-semibold cursor-pointer transition-colors shadow-2xs ${
                nanoBananaRig
                  ? 'bg-[#ECFDF5]/95 border-[#059669] text-[#047857]'
                  : 'bg-[#FFFFFF]/90 border-[#0891B2]/50 text-[#0E7490] hover:bg-[#ECFEFF]'
              }`}
              title="Open Nano Banana 3 Multi-View 3D Rig Generator"
            >
              {nanoBananaRig ? 'Nano Banana 3 • Multi-View' : '3D Volumetric Mesh'}
            </button>
            {activeDrivers.length > 0 && (
              <span className="px-2 py-0.5 rounded bg-[#FFFFFF]/90 border border-[#CBD5E1] text-[10px] text-[#0F172A] shadow-2xs">
                {activeDrivers.join(' • ')}
              </span>
            )}
            {faceAnalysis.faces.length > 1 && (
              <button
                type="button"
                onClick={() =>
                  onSelectFaceIndex(
                    (faceAnalysis.selectedFaceIndex + 1) % faceAnalysis.faces.length,
                  )
                }
                className="flex items-center gap-1 px-2 py-0.5 rounded bg-[#FFFFFF]/90 border border-[#CBD5E1] hover:border-[#0891B2] text-[10px] text-[#0F172A] cursor-pointer shadow-2xs"
                title="Cycle detected face in portrait"
              >
                <Users className="w-3 h-3 text-[#0891B2]" />
                <span>
                  Face {faceAnalysis.selectedFaceIndex + 1}/{faceAnalysis.faces.length}
                </span>
              </button>
            )}
          </div>

          <div className="flex items-center gap-1.5 pointer-events-auto">
            {isRecording && (
              <div className="flex items-center gap-1.5 px-2 py-0.5 rounded bg-[#FEF2F2] border border-[#EF4444] text-[#DC2626] text-[10px] font-mono-num font-semibold shadow-2xs">
                <span className="w-2 h-2 rounded-full bg-[#DC2626] animate-rec" />
                <span>REC {formatTimer(recordingElapsedMs)}</span>
              </div>
            )}

            <button
              type="button"
              onClick={onToggleMeshOverlay}
              className={`flex items-center gap-1 px-2 py-1 rounded text-[10px] font-medium border transition-colors cursor-pointer shadow-2xs ${
                showMeshOverlay
                  ? 'bg-[#ECFEFF] border-[#0891B2] text-[#0E7490]'
                  : 'bg-[#FFFFFF]/90 border-[#CBD5E1] hover:border-[#0891B2] text-[#475569] hover:text-[#0F172A]'
              }`}
              title="Toggle 3D portrait wireframe overlay"
            >
              <Grid className="w-3 h-3" />
              <span>3D Mesh</span>
            </button>

            {isFullscreen && (
              <button
                type="button"
                onClick={onToggleFullscreen}
                className="flex items-center gap-1 px-2 py-1 rounded text-[10px] font-medium bg-[#FFFFFF]/90 border border-[#CBD5E1] hover:border-[#0891B2] text-[#0F172A] cursor-pointer shadow-2xs"
                title="Exit fullscreen"
              >
                <Minimize2 className="w-3 h-3" />
                <span>Exit</span>
              </button>
            )}
          </div>
        </div>
      )}

      {/* Three.js 3D Avatar Canvas */}
      <canvas
        ref={canvasRef}
        className={`w-full h-full block ${
          photo && faceAnalysis.status === 'ready' ? 'opacity-100' : 'opacity-0 pointer-events-none'
        }`}
      />

      {/* Empty State / Drag & Drop Invitation */}
      {!photo && (
        <div className="absolute inset-0 flex items-center justify-center p-4">
          <div className="max-w-md w-full rounded-lg border border-dashed border-[#CBD5E1] bg-[#FFFFFF]/95 p-6 text-center space-y-3 shadow-lg">
            <div className="w-12 h-12 mx-auto rounded-full bg-[#ECFEFF] border border-[#0891B2]/40 flex items-center justify-center">
              <ImagePlus className="w-6 h-6 text-[#0891B2]" />
            </div>
            <div>
              <h2 className="text-[14px] font-semibold text-[#0F172A] m-0">
                Upload a Portrait Photograph
              </h2>
              <p className="text-[11px] text-[#475569] mt-1 mb-0 leading-relaxed">
                Drag and drop a front-facing PNG, JPG, or WEBP portrait here, or click below to
                select a file. Your photo is reconstructed into a 3D animated avatar locally.
              </p>
            </div>
            <div className="pt-1 flex items-center justify-center gap-2">
              <button
                type="button"
                onClick={onOpenUpload}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded text-[12px] font-semibold bg-[#0891B2] hover:bg-[#0E7490] text-white transition-colors cursor-pointer shadow-2xs"
              >
                <ImagePlus className="w-4 h-4" />
                <span>Choose Portrait Photo</span>
              </button>
            </div>
            <div className="flex items-center justify-center gap-1.5 text-[10px] text-[#64748B] pt-1">
              <ShieldCheck className="w-3.5 h-3.5 text-[#059669]" />
              <span>100% local browser processing — photos never leave your device</span>
            </div>
          </div>
        </div>
      )}

      {/* Analyzing / Building 3D Mesh State */}
      {photo && (faceAnalysis.status === 'analyzing' || building3D) && (
        <div className="absolute inset-0 bg-[#FFFFFF]/85 backdrop-blur-xs flex flex-col items-center justify-center gap-2.5 p-4 z-20">
          <Loader2 className="w-8 h-8 text-[#0891B2] animate-spin" />
          <div className="text-[13px] font-semibold text-[#0F172A]">
            {building3D
              ? 'Reconstructing 3D Head & Background Layers…'
              : 'Analyzing Facial Landmarks…'}
          </div>
          <p className="text-[11px] text-[#475569] m-0 text-center max-w-xs">
            Separating foreground portrait from background and sculpting 3D depth relief.
          </p>
        </div>
      )}

      {/* Error / No Face State */}
      {photo && (faceAnalysis.status === 'no-face' || faceAnalysis.status === 'error') && (
        <div className="absolute inset-0 bg-[#FFFFFF]/90 flex items-center justify-center p-4 z-20">
          <div className="max-w-sm w-full rounded-lg border border-[#EF4444]/50 bg-[#FFFFFF] p-4 text-center space-y-2.5 shadow-lg">
            <AlertTriangle className="w-7 h-7 text-[#DC2626] mx-auto" />
            <div className="text-[13px] font-semibold text-[#0F172A]">
              {faceAnalysis.status === 'no-face'
                ? 'No Clear Human Face Detected'
                : 'Face Analysis Failed'}
            </div>
            <p className="text-[11px] text-[#475569] m-0 leading-relaxed">
              {faceAnalysis.errorMessage ||
                'Please choose a well-lit, front-facing portrait where the eyes, nose, and mouth are clearly visible.'}
            </p>
            <button
              type="button"
              onClick={onOpenUpload}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded text-[11px] font-semibold bg-[#0891B2] hover:bg-[#0E7490] text-white cursor-pointer"
            >
              <ImagePlus className="w-3.5 h-3.5" />
              <span>Upload Another Photo</span>
            </button>
          </div>
        </div>
      )}

      {/* Drag Over Feedback */}
      {dragOver && (
        <div className="absolute inset-0 bg-[#0891B2]/10 backdrop-blur-[1px] flex items-center justify-center pointer-events-none z-30">
          <div className="px-4 py-2 rounded bg-[#FFFFFF]/95 border border-[#0891B2] text-[12px] font-semibold text-[#0E7490] shadow-md">
            Drop portrait image to reconstruct 3D avatar
          </div>
        </div>
      )}

      {/* Bottom Right Fullscreen quick button */}
      {photo && faceAnalysis.status === 'ready' && !isFullscreen && (
        <button
          type="button"
          onClick={onToggleFullscreen}
          className="absolute bottom-2 right-2 p-1.5 rounded bg-[#FFFFFF]/90 hover:bg-[#F1F5F9] border border-[#CBD5E1] text-[#475569] hover:text-[#0F172A] transition-colors cursor-pointer z-10 shadow-2xs"
          title="Fullscreen avatar preview"
        >
          <Maximize2 className="w-3.5 h-3.5" />
        </button>
      )}

      <span className="sr-only">
        <Eye />
      </span>
    </div>
  );
};
