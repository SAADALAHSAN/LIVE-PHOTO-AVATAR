import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ImagePlus,
  Loader2,
  RotateCcw,
  Trash2,
  Upload,
  Users,
  X,
} from 'lucide-react';
import {
  cropFacePreviewDataUrl,
  formatFileSize,
  loadImageFromFile,
} from '../../services/imageProcessingService';
import { analyzePhotoFaces } from '../../services/mediaPipeService';
import type { DetectedFaceInfo, UploadedPhotoState } from '../../types/avatar';

interface UploadDialogProps {
  isOpen: boolean;
  currentPhoto: UploadedPhotoState | null;
  onClose: () => void;
  onConfirmPhoto: (
    photo: UploadedPhotoState,
    faces: DetectedFaceInfo[],
    selectedFaceIndex: number,
  ) => void;
  onRemoveCurrent: () => void;
  onResetCurrent: () => void;
}

export const UploadDialog: React.FC<UploadDialogProps> = ({
  isOpen,
  currentPhoto,
  onClose,
  onConfirmPhoto,
  onRemoveCurrent,
  onResetCurrent,
}) => {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const [stagedPhoto, setStagedPhoto] = useState<UploadedPhotoState | null>(null);
  const [analyzing, setAnalyzing] = useState(false);
  const [detectedFaces, setDetectedFaces] = useState<DetectedFaceInfo[]>([]);
  const [faceThumbs, setFaceThumbs] = useState<string[]>([]);
  const [selectedIdx, setSelectedIdx] = useState(0);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) {
      setStagedPhoto((prev) => {
        if (prev?.objectUrl) URL.revokeObjectURL(prev.objectUrl);
        return null;
      });
      setDetectedFaces([]);
      setFaceThumbs([]);
      setSelectedIdx(0);
      setError(null);
      setAnalyzing(false);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const processSelectedFile = async (file: File) => {
    setError(null);
    setDetectedFaces([]);
    setFaceThumbs([]);
    setSelectedIdx(0);

    try {
      const loaded = await loadImageFromFile(file);
      setStagedPhoto((prev) => {
        if (prev?.objectUrl) URL.revokeObjectURL(prev.objectUrl);
        return loaded;
      });

      setAnalyzing(true);
      const faces = await analyzePhotoFaces(loaded.imageElement);
      setAnalyzing(false);

      if (faces.length === 0) {
        setError(
          'No human face was detected in this image. Please try a clearer front-facing portrait without heavy occlusion.',
        );
        return;
      }

      const thumbs = faces.map((f) => cropFacePreviewDataUrl(loaded.imageElement, f));
      setDetectedFaces(faces);
      setFaceThumbs(thumbs);
      setSelectedIdx(0);
    } catch (err) {
      setAnalyzing(false);
      setError(err instanceof Error ? err.message : 'Failed to load or analyze the image.');
    }
  };

  const handleConfirm = () => {
    if (!stagedPhoto || detectedFaces.length === 0) return;
    const photoToLoad = stagedPhoto;
    setStagedPhoto(null); // transfer ownership of objectUrl
    onConfirmPhoto(photoToLoad, detectedFaces, selectedIdx);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/45 backdrop-blur-xs flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Upload Portrait Photograph"
    >
      <div className="w-full max-w-lg rounded-lg border border-[#CBD5E1] bg-[#FFFFFF] shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-2.5 bg-[#F8FAFC] border-b border-[#E2E8F0]">
          <div className="flex items-center gap-2">
            <ImagePlus className="w-4 h-4 text-[#0891B2]" />
            <h2 className="text-[13px] font-semibold text-[#0F172A] m-0">
              Portrait Photo Upload & Face Setup
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded hover:bg-[#E2E8F0] text-[#64748B] hover:text-[#0F172A] cursor-pointer"
            aria-label="Close upload dialog"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-4 space-y-3 max-h-[80vh] overflow-y-auto studio-scroll">
          {/* Dropzone */}
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragOver(true);
            }}
            onDragLeave={() => setDragOver(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragOver(false);
              const f = e.dataTransfer.files?.[0];
              if (f) void processSelectedFile(f);
            }}
            onClick={() => inputRef.current?.click()}
            className={`rounded-md border-2 border-dashed p-5 text-center cursor-pointer transition-colors ${
              dragOver
                ? 'border-[#0891B2] bg-[#ECFEFF]'
                : 'border-[#CBD5E1] hover:border-[#0891B2] bg-[#F8FAFC]'
            }`}
          >
            <Upload className="w-6 h-6 text-[#0891B2] mx-auto mb-1.5" />
            <p className="text-[12px] font-medium text-[#0F172A] m-0">
              Drag & drop a portrait photo here, or click to browse
            </p>
            <p className="text-[10px] text-[#64748B] mt-1 mb-0">
              Supports PNG, JPG, WEBP • Front-facing portraits produce the best mesh tracking
            </p>
            <input
              ref={inputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp,.png,.jpg,.jpeg,.webp"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void processSelectedFile(f);
                e.target.value = '';
              }}
            />
          </div>

          {/* Staged Preview & Face Detection Feedback */}
          {stagedPhoto && (
            <div className="rounded-md border border-[#E2E8F0] bg-[#F8FAFC] p-3 space-y-2.5">
              <div className="flex items-start gap-3">
                <div className="relative w-28 h-28 rounded overflow-hidden border border-[#CBD5E1] bg-[#FFFFFF] shrink-0">
                  <img
                    src={stagedPhoto.objectUrl}
                    alt="Portrait preview"
                    className="w-full h-full object-contain"
                  />
                </div>
                <div className="flex-1 min-w-0 space-y-1.5">
                  <div className="text-[12px] font-semibold text-[#0F172A] truncate">
                    {stagedPhoto.fileName}
                  </div>
                  <div className="text-[10px] text-[#64748B] font-mono-num">
                    {stagedPhoto.width}×{stagedPhoto.height}px •{' '}
                    {formatFileSize(stagedPhoto.fileSize)}
                  </div>

                  {analyzing && (
                    <div className="flex items-center gap-1.5 text-[11px] text-[#0E7490] pt-1">
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span>Detecting facial landmarks…</span>
                    </div>
                  )}

                  {!analyzing && detectedFaces.length === 1 && (
                    <div className="flex items-center gap-1.5 text-[11px] text-[#047857] pt-1">
                      <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                      <span>1 human face detected (478 landmarks ready)</span>
                    </div>
                  )}

                  {!analyzing && detectedFaces.length > 1 && (
                    <div className="flex items-center gap-1.5 text-[11px] text-[#0E7490] pt-1">
                      <Users className="w-3.5 h-3.5 shrink-0" />
                      <span>
                        {detectedFaces.length} faces detected — select which face to animate:
                      </span>
                    </div>
                  )}
                </div>
              </div>

              {/* Multi-Face Selector */}
              {detectedFaces.length > 1 && (
                <div className="flex items-center gap-2 flex-wrap pt-1 border-t border-[#E2E8F0]">
                  {detectedFaces.map((face, idx) => (
                    <button
                      key={face.index}
                      type="button"
                      onClick={() => setSelectedIdx(idx)}
                      className={`flex items-center gap-1.5 p-1 rounded border cursor-pointer transition-colors ${
                        selectedIdx === idx
                          ? 'border-[#0891B2] bg-[#ECFEFF]'
                          : 'border-[#CBD5E1] bg-[#FFFFFF] hover:border-[#0891B2]/60'
                      }`}
                    >
                      {faceThumbs[idx] && (
                        <img
                          src={faceThumbs[idx]}
                          alt={`Face ${idx + 1}`}
                          className="w-10 h-10 rounded object-cover"
                        />
                      )}
                      <span className="text-[10px] font-medium text-[#0F172A] pr-1">
                        Face #{idx + 1}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Error Box */}
          {error && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded border border-[#EF4444]/40 bg-[#FEF2F2] p-2.5 text-[11px] text-[#DC2626]"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {/* Existing Loaded Photo Management */}
          {currentPhoto && !stagedPhoto && (
            <div className="rounded border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="text-[11px] font-medium text-[#0F172A] truncate">
                  Active: {currentPhoto.fileName}
                </div>
                <div className="text-[10px] text-[#64748B]">
                  {currentPhoto.width}×{currentPhoto.height}px
                </div>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    onResetCurrent();
                    onClose();
                  }}
                  className="flex items-center gap-1 px-2 py-1 rounded text-[10px] font-medium bg-[#FFFFFF] hover:bg-[#F1F5F9] border border-[#CBD5E1] text-[#0F172A] cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3 text-[#0891B2]" />
                  <span>Reset Avatar</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onRemoveCurrent();
                    onClose();
                  }}
                  className="flex items-center gap-1 px-2 py-1 rounded text-[10px] font-medium bg-[#FFFFFF] hover:bg-[#FEF2F2] border border-[#CBD5E1] hover:border-[#EF4444]/60 text-[#DC2626] cursor-pointer"
                >
                  <Trash2 className="w-3 h-3" />
                  <span>Remove</span>
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-2 px-4 py-2.5 bg-[#F8FAFC] border-t border-[#E2E8F0]">
          <button
            type="button"
            onClick={onClose}
            className="px-3 py-1.5 rounded text-[11px] font-medium bg-[#FFFFFF] hover:bg-[#F1F5F9] border border-[#CBD5E1] text-[#475569] hover:text-[#0F172A] cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={!stagedPhoto || analyzing || detectedFaces.length === 0}
            onClick={handleConfirm}
            className="px-3.5 py-1.5 rounded text-[11px] font-semibold bg-[#0891B2] hover:bg-[#0E7490] text-white disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
          >
            Load Avatar
          </button>
        </div>
      </div>
    </div>
  );
};
