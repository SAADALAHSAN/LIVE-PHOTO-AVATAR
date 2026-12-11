import React from 'react';
import { Camera, Crosshair, Play, Settings2, Square } from 'lucide-react';
import type { CameraStatus } from '../../hooks/useWebcam';
import type { WebcamCalibrationData } from '../../types/animation';
import type { CameraControlSettings } from '../../types/controls';
import { CollapsibleCard, StudioSlider } from '../common/StudioPrimitives';

interface CameraControlsProps {
  videoRef: React.RefObject<HTMLVideoElement | null>;
  cameraStatus: CameraStatus;
  cameraError: string | null;
  trackingError: string | null;
  initializingTracker: boolean;
  faceDetected: boolean;
  calibration: WebcamCalibrationData | null;
  settings: CameraControlSettings;
  hasPhoto: boolean;
  onSetup: () => void;
  onToggleLive: () => void;
  onCalibrate: () => void;
  onChangeSettings: (patch: Partial<CameraControlSettings>) => void;
}

export const CameraControls: React.FC<CameraControlsProps> = ({
  videoRef,
  cameraStatus,
  cameraError,
  trackingError,
  initializingTracker,
  faceDetected,
  calibration,
  settings,
  hasPhoto,
  onSetup,
  onToggleLive,
  onCalibrate,
  onChangeSettings,
}) => {
  const isLive = cameraStatus === 'live';
  const isReady = cameraStatus === 'ready' || isLive;
  const activeError = cameraError || trackingError;

  return (
    <CollapsibleCard
      title="LIVE CAMERA"
      icon={<Camera className="w-3.5 h-3.5 text-[#0891B2]" />}
      badge={
        isLive ? (
          <span
            className={`text-[9px] font-semibold px-1.5 py-0.5 rounded ${
              faceDetected
                ? 'bg-[#ECFDF5] text-[#047857]'
                : 'bg-[#FEF3C7] text-[#B45309]'
            }`}
          >
            {initializingTracker
              ? 'INIT…'
              : faceDetected
                ? 'TRACKING'
                : 'NO FACE'}
          </span>
        ) : undefined
      }
      defaultOpen
    >
      {/* Prominent 3 Action Buttons: SETUP, START LIVE / STOP LIVE, CALIBRATE */}
      <div className="grid grid-cols-3 gap-1.5">
        <button
          type="button"
          onClick={onSetup}
          disabled={cameraStatus === 'requesting'}
          className="flex items-center justify-center gap-1 py-1.5 px-1.5 rounded text-[10px] font-semibold uppercase tracking-wide bg-[#FFFFFF] hover:bg-[#F1F5F9] border border-[#CBD5E1] text-[#0F172A] disabled:opacity-50 transition-colors cursor-pointer"
          title="Check webcam availability, request camera permission, and initialize face tracking"
        >
          <Settings2 className="w-3 h-3 text-[#0891B2]" />
          <span>{cameraStatus === 'requesting' ? 'WAIT…' : 'SETUP'}</span>
        </button>

        <button
          type="button"
          onClick={onToggleLive}
          className={`flex items-center justify-center gap-1 py-1.5 px-1.5 rounded text-[10px] font-semibold uppercase tracking-wide transition-colors cursor-pointer ${
            isLive
              ? 'bg-[#EF4444] hover:bg-[#DC2626] text-white'
              : 'bg-[#059669] hover:bg-[#047857] text-white'
          }`}
          title={isLive ? 'Stop live webcam tracking' : 'Start real-time webcam face tracking'}
        >
          {isLive ? <Square className="w-3 h-3 fill-current" /> : <Play className="w-3 h-3 fill-current" />}
          <span>{isLive ? 'STOP LIVE' : 'START LIVE'}</span>
        </button>

        <button
          type="button"
          onClick={onCalibrate}
          disabled={!isLive || !faceDetected}
          className={`flex items-center justify-center gap-1 py-1.5 px-1.5 rounded text-[10px] font-semibold uppercase tracking-wide border transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
            calibration
              ? 'bg-[#ECFEFF] border-[#0891B2] text-[#0E7490]'
              : 'bg-[#FFFFFF] hover:bg-[#F1F5F9] border-[#CBD5E1] text-[#0F172A]'
          }`}
          title="Capture your neutral facial pose and blendshapes as zero reference"
        >
          <Crosshair className="w-3 h-3" />
          <span>CALIBRATE</span>
        </button>
      </div>

      {/* Live Webcam Video Feed */}
      <div
        className={`relative rounded overflow-hidden border border-[#CBD5E1] bg-[#E2E8F0] transition-all ${
          isReady ? 'h-24 opacity-100' : 'h-0 opacity-0 border-0'
        }`}
      >
        <video
          ref={videoRef}
          muted
          playsInline
          autoPlay
          className={`w-full h-full object-cover ${settings.mirror ? 'scale-x-[-1]' : ''}`}
        />
        {isReady && (
          <div className="absolute bottom-1 left-1.5 right-1.5 flex items-center justify-between text-[9px] px-1.5 py-0.5 rounded bg-white/90 border border-[#E2E8F0] text-[#0F172A]">
            <span>{isLive ? (faceDetected ? 'Face Locked' : 'Look at camera') : 'Camera Ready'}</span>
            {calibration && <span className="text-[#0E7490] font-semibold">Calibrated</span>}
          </div>
        )}
      </div>

      {!hasPhoto && isLive && (
        <div className="text-[10px] text-[#B45309] bg-[#FEF3C7] border border-[#F59E0B]/40 rounded px-2 py-1">
          Upload a portrait photo to see your live movements drive the avatar.
        </div>
      )}

      {activeError && (
        <div
          role="alert"
          className="text-[10px] text-[#DC2626] bg-[#FEF2F2] border border-[#EF4444]/40 rounded px-2 py-1.5 leading-snug"
        >
          {activeError}
        </div>
      )}

      {/* MIRROR Checkbox */}
      <label className="flex items-center justify-between gap-2 pt-0.5 cursor-pointer">
        <div>
          <span className="text-[11px] font-medium text-[#0F172A] uppercase tracking-wide">
            MIRROR
          </span>
          <p className="font-bn text-[10px] text-[#64748B] m-0">
            ক্যামেরা ইনপুট আয়নার মতো উল্টে দেখাবে
          </p>
        </div>
        <input
          type="checkbox"
          checked={settings.mirror}
          onChange={(e) => onChangeSettings({ mirror: e.target.checked })}
          className="w-3.5 h-3.5 accent-[#0891B2] rounded cursor-pointer"
        />
      </label>

      <StudioSlider
        label="SMOOTHNESS"
        value={settings.smoothness}
        min={0}
        max={1}
        step={0.01}
        decimals={2}
        helperBn="নড়াচড়া মসৃণ ও ঝাঁকুনিমুক্ত করে (0 = তাৎক্ষণিক)"
        tooltip="Temporal damping applied to webcam tracking frames (0 = instant, 1 = heaviest smoothing)"
        onChange={(smoothness) => onChangeSettings({ smoothness })}
      />

      <StudioSlider
        label="MOTION STRENGTH"
        value={settings.motionStrength}
        min={0}
        max={2}
        step={0.01}
        decimals={2}
        helperBn="মুখ ও মাথার নড়াচড়ার তীব্রতা নিয়ন্ত্রণ করে"
        tooltip="Multiplier for webcam head rotation and facial expression amplitude"
        onChange={(motionStrength) => onChangeSettings({ motionStrength })}
      />

      <StudioSlider
        label="MAX HEAD TURN"
        value={settings.maxHeadTurn}
        min={0}
        max={60}
        step={1}
        decimals={0}
        unit="°"
        helperBn="অস্বাভাবিক বিকৃতি এড়াতে মাথা ঘোরার সর্বোচ্চ সীমা"
        tooltip="Maximum head rotation angle to prevent unrealistic distortion"
        onChange={(maxHeadTurn) => onChangeSettings({ maxHeadTurn })}
      />

      <StudioSlider
        label="BODY FOLLOW"
        value={settings.bodyFollow}
        min={0}
        max={1}
        step={0.01}
        decimals={2}
        helperBn="মাথার সাথে গলা ও কাঁধের স্বাভাবিক সাড়া"
        tooltip="How much the neck and shoulders gently follow head translation"
        onChange={(bodyFollow) => onChangeSettings({ bodyFollow })}
      />
    </CollapsibleCard>
  );
};
