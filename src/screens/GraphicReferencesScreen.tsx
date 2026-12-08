import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  Download,
  RefreshCw,
  Send,
  Trash2,
  Upload,
  Wand2,
} from 'lucide-react';
import { api, resolveApiUrl } from '../lib/api';
import {
  composeNewsGraphic,
  DEFAULT_PRESETS,
  OFFICIAL_REFERENCE_PREVIEW,
  SOCIAL_DIMENSIONS,
  type SocialDimension,
} from '../lib/canvasComposer';
import { readFileAsDataUrl } from '../lib/format';
import type {
  AuthState,
  GraphicLayoutTokens,
  GraphicReference,
  NewsStory,
} from '../shared/types';

const BUILTIN_BACKDROPS = [
  {
    id: 'none',
    label: 'Solid Editorial Canvas',
    src: null,
  },
  {
    id: 'newsroom',
    label: 'Global Newsroom Globe',
    src: '/src/assets/images/editorial_newsroom_backdrop_1796608523798.jpg',
  },
  {
    id: 'summit',
    label: 'Diplomatic Hall',
    src: '/src/assets/images/diplomacy_summit_backdrop_1796608523471.jpg',
  },
];

interface StudioGraphicText {
  kicker: string;
  exactTitle: string;
  headlineEn: string;
  captionEn: string;
  headlineUr: string;
  captionUr: string;
  sourceName: string;
  preferredLang: 'en' | 'ur';
}

interface GraphicReferencesScreenProps {
  selectedStory: NewsStory | null;
  studioGraphicText?: StudioGraphicText | null;
  authState: AuthState;
  onRequireAuth: () => void;
  onAttachToPostStudio: (dataUrl: string) => void;
  geminiConfigured: boolean;
}

