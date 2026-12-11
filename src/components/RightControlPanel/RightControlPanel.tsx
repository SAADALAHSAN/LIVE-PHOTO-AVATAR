import React from 'react';
import type { LoadedAudioFileInfo } from '../../hooks/useAudioAnalysis';
import type { EmotionPresetId } from '../../types/animation';
import type {
  AnimationControlSettings,
  LipSyncSettings,
  MouthControlSettings,
} from '../../types/controls';
import { Animations } from '../Animations/Animations';
import { Emotions } from '../Emotions/Emotions';
import { FacialControls } from '../FacialControls/FacialControls';
import { LipSync } from '../LipSync/LipSync';

interface RightControlPanelProps {
  mouthSettings: MouthControlSettings;
  activeEmotion: EmotionPresetId;
  lipSyncSettings: LipSyncSettings;
  animationSettings: AnimationControlSettings;
  micStatus: 'idle' | 'requesting' | 'active' | 'denied' | 'error';
  micError: string | null;
  audioFile: LoadedAudioFileInfo | null;
  isPlayingFile: boolean;
  currentTimeSec: number;
  audioError: string | null;
  audioLevel: number;
  isMakingVideo: boolean;
  hasPhoto: boolean;
  onTriggerEye: (type: 'openWide' | 'blink' | 'leftWink' | 'rightWink') => void;
  onChangeMouthSettings: (patch: Partial<MouthControlSettings>) => void;
  onSelectEmotion: (emotion: EmotionPresetId) => void;
  onToggleMic: () => void;
  onUploadAudio: (file: File) => void;
  onPlayAudio: () => void;
  onPauseAudio: () => void;
  onMakeVideo: () => void;
  onStopLipSync: () => void;
  onChangeLipSyncSettings: (patch: Partial<LipSyncSettings>) => void;
  onChangeAnimationSettings: (patch: Partial<AnimationControlSettings>) => void;
}

export const RightControlPanel: React.FC<RightControlPanelProps> = ({
  mouthSettings,
  activeEmotion,
  lipSyncSettings,
  animationSettings,
  micStatus,
  micError,
  audioFile,
  isPlayingFile,
  currentTimeSec,
  audioError,
  audioLevel,
  isMakingVideo,
  hasPhoto,
  onTriggerEye,
  onChangeMouthSettings,
  onSelectEmotion,
  onToggleMic,
  onUploadAudio,
  onPlayAudio,
  onPauseAudio,
  onMakeVideo,
  onStopLipSync,
  onChangeLipSyncSettings,
  onChangeAnimationSettings,
}) => {
  return (
    <aside className="w-full lg:w-[276px] xl:w-[292px] shrink-0 bg-[#FFFFFF] border-t lg:border-t-0 lg:border-l border-[#E2E8F0] p-2 space-y-2 overflow-y-auto studio-scroll">
      <FacialControls
        mouthSettings={mouthSettings}
        onTriggerEye={onTriggerEye}
        onChangeMouthSettings={onChangeMouthSettings}
      />

      <Emotions activeEmotion={activeEmotion} onSelectEmotion={onSelectEmotion} />

      <LipSync
        settings={lipSyncSettings}
        micStatus={micStatus}
        micError={micError}
        audioFile={audioFile}
        isPlayingFile={isPlayingFile}
        currentTimeSec={currentTimeSec}
        audioError={audioError}
        audioLevel={audioLevel}
        isMakingVideo={isMakingVideo}
        hasPhoto={hasPhoto}
        onToggleMic={onToggleMic}
        onUploadAudio={onUploadAudio}
        onPlayAudio={onPlayAudio}
        onPauseAudio={onPauseAudio}
        onMakeVideo={onMakeVideo}
        onStopAll={onStopLipSync}
        onChangeSettings={onChangeLipSyncSettings}
      />

      <Animations
        settings={animationSettings}
        onChange={onChangeAnimationSettings}
      />
    </aside>
  );
};
