import React, { useState } from 'react';
import { ChevronDown, ChevronRight } from 'lucide-react';

interface CollapsibleCardProps {
  title: string;
  icon?: React.ReactNode;
  badge?: React.ReactNode;
  defaultOpen?: boolean;
  children: React.ReactNode;
}

export const CollapsibleCard: React.FC<CollapsibleCardProps> = ({
  title,
  icon,
  badge,
  defaultOpen = true,
  children,
}) => {
  const [open, setOpen] = useState(defaultOpen);

  return (
    <section className="rounded-md border border-[#E2E8F0] bg-[#F8FAFC] overflow-hidden shadow-2xs">
      <div className="w-full flex items-center justify-between px-2.5 py-1.5 bg-[#FFFFFF] hover:bg-[#F1F5F9] transition-colors border-b border-[#E2E8F0]">
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          className="flex-1 flex items-center gap-1.5 text-[11px] font-semibold tracking-wider uppercase text-[#0F172A] text-left cursor-pointer min-w-0"
          aria-expanded={open}
        >
          {open ? (
            <ChevronDown className="w-3.5 h-3.5 text-[#0891B2] shrink-0" />
          ) : (
            <ChevronRight className="w-3.5 h-3.5 text-[#64748B] shrink-0" />
          )}
          {icon}
          <span className="truncate">{title}</span>
        </button>
        {badge && <span className="flex items-center gap-1 shrink-0 ml-1">{badge}</span>}
      </div>
      {open && <div className="p-2.5 space-y-2">{children}</div>}
    </section>
  );
};

interface StudioSliderProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  unit?: string;
  decimals?: number;
  helperBn?: string;
  tooltip?: string;
  onChange: (val: number) => void;
}

export const StudioSlider: React.FC<StudioSliderProps> = ({
  label,
  value,
  min,
  max,
  step,
  unit = '',
  decimals = 2,
  helperBn,
  tooltip,
  onChange,
}) => {
  return (
    <div className="space-y-1" title={tooltip}>
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] font-medium text-[#1E293B] tracking-wide uppercase">
          {label}
        </span>
        <span className="font-mono-num text-[11px] font-semibold text-[#0E7490] bg-[#FFFFFF] border border-[#CBD5E1] rounded px-1.5 py-0.5 leading-none">
          {value.toFixed(decimals)}
          {unit}
        </span>
      </div>
      <input
        type="range"
        className="studio-slider"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(parseFloat(e.target.value))}
      />
      {helperBn && (
        <p className="font-bn text-[10px] text-[#64748B] leading-snug m-0">
          {helperBn}
        </p>
      )}
    </div>
  );
};

interface StudioToggleProps {
  label: string;
  checked: boolean;
  helperText?: string;
  onChange: (checked: boolean) => void;
}

export const StudioToggle: React.FC<StudioToggleProps> = ({
  label,
  checked,
  helperText,
  onChange,
}) => {
  return (
    <label className="flex items-center justify-between gap-2 cursor-pointer group py-0.5">
      <div className="min-w-0">
        <div className="text-[11px] text-[#1E293B] group-hover:text-[#0F172A] transition-colors truncate">
          {label}
        </div>
        {helperText && (
          <div className="text-[10px] text-[#64748B] truncate">{helperText}</div>
        )}
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={`relative inline-flex h-4 w-7 shrink-0 items-center rounded-full border transition-colors cursor-pointer ${
          checked
            ? 'bg-[#0891B2]/20 border-[#0891B2]'
            : 'bg-[#E2E8F0] border-[#CBD5E1]'
        }`}
      >
        <span
          className={`inline-block h-2.5 w-2.5 transform rounded-full transition-transform ${
            checked ? 'translate-x-3.5 bg-[#0891B2]' : 'translate-x-0.5 bg-[#64748B]'
          }`}
        />
      </button>
    </label>
  );
};
