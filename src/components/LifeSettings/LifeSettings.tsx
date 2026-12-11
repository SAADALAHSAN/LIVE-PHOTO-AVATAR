import React from 'react';
import { HeartPulse } from 'lucide-react';
import type { LifeSettings } from '../../types/controls';
import { CollapsibleCard, StudioSlider, StudioToggle } from '../common/StudioPrimitives';

interface LifeSettingsProps {
  settings: LifeSettings;
  onChange: (patch: Partial<LifeSettings>) => void;
}

export const LifeSettingsPanel: React.FC<LifeSettingsProps> = ({ settings, onChange }) => {
  return (
    <CollapsibleCard
      title="LIFE / SETTINGS"
      icon={<HeartPulse className="w-3.5 h-3.5 text-[#059669]" />}
      badge={
        <span
          className={`text-[9px] font-semibold px-1.5 py-0.5 rounded ${
            settings.aliveMode
              ? 'bg-[#ECFDF5] text-[#047857]'
              : 'bg-[#F1F5F9] text-[#64748B]'
          }`}
        >
          {settings.aliveMode ? 'ALIVE' : 'STILL'}
        </span>
      }
      defaultOpen
    >
      <div className="space-y-1">
        <StudioToggle
          label="Alive Mode"
          checked={settings.aliveMode}
          helperText="Subtle organic life when camera is idle"
          onChange={(aliveMode) => onChange({ aliveMode })}
        />
        <StudioToggle
          label="Idle movement"
          checked={settings.idleMovement}
          onChange={(idleMovement) => onChange({ idleMovement })}
        />
        <StudioToggle
          label="Natural blinking"
          checked={settings.naturalBlinking}
          onChange={(naturalBlinking) => onChange({ naturalBlinking })}
        />
        <StudioToggle
          label="Automatic micro-expression"
          checked={settings.microExpressions}
          onChange={(microExpressions) => onChange({ microExpressions })}
        />
        <StudioToggle
          label="Breathing-style movement"
          checked={settings.breathingMovement}
          onChange={(breathingMovement) => onChange({ breathingMovement })}
        />
      </div>

      <div className="pt-1 border-t border-[#E2E8F0] space-y-2">
        <StudioSlider
          label="Animation intensity"
          value={settings.animationIntensity}
          min={0}
          max={2}
          step={0.05}
          decimals={2}
          onChange={(animationIntensity) => onChange({ animationIntensity })}
        />
        <StudioSlider
          label="Idle movement speed"
          value={settings.idleMovementSpeed}
          min={0.2}
          max={2}
          step={0.05}
          decimals={2}
          onChange={(idleMovementSpeed) => onChange({ idleMovementSpeed })}
        />
      </div>
    </CollapsibleCard>
  );
};
