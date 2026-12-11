import React from 'react';
import {
  Camera,
  Cpu,
  ImagePlus,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Trash2,
} from 'lucide-react';
import type { FaceAnalysisState, UploadedPhotoState } from '../../types/avatar';
import type { CameraStatus } from '../../hooks/useWebcam';

interface HeaderProps {
  photo: UploadedPhotoState | null;
  faceAnalysis: FaceAnalysisState;
  modelStatus: 'uninitialized' | 'loading' | 'ready' | 'error';
  cameraStatus: CameraStatus;
  isRecording: boolean;
  hasNanoBananaRig: boolean;
  onOpenUpload: () => void;
  onOpenNanoBanana: () => void;
  onRemovePhoto: () => void;
  onResetAvatar: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  photo,
  faceAnalysis,
  modelStatus,
  cameraStatus,
  isRecording,
  hasNanoBananaRig,
  onOpenUpload,
  onOpenNanoBanana,
  onRemovePhoto,
  onResetAvatar,
}) => {
  const modelBadge =
    modelStatus === 'ready'
      ? { label: 'Vision Ready', color: 'text-[#047857] border-[#10B981]/50 bg-[#ECFDF5]' }
      : modelStatus === 'loading'
        ? { label: 'Loading Model…', color: 'text-[#0E7490] border-[#0891B2]/40 bg-[#ECFEFF]' }
        : modelStatus === 'error'
          ? { label: 'Model Error', color: 'text-[#DC2626] border-[#EF4444]/50 bg-[#FEF2F2]' }
          : { label: 'Vision Idle', color: 'text-[#475569] border-[#CBD5E1] bg-[#F8FAFC]' };

  const cameraBadge =
    cameraStatus === 'live'
      ? { label: 'Camera Live', color: 'text-[#047857] border-[#10B981]/50 bg-[#ECFDF5]' }
      : cameraStatus === 'ready'
        ? { label: 'Camera Ready', color: 'text-[#0E7490] border-[#0891B2]/40 bg-[#ECFEFF]' }
        : cameraStatus === 'denied' || cameraStatus === 'error'
          ? { label: 'Camera Blocked', color: 'text-[#DC2626] border-[#EF4444]/50 bg-[#FEF2F2]' }
          : { label: 'Camera Off', color: 'text-[#475569] border-[#CBD5E1] bg-[#F8FAFC]' };

  return (
    <header className="h-11 shrink-0 bg-[#FFFFFF] border-b border-[#E2E8F0] px-3 flex items-center justify-between gap-3 z-20">
      {/* Brand Title */}
      <div className="flex items-center gap-2.5 min-w-0">
        <div className="w-7 h-7 rounded bg-[#ECFEFF] border border-[#0891B2]/40 flex items-center justify-center shrink-0">
          <Sparkles className="w-4 h-4 text-[#0891B2]" />
        </div>
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <h1 className="text-[13px] font-bold tracking-wider text-[#0F172A] m-0 leading-none truncate">
              LIVE PHOTO AVATAR
            </h1>
            <span className="hidden sm:inline-block text-[10px] font-mono-num px-1.5 py-0.5 rounded bg-[#F1F5F9] border border-[#CBD5E1] text-[#0E7490] font-semibold">
              STUDIO
            </span>
          </div>
          <p className="text-[10px] text-[#64748B] tracking-wide m-0 leading-tight truncate">
            Upload • Animate • Control
          </p>
        </div>
      </div>

      {/* Center Workspace & Photo Actions */}
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={onOpenUpload}
          className="flex items-center gap-1.5 px-2.5 py-1 rounded text-[11px] font-semibold bg-[#0891B2] hover:bg-[#0E7490] text-white transition-colors cursor-pointer shadow-2xs"
          title="Upload or replace portrait photograph"
        >
          {photo ? <RefreshCw className="w-3.5 h-3.5" /> : <ImagePlus className="w-3.5 h-3.5" />}
          <span>{photo ? 'Replace Photo' : 'Upload Photo'}</span>
        </button>

        <button
          type="button"
          onClick={onOpenNanoBanana}
          className={`flex items-center gap-1 px-2 py-1 rounded text-[11px] font-semibold border transition-colors cursor-pointer ${
            hasNanoBananaRig
              ? 'bg-[#ECFDF5] border-[#059669] text-[#047857]'
              : 'bg-[#F8FAFC] hover:bg-[#ECFEFF] border-[#0891B2]/50 text-[#0E7490]'
          }`}
          title="Generate multi-view 3D angles, teeth, and depth using Nano Banana 3"
        >
          <Sparkles className="w-3 h-3" />
          <span>{hasNanoBananaRig ? '3D Rig Active' : 'Nano Banana 3'}</span>
        </button>

        {photo && (
          <>
            <button
              type="button"
              onClick={onResetAvatar}
              className="hidden md:flex items-center gap-1 px-2 py-1 rounded text-[11px] font-medium bg-[#FFFFFF] hover:bg-[#F1F5F9] border border-[#CBD5E1] text-[#0F172A] transition-colors cursor-pointer"
              title="Reset all avatar expressions, head pose, and animations"
            >
              <RotateCcw className="w-3 h-3 text-[#0891B2]" />
              <span>Reset Avatar</span>
            </button>
            <button
              type="button"
              onClick={onRemovePhoto}
              className="flex items-center gap-1 px-2 py-1 rounded text-[11px] font-medium bg-[#FFFFFF] hover:bg-[#FEF2F2] border border-[#CBD5E1] hover:border-[#EF4444]/60 text-[#475569] hover:text-[#DC2626] transition-colors cursor-pointer"
              title="Remove current photograph"
            >
              <Trash2 className="w-3 h-3" />
              <span className="hidden lg:inline">Remove</span>
            </button>
          </>
        )}

        {/* Workspace Avatar Indicator */}
        <div className="hidden xl:flex items-center gap-1.5 px-2 py-1 rounded bg-[#F8FAFC] border border-[#E2E8F0] text-[11px]">
          <span className="text-[#64748B]">Workspace:</span>
          {photo ? (
            <span className="text-[#0F172A] font-medium max-w-[200px] truncate">
              {photo.fileName}
              {faceAnalysis.status === 'ready' && ' • Ready'}
            </span>
          ) : (
            <span className="text-[#64748B]">No Portrait</span>
          )}
        </div>
      </div>

      {/* Application Status Indicators */}
      <div className="flex items-center gap-1.5 shrink-0">
        {isRecording && (
          <span className="flex items-center gap-1 px-2 py-0.5 rounded border border-[#EF4444] bg-[#FEF2F2] text-[#DC2626] text-[10px] font-semibold">
            <span className="w-1.5 h-1.5 rounded-full bg-[#DC2626] animate-rec" />
            REC
          </span>
        )}
        <span
          className={`hidden sm:flex items-center gap-1 px-2 py-0.5 rounded border text-[10px] font-medium ${modelBadge.color}`}
          title="MediaPipe Face Landmarker status"
        >
          <Cpu className="w-3 h-3" />
          <span>{modelBadge.label}</span>
        </span>
        <span
          className={`hidden md:flex items-center gap-1 px-2 py-0.5 rounded border text-[10px] font-medium ${cameraBadge.color}`}
          title="Webcam tracking status"
        >
          <Camera className="w-3 h-3" />
          <span>{cameraBadge.label}</span>
        </span>
        <span
          className="hidden lg:flex items-center gap-1 px-2 py-0.5 rounded border border-[#E2E8F0] bg-[#F8FAFC] text-[#475569] text-[10px]"
          title="All photo analysis, webcam tracking, and audio processing run locally in your browser"
        >
          <ShieldCheck className="w-3 h-3 text-[#059669]" />
          <span>Local</span>
        </span>
      </div>
    </header>
  );
};
