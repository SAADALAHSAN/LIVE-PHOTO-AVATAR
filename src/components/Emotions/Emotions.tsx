import React from 'react';
import { Smile } from 'lucide-react';
import type { EmotionPresetId } from '../../types/animation';
import { CollapsibleCard } from '../common/StudioPrimitives';

interface EmotionsProps {
  activeEmotion: EmotionPresetId;
  onSelectEmotion: (emotion: EmotionPresetId) => void;
}

const EMOTION_OPTIONS: Array<{ id: EmotionPresetId; label: string; hint: string }> = [
  { id: 'smile', label: 'Smile', hint: 'Raise mouth corners & soft cheek lift' },
  { id: 'laugh', label: 'Laugh', hint: 'Wide smile, open mouth & lively bounce' },
  { id: 'sad', label: 'Sad', hint: 'Lower mouth corners & drooping brows' },
  { id: 'angry', label: 'Angry', hint: 'Furrowed brows & firm jawline' },
  { id: 'surprise', label: 'Surprise', hint: 'Raised eyebrows & open mouth' },
  { id: 'shocked', label: 'Shocked', hint: 'Wide eyes & wide open mouth' },
  { id: 'thinking', label: 'Thinking', hint: 'Subtle head tilt & asymmetric brow' },
  { id: 'shy', label: 'Shy', hint: 'Gentle smile & downward head tilt' },
];

export const Emotions: React.FC<EmotionsProps> = ({ activeEmotion, onSelectEmotion }) => {
  return (
    <CollapsibleCard
      title="EMOTIONS"
      icon={<Smile className="w-3.5 h-3.5 text-[#0891B2]" />}
      badge={
        activeEmotion !== 'neutral' ? (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onSelectEmotion('neutral');
            }}
            className="text-[9px] uppercase font-semibold px-1.5 py-0.5 rounded bg-[#ECFEFF] text-[#0E7490] hover:bg-[#CFFAFE] cursor-pointer"
            title="Clear active emotion back to neutral"
          >
            {activeEmotion} ×
          </button>
        ) : undefined
      }
      defaultOpen
    >
      <div className="grid grid-cols-2 gap-1.5">
        {EMOTION_OPTIONS.map((emo) => {
          const isActive = activeEmotion === emo.id;
          return (
            <button
              key={emo.id}
              type="button"
              onClick={() => onSelectEmotion(isActive ? 'neutral' : emo.id)}
              title={emo.hint}
              className={`py-1.5 px-2 rounded text-[11px] font-medium border transition-all cursor-pointer text-center ${
                isActive
                  ? 'bg-[#0891B2] border-[#0891B2] text-white font-semibold shadow-2xs'
                  : 'bg-[#FFFFFF] hover:bg-[#F1F5F9] border-[#CBD5E1] hover:border-[#0891B2]/60 text-[#0F172A]'
              }`}
            >
              {emo.label}
            </button>
          );
        })}
      </div>
    </CollapsibleCard>
  );
};
