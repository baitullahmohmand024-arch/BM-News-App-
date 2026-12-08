import React, { useRef, useState } from 'react';
import { Check, ImagePlus, Trash2, Upload } from 'lucide-react';
import { api, resolveApiUrl } from '../lib/api';
import {
  DEFAULT_PRESETS,
  OFFICIAL_LOGO_URL,
  OFFICIAL_REFERENCE_PREVIEW,
  OFFICIAL_URDU_SAMPLE_URL,
} from '../lib/canvasComposer';
import { readFileAsDataUrl } from '../lib/format';
import type { AuthState, GraphicLayoutTokens, GraphicReference } from '../shared/types';

interface BrandSetupTabProps {
  graphics: GraphicReference[];
  activeLogoUrl: string | null;
  activePresetKey: string;
  activeRefId: string | null;
  authState: AuthState;
  geminiConfigured: boolean;
  onRequireAuth: () => void;
  onSelectLogo: (url: string | null) => void;
  onSelectPreset: (key: string, tokens: GraphicLayoutTokens) => void;
  onSelectReference: (ref: GraphicReference) => void;
  onReloadGraphics: () => Promise<void>;
  onGoToCreate: () => void;
}

export function BrandSetupTab({
  graphics,
  activeLogoUrl,
  activePresetKey,
  activeRefId,
  authState,
  geminiConfigured,
  onRequireAuth,
  onSelectLogo,
  onSelectPreset,
  onSelectReference,
  onReloadGraphics,
  onGoToCreate,
}: BrandSetupTabProps) {
  const logoInputRef = useRef<HTMLInputElement | null>(null);
  const refInputRef = useRef<HTMLInputElement | null>(null);

  const [uploading, setUploading] = useState<'logo' | 'reference' | null>(null);
  const [notice, setNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const logos = graphics.filter((g) => g.kind === 'logo');
  const refs = graphics.filter((g) => g.kind === 'reference');

  const handleUpload = async (
    kind: 'logo' | 'reference',
    e: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!authState.authenticated) {
      onRequireAuth();
      return;
    }

    setUploading(kind);
    setNotice(null);
    try {
      const { dataUrl, width, height } = await readFileAsDataUrl(file);
      const { graphic } = await api.uploadGraphic({
        kind,
        name: file.name.replace(/\.[^.]+$/, '').slice(0, 60) || (kind === 'logo' ? 'BM Logo' : 'Design Reference'),
        dataUrl,
        width,
        height,
        analyzeWithAi: kind === 'reference' && geminiConfigured,
      });
      await onReloadGraphics();
      if (kind === 'logo') {
        onSelectLogo(resolveApiUrl(graphic.fileUrl));
        setNotice({ type: 'ok', text: 'Logo uploaded and applied to your BM News graphics.' });
      } else {
        onSelectReference(graphic);
        setNotice({
          type: 'ok',
          text: 'Graphic design uploaded and matched to your active template.',
        });
      }
    } catch (err) {
      setNotice({
        type: 'err',
        text: err instanceof Error ? err.message : 'Upload failed.',
      });
    } finally {
      setUploading(null);
    }
  };

  const handleDelete = async (g: GraphicReference) => {
    if (!authState.authenticated) {
      onRequireAuth();
      return;
    }
    try {
      await api.deleteGraphic(g.id);
      if (activeLogoUrl === resolveApiUrl(g.fileUrl)) {
        onSelectLogo(null);
      }
      await onReloadGraphics();
      setNotice({ type: 'ok', text: `Removed "${g.name}".` });
    } catch (err) {
      setNotice({ type: 'err', text: err instanceof Error ? err.message : 'Delete failed.' });
    }
  };

  return (
    <div className="space-y-10">
      <div className="flex flex-col gap-3 border-b border-[#E2DFD7] pb-5 dark:border-white/10 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-medium text-[#9A7424] dark:text-[#F0B93A]">
            One-Time Setup · Applied Automatically to Every Post
          </p>
          <h1 className="mt-1 font-serif text-3xl font-bold tracking-tight">
            Logo &amp; Graphic Design
          </h1>
        </div>
        <button
          type="button"
          onClick={onGoToCreate}
          className="bg-[#041029] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#0B224E] dark:bg-[#F0B93A] dark:text-[#041029] dark:hover:bg-[#F8CB5C]"
        >
          Preview in Create Studio →
        </button>
      </div>

      {notice && (
        <div
          className={`border px-4 py-3 text-xs ${
            notice.type === 'ok'
              ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-800 dark:text-emerald-300'
              : 'border-rose-500/35 bg-rose-500/10 text-rose-700 dark:text-rose-300'
          }`}
        >
          {notice.text}
        </div>
      )}

      {/* Step 1: Channel Logo */}
      <section className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="font-serif text-xl font-semibold">1. Set Your Channel Logo</h2>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Upload a transparent PNG logo, or use the built-in <strong>BM NEWS</strong> globe emblem.
            </p>
          </div>
          <div>
            <input
              ref={logoInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              onChange={(e) => void handleUpload('logo', e)}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => logoInputRef.current?.click()}
              disabled={uploading !== null}
              className="inline-flex items-center gap-2 bg-[#041029] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#0B224E] disabled:opacity-50 dark:bg-[#F0B93A] dark:text-[#041029] dark:hover:bg-[#F8CB5C]"
            >
              <Upload className="h-3.5 w-3.5" />
              {uploading === 'logo' ? 'Uploading…' : 'Upload Logo'}
            </button>
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-3 lg:grid-cols-4">
          {/* Official Uploaded BM News 3D Logo (Default) */}
          <button
            type="button"
            onClick={() => onSelectLogo(OFFICIAL_LOGO_URL)}
            className={`flex flex-col items-center justify-center gap-2 border p-4 text-center transition-colors ${
              activeLogoUrl === OFFICIAL_LOGO_URL
                ? 'border-[#9A7424] bg-[#F0B93A]/10 dark:border-[#F0B93A]'
                : 'border-[#E2DFD7] bg-white hover:border-[#9A7424]/60 dark:border-white/10 dark:bg-[#0A1935]'
            }`}
          >
            <img
              src={OFFICIAL_LOGO_URL}
              alt="Official BM News Logo"
              className="h-16 w-auto max-w-full object-contain"
            />
            <span className="text-[11px] font-medium text-slate-600 dark:text-slate-300">
              Official BM News Logo {activeLogoUrl === OFFICIAL_LOGO_URL ? '· Active' : ''}
            </span>
          </button>

          {/* Built-in Vector Globe Emblem */}
          <button
            type="button"
            onClick={() => onSelectLogo(null)}
            className={`flex flex-col items-center justify-center gap-2 border p-5 text-center transition-colors ${
              activeLogoUrl === null
                ? 'border-[#9A7424] bg-[#F0B93A]/10 dark:border-[#F0B93A]'
                : 'border-[#E2DFD7] bg-white hover:border-[#9A7424]/60 dark:border-white/10 dark:bg-[#0A1935]'
            }`}
          >
            <span className="font-serif text-2xl font-bold tracking-tight text-[#041029] dark:text-[#F0B93A]">
              BM NEWS
            </span>
            <span className="text-[11px] text-slate-500 dark:text-slate-400">
              Text Emblem {activeLogoUrl === null ? '· Active' : ''}
            </span>
          </button>

          {logos.map((logo) => {
            const url = resolveApiUrl(logo.fileUrl);
            const active = activeLogoUrl === url;
            return (
              <div
                key={logo.id}
                className={`relative flex flex-col justify-between border p-4 transition-colors ${
                  active
                    ? 'border-[#9A7424] bg-[#F0B93A]/10 dark:border-[#F0B93A]'
                    : 'border-[#E2DFD7] bg-white dark:border-white/10 dark:bg-[#0A1935]'
                }`}
              >
                <button
                  type="button"
                  onClick={() => onSelectLogo(url)}
                  className="flex h-20 w-full items-center justify-center"
                >
                  <img
                    src={url}
                    alt={logo.name}
                    className="max-h-16 max-w-full object-contain"
                  />
                </button>
                <div className="mt-3 flex items-center justify-between gap-2 border-t border-[#E2DFD7] pt-2 text-[11px] dark:border-white/10">
                  <button
                    type="button"
                    onClick={() => onSelectLogo(url)}
                    className="truncate font-medium"
                  >
                    {active ? '✓ Active' : logo.name}
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDelete(logo)}
                    aria-label={`Delete ${logo.name}`}
                    className="text-slate-400 hover:text-rose-500"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Step 2: Graphic Design Style & Uploaded References */}
      <section className="space-y-5 border-t border-[#E2DFD7] pt-8 dark:border-white/10">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="font-serif text-xl font-semibold">2. Graphic Design Reference</h2>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Your uploaded <strong>BM NEWS Broadcast</strong> style is active by default. Upload another reference anytime.
            </p>
          </div>
          <div>
            <input
              ref={refInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              onChange={(e) => void handleUpload('reference', e)}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => refInputRef.current?.click()}
              disabled={uploading !== null}
              className="inline-flex items-center gap-2 border border-[#E2DFD7] bg-white px-4 py-2.5 text-xs font-semibold hover:border-[#9A7424] disabled:opacity-50 dark:border-white/15 dark:bg-[#0A1935] dark:hover:border-[#F0B93A]"
            >
              <ImagePlus className="h-3.5 w-3.5" />
              {uploading === 'reference' ? 'Analyzing & Saving…' : 'Upload Graphic Design'}
            </button>
          </div>
        </div>

        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {/* Official BM News Urdu Card (ہر خبر سے باخبر) — Default */}
          <button
            type="button"
            onClick={() =>
              onSelectPreset('bm-urdu-card', DEFAULT_PRESETS['bm-urdu-card'].tokens)
            }
            className={`group overflow-hidden border text-left transition-colors ${
              activePresetKey === 'bm-urdu-card' && !activeRefId
                ? 'border-[#9A7424] dark:border-[#F0B93A]'
                : 'border-[#E2DFD7] dark:border-white/10'
            }`}
          >
            <div className="aspect-square overflow-hidden bg-[#062A53]">
              <img
                src={OFFICIAL_URDU_SAMPLE_URL}
                alt="Official BM News Urdu Card (ہر خبر سے باخبر)"
                className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
              />
            </div>
            <div className="flex items-center justify-between bg-white px-4 py-3 text-xs dark:bg-[#0A1935]">
              <div>
                <p className="font-semibold">BM Urdu Card (Official)</p>
                <p className="font-urdu text-[11px] leading-snug text-slate-500 dark:text-slate-400">
                  ہر خبر سے باخبر · Nastaliq Default
                </p>
              </div>
              {activePresetKey === 'bm-urdu-card' && !activeRefId && (
                <span className="inline-flex items-center gap-1 font-semibold text-emerald-700 dark:text-emerald-400">
                  <Check className="h-3.5 w-3.5" /> Active
                </span>
              )}
            </div>
          </button>

          {/* Official Uploaded BM News Broadcast Photo Split Reference */}
          <button
            type="button"
            onClick={() =>
              onSelectPreset('bm-broadcast', DEFAULT_PRESETS['bm-broadcast'].tokens)
            }
            className={`group overflow-hidden border text-left transition-colors ${
              activePresetKey === 'bm-broadcast' && !activeRefId
                ? 'border-[#9A7424] dark:border-[#F0B93A]'
                : 'border-[#E2DFD7] dark:border-white/10'
            }`}
          >
            <div className="aspect-square overflow-hidden bg-[#02153E]">
              <img
                src={OFFICIAL_REFERENCE_PREVIEW}
                alt="Official BM NEWS Broadcast reference graphic"
                className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
              />
            </div>
            <div className="flex items-center justify-between bg-white px-4 py-3 text-xs dark:bg-[#0A1935]">
              <div>
                <p className="font-semibold">BM Broadcast (Photo Split)</p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Navy · Gold · Red/Blue Breaking
                </p>
              </div>
              {activePresetKey === 'bm-broadcast' && !activeRefId && (
                <span className="inline-flex items-center gap-1 font-semibold text-emerald-700 dark:text-emerald-400">
                  <Check className="h-3.5 w-3.5" /> Active
                </span>
              )}
            </div>
          </button>

          {/* User Uploaded Reference Designs */}
          {refs.map((ref) => {
            const url = resolveApiUrl(ref.fileUrl);
            const active = activeRefId === ref.id;
            return (
              <div
                key={ref.id}
                className={`overflow-hidden border bg-white dark:bg-[#0A1935] ${
                  active
                    ? 'border-[#9A7424] dark:border-[#F0B93A]'
                    : 'border-[#E2DFD7] dark:border-white/10'
                }`}
              >
                <button
                  type="button"
                  onClick={() => onSelectReference(ref)}
                  className="block aspect-square w-full overflow-hidden bg-[#041029]"
                >
                  <img src={url} alt={ref.name} className="h-full w-full object-cover" />
                </button>
                <div className="flex items-center justify-between gap-2 px-4 py-3 text-xs">
                  <button
                    type="button"
                    onClick={() => onSelectReference(ref)}
                    className="truncate text-left font-semibold"
                  >
                    {ref.name}
                  </button>
                  <div className="flex items-center gap-2 shrink-0">
                    {active && (
                      <span className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                        Active
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={() => void handleDelete(ref)}
                      aria-label={`Delete ${ref.name}`}
                      className="text-slate-400 hover:text-rose-500"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* Clean Alternative Style Presets */}
        <div className="pt-2">
          <p className="mb-3 text-xs font-semibold text-slate-500 dark:text-slate-400">
            Quick Alternative Styles
          </p>
          <div className="flex flex-wrap gap-2">
            {Object.entries(DEFAULT_PRESETS)
              .filter(([k]) => k !== 'bm-urdu-card' && k !== 'bm-broadcast')
              .map(([key, preset]) => {
                const active = activePresetKey === key && !activeRefId;
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => onSelectPreset(key, preset.tokens)}
                    className={`border px-3.5 py-2 text-xs font-semibold transition-colors ${
                      active
                        ? 'border-[#9A7424] bg-[#F0B93A]/15 text-[#041029] dark:border-[#F0B93A] dark:text-[#F0B93A]'
                        : 'border-[#E2DFD7] bg-white text-slate-600 hover:border-[#9A7424] dark:border-white/15 dark:bg-[#0A1935] dark:text-slate-300'
                    }`}
                  >
                    {preset.label}
                  </button>
                );
              })}
          </div>
        </div>
      </section>
    </div>
  );
}
