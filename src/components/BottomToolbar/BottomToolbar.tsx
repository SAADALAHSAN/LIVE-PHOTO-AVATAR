import React from 'react';
import {
  Camera,
  Circle,
  Maximize2,
  SlidersHorizontal,
  Square,
  Sun,
  Volume2,
  ZoomIn,
} from 'lucide-react';
import { LIGHTING_PRESETS } from '../../engines/AvatarAnimationEngine';
import type { LightingPresetId } from '../../types/animation';

interface BottomToolbarProps {
  zoom: number;
  lightingPreset: LightingPresetId;
  isRecording: boolean;
  recordingElapsedMs: number;
  includeAudioInRecording: boolean;
  hasPhoto: boolean;
  onChangeZoom: (zoom: number) => void;
  onScreenshot: () => void;
  onToggleRecord: () => void;
  onToggleIncludeAudio: (include: boolean) => void;
  onChangeLighting: (preset: LightingPresetId) => void;
  onToggleFullscreen: () => void;
  onOpenFineTune: () => void;
}

function formatRecTime(ms: number): string {
  const sec = Math.floor(ms / 1000);
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
}

export const BottomToolbar: React.FC<BottomToolbarProps> = ({
  zoom,
  lightingPreset,
  isRecording,
  recordingElapsedMs,
  includeAudioInRecording,
  hasPhoto,
  onChangeZoom,
  onScreenshot,
  onToggleRecord,
  onToggleIncludeAudio,
  onChangeLighting,
  onToggleFullscreen,
  onOpenFineTune,
}) => {
  return (
    <div className="h-11 shrink-0 bg-[#FFFFFF] border-t border-[#E2E8F0] px-1.5 flex items-center justify-between gap-1 overflow-x-auto studio-scroll">
      {/* Left: Zoom Slider */}
      <div className="flex items-center gap-1 shrink-0" title="Zoom">
        <ZoomIn className="w-3.5 h-3.5 text-[#0891B2] shrink-0" />
        <input
          type="range"
          aria-label="Zoom"
          className="studio-slider w-14"
          min={0.6}
          max={2.0}
          step={0.02}
          value={zoom}
          onChange={(e) => onChangeZoom(parseFloat(e.target.value))}
          title="Adjust avatar preview zoom"
        />
        <span className="font-mono-num text-[10px] text-[#0E7490] font-semibold w-8 text-right">
          {Math.round(zoom * 100)}%
        </span>
      </div>

      {/* Center: Screenshot + Record + Audio option */}
      <div className="flex items-center gap-1 shrink-0">
        <button
          type="button"
          onClick={onScreenshot}
          disabled={!hasPhoto}
          className="flex items-center gap-1 px-1.5 py-1 rounded text-[11px] font-medium bg-[#F8FAFC] hover:bg-[#F1F5F9] border border-[#CBD5E1] hover:border-[#0891B2]/70 text-[#0F172A] disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed transition-colors"
          title="Capture rendered animated avatar as PNG"
        >
          <Camera className="w-3.5 h-3.5 text-[#0891B2]" />
          <span>Screenshot</span>
        </button>

        <button
          type="button"
          onClick={onToggleRecord}
          disabled={!hasPhoto && !isRecording}
          className={`flex items-center gap-1 px-1.5 py-1 rounded text-[11px] font-semibold border transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
            isRecording
              ? 'bg-[#EF4444] hover:bg-[#DC2626] border-[#EF4444] text-white'
              : 'bg-[#F8FAFC] hover:bg-[#FEF2F2] border-[#CBD5E1] hover:border-[#EF4444]/60 text-[#0F172A]'
          }`}
          title={isRecording ? 'Stop recording and download WebM video' : 'Record rendered avatar as WebM video'}
        >
          {isRecording ? (
            <>
              <Square className="w-3 h-3 fill-current" />
              <span className="font-mono-num">STOP ({formatRecTime(recordingElapsedMs)})</span>
            </>
          ) : (
            <>
              <Circle className="w-3 h-3 fill-[#EF4444] text-[#EF4444]" />
              <span>Record</span>
            </>
          )}
        </button>

        <label
          className="hidden sm:flex items-center gap-1 px-1.5 py-1 rounded bg-[#F8FAFC] border border-[#CBD5E1] text-[10px] text-[#475569] cursor-pointer"
          title="Include active mic or uploaded audio track in video recording when available"
        >
          <input
            type="checkbox"
            checked={includeAudioInRecording}
            onChange={(e) => onToggleIncludeAudio(e.target.checked)}
            className="w-3 h-3 accent-[#0891B2]"
          />
          <Volume2 className="w-3 h-3 text-[#0891B2]" />
          <span className="hidden 2xl:inline">Audio</span>
        </label>
      </div>

      {/* Right: Lighting + Fullscreen + Fine Tune */}
      <div className="flex items-center gap-1 shrink-0">
        <div className="flex items-center gap-1 bg-[#F8FAFC] border border-[#CBD5E1] rounded px-1.5 py-0.5">
          <Sun className="w-3 h-3 text-[#0891B2]" />
          <select
            aria-label="Lighting preset"
            value={lightingPreset}
            onChange={(e) => onChangeLighting(e.target.value as LightingPresetId)}
            className="bg-transparent text-[11px] text-[#0F172A] outline-none cursor-pointer py-0.5 max-w-[76px]"
            title="Visual lighting adjustment preset"
          >
            {Object.values(LIGHTING_PRESETS).map((preset) => (
              <option key={preset.id} value={preset.id} className="bg-[#FFFFFF] text-[#0F172A]">
                {preset.label}
              </option>
            ))}
          </select>
        </div>

        <button
          type="button"
          onClick={onToggleFullscreen}
          className="flex items-center gap-1 px-1.5 py-1 rounded text-[11px] font-medium bg-[#F8FAFC] hover:bg-[#F1F5F9] border border-[#CBD5E1] hover:border-[#0891B2]/70 text-[#0F172A] cursor-pointer transition-colors"
          title="Expand avatar preview to fullscreen"
        >
          <Maximize2 className="w-3.5 h-3.5 text-[#0891B2]" />
          <span className="hidden xl:inline">Full Screen</span>
        </button>

        <button
          type="button"
          onClick={onOpenFineTune}
          className="flex items-center gap-1 px-2 py-1 rounded text-[11px] font-semibold bg-[#ECFEFF] hover:bg-[#CFFAFE] border border-[#0891B2]/50 text-[#0E7490] cursor-pointer transition-colors"
          title="Open advanced Fine-Tune animation & deformation settings"
        >
          <SlidersHorizontal className="w-3.5 h-3.5" />
          <span>Fine Tune</span>
        </button>
      </div>
    </div>
  );
};
