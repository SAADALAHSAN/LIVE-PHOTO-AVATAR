import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  KeyRound,
  Layers,
  Loader2,
  ShieldAlert,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  buildRigFromDataUrls,
  fetchNanoBananaStatus,
  generateNanoBananaRig,
} from '../../services/nanoBananaService';
import type { UploadedPhotoState } from '../../types/avatar';
import type { NanoBananaModelId, NanoBananaMultiViewRig } from '../../types/nanoBanana';

interface NanoBananaRigModalProps {
  isOpen: boolean;
  photo: UploadedPhotoState | null;
  activeRig: NanoBananaMultiViewRig | null;
  onApplyRig: (rig: NanoBananaMultiViewRig | null) => void;
  onClose: () => void;
}

function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error(`Failed to read ${file.name}`));
    reader.readAsDataURL(file);
  });
}

export const NanoBananaRigModal: React.FC<NanoBananaRigModalProps> = ({
  isOpen,
  photo,
  activeRig,
  onApplyRig,
  onClose,
}) => {
  const [tab, setTab] = useState<'api' | 'manual'>('api');
  const [serverKeyConfigured, setServerKeyConfigured] = useState(false);
  const [modelId, setModelId] = useState<NanoBananaModelId>('gemini-nano-banana-3');
  const [sessionApiKey, setSessionApiKey] = useState('');
  const [consentGranted, setConsentGranted] = useState(false);

  const [genLeft, setGenLeft] = useState(true);
  const [genRight, setGenRight] = useState(true);
  const [genMouth, setGenMouth] = useState(true);
  const [genDepth, setGenDepth] = useState(true);

  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [warnings, setWarnings] = useState<string[]>([]);

  const [manualLeft, setManualLeft] = useState<string>('');
  const [manualRight, setManualRight] = useState<string>('');
  const [manualMouth, setManualMouth] = useState<string>('');
  const [manualDepth, setManualDepth] = useState<string>('');

  useEffect(() => {
    if (!isOpen) return;
    setError(null);
    setWarnings([]);
    void fetchNanoBananaStatus().then((st) => {
      setServerKeyConfigured(st.serverKeyConfigured);
      if (st.defaultModel) setModelId(st.defaultModel);
    });
  }, [isOpen]);

  if (!isOpen) return null;

  const handleGenerateApi = async () => {
    if (!photo) {
      setError('Upload a front-facing portrait photograph first.');
      return;
    }
    if (!consentGranted) {
      setError('Please confirm consent before uploading the portrait to the Gemini API.');
      return;
    }
    if (!serverKeyConfigured && !sessionApiKey.trim()) {
      setError(
        'Enter a Google Gemini API key for this session or set GEMINI_API_KEY in .env on the local server.',
      );
      return;
    }

    const portions: Array<'leftView' | 'rightView' | 'openMouth' | 'depthMap'> = [];
    if (genLeft) portions.push('leftView');
    if (genRight) portions.push('rightView');
    if (genMouth) portions.push('openMouth');
    if (genDepth) portions.push('depthMap');

    if (portions.length === 0) {
      setError('Select at least one 3D portion to generate.');
      return;
    }

    setGenerating(true);
    setError(null);
    setWarnings([]);

    try {
      const res = await generateNanoBananaRig({
        sourceImage: photo.imageElement,
        modelId,
        sessionApiKey: sessionApiKey.trim() || undefined,
        consentGranted: true,
        portions,
      });
      setWarnings(res.warnings);
      onApplyRig(res.rig);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to generate Nano Banana 3 rig.');
    } finally {
      setGenerating(false);
    }
  };

  const handleApplyManual = async () => {
    if (!manualLeft && !manualRight && !manualMouth && !manualDepth) {
      setError('Upload at least one multi-view or depth image file first.');
      return;
    }
    setGenerating(true);
    setError(null);
    try {
      const rig = await buildRigFromDataUrls({
        modelUsed: 'manual-multiview-pack',
        leftViewDataUrl: manualLeft || undefined,
        rightViewDataUrl: manualRight || undefined,
        openMouthDataUrl: manualMouth || undefined,
        depthMapDataUrl: manualDepth || undefined,
      });
      onApplyRig(rig);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to process manual rig images.');
    } finally {
      setGenerating(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/45 backdrop-blur-xs flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Nano Banana 3 Multi-View 3D Rig"
    >
      <div className="w-full max-w-2xl rounded-lg border border-[#CBD5E1] bg-[#FFFFFF] shadow-2xl overflow-hidden flex flex-col max-h-[88vh]">
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-2.5 bg-[#F8FAFC] border-b border-[#E2E8F0] shrink-0">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-[#0891B2]" />
            <h2 className="text-[13px] font-semibold text-[#0F172A] m-0">
              Nano Banana 3 — Multi-View 3D Character Rig
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded hover:bg-[#E2E8F0] text-[#64748B] hover:text-[#0F172A] cursor-pointer"
            aria-label="Close Nano Banana 3 modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Mode Tabs */}
        <div className="px-4 pt-2.5 flex items-center justify-between gap-2 border-b border-[#E2E8F0] bg-[#F1F5F9] shrink-0">
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setTab('api')}
              className={`px-3 py-1.5 text-[11px] font-semibold rounded-t border-t border-l border-r cursor-pointer ${
                tab === 'api'
                  ? 'bg-[#FFFFFF] border-[#CBD5E1] text-[#0E7490]'
                  : 'bg-transparent border-transparent text-[#64748B] hover:text-[#0F172A]'
              }`}
            >
              Generate via Nano Banana 3 API
            </button>
            <button
              type="button"
              onClick={() => setTab('manual')}
              className={`px-3 py-1.5 text-[11px] font-semibold rounded-t border-t border-l border-r cursor-pointer ${
                tab === 'manual'
                  ? 'bg-[#FFFFFF] border-[#CBD5E1] text-[#0E7490]'
                  : 'bg-transparent border-transparent text-[#64748B] hover:text-[#0F172A]'
              }`}
            >
              Import Multi-View Pack (Offline)
            </button>
          </div>

          {activeRig && (
            <button
              type="button"
              onClick={() => onApplyRig(null)}
              className="mb-1 flex items-center gap-1 px-2 py-1 rounded text-[10px] font-medium bg-[#FEF2F2] border border-[#EF4444]/50 text-[#DC2626] hover:bg-[#FEE2E2] cursor-pointer"
            >
              <Trash2 className="w-3 h-3" />
              <span>Clear Rig</span>
            </button>
          )}
        </div>

        {/* Body */}
        <div className="p-4 space-y-3 overflow-y-auto studio-scroll">
          <p className="text-[11px] text-[#475569] m-0 leading-relaxed">
            Instead of stretching a single front photograph when turning left/right or opening the
            mouth, <strong className="text-[#0F172A]">Nano Banana 3</strong> generates consistent
            3/4 side angles, real teeth/oral interior, and dense 3D depth for the exact same person.
            The 3D shader then morphs smoothly between real angles in real time.
          </p>

          {!photo && (
            <div className="rounded border border-[#F59E0B]/50 bg-[#FEF3C7] p-2.5 text-[11px] text-[#92400E]">
              Upload a front-facing portrait photograph first before generating or importing a 3D rig.
            </div>
          )}

          {tab === 'api' ? (
            <div className="space-y-3">
              {/* Model & API Key Row */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="rounded border border-[#E2E8F0] bg-[#F8FAFC] p-2.5 space-y-1.5">
                  <label className="block text-[10px] font-semibold uppercase tracking-wider text-[#64748B]">
                    Gemini Model ID
                  </label>
                  <select
                    value={modelId}
                    onChange={(e) => setModelId(e.target.value as NanoBananaModelId)}
                    className="w-full bg-[#FFFFFF] border border-[#CBD5E1] rounded px-2 py-1.5 text-[11px] text-[#0F172A] outline-none"
                  >
                    <option value="gemini-nano-banana-3">
                      gemini-nano-banana-3 (Nano Banana 3)
                    </option>
                    <option value="gemini-3-pro-image-preview">
                      gemini-3-pro-image-preview (Nano Banana Pro)
                    </option>
                    <option value="gemini-2.5-flash-image">
                      gemini-2.5-flash-image (Nano Banana Fast)
                    </option>
                  </select>
                </div>

                <div className="rounded border border-[#E2E8F0] bg-[#F8FAFC] p-2.5 space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label className="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-[#64748B]">
                      <KeyRound className="w-3 h-3 text-[#0891B2]" />
                      <span>Gemini API Key</span>
                    </label>
                    <span
                      className={`text-[9px] px-1.5 py-0.5 rounded font-medium ${
                        serverKeyConfigured
                          ? 'bg-[#ECFDF5] text-[#047857]'
                          : 'bg-[#E2E8F0] text-[#475569]'
                      }`}
                    >
                      {serverKeyConfigured ? '.env Key Ready' : 'Session Key Needed'}
                    </span>
                  </div>
                  <input
                    type="password"
                    value={sessionApiKey}
                    onChange={(e) => setSessionApiKey(e.target.value)}
                    placeholder={
                      serverKeyConfigured
                        ? 'Optional override (using .env GEMINI_API_KEY)'
                        : 'Paste AIza... key (session memory only)'
                    }
                    className="w-full bg-[#FFFFFF] border border-[#CBD5E1] rounded px-2 py-1.5 text-[11px] text-[#0F172A] outline-none focus:border-[#0891B2]"
                  />
                </div>
              </div>

              {/* Portions to Generate */}
              <div className="rounded border border-[#E2E8F0] bg-[#F8FAFC] p-2.5 space-y-2">
                <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-[#0F172A]">
                  <Layers className="w-3.5 h-3.5 text-[#0891B2]" />
                  <span>Character Portions to Render</span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px] text-[#0F172A]">
                  <label className="flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={genLeft}
                      onChange={(e) => setGenLeft(e.target.checked)}
                      className="accent-[#0891B2]"
                    />
                    <span>Left 3/4 (~22°)</span>
                  </label>
                  <label className="flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={genRight}
                      onChange={(e) => setGenRight(e.target.checked)}
                      className="accent-[#0891B2]"
                    />
                    <span>Right 3/4 (~22°)</span>
                  </label>
                  <label className="flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={genMouth}
                      onChange={(e) => setGenMouth(e.target.checked)}
                      className="accent-[#0891B2]"
                    />
                    <span>Open Mouth / Teeth</span>
                  </label>
                  <label className="flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={genDepth}
                      onChange={(e) => setGenDepth(e.target.checked)}
                      className="accent-[#0891B2]"
                    />
                    <span>3D Depth Map</span>
                  </label>
                </div>
              </div>

              {/* Explicit Privacy Consent */}
              <label className="flex items-start gap-2 rounded border border-[#CBD5E1] bg-[#F8FAFC] p-2.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={consentGranted}
                  onChange={(e) => setConsentGranted(e.target.checked)}
                  className="mt-0.5 accent-[#0891B2]"
                />
                <span className="text-[11px] text-[#475569] leading-snug">
                  <strong className="text-[#0F172A] inline-flex items-center gap-1">
                    <ShieldAlert className="w-3 h-3 text-[#0891B2]" />
                    Explicit Consent:
                  </strong>{' '}
                  I consent to send this portrait photograph via our local server proxy to Google
                  Gemini (<code className="text-[#0E7490]">{modelId}</code>) to synthesize the
                  selected 3D multi-view layers.
                </span>
              </label>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {(
                [
                  { label: 'Left 3/4 Portrait', val: manualLeft, set: setManualLeft },
                  { label: 'Right 3/4 Portrait', val: manualRight, set: setManualRight },
                  { label: 'Open-Mouth / Teeth', val: manualMouth, set: setManualMouth },
                  { label: 'Grayscale 3D Depth Map', val: manualDepth, set: setManualDepth },
                ] as const
              ).map((slot) => (
                <label
                  key={slot.label}
                  className="rounded border border-dashed border-[#CBD5E1] hover:border-[#0891B2] bg-[#F8FAFC] p-2.5 flex items-center justify-between gap-2 cursor-pointer"
                >
                  <div className="min-w-0">
                    <div className="text-[11px] font-medium text-[#0F172A]">{slot.label}</div>
                    <div className="text-[10px] text-[#64748B]">
                      {slot.val ? 'Loaded ready' : 'Click to choose PNG/JPG'}
                    </div>
                  </div>
                  {slot.val ? (
                    <img
                      src={slot.val}
                      alt={slot.label}
                      className="w-10 h-10 rounded object-cover border border-[#0891B2]"
                    />
                  ) : (
                    <Upload className="w-4 h-4 text-[#0891B2] shrink-0" />
                  )}
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    className="hidden"
                    onChange={async (e) => {
                      const f = e.target.files?.[0];
                      if (f) {
                        const url = await fileToDataUrl(f);
                        slot.set(url);
                      }
                      e.target.value = '';
                    }}
                  />
                </label>
              ))}
            </div>
          )}

          {/* Active Rig Previews */}
          {activeRig && (
            <div className="rounded border border-[#10B981]/50 bg-[#ECFDF5] p-2.5 space-y-2">
              <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#047857]">
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>Active Multi-View Rig ({activeRig.modelUsed})</span>
              </div>
              <div className="grid grid-cols-4 gap-2">
                {activeRig.leftViewImage && (
                  <div className="text-center space-y-1">
                    <img
                      src={activeRig.leftViewImage.src}
                      alt="Left 3/4"
                      className="w-full h-16 object-cover rounded border border-[#CBD5E1]"
                    />
                    <div className="text-[9px] text-[#0F172A]">Left 3/4</div>
                  </div>
                )}
                {activeRig.rightViewImage && (
                  <div className="text-center space-y-1">
                    <img
                      src={activeRig.rightViewImage.src}
                      alt="Right 3/4"
                      className="w-full h-16 object-cover rounded border border-[#CBD5E1]"
                    />
                    <div className="text-[9px] text-[#0F172A]">Right 3/4</div>
                  </div>
                )}
                {activeRig.openMouthImage && (
                  <div className="text-center space-y-1">
                    <img
                      src={activeRig.openMouthImage.src}
                      alt="Open Mouth"
                      className="w-full h-16 object-cover rounded border border-[#CBD5E1]"
                    />
                    <div className="text-[9px] text-[#0F172A]">Open Mouth</div>
                  </div>
                )}
                {activeRig.depthMapCanvas && (
                  <div className="text-center space-y-1">
                    <img
                      src={activeRig.depthMapCanvas.toDataURL()}
                      alt="Depth Map"
                      className="w-full h-16 object-cover rounded border border-[#CBD5E1]"
                    />
                    <div className="text-[9px] text-[#0F172A]">Depth Map</div>
                  </div>
                )}
              </div>
            </div>
          )}

          {warnings.length > 0 && (
            <div className="rounded border border-[#F59E0B]/40 bg-[#FEF3C7] p-2 text-[10px] text-[#92400E] space-y-0.5">
              {warnings.map((w) => (
                <div key={w}>• {w}</div>
              ))}
            </div>
          )}

          {error && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded border border-[#EF4444]/40 bg-[#FEF2F2] p-2.5 text-[11px] text-[#DC2626]"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-2 px-4 py-2.5 bg-[#F8FAFC] border-t border-[#E2E8F0] shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-3 py-1.5 rounded text-[11px] font-medium bg-[#FFFFFF] hover:bg-[#F1F5F9] border border-[#CBD5E1] text-[#475569] hover:text-[#0F172A] cursor-pointer"
          >
            Close
          </button>

          {tab === 'api' ? (
            <button
              type="button"
              disabled={!photo || generating}
              onClick={() => void handleGenerateApi()}
              className="flex items-center gap-1.5 px-3.5 py-1.5 rounded text-[11px] font-semibold bg-[#0891B2] hover:bg-[#0E7490] text-white disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
            >
              {generating ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>Rendering Multi-View Portions…</span>
                </>
              ) : (
                <>
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Generate Nano Banana 3 Rig</span>
                </>
              )}
            </button>
          ) : (
            <button
              type="button"
              disabled={!photo || generating}
              onClick={() => void handleApplyManual()}
              className="flex items-center gap-1.5 px-3.5 py-1.5 rounded text-[11px] font-semibold bg-[#059669] hover:bg-[#047857] text-white disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
            >
              {generating ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>Aligning Landmarks…</span>
                </>
              ) : (
                <>
                  <Layers className="w-3.5 h-3.5" />
                  <span>Apply Multi-View Pack</span>
                </>
              )}
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
