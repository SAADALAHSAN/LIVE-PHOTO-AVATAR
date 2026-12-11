import React from 'react';
import { Clapperboard, Square } from 'lucide-react';
import type { AnimationPresetId } from '../../types/animation';
import type { AnimationControlSettings } from '../../types/controls';
import { CollapsibleCard, StudioSlider } from '../common/StudioPrimitives';

interface AnimationsProps {
  settings: AnimationControlSettings;
  onChange: (patch: Partial<AnimationControlSettings>) => void;
}

const ANIMATION_PRESETS: Array<{ id: Exclude<AnimationPresetId, 'none'>; label: string }> = [
  { id: 'nod', label: 'Nod' },
  { id: 'shake', label: 'Shake' },
  { id: 'lookAround', label: 'Look Around' },
  { id: 'talk', label: 'Talk' },
];

export const Animations: React.FC<AnimationsProps> = ({ settings, onChange }) => {
  return (
    <CollapsibleCard
      title="ANIMATIONS"
      icon={<Clapperboard className="w-3.5 h-3.5 text-[#0891B2]" />}
      badge={
        settings.activePreset !== 'none' ? (
          <span className="text-[9px] uppercase font-semibold px-1.5 py-0.5 rounded bg-[#ECFDF5] text-[#047857]">
            {settings.activePreset}
          </span>
        ) : undefined
      }
      defaultOpen
    >
      <div className="grid grid-cols-2 gap-1.5">
        {ANIMATION_PRESETS.map((preset) => {
          const active = settings.activePreset === preset.id;
          return (
            <button
              key={preset.id}
              type="button"
              onClick={() =>
                onChange({ activePreset: active ? 'none' : preset.id })
              }
              className={`py-1.5 px-2 rounded text-[11px] font-medium border transition-colors cursor-pointer ${
                active
                  ? 'bg-[#059669] border-[#059669] text-white font-semibold'
                  : 'bg-[#FFFFFF] hover:bg-[#F1F5F9] border-[#CBD5E1] hover:border-[#0891B2]/70 text-[#0F172A]'
              }`}
            >
              {preset.label}
            </button>
          );
        })}
      </div>

      <button
        type="button"
        disabled={settings.activePreset === 'none'}
        onClick={() => onChange({ activePreset: 'none' })}
        className="w-full flex items-center justify-center gap-1.5 py-1.5 px-2 rounded text-[11px] font-medium bg-[#FFFFFF] hover:bg-[#FEF2F2] border border-[#CBD5E1] hover:border-[#EF4444]/60 text-[#0F172A] disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed transition-colors"
      >
        <Square className="w-3 h-3 text-[#DC2626]" />
        <span>Stop</span>
      </button>

      <StudioSlider
        label="Animation speed"
        value={settings.speed}
        min={0.3}
        max={2.0}
        step={0.05}
        decimals={2}
        onChange={(speed) => onChange({ speed })}
      />
      <StudioSlider
        label="Animation intensity"
        value={settings.intensity}
        min={0.0}
        max={2.0}
        step={0.05}
        decimals={2}
        onChange={(intensity) => onChange({ intensity })}
      />
    </CollapsibleCard>
  );
};
