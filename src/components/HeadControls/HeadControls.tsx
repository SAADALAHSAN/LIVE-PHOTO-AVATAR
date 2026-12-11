import React, { useCallback, useEffect, useRef } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Crosshair,
  Move,
  RotateCcw,
  RotateCw,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type { ManualHeadSettings } from '../../types/controls';
import { CollapsibleCard } from '../common/StudioPrimitives';

interface HeadControlsProps {
  manualHead: ManualHeadSettings;
  zoom: number;
  onChangeManualHead: (updater: (prev: ManualHeadSettings) => ManualHeadSettings) => void;
  onCenterHead: () => void;
  onChangeZoom: (deltaOrValue: number, isAbsolute?: boolean) => void;
  onResetAll: () => void;
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

export const HeadControls: React.FC<HeadControlsProps> = ({
  manualHead,
  zoom,
  onChangeManualHead,
  onCenterHead,
  onChangeZoom,
  onResetAll,
}) => {
  const holdIntervalRef = useRef<number | null>(null);

  const stopHold = useCallback(() => {
    if (holdIntervalRef.current !== null) {
      window.clearInterval(holdIntervalRef.current);
      holdIntervalRef.current = null;
    }
  }, []);

  useEffect(() => stopHold, [stopHold]);

  const startHoldAction = (applyStep: () => void) => {
    stopHold();
    applyStep();
    holdIntervalRef.current = window.setInterval(applyStep, 45);
  };

  const nudge = (patch: Partial<ManualHeadSettings>) => {
    onChangeManualHead((prev) => ({
      yawOffset: clamp(prev.yawOffset + (patch.yawOffset ?? 0), -45, 45),
      pitchOffset: clamp(prev.pitchOffset + (patch.pitchOffset ?? 0), -32, 32),
      rollOffset: clamp(prev.rollOffset + (patch.rollOffset ?? 0), -32, 32),
      xOffset: clamp(prev.xOffset + (patch.xOffset ?? 0), -0.18, 0.18),
      yOffset: clamp(prev.yOffset + (patch.yOffset ?? 0), -0.18, 0.18),
    }));
  };

  const btnCls =
    'flex items-center justify-center gap-1 py-1.5 px-1 rounded text-[10px] font-medium bg-[#FFFFFF] hover:bg-[#F1F5F9] active:bg-[#ECFEFF] border border-[#CBD5E1] hover:border-[#0891B2]/70 text-[#0F172A] transition-colors cursor-pointer select-none';

  const hasOffset =
    Math.abs(manualHead.yawOffset) > 0.1 ||
    Math.abs(manualHead.pitchOffset) > 0.1 ||
    Math.abs(manualHead.rollOffset) > 0.1 ||
    Math.abs(manualHead.xOffset) > 0.002 ||
    Math.abs(manualHead.yOffset) > 0.002;

  return (
    <CollapsibleCard
      title="HEAD"
      icon={<Move className="w-3.5 h-3.5 text-[#0891B2]" />}
      badge={
        hasOffset ? (
          <span className="font-mono-num text-[9px] text-[#0E7490] font-semibold">
            {Math.round(manualHead.yawOffset)}°/{Math.round(manualHead.pitchOffset)}°
          </span>
        ) : undefined
      }
      defaultOpen
    >
      {/* Row 1: Tilt Left | Up | Tilt Right */}
      <div className="grid grid-cols-3 gap-1.5">
        <button
          type="button"
          className={btnCls}
          onMouseDown={() => startHoldAction(() => nudge({ rollOffset: -3.2 }))}
          onMouseUp={stopHold}
          onMouseLeave={stopHold}
          onTouchStart={() => startHoldAction(() => nudge({ rollOffset: -3.2 }))}
          onTouchEnd={stopHold}
          title="Tilt head left (hold for continuous tilt)"
        >
          <RotateCcw className="w-3 h-3 text-[#0891B2]" />
          <span>Tilt Left</span>
        </button>

        <button
          type="button"
          className={btnCls}
          onMouseDown={() => startHoldAction(() => nudge({ pitchOffset: -3.2, yOffset: -0.005 }))}
          onMouseUp={stopHold}
          onMouseLeave={stopHold}
          onTouchStart={() => startHoldAction(() => nudge({ pitchOffset: -3.2, yOffset: -0.005 }))}
          onTouchEnd={stopHold}
          title="Move head up"
        >
          <ArrowUp className="w-3 h-3 text-[#0891B2]" />
          <span>Up</span>
        </button>

        <button
          type="button"
          className={btnCls}
          onMouseDown={() => startHoldAction(() => nudge({ rollOffset: 3.2 }))}
          onMouseUp={stopHold}
          onMouseLeave={stopHold}
          onTouchStart={() => startHoldAction(() => nudge({ rollOffset: 3.2 }))}
          onTouchEnd={stopHold}
          title="Tilt head right"
        >
          <span>Tilt Right</span>
          <RotateCw className="w-3 h-3 text-[#0891B2]" />
        </button>
      </div>

      {/* Row 2: Left | Center | Right */}
      <div className="grid grid-cols-3 gap-1.5">
        <button
          type="button"
          className={btnCls}
          onMouseDown={() => startHoldAction(() => nudge({ yawOffset: -4.8, xOffset: -0.006 }))}
          onMouseUp={stopHold}
          onMouseLeave={stopHold}
          onTouchStart={() => startHoldAction(() => nudge({ yawOffset: -4.8, xOffset: -0.006 }))}
          onTouchEnd={stopHold}
          title="Turn head left"
        >
          <ArrowLeft className="w-3 h-3 text-[#0891B2]" />
          <span>Left</span>
        </button>

        <button
          type="button"
          className={`${btnCls} border-[#0891B2]/50 bg-[#ECFEFF]/50`}
          onClick={onCenterHead}
          title="Return head to neutral center position"
        >
          <Crosshair className="w-3 h-3 text-[#0891B2]" />
          <span>Center</span>
        </button>

        <button
          type="button"
          className={btnCls}
          onMouseDown={() => startHoldAction(() => nudge({ yawOffset: 4.8, xOffset: 0.006 }))}
          onMouseUp={stopHold}
          onMouseLeave={stopHold}
          onTouchStart={() => startHoldAction(() => nudge({ yawOffset: 4.8, xOffset: 0.006 }))}
          onTouchEnd={stopHold}
          title="Turn head right"
        >
          <span>Right</span>
          <ArrowRight className="w-3 h-3 text-[#0891B2]" />
        </button>
      </div>

      {/* Row 3: Down */}
      <div className="grid grid-cols-3 gap-1.5">
        <div />
        <button
          type="button"
          className={btnCls}
          onMouseDown={() => startHoldAction(() => nudge({ pitchOffset: 3.2, yOffset: 0.005 }))}
          onMouseUp={stopHold}
          onMouseLeave={stopHold}
          onTouchStart={() => startHoldAction(() => nudge({ pitchOffset: 3.2, yOffset: 0.005 }))}
          onTouchEnd={stopHold}
          title="Move head down"
        >
          <ArrowDown className="w-3 h-3 text-[#0891B2]" />
          <span>Down</span>
        </button>
        <div />
      </div>

      {/* Row 4: Zoom In | Zoom Out | Reset */}
      <div className="grid grid-cols-3 gap-1.5 pt-0.5 border-t border-[#E2E8F0]">
        <button
          type="button"
          className={btnCls}
          onClick={() => onChangeZoom(0.1)}
          title={`Zoom in (${Math.round(zoom * 100)}%)`}
        >
          <ZoomIn className="w-3 h-3 text-[#0891B2]" />
          <span>Zoom In</span>
        </button>

        <button
          type="button"
          className={btnCls}
          onClick={() => onChangeZoom(-0.1)}
          title={`Zoom out (${Math.round(zoom * 100)}%)`}
        >
          <ZoomOut className="w-3 h-3 text-[#0891B2]" />
          <span>Zoom Out</span>
        </button>

        <button
          type="button"
          className={btnCls}
          onClick={onResetAll}
          title="Reset all manual head, tilt, and zoom transformations"
        >
          <RotateCcw className="w-3 h-3 text-[#64748B]" />
          <span>Reset</span>
        </button>
      </div>
    </CollapsibleCard>
  );
};
