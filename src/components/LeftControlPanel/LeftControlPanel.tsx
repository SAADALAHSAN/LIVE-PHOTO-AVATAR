import React from 'react';
import type { CameraStatus } from '../../hooks/useWebcam';
import type { WebcamCalibrationData } from '../../types/animation';
import type {
  CameraControlSettings,
  LifeSettings,
  ManualHeadSettings,
} from '../../types/controls';
import { CameraControls } from '../CameraControls/CameraControls';
import { HeadControls } from '../HeadControls/HeadControls';
import { LifeSettingsPanel } from '../LifeSettings/LifeSettings';

interface LeftControlPanelProps {
  videoRef: React.RefObject<HTMLVideoElement | null>;
  cameraStatus: CameraStatus;
  cameraError: string | null;
  trackingError: string | null;
  initializingTracker: boolean;
  faceDetected: boolean;
  calibration: WebcamCalibrationData | null;
  cameraSettings: CameraControlSettings;
  manualHead: ManualHeadSettings;
  lifeSettings: LifeSettings;
  zoom: number;
  hasPhoto: boolean;
  onSetupCamera: () => void;
  onToggleLive: () => void;
  onCalibrate: () => void;
  onChangeCameraSettings: (patch: Partial<CameraControlSettings>) => void;
  onChangeManualHead: (updater: (prev: ManualHeadSettings) => ManualHeadSettings) => void;
  onCenterHead: () => void;
  onChangeZoom: (deltaOrValue: number, isAbsolute?: boolean) => void;
  onResetHeadAndZoom: () => void;
  onChangeLifeSettings: (patch: Partial<LifeSettings>) => void;
}

export const LeftControlPanel: React.FC<LeftControlPanelProps> = ({
  videoRef,
  cameraStatus,
  cameraError,
  trackingError,
  initializingTracker,
  faceDetected,
  calibration,
  cameraSettings,
  manualHead,
  lifeSettings,
  zoom,
  hasPhoto,
  onSetupCamera,
  onToggleLive,
  onCalibrate,
  onChangeCameraSettings,
  onChangeManualHead,
  onCenterHead,
  onChangeZoom,
  onResetHeadAndZoom,
  onChangeLifeSettings,
}) => {
  return (
    <aside className="w-full lg:w-[276px] xl:w-[292px] shrink-0 bg-[#FFFFFF] border-b lg:border-b-0 lg:border-r border-[#E2E8F0] p-2 space-y-2 overflow-y-auto studio-scroll">
      <CameraControls
        videoRef={videoRef}
        cameraStatus={cameraStatus}
        cameraError={cameraError}
        trackingError={trackingError}
        initializingTracker={initializingTracker}
        faceDetected={faceDetected}
        calibration={calibration}
        settings={cameraSettings}
        hasPhoto={hasPhoto}
        onSetup={onSetupCamera}
        onToggleLive={onToggleLive}
        onCalibrate={onCalibrate}
        onChangeSettings={onChangeCameraSettings}
      />

      <HeadControls
        manualHead={manualHead}
        zoom={zoom}
        onChangeManualHead={onChangeManualHead}
        onCenterHead={onCenterHead}
        onChangeZoom={onChangeZoom}
        onResetAll={onResetHeadAndZoom}
      />

      <LifeSettingsPanel settings={lifeSettings} onChange={onChangeLifeSettings} />
    </aside>
  );
};
