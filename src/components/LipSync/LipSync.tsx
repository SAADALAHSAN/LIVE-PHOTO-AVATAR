import React, { useRef } from 'react';
import {
  FileAudio,
  Mic,
  MicOff,
  Pause,
  Play,
  Square,
  Upload,
  Video,
} from 'lucide-react';
import type { LoadedAudioFileInfo } from '../../hooks/useAudioAnalysis';
import type { LipSyncSettings } from '../../types/controls';
import { formatFileSize } from '../../services/imageProcessingService';
import { CollapsibleCard, StudioSlider } from '../common/StudioPrimitives';

interface LipSyncProps {
  settings: LipSyncSettings;
  micStatus: 'idle' | 'requesting' | 'active' | 'denied' | 'error';
  micError: string | null;
  audioFile: LoadedAudioFileInfo | null;
  isPlayingFile: boolean;
  currentTimeSec: number;
  audioError: string | null;
  audioLevel: number;
  isMakingVideo: boolean;
  hasPhoto: boolean;
  onToggleMic: () => void;
  onUploadAudio: (file: File) => void;
  onPlayAudio: () => void;
  onPauseAudio: () => void;
  onMakeVideo: () => void;
  onStopAll: () => void;
  onChangeSettings: (patch: Partial<LipSyncSettings>) => void;
}

