import React from 'react';
import { Eye, MessageSquare } from 'lucide-react';
import type { MouthControlSettings } from '../../types/controls';
import { CollapsibleCard, StudioSlider } from '../common/StudioPrimitives';

interface FacialControlsProps {
  mouthSettings: MouthControlSettings;
  onTriggerEye: (type: 'openWide' | 'blink' | 'leftWink' | 'rightWink') => void;
  onChangeMouthSettings: (patch: Partial<MouthControlSettings>) => void;
}

export const FacialControls: React.FC<FacialControlsProps> = ({
  mouthSettings,
  onTriggerEye,
  onChangeMouthSettings,
}) => {
  const eyeBtnCls =
    'py-1.5 px-2 rounded text-[11px] font-medium bg-[#FFFFFF] hover:bg-[#F1F5F9] active:bg-[#ECFEFF] border border-[#CBD5E1] hover:border-[#0891B2]/70 text-[#0F172A] transition-colors cursor-pointer';

  return (
    <div className="space-y-2">
      {/* EYES Card */}
      <CollapsibleCard
        title="EYES"
        icon={<Eye className="w-3.5 h-3.5 text-[#0891B2]" />}
        defaultOpen
      >
        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            className={eyeBtnCls}
            onClick={() => onTriggerEye('openWide')}
            title="Widen both eyes momentarily"
          >
            Eye Open
          </button>
          <button
            type="button"
            className={eyeBtnCls}
            onClick={() => onTriggerEye('blink')}
            title="Trigger a natural double-eye blink"
          >
            Blink
          </button>
          <button
            type="button"
            className={eyeBtnCls}
            onClick={() => onTriggerEye('leftWink')}
            title="Wink left eye"
          >
            Left Wink
          </button>
          <button
            type="button"
            className={eyeBtnCls}
            onClick={() => onTriggerEye('rightWink')}
            title="Wink right eye"
          >
            Right Wink
          </button>
        </div>
      </CollapsibleCard>

      {/* MOUTH Card */}
      <CollapsibleCard
        title="MOUTH"
        icon={<MessageSquare className="w-3.5 h-3.5 text-[#0891B2]" />}
        badge={
          mouthSettings.manualOpenState !== 'neutral' ? (
            <span className="text-[9px] uppercase font-semibold px-1.5 py-0.5 rounded bg-[#ECFEFF] text-[#0E7490]">
              {mouthSettings.manualOpenState}
            </span>
          ) : undefined
        }
        defaultOpen
      >
        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            onClick={() =>
              onChangeMouthSettings({
                manualOpenState:
                  mouthSettings.manualOpenState === 'open' ? 'neutral' : 'open',
              })
            }
            className={`py-1.5 px-2 rounded text-[11px] font-medium border transition-colors cursor-pointer ${
              mouthSettings.manualOpenState === 'open'
                ? 'bg-[#0891B2] border-[#0891B2] text-white font-semibold'
                : 'bg-[#FFFFFF] hover:bg-[#F1F5F9] border-[#CBD5E1] text-[#0F172A]'
            }`}
            title="Open the avatar's mouth (click again to release)"
          >
            Mouth Open
          </button>

          <button
            type="button"
            onClick={() =>
              onChangeMouthSettings({
                manualOpenState:
                  mouthSettings.manualOpenState === 'closed' ? 'neutral' : 'closed',
              })
            }
            className={`py-1.5 px-2 rounded text-[11px] font-medium border transition-colors cursor-pointer ${
              mouthSettings.manualOpenState === 'closed'
                ? 'bg-[#0891B2] border-[#0891B2] text-white font-semibold'
                : 'bg-[#FFFFFF] hover:bg-[#F1F5F9] border-[#CBD5E1] text-[#0F172A]'
            }`}
            title="Hold mouth closed (click again to release)"
          >
            Mouth Close
          </button>
        </div>

        <StudioSlider
          label="Mouth size"
          value={mouthSettings.mouthSize}
          min={0.6}
          max={1.5}
          step={0.02}
          decimals={2}
          onChange={(mouthSize) => onChangeMouthSettings({ mouthSize })}
        />
        <StudioSlider
          label="Mouth movement intensity"
          value={mouthSettings.mouthIntensity}
          min={0}
          max={2}
          step={0.05}
          decimals={2}
          onChange={(mouthIntensity) => onChangeMouthSettings({ mouthIntensity })}
        />
        <StudioSlider
          label="Mouth animation speed"
          value={mouthSettings.mouthSpeed}
          min={0.3}
          max={2}
          step={0.05}
          decimals={2}
          onChange={(mouthSpeed) => onChangeMouthSettings({ mouthSpeed })}
        />
      </CollapsibleCard>
    </div>
  );
};