export function GraphicReferencesScreen({
  selectedStory,
  studioGraphicText,
  authState,
  onRequireAuth,
  onAttachToPostStudio,
  geminiConfigured,
}: GraphicReferencesScreenProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [library, setLibrary] = useState<GraphicReference[]>([]);
  const [uploading, setUploading] = useState(false);
  const [analyzingId, setAnalyzingId] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Composer state (defaults to the user's official BM NEWS Broadcast reference style)
  const [mode, setMode] = useState<'reference' | 'scratch'>('reference');
  const [selectedRefId, setSelectedRefId] = useState<string | null>('official-bm-broadcast');
  const [selectedLogoUrl, setSelectedLogoUrl] = useState<string | null>(null);
  const [dimension, setDimension] = useState<SocialDimension>(SOCIAL_DIMENSIONS[0]);
  const [tokens, setTokens] = useState<GraphicLayoutTokens>(
    DEFAULT_PRESETS['bm-broadcast'].tokens,
  );
  const [lang, setLang] = useState<'en' | 'ur'>('ur');
  const [kicker, setKicker] = useState('PAKISTAN · BREAKING NEWS');
  const [badgeTop, setBadgeTop] = useState('BREAKING');
  const [badgeBottom, setBadgeBottom] = useState('NEWS');
  const [highlightText, setHighlightText] = useState('');
  const [headline, setHeadline] = useState('وزیراعظم کا قوم کے لیے بڑا اعلان');
  const [deck, setDeck] = useState('ملک ترقی کی نئی راہ پر گامزن');
  const [sourceLabel, setSourceLabel] = useState('BM NEWS Desk');
  const [backdropSrc, setBackdropSrc] = useState<string | null>(BUILTIN_BACKDROPS[2].src);
  const [backdropOpacity, setBackdropOpacity] = useState(0.35);

  useEffect(() => {
    if (!selectedStory) return;
    setKicker(`${selectedStory.country.toUpperCase()} · ${selectedStory.category.toUpperCase()}`);
    setHeadline(selectedStory.title);
    setDeck(selectedStory.summary.slice(0, 160));
    setSourceLabel(selectedStory.sourceName);
  }, [selectedStory]);

  useEffect(() => {
    if (!studioGraphicText) return;
    setKicker(studioGraphicText.kicker || 'BM NEWS');
    setSourceLabel(studioGraphicText.sourceName || '');
    if (studioGraphicText.preferredLang === 'ur' && studioGraphicText.headlineUr) {
      setLang('ur');
      setHeadline(studioGraphicText.headlineUr);
      setDeck(studioGraphicText.captionUr || '');
    } else {
      setLang('en');
      setHeadline(studioGraphicText.headlineEn || studioGraphicText.exactTitle);
      setDeck(studioGraphicText.captionEn || '');
    }
  }, [studioGraphicText]);

  const loadLibrary = async () => {
    if (!authState.authenticated) {
      setLibrary([]);
      return;
    }
    try {
      const res = await api.getGraphics();
      setLibrary(res.graphics);
      const firstLogo = res.graphics.find((g) => g.kind === 'logo');
      if (firstLogo && !selectedLogoUrl) {
        setSelectedLogoUrl(resolveApiUrl(firstLogo.fileUrl));
      }
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    void loadLibrary();
  }, [authState.authenticated]);

  // Re-render live Canvas preview whenever inputs change
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dateLabel = new Date().toLocaleDateString(undefined, {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
    void composeNewsGraphic(canvas, {
      dimension,
      tokens,
      language: lang,
      kicker,
      headline,
      deck,
      sourceLabel,
      dateLabel,
      backdropSrc,
      logoSrc: selectedLogoUrl,
      backdropOpacity,
      badgeTop,
      badgeBottom,
      highlightText,
      activeCategory: selectedStory?.category || kicker,
    });
  }, [
    dimension,
    tokens,
    lang,
    kicker,
    headline,
    deck,
    sourceLabel,
    backdropSrc,
    selectedLogoUrl,
    backdropOpacity,
    badgeTop,
    badgeBottom,
    highlightText,
    selectedStory?.category,
  ]);

  const handleUploadNewsPhoto = async (files: FileList | null) => {
    const file = files?.[0];
    if (!file) return;
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      setNotice({ type: 'err', text: 'Only PNG, JPEG, or WebP photos are supported.' });
      return;
    }
    const { dataUrl } = await readFileAsDataUrl(file);
    setBackdropSrc(dataUrl);
    setNotice({ type: 'ok', text: `Applied "${file.name}" to the news photo area.` });
  };

  const handleUploadFiles = async (
    files: FileList | null,
    kind: 'reference' | 'logo',
  ) => {
    if (!files || files.length === 0) return;
    if (!authState.authenticated) {
      onRequireAuth();
      return;
    }
    setUploading(true);
    setNotice(null);
    try {
      for (const file of Array.from(files)) {
        if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
          setNotice({ type: 'err', text: `Skipped ${file.name}: only PNG, JPEG, and WebP are supported.` });
          continue;
        }
        if (file.size > 5 * 1024 * 1024) {
          setNotice({ type: 'err', text: `Skipped ${file.name}: exceeds 5 MB limit.` });
          continue;
        }
        const { dataUrl, width, height } = await readFileAsDataUrl(file);
        const res = await api.uploadGraphic({
          kind,
          name: file.name.replace(/\.[^.]+$/, '').slice(0, 80),
          dataUrl,
          width: width || null,
          height: height || null,
          aspectRatio: width && height ? `${width}x${height}` : null,
          analyzeWithAi: kind === 'reference' && geminiConfigured,
        });
        if (kind === 'reference' && res.graphic.layoutTokens) {
          setSelectedRefId(res.graphic.id);
          setTokens(res.graphic.layoutTokens);
          setMode('reference');
        }
        if (kind === 'logo') {
          setSelectedLogoUrl(resolveApiUrl(res.graphic.fileUrl));
        }
      }
      await loadLibrary();
      setNotice({
        type: 'ok',
        text:
          kind === 'reference'
            ? 'Reference design saved to library and analyzed for layout tokens.'
            : 'Brand logo uploaded and applied to the graphic composer.',
      });
    } catch (err) {
      setNotice({ type: 'err', text: err instanceof Error ? err.message : 'Upload failed.' });
    } finally {
      setUploading(false);
    }
  };

  const handleAnalyzeReference = async (ref: GraphicReference) => {
    if (!authState.authenticated) {
      onRequireAuth();
      return;
    }
    setAnalyzingId(ref.id);
    setNotice(null);
    try {
      const res = await api.analyzeGraphic(ref.id);
      setSelectedRefId(ref.id);
      setTokens(res.tokens);
      setMode('reference');
      await loadLibrary();
      setNotice({ type: 'ok', text: `Extracted layout & palette from "${ref.name}".` });
    } catch (err) {
      setNotice({ type: 'err', text: err instanceof Error ? err.message : 'Analysis failed.' });
    } finally {
      setAnalyzingId(null);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await api.deleteGraphic(id);
      if (selectedRefId === id) setSelectedRefId(null);
      await loadLibrary();
    } catch {
      // ignore
    }
  };

  const handleExportPng = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dataUrl = canvas.toDataURL('image/png');
    const link = document.createElement('a');
    link.download = `bm-news-${dimension.id}-${Date.now()}.png`;
    link.href = dataUrl;
    link.click();
  };

  const handleSendToStudio = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dataUrl = canvas.toDataURL('image/png');
    onAttachToPostStudio(dataUrl);
  };

  const references = library.filter((g) => g.kind === 'reference');
  const logos = library.filter((g) => g.kind === 'logo');

  return (
    <div className="space-y-8">
      <div className="border-b border-[#E2DFD7] pb-5 dark:border-white/10">
        <p className="text-xs font-medium text-[#9A7424] dark:text-[#C9A24D]">
          Reusable Design Library · Reference-Guided Layout Extraction &amp; PNG Export
        </p>
        <h2 className="mt-1 font-serif text-3xl font-semibold">Reference Graphics Studio</h2>
      </div>

      {notice && (
        <div
          className={`border px-4 py-3 text-xs ${
            notice.type === 'ok'
              ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-800 dark:text-emerald-300'
              : 'border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300'
          }`}
        >
          {notice.text}
        </div>
      )}

      {/* Upload Library Row */}
      <div className="grid gap-6 lg:grid-cols-12">
        <section className="space-y-4 border border-[#E2DFD7] bg-white p-5 dark:border-white/10 dark:bg-[#111B2E] lg:col-span-8">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="font-serif text-lg font-semibold">Saved Reference Designs ({references.length})</h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Upload one or multiple designs. Gemini extracts their palette, alignment, and hierarchy without copying copyrighted text.
              </p>
            </div>
            <label className="inline-flex cursor-pointer items-center gap-2 bg-[#0B1220] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#162238] dark:bg-[#C9A24D] dark:text-[#0B1220] dark:hover:bg-[#D9B768]">
              <Upload className="h-3.5 w-3.5" />
              <span>{uploading ? 'Uploading…' : 'Upload Reference'}</span>
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                multiple
                disabled={uploading}
                onChange={(e) => void handleUploadFiles(e.target.files, 'reference')}
                className="sr-only"
              />
            </label>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            {/* Built-in Official BM NEWS Broadcast Reference uploaded by user */}
            <div
              className={`border p-2.5 text-xs ${
                selectedRefId === 'official-bm-broadcast'
                  ? 'border-[#9A7424] dark:border-[#C9A24D]'
                  : 'border-[#E2DFD7] dark:border-white/10'
              }`}
            >
              <img
                src={OFFICIAL_REFERENCE_PREVIEW}
                alt="BM NEWS Official Broadcast Reference"
                className="h-28 w-full bg-[#02153E] object-cover"
              />
              <p className="mt-2 truncate font-semibold">BM Broadcast (Official)</p>
              <div className="mt-1.5 flex items-center gap-1">
                {['#02153E', '#D90416', '#F5C13A'].map((hex, i) => (
                  <span
                    key={i}
                    className="h-3 w-3 border border-white/20"
                    style={{ backgroundColor: hex }}
                    title={hex}
                  />
                ))}
                <span className="ml-1 truncate text-[10px] text-slate-500 dark:text-slate-400">
                  built-in ref
                </span>
              </div>
              <div className="mt-2.5 flex items-center justify-between gap-2 border-t border-[#E2DFD7] pt-2 dark:border-white/10">
                <button
                  type="button"
                  onClick={() => {
                    setSelectedRefId('official-bm-broadcast');
                    setTokens(DEFAULT_PRESETS['bm-broadcast'].tokens);
                    setMode('reference');
                  }}
                  className="inline-flex items-center gap-1 font-semibold text-[#9A7424] hover:underline dark:text-[#C9A24D]"
                >
                  <Check className="h-3 w-3" />
                  {selectedRefId === 'official-bm-broadcast' ? 'Active Style' : 'Apply Style'}
                </button>
              </div>
            </div>

            {references.map((ref) => {
              const active = selectedRefId === ref.id;
              return (
                <div
                  key={ref.id}
                  className={`border p-2.5 text-xs ${
                    active
                      ? 'border-[#9A7424] dark:border-[#C9A24D]'
                      : 'border-[#E2DFD7] dark:border-white/10'
                  }`}
                >
                  <img
                    src={resolveApiUrl(ref.fileUrl)}
                    alt={ref.name}
                    className="h-28 w-full bg-[#0D1628] object-cover"
                  />
                  <p className="mt-2 truncate font-medium">{ref.name}</p>
                  {ref.layoutTokens && (
                    <div className="mt-1.5 flex items-center gap-1">
                      {[
                        ref.layoutTokens.backgroundColor,
                        ref.layoutTokens.accentColor,
                        ref.layoutTokens.textColor,
                      ].map((hex, i) => (
                        <span
                          key={i}
                          className="h-3 w-3 border border-white/20"
                          style={{ backgroundColor: hex }}
                          title={hex}
                        />
                      ))}
                      <span className="ml-1 truncate text-[10px] text-slate-500 dark:text-slate-400">
                        {ref.layoutTokens.layoutStyle}
                      </span>
                    </div>
                  )}
                  <div className="mt-2.5 flex items-center justify-between gap-2 pt-2 border-t border-[#E2DFD7] dark:border-white/10">
                    <button
                      type="button"
                      onClick={() => {
                        if (ref.layoutTokens) {
                          setSelectedRefId(ref.id);
                          setTokens(ref.layoutTokens);
                          setMode('reference');
                        } else {
                          void handleAnalyzeReference(ref);
                        }
                      }}
                      disabled={analyzingId === ref.id}
                      className="inline-flex items-center gap-1 font-semibold text-[#9A7424] hover:underline dark:text-[#C9A24D]"
                    >
                      {analyzingId === ref.id ? (
                        <RefreshCw className="h-3 w-3 animate-spin" />
                      ) : ref.layoutTokens ? (
                        <Check className="h-3 w-3" />
                      ) : (
                        <Wand2 className="h-3 w-3" />
                      )}
                      {ref.layoutTokens ? 'Apply Style' : 'Analyze'}
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDelete(ref.id)}
                      className="text-slate-400 hover:text-rose-500"
                      aria-label={`Delete ${ref.name}`}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
          {!authState.authenticated && (
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              <button
                type="button"
                onClick={onRequireAuth}
                className="font-semibold text-[#9A7424] hover:underline dark:text-[#C9A24D]"
              >
                Sign in as an editor
              </button>{' '}
              to save additional custom reference designs permanently.
            </p>
          )}
        </section>

        {/* Brand Logo Library */}
        <section className="space-y-4 border border-[#E2DFD7] bg-white p-5 dark:border-white/10 dark:bg-[#111B2E] lg:col-span-4">
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-serif text-lg font-semibold">Brand Logos ({logos.length})</h3>
            <label className="inline-flex cursor-pointer items-center gap-1.5 border border-[#E2DFD7] px-3 py-1.5 text-xs font-semibold hover:border-[#9A7424] dark:border-white/15 dark:hover:border-[#C9A24D]">
              <Upload className="h-3.5 w-3.5" />
              Upload
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                disabled={uploading}
                onChange={(e) => void handleUploadFiles(e.target.files, 'logo')}
                className="sr-only"
              />
            </label>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Transparent PNG logos work best. Defaults to the serif BM NEWS wordmark if none is selected.
          </p>

          <div className="space-y-2">
            <button
              type="button"
              onClick={() => setSelectedLogoUrl(null)}
              className={`flex w-full items-center justify-between border px-3 py-2 text-xs ${
                selectedLogoUrl === null
                  ? 'border-[#9A7424] bg-[#F8F7F4] dark:border-[#C9A24D] dark:bg-[#0B1220]'
                  : 'border-[#E2DFD7] dark:border-white/10'
              }`}
            >
              <span className="font-serif font-bold">BM NEWS Wordmark (Default)</span>
              {selectedLogoUrl === null && <Check className="h-3.5 w-3.5 text-[#C9A24D]" />}
            </button>

            {logos.map((logo) => {
              const logoUrl = resolveApiUrl(logo.fileUrl);
              return (
              <div
                key={logo.id}
                className={`flex items-center justify-between gap-2 border px-3 py-2 text-xs ${
                  selectedLogoUrl === logoUrl
                    ? 'border-[#9A7424] bg-[#F8F7F4] dark:border-[#C9A24D] dark:bg-[#0B1220]'
                    : 'border-[#E2DFD7] dark:border-white/10'
                }`}
              >
                <button
                  type="button"
                  onClick={() => setSelectedLogoUrl(logoUrl)}
                  className="flex min-w-0 flex-1 items-center gap-2 text-left"
                >
                  <img src={logoUrl} alt={logo.name} className="h-6 w-10 object-contain" />
                  <span className="truncate">{logo.name}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (selectedLogoUrl === logoUrl) setSelectedLogoUrl(null);
                    void handleDelete(logo.id);
                  }}
                  className="text-slate-400 hover:text-rose-500"
                  aria-label="Delete logo"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
              );
            })}
          </div>
        </section>
      </div>

      {/* Main Composer Workspace */}
      <div className="grid gap-8 lg:grid-cols-12">
        {/* Controls */}
        <div className="space-y-5 border border-[#E2DFD7] bg-white p-5 dark:border-white/10 dark:bg-[#111B2E] lg:col-span-5">
          <div className="flex items-center justify-between border-b border-[#E2DFD7] pb-3 dark:border-white/10">
            <h3 className="font-serif text-lg font-semibold">Graphic Composer</h3>
            <span className="text-xs text-slate-500 dark:text-slate-400">
              {mode === 'reference' ? 'Reference-guided' : 'From scratch'}
            </span>
          </div>

          {/* Preset selector */}
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
              Create from scratch preset
            </label>
            <div className="mt-1.5 grid grid-cols-2 gap-1.5">
              {Object.entries(DEFAULT_PRESETS).map(([key, preset]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => {
                    setMode('scratch');
                    setSelectedRefId(null);
                    setTokens(preset.tokens);
                  }}
                  className={`border px-2.5 py-2 text-left text-xs transition-colors ${
                    mode === 'scratch' && tokens.layoutStyle === key
                      ? 'border-[#9A7424] bg-[#F8F7F4] font-semibold dark:border-[#C9A24D] dark:bg-[#0B1220]'
                      : 'border-[#E2DFD7] text-slate-600 dark:border-white/10 dark:text-slate-300'
                  }`}
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>

          {/* Aspect ratio & Language */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                Social Size
              </label>
              <select
                value={dimension.id}
                onChange={(e) => {
                  const found = SOCIAL_DIMENSIONS.find((d) => d.id === e.target.value);
                  if (found) setDimension(found);
                }}
                className="mt-1 w-full border border-[#E2DFD7] bg-[#F8F7F4] px-2.5 py-2 text-xs dark:border-white/15 dark:bg-[#0B1220] dark:text-white"
              >
                {SOCIAL_DIMENSIONS.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.label} ({d.width}×{d.height})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                Text Direction
              </label>
              <select
                value={lang}
                onChange={(e) => setLang(e.target.value as 'en' | 'ur')}
                className="mt-1 w-full border border-[#E2DFD7] bg-[#F8F7F4] px-2.5 py-2 text-xs dark:border-white/15 dark:bg-[#0B1220] dark:text-white"
              >
                <option value="en">English (LTR)</option>
                <option value="ur">Urdu · اردو (RTL)</option>
              </select>
            </div>
          </div>

          {/* Text Inputs */}
          <div className="space-y-3">
            {(studioGraphicText || selectedStory) && (
              <div className="flex flex-wrap gap-1.5">
                {(studioGraphicText?.exactTitle || selectedStory?.title) && (
                  <button
                    type="button"
                    onClick={() => {
                      setLang('en');
                      setHeadline(studioGraphicText?.exactTitle || selectedStory?.title || '');
                      setDeck(selectedStory?.summary.slice(0, 150) || '');
                    }}
                    className="border border-[#E2DFD7] px-2.5 py-1 text-[11px] font-medium hover:border-[#9A7424] dark:border-white/15 dark:hover:border-[#C9A24D]"
                  >
                    Use Exact News Title
                  </button>
                )}
                {studioGraphicText?.headlineEn && (
                  <button
                    type="button"
                    onClick={() => {
                      setLang('en');
                      setHeadline(studioGraphicText.headlineEn);
                      setDeck(studioGraphicText.captionEn || '');
                    }}
                    className="border border-[#E2DFD7] px-2.5 py-1 text-[11px] font-medium hover:border-[#9A7424] dark:border-white/15 dark:hover:border-[#C9A24D]"
                  >
                    Use AI Hook (EN)
                  </button>
                )}
                {studioGraphicText?.headlineUr && (
                  <button
                    type="button"
                    onClick={() => {
                      setLang('ur');
                      setHeadline(studioGraphicText.headlineUr);
                      setDeck(studioGraphicText.captionUr || '');
                    }}
                    className="border border-[#E2DFD7] px-2.5 py-1 text-[11px] font-medium hover:border-[#9A7424] dark:border-white/15 dark:hover:border-[#C9A24D]"
                  >
                    Use AI Hook (اردو)
                  </button>
                )}
              </div>
            )}
            <div>
              <label className="block text-xs text-slate-500 dark:text-slate-400">Kicker</label>
              <input
                type="text"
                dir={lang === 'ur' ? 'rtl' : 'ltr'}
                value={kicker}
                onChange={(e) => setKicker(e.target.value)}
                className="mt-1 w-full border border-[#E2DFD7] bg-[#F8F7F4] px-3 py-2 text-xs dark:border-white/15 dark:bg-[#0B1220] dark:text-white"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-500 dark:text-slate-400">
                Headline / Hook on Graphic
              </label>
              <textarea
                rows={2}
                dir={lang === 'ur' ? 'rtl' : 'ltr'}
                value={headline}
                onChange={(e) => setHeadline(e.target.value)}
                className={`mt-1 w-full border border-[#E2DFD7] bg-[#F8F7F4] px-3 py-2 text-sm dark:border-white/15 dark:bg-[#0B1220] dark:text-white ${
                  lang === 'ur' ? 'font-urdu text-right' : 'font-serif'
                }`}
              />
            </div>
            <div>
              <label className="block text-xs text-slate-500 dark:text-slate-400">
                Subheadline / Short Hook (optional — leave blank for bold title only)
              </label>
              <textarea
                rows={2}
                dir={lang === 'ur' ? 'rtl' : 'ltr'}
                value={deck}
                onChange={(e) => setDeck(e.target.value)}
                className={`mt-1 w-full border border-[#E2DFD7] bg-[#F8F7F4] px-3 py-2 text-xs dark:border-white/15 dark:bg-[#0B1220] dark:text-white ${
                  lang === 'ur' ? 'font-urdu text-right' : ''
                }`}
              />
            </div>
            <div className="space-y-1.5">
              <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={tokens.showSourceFooter}
                  onChange={(e) => setTokens({ ...tokens, showSourceFooter: e.target.checked })}
                  className="h-3.5 w-3.5 accent-[#C9A24D]"
                />
                <span>Show footer credit on graphic</span>
              </label>
              {tokens.showSourceFooter && (
                <input
                  type="text"
                  value={sourceLabel}
                  onChange={(e) => setSourceLabel(e.target.value)}
                  placeholder="e.g. BM NEWS Desk"
                  className="w-full border border-[#E2DFD7] bg-[#F8F7F4] px-3 py-2 text-xs dark:border-white/15 dark:bg-[#0B1220] dark:text-white"
                />
              )}
            </div>
          </div>

          {tokens.layoutStyle === 'bm-broadcast' && (
            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="block text-[11px] text-slate-500 dark:text-slate-400">
                  Red Badge
                </label>
                <input
                  type="text"
                  value={badgeTop}
                  onChange={(e) => setBadgeTop(e.target.value)}
                  placeholder="BREAKING"
                  className="mt-1 w-full border border-[#E2DFD7] bg-[#F8F7F4] px-2.5 py-1.5 text-xs font-semibold uppercase dark:border-white/15 dark:bg-[#0B1220] dark:text-white"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-500 dark:text-slate-400">
                  Blue Badge
                </label>
                <input
                  type="text"
                  value={badgeBottom}
                  onChange={(e) => setBadgeBottom(e.target.value)}
                  placeholder="NEWS"
                  className="mt-1 w-full border border-[#E2DFD7] bg-[#F8F7F4] px-2.5 py-1.5 text-xs font-semibold uppercase dark:border-white/15 dark:bg-[#0B1220] dark:text-white"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-500 dark:text-slate-400">
                  Gold Words
                </label>
                <input
                  type="text"
                  dir={lang === 'ur' ? 'rtl' : 'ltr'}
                  value={highlightText}
                  onChange={(e) => setHighlightText(e.target.value)}
                  placeholder="Auto (last 2)"
                  className="mt-1 w-full border border-[#E2DFD7] bg-[#F8F7F4] px-2.5 py-1.5 text-xs dark:border-white/15 dark:bg-[#0B1220] dark:text-white"
                />
              </div>
            </div>
          )}

          {/* Colors & News Photo */}
          <div className="grid grid-cols-3 gap-3">
            {[
              { label: 'Canvas', key: 'backgroundColor' as const },
              { label: 'Accent', key: 'accentColor' as const },
              { label: 'Headline', key: 'textColor' as const },
            ].map((c) => (
              <label key={c.key} className="block text-[11px] text-slate-500 dark:text-slate-400">
                {c.label}
                <input
                  type="color"
                  value={tokens[c.key]}
                  onChange={(e) => setTokens({ ...tokens, [c.key]: e.target.value })}
                  className="mt-1 h-8 w-full cursor-pointer border border-[#E2DFD7] bg-transparent p-0.5 dark:border-white/15"
                />
              </label>
            ))}
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                News Photo / Backdrop
              </label>
              <label className="inline-flex cursor-pointer items-center gap-1 text-[11px] font-semibold text-[#9A7424] hover:underline dark:text-[#C9A24D]">
                <Upload className="h-3 w-3" />
                Upload Photo
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={(e) => void handleUploadNewsPhoto(e.target.files)}
                  className="sr-only"
                />
              </label>
            </div>
            <div className="grid grid-cols-3 gap-1.5">
              {BUILTIN_BACKDROPS.map((b) => (
                <button
                  key={b.id}
                  type="button"
                  onClick={() => setBackdropSrc(b.src)}
                  className={`border px-2 py-1.5 text-[11px] truncate ${
                    backdropSrc === b.src
                      ? 'border-[#9A7424] font-semibold dark:border-[#C9A24D]'
                      : 'border-[#E2DFD7] text-slate-500 dark:border-white/10 dark:text-slate-400'
                  }`}
                >
                  {b.label}
                </button>
              ))}
            </div>
            {backdropSrc && tokens.layoutStyle !== 'bm-broadcast' && (
              <label className="block text-[11px] text-slate-500 dark:text-slate-400">
                Backdrop visibility ({Math.round(backdropOpacity * 100)}%)
                <input
                  type="range"
                  min={0.1}
                  max={0.75}
                  step={0.05}
                  value={backdropOpacity}
                  onChange={(e) => setBackdropOpacity(Number(e.target.value))}
                  className="mt-1 w-full accent-[#C9A24D]"
                />
              </label>
            )}
          </div>

          {/* Honest disclosure on paid generative photo backdrops */}
          <div className="border-t border-[#E2DFD7] pt-3 text-[11px] leading-relaxed text-slate-500 dark:border-white/10 dark:text-slate-400">
            <strong className="font-semibold text-[#0F172A] dark:text-slate-200">
              External AI Photo Generation:
            </strong>{' '}
            Not configured. Reference layout extraction, custom brand palettes, logo overlays, RTL Urdu typography, and high-resolution PNG exports work locally with zero extra API billing.
          </div>
        </div>

        {/* Live High-Res Preview */}
        <div className="space-y-4 lg:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
              Output: {dimension.width} × {dimension.height} px · {dimension.ratio} PNG
            </p>
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={handleExportPng}
                className="inline-flex items-center gap-2 border border-[#E2DFD7] bg-white px-4 py-2 text-xs font-semibold text-[#0F172A] hover:border-[#9A7424] dark:border-white/15 dark:bg-[#111B2E] dark:text-slate-200 dark:hover:border-[#C9A24D]"
              >
                <Download className="h-3.5 w-3.5" />
                Export PNG
              </button>
              <button
                type="button"
                onClick={handleSendToStudio}
                className="inline-flex items-center gap-2 bg-[#0B1220] px-4 py-2 text-xs font-semibold text-white hover:bg-[#162238] dark:bg-[#C9A24D] dark:text-[#0B1220] dark:hover:bg-[#D9B768]"
              >
                <Send className="h-3.5 w-3.5" />
                Attach to Post Studio
              </button>
            </div>
          </div>

          <div className="flex items-center justify-center border border-[#E2DFD7] bg-[#F1EFEA] p-4 dark:border-white/10 dark:bg-[#070C17] sm:p-8">
            <canvas
              ref={canvasRef}
              className="max-h-[540px] max-w-full border border-black/10 object-contain shadow-sm dark:border-white/10"
            />
          </div>

          {tokens.designNotes && (
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Style notes: {tokens.designNotes}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
