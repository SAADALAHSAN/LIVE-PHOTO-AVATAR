import React, { useEffect, useRef, useState } from 'react';
import { RotateCcw, Save, SlidersHorizontal, X } from 'lucide-react';
import {
  DEFAULT_FINE_TUNE_SETTINGS,
  type FineTuneSettings,
} from '../../types/controls';
import { StudioSlider } from '../common/StudioPrimitives';

interface FineTuneModalProps {
  isOpen: boolean;
  settings: FineTuneSettings;
  onChangeLive: (next: FineTuneSettings) => void;
  onSaveLocal: (next: FineTuneSettings) => void;
  onClose: () => void;
}

export const FineTuneModal: React.FC<FineTuneModalProps> = ({
  isOpen,
  settings,
  onChangeLive,
  onSaveLocal,
  onClose,
}) => {
  const initialSnapshotRef = useRef<FineTuneSettings>(settings);
  const [savedFeedback, setSavedFeedback] = useState(false);

  useEffect(() => {
    if (isOpen) {
      initialSnapshotRef.current = { ...settings };
      setSavedFeedback(false);
    }
    // Capture snapshot only when modal opens
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  if (!isOpen) return null;

  const update = (patch: Partial<FineTuneSettings>) => {
    onChangeLive({ ...settings, ...patch });
  };

  const handleCancel = () => {
    onChangeLive(initialSnapshotRef.current);
    onClose();
  };

  const handleSave = () => {
    onSaveLocal(settings);
    setSavedFeedback(true);
    setTimeout(() => {
      onClose();
    }, 300);
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/45 backdrop-blur-xs flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Fine-Tune Avatar Settings"
    >
      <div className="w-full max-w-2xl rounded-lg border border-[#CBD5E1] bg-[#FFFFFF] shadow-2xl overflow-hidden flex flex-col max-h-[88vh]">
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-2.5 bg-[#F8FAFC] border-b border-[#E2E8F0] shrink-0">
          <div className="flex items-center gap-2">
            <SlidersHorizontal className="w-4 h-4 text-[#0891B2]" />
            <h2 className="text-[13px] font-semibold text-[#0F172A] m-0">
              Fine-Tune Calibration & Deformation Settings
            </h2>
          </div>
          <button
            type="button"
            onClick={handleCancel}
            className="p-1 rounded hover:bg-[#E2E8F0] text-[#64748B] hover:text-[#0F172A] cursor-pointer"
            aria-label="Cancel fine-tune changes"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable 2-Column Grid */}
        <div className="p-4 grid grid-cols-1 md:grid-cols-2 gap-3 overflow-y-auto studio-scroll">
          {/* FACE */}
          <div className="rounded-md border border-[#E2E8F0] bg-[#F8FAFC] p-3 space-y-2.5">
            <h3 className="text-[11px] font-bold tracking-wider uppercase text-[#0E7490] m-0 border-b border-[#E2E8F0] pb-1">
              FACE
            </h3>
            <StudioSlider
              label="Face scale"
              value={settings.faceScale}
              min={0.85}
              max={1.15}
              step={0.01}
              onChange={(faceScale) => update({ faceScale })}
            />
            <StudioSlider
              label="Face position X"
              value={settings.facePosX}
              min={-0.1}
              max={0.1}
              step={0.005}
              decimals={3}
              onChange={(facePosX) => update({ facePosX })}
            />
            <StudioSlider
              label="Face position Y"
              value={settings.facePosY}
              min={-0.1}
              max={0.1}
              step={0.005}
              decimals={3}
              onChange={(facePosY) => update({ facePosY })}
            />
            <StudioSlider
              label="Facial deformation intensity"
              value={settings.deformIntensity}
              min={0.3}
              max={1.8}
              step={0.05}
              onChange={(deformIntensity) => update({ deformIntensity })}
            />
            <StudioSlider
              label="Head rotation sensitivity"
              value={settings.headRotationSensitivity}
              min={0.2}
              max={2.0}
              step={0.05}
              onChange={(headRotationSensitivity) =>
                update({ headRotationSensitivity })
              }
            />
          </div>

          {/* EYES */}
          <div className="rounded-md border border-[#E2E8F0] bg-[#F8FAFC] p-3 space-y-2.5">
            <h3 className="text-[11px] font-bold tracking-wider uppercase text-[#0E7490] m-0 border-b border-[#E2E8F0] pb-1">
              EYES
            </h3>
            <StudioSlider
              label="Eye movement intensity"
              value={settings.eyeMovementIntensity}
              min={0.2}
              max={2.0}
              step={0.05}
              onChange={(eyeMovementIntensity) => update({ eyeMovementIntensity })}
            />
            <StudioSlider
              label="Blink speed"
              value={settings.blinkSpeed}
              min={0.4}
              max={2.0}
              step={0.05}
              onChange={(blinkSpeed) => update({ blinkSpeed })}
            />
            <StudioSlider
              label="Blink frequency"
              value={settings.blinkFrequency}
              min={0.2}
              max={2.0}
              step={0.05}
              onChange={(blinkFrequency) => update({ blinkFrequency })}
            />

            <h3 className="text-[11px] font-bold tracking-wider uppercase text-[#0E7490] m-0 border-b border-[#E2E8F0] pb-1 pt-2">
              MOUTH
            </h3>
            <StudioSlider
              label="Mouth width"
              value={settings.mouthWidth}
              min={0.7}
              max={1.3}
              step={0.02}
              onChange={(mouthWidth) => update({ mouthWidth })}
            />
            <StudioSlider
              label="Mouth opening intensity"
              value={settings.mouthOpeningIntensity}
              min={0.3}
              max={1.8}
              step={0.05}
              onChange={(mouthOpeningIntensity) =>
                update({ mouthOpeningIntensity })
              }
            />
            <StudioSlider
              label="Lip movement sensitivity"
              value={settings.lipMovementSensitivity}
              min={0.3}
              max={2.0}
              step={0.05}
              onChange={(lipMovementSensitivity) =>
                update({ lipMovementSensitivity })
              }
            />
          </div>

          {/* ANIMATION */}
          <div className="rounded-md border border-[#E2E8F0] bg-[#F8FAFC] p-3 space-y-2.5 md:col-span-2">
            <h3 className="text-[11px] font-bold tracking-wider uppercase text-[#0E7490] m-0 border-b border-[#E2E8F0] pb-1">
              ANIMATION & ENGINE
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <StudioSlider
                label="Transition speed"
                value={settings.transitionSpeed}
                min={0.3}
                max={2.0}
                step={0.05}
                onChange={(transitionSpeed) => update({ transitionSpeed })}
              />
              <StudioSlider
                label="Smoothing"
                value={settings.smoothing}
                min={0.0}
                max={0.95}
                step={0.05}
                onChange={(smoothing) => update({ smoothing })}
              />
              <StudioSlider
                label="Idle intensity"
                value={settings.idleIntensity}
                min={0.0}
                max={2.0}
                step={0.05}
                onChange={(idleIntensity) => update({ idleIntensity })}
              />
            </div>
            <p className="text-[10px] text-[#475569] m-0 pt-1">
              Engine: <strong className="text-[#0F172A]">Local Three.js 3D Volumetric Engine</strong>{' '}
              (foreground segmentation + background inpainting + 3D head/oral mesh in-browser). An
              adapter interface is also included for an optional self-hosted LivePortrait GPU
              backend (requires explicit user opt-in).
            </p>
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between gap-2 px-4 py-2.5 bg-[#F8FAFC] border-t border-[#E2E8F0] shrink-0">
          <button
            type="button"
            onClick={() => onChangeLive({ ...DEFAULT_FINE_TUNE_SETTINGS })}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded text-[11px] font-medium bg-[#FFFFFF] hover:bg-[#F1F5F9] border border-[#CBD5E1] text-[#0F172A] cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5 text-[#64748B]" />
            <span>Restore Defaults</span>
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleCancel}
              className="px-3 py-1.5 rounded text-[11px] font-medium bg-[#FFFFFF] hover:bg-[#F1F5F9] border border-[#CBD5E1] text-[#475569] hover:text-[#0F172A] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleSave}
              className="flex items-center gap-1.5 px-3.5 py-1.5 rounded text-[11px] font-semibold bg-[#059669] hover:bg-[#047857] text-white cursor-pointer"
            >
              <Save className="w-3.5 h-3.5" />
              <span>{savedFeedback ? 'Saved!' : 'Save Settings Locally'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