function formatDuration(sec: number): string {
  if (!Number.isFinite(sec) || sec <= 0) return '0:00';
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${s.toString().padStart(2, '0')}`;
}

export const LipSync: React.FC<LipSyncProps> = ({
  settings,
  micStatus,
  micError,
  audioFile,
  isPlayingFile,
  currentTimeSec,
  audioError,
  audioLevel,
  isMakingVideo,
  hasPhoto,
  onToggleMic,
  onUploadAudio,
  onPlayAudio,
  onPauseAudio,
  onMakeVideo,
  onStopAll,
  onChangeSettings,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const activeError = micError || audioError;
  const isDriving = settings.micActive || isPlayingFile;

  return (
    <CollapsibleCard
      title="LIP SYNC"
      icon={<Mic className="w-3.5 h-3.5 text-[#0891B2]" />}
      badge={
        <span
          className={`text-[9px] font-semibold px-1.5 py-0.5 rounded ${
            isDriving
              ? 'bg-[#ECFDF5] text-[#047857]'
              : 'bg-[#F1F5F9] text-[#475569]'
          }`}
          title="Browser audio-reactive lip sync using Web Audio RMS & speech-band energy"
        >
          {isDriving ? 'SYNCING' : 'AUDIO-REACTIVE'}
        </span>
      }
      defaultOpen
    >
      {/* MIC LIP-SYNC Toggle & Upload Audio */}
      <div className="grid grid-cols-2 gap-1.5">
        <button
          type="button"
          onClick={onToggleMic}
          disabled={micStatus === 'requesting'}
          className={`flex items-center justify-center gap-1.5 py-1.5 px-2 rounded text-[10px] font-semibold uppercase tracking-wide border transition-colors cursor-pointer ${
            settings.micActive
              ? 'bg-[#059669] border-[#059669] text-white'
              : 'bg-[#FFFFFF] hover:bg-[#F1F5F9] border-[#CBD5E1] text-[#0F172A]'
          }`}
          title="Toggle live microphone audio-reactive lip sync"
        >
          {settings.micActive ? <Mic className="w-3 h-3" /> : <MicOff className="w-3 h-3 text-[#64748B]" />}
          <span>{micStatus === 'requesting' ? 'WAIT…' : 'MIC LIP-SYNC'}</span>
        </button>

        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          className="flex items-center justify-center gap-1.5 py-1.5 px-2 rounded text-[10px] font-semibold uppercase tracking-wide bg-[#FFFFFF] hover:bg-[#F1F5F9] border border-[#CBD5E1] hover:border-[#0891B2]/70 text-[#0F172A] transition-colors cursor-pointer"
          title="Upload MP3, WAV, OGG, M4A, or WEBM audio file"
        >
          <Upload className="w-3 h-3 text-[#0891B2]" />
          <span>Upload Audio</span>
        </button>

        <input
          ref={fileInputRef}
          type="file"
          accept="audio/*,.mp3,.wav,.ogg,.m4a,.webm"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) onUploadAudio(f);
            e.target.value = '';
          }}
        />
      </div>

      {/* Selected Audio File Display */}
      <div className="rounded bg-[#FFFFFF] border border-[#E2E8F0] px-2 py-1.5 space-y-1">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 min-w-0">
            <FileAudio className="w-3.5 h-3.5 text-[#0891B2] shrink-0" />
            <span className="text-[10px] text-[#0F172A] truncate">
              {audioFile ? audioFile.name : 'No audio file selected'}
            </span>
          </div>
          {audioFile && (
            <span className="font-mono-num text-[9px] text-[#64748B] shrink-0">
              {formatDuration(currentTimeSec)} / {formatDuration(audioFile.durationSec)}
            </span>
          )}
        </div>

        {audioFile && (
          <div className="flex items-center justify-between text-[9px] text-[#64748B]">
            <span>{formatFileSize(audioFile.size)}</span>
            <span>{isPlayingFile ? 'Playing & driving mouth' : 'Ready'}</span>
          </div>
        )}

        {/* Live Audio Input Level Meter */}
        <div className="h-1.5 w-full rounded-full bg-[#E2E8F0] overflow-hidden">
          <div
            className="h-full bg-gradient-to-r from-[#0891B2] to-[#059669] transition-all duration-75"
            style={{ width: `${Math.round(audioLevel * 100)}%` }}
          />
        </div>
      </div>

      {/* Play | Pause | Make Video | Stop */}
      <div className="grid grid-cols-4 gap-1">
        <button
          type="button"
          onClick={onPlayAudio}
          disabled={!audioFile || isPlayingFile}
          className="flex items-center justify-center gap-1 py-1.5 px-1 rounded text-[10px] font-medium bg-[#FFFFFF] hover:bg-[#F1F5F9] border border-[#CBD5E1] text-[#0F172A] disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
          title="Play audio and animate mouth"
        >
          <Play className="w-3 h-3 text-[#059669]" />
          <span>Play</span>
        </button>

        <button
          type="button"
          onClick={onPauseAudio}
          disabled={!isPlayingFile}
          className="flex items-center justify-center gap-1 py-1.5 px-1 rounded text-[10px] font-medium bg-[#FFFFFF] hover:bg-[#F1F5F9] border border-[#CBD5E1] text-[#0F172A] disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
          title="Pause audio playback"
        >
          <Pause className="w-3 h-3 text-[#0891B2]" />
          <span>Pause</span>
        </button>

        <button
          type="button"
          onClick={onMakeVideo}
          disabled={!audioFile || !hasPhoto || isMakingVideo}
          className={`flex items-center justify-center gap-1 py-1.5 px-1 rounded text-[10px] font-semibold border transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
            isMakingVideo
              ? 'bg-[#EF4444] border-[#EF4444] text-white'
              : 'bg-[#ECFEFF] hover:bg-[#CFFAFE] border-[#0891B2]/50 text-[#0E7490]'
          }`}
          title="Play audio from start and record WebM video with synchronized audio"
        >
          <Video className="w-3 h-3" />
          <span>{isMakingVideo ? 'REC…' : 'Video'}</span>
        </button>

        <button
          type="button"
          onClick={onStopAll}
          disabled={!isDriving && !isMakingVideo}
          className="flex items-center justify-center gap-1 py-1.5 px-1 rounded text-[10px] font-medium bg-[#FFFFFF] hover:bg-[#FEF2F2] border border-[#CBD5E1] hover:border-[#EF4444]/60 text-[#0F172A] disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
          title="Stop lip-sync playback / microphone / video export"
        >
          <Square className="w-3 h-3 text-[#DC2626]" />
          <span>Stop</span>
        </button>
      </div>

      {activeError && (
        <div
          role="alert"
          className="text-[10px] text-[#DC2626] bg-[#FEF2F2] border border-[#EF4444]/40 rounded px-2 py-1 leading-snug"
        >
          {activeError}
        </div>
      )}

      <StudioSlider
        label="MOUTH SIZE"
        value={settings.mouthSize}
        min={0.3}
        max={2.0}
        step={0.05}
        decimals={2}
        onChange={(mouthSize) => onChangeSettings({ mouthSize })}
      />

      <StudioSlider
        label="MIC SENSITIVITY"
        value={settings.micSensitivity}
        min={0.2}
        max={3.0}
        step={0.1}
        decimals={1}
        onChange={(micSensitivity) => onChangeSettings({ micSensitivity })}
      />

      <p className="text-[9px] text-[#64748B] m-0 leading-snug">
        Uses browser Web Audio envelope analysis (audio-reactive lip sync). Pluggable{' '}
        <code className="text-[#475569]">AudioToVisemeAdapter</code> ready for phoneme engines.
      </p>
    </CollapsibleCard>
  );
};
