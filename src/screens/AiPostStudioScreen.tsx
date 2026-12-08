import React, { useEffect, useMemo, useState } from 'react';
import {
  Copy,
  ExternalLink,
  Image as ImageIcon,
  RefreshCw,
  Save,
  Send,
  Trash2,
  Wand2,
} from 'lucide-react';
import { api } from '../lib/api';
import { formatExactTime, safeExternalHref, verificationLabel } from '../lib/format';
import type {
  AuthState,
  EditorialDraft,
  NewsStory,
  PublishingRecord,
  ScreenId,
  VerificationStatus,
} from '../shared/types';

interface AiPostStudioScreenProps {
  stories: NewsStory[];
  selectedStory: NewsStory | null;
  attachedGraphicDataUrl: string | null;
  onClearAttachedGraphic: () => void;
  onSelectStory: (story: NewsStory | null) => void;
  onSendToGraphics: (payload: {
    kicker: string;
    exactTitle: string;
    headlineEn: string;
    captionEn: string;
    headlineUr: string;
    captionUr: string;
    sourceName: string;
    preferredLang: 'en' | 'ur';
  }) => void;
  authState: AuthState;
  onRequireAuth: () => void;
  onNavigate: (screen: ScreenId) => void;
  onPublishedOrAttempted: () => void;
  geminiConfigured: boolean;
}

export function AiPostStudioScreen({
  stories,
  selectedStory,
  attachedGraphicDataUrl,
  onClearAttachedGraphic,
  onSelectStory,
  onSendToGraphics,
  authState,
  onRequireAuth,
  onNavigate,
  onPublishedOrAttempted,
  geminiConfigured,
}: AiPostStudioScreenProps) {
  const [draftId, setDraftId] = useState<string | null>(null);
  const [sourceTitle, setSourceTitle] = useState('');
  const [sourceSummary, setSourceSummary] = useState('');
  const [sourceName, setSourceName] = useState('');
  const [sourceUrl, setSourceUrl] = useState('');
  const [country, setCountry] = useState('Global');
  const [category, setCategory] = useState('World');
  const [verificationStatus, setVerificationStatus] = useState<VerificationStatus>('unverified');

  const [tone, setTone] = useState<'authoritative' | 'concise' | 'analytical'>('authoritative');
  const [customGuidance, setCustomGuidance] = useState('');
  const [language, setLanguage] = useState<'en' | 'ur' | 'both'>('both');
  const [includeSourceLink, setIncludeSourceLink] = useState(false);

  const [headlineEn, setHeadlineEn] = useState('');
  const [captionEn, setCaptionEn] = useState('');
  const [descriptionEn, setDescriptionEn] = useState('');
  const [hashtagsEnText, setHashtagsEnText] = useState('#BMNews');

  const [headlineUr, setHeadlineUr] = useState('');
  const [captionUr, setCaptionUr] = useState('');
  const [descriptionUr, setDescriptionUr] = useState('');
  const [hashtagsUrText, setHashtagsUrText] = useState('#BMNews');

  const [drafts, setDrafts] = useState<EditorialDraft[]>([]);
  const [generating, setGenerating] = useState(false);
  const [saving, setSaving] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [copied, setCopied] = useState(false);
  const [notice, setNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [lastPublishRecord, setLastPublishRecord] = useState<PublishingRecord | null>(null);

  // Sync when a story is sent from Dashboard / Global / Trending
  useEffect(() => {
    if (!selectedStory) return;
    setDraftId(null);
    setSourceTitle(selectedStory.title);
    setSourceSummary(selectedStory.summary);
    setSourceName(selectedStory.sourceName);
    setSourceUrl(selectedStory.url);
    setCountry(selectedStory.country);
    setCategory(selectedStory.category);
    setVerificationStatus(selectedStory.verificationStatus);
    setNotice(null);
    setLastPublishRecord(null);
  }, [selectedStory]);

  const loadDrafts = async () => {
    if (!authState.authenticated) {
      setDrafts([]);
      return;
    }
    try {
      const res = await api.getDrafts();
      setDrafts(res.drafts);
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    void loadDrafts();
  }, [authState.authenticated]);

  const parseTags = (raw: string): string[] =>
    raw
      .split(/[\s,]+/)
      .map((t) => t.trim())
      .filter(Boolean)
      .map((t) => (t.startsWith('#') ? t : `#${t}`))
      .slice(0, 12);

  const composedMessage = useMemo(() => {
    const blocks: string[] = [];
    if (language === 'en' || language === 'both') {
      const en = [headlineEn.trim(), captionEn.trim(), descriptionEn.trim(), parseTags(hashtagsEnText).join(' ')]
        .filter(Boolean)
        .join('\n\n');
      if (en) blocks.push(en);
    }
    if (language === 'ur' || language === 'both') {
      const ur = [headlineUr.trim(), captionUr.trim(), descriptionUr.trim(), parseTags(hashtagsUrText).join(' ')]
        .filter(Boolean)
        .join('\n\n');
      if (ur) blocks.push(ur);
    }
    if (includeSourceLink && sourceName.trim()) {
      blocks.push(
        sourceUrl.trim()
          ? `Source: ${sourceName.trim()} — ${sourceUrl.trim()}`
          : `Source: ${sourceName.trim()}`,
      );
    }
    return blocks.join('\n\n—\n\n');
  }, [
    language,
    headlineEn,
    captionEn,
    descriptionEn,
    hashtagsEnText,
    headlineUr,
    captionUr,
    descriptionUr,
    hashtagsUrText,
    includeSourceLink,
    sourceName,
    sourceUrl,
  ]);

  const handleGenerate = async () => {
    if (!sourceTitle.trim() || !sourceSummary.trim() || !sourceName.trim()) {
      setNotice({ type: 'err', text: 'Select a discovered story or fill in headline, summary, and source publisher first.' });
      return;
    }
    setGenerating(true);
    setNotice(null);
    try {
      const res = await api.generateEditorial({
        storyId: selectedStory?.id ?? null,
        title: sourceTitle.trim(),
        summary: sourceSummary.trim(),
        sourceName: sourceName.trim(),
        sourceUrl: sourceUrl.trim(),
        country,
        category,
        verificationStatus,
        tone,
        customGuidance: customGuidance.trim() || undefined,
      });
      const ed = res.editorial;
      setHeadlineEn(ed.headlineEn);
      setCaptionEn(ed.captionEn);
      setDescriptionEn(ed.descriptionEn);
      setHashtagsEnText(ed.hashtagsEn.join(' '));
      setHeadlineUr(ed.headlineUr);
      setCaptionUr(ed.captionUr);
      setDescriptionUr(ed.descriptionUr);
      setHashtagsUrText(ed.hashtagsUr.join(' '));
      setNotice({ type: 'ok', text: 'Original English and Urdu copy generated via Gemini.' });
    } catch (err) {
      setNotice({
        type: 'err',
        text: err instanceof Error ? err.message : 'Unable to generate editorial copy.',
      });
    } finally {
      setGenerating(false);
    }
  };

  const handleSaveDraft = async (): Promise<EditorialDraft | null> => {
    if (!authState.authenticated) {
      onRequireAuth();
      return null;
    }
    setSaving(true);
    setNotice(null);
    try {
      const res = await api.saveDraft({
        id: draftId || undefined,
        storyId: selectedStory?.id ?? null,
        sourceName: sourceName.trim(),
        sourceUrl: sourceUrl.trim(),
        verificationStatus,
        language,
        headlineEn: headlineEn.trim(),
        captionEn: captionEn.trim(),
        descriptionEn: descriptionEn.trim(),
        hashtagsEn: parseTags(hashtagsEnText),
        headlineUr: headlineUr.trim(),
        captionUr: captionUr.trim(),
        descriptionUr: descriptionUr.trim(),
        hashtagsUr: parseTags(hashtagsUrText),
        graphicDataUrl: attachedGraphicDataUrl,
        status: 'ready',
      });
      setDraftId(res.draft.id);
      setNotice({ type: 'ok', text: 'Draft saved to your newsroom workspace.' });
      await loadDrafts();
      return res.draft;
    } catch (err) {
      setNotice({ type: 'err', text: err instanceof Error ? err.message : 'Failed to save draft.' });
      return null;
    } finally {
      setSaving(false);
    }
  };

  const handlePublish = async () => {
    if (!authState.authenticated) {
      onRequireAuth();
      return;
    }
    if (!composedMessage.trim()) {
      setNotice({ type: 'err', text: 'Generate or write post copy before publishing.' });
      return;
    }
    setPublishing(true);
    setNotice(null);
    setLastPublishRecord(null);
    try {
      let currentDraftId = draftId;
      if (!currentDraftId) {
        const saved = await handleSaveDraft();
        currentDraftId = saved?.id ?? null;
      }
      const { record, ok } = await api.publishToFacebook({
        draftId: currentDraftId,
        storyId: selectedStory?.id ?? null,
        storyTitle: headlineEn.trim() || headlineUr.trim() || sourceTitle.trim() || 'BM NEWS Post',
        message: composedMessage,
        sourceUrl: includeSourceLink ? sourceUrl.trim() : '',
        includeSourceLink,
        language,
        verificationStatus,
        graphicDataUrl: attachedGraphicDataUrl,
        mode: 'manual',
      });
      setLastPublishRecord(record);
      onPublishedOrAttempted();
      if (ok && record.status === 'published') {
        setNotice({ type: 'ok', text: `Published to Facebook Page (${record.pageName}).` });
      } else {
        setNotice({
          type: 'err',
          text: record.errorMessage || 'Publishing did not succeed. Review rule checks below.',
        });
      }
    } catch (err) {
      setNotice({ type: 'err', text: err instanceof Error ? err.message : 'Publishing error.' });
    } finally {
      setPublishing(false);
    }
  };

  const handleLoadDraft = (d: EditorialDraft) => {
    setDraftId(d.id);
    setSourceName(d.sourceName);
    setSourceUrl(d.sourceUrl);
    setVerificationStatus(d.verificationStatus);
    setLanguage(d.language);
    setHeadlineEn(d.headlineEn);
    setCaptionEn(d.captionEn);
    setDescriptionEn(d.descriptionEn);
    setHashtagsEnText(d.hashtagsEn.join(' '));
    setHeadlineUr(d.headlineUr);
    setCaptionUr(d.captionUr);
    setDescriptionUr(d.descriptionUr);
    setHashtagsUrText(d.hashtagsUr.join(' '));
    setSourceTitle(d.headlineEn || d.headlineUr);
    setNotice(null);
  };

  const handleDeleteDraft = async (id: string) => {
    try {
      await api.deleteDraft(id);
      if (draftId === id) setDraftId(null);
      await loadDrafts();
    } catch {
      // ignore
    }
  };

  const handleCopy = async () => {
    if (!composedMessage) return;
    try {
      await navigator.clipboard.writeText(composedMessage);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore
    }
  };

  const vInfo = verificationLabel(verificationStatus);

  return (
    <div className="space-y-8">
      <div className="border-b border-[#E2DFD7] pb-5 dark:border-white/10">
        <p className="text-xs font-medium text-[#9A7424] dark:text-[#C9A24D]">
          Server-Side Gemini Editorial Engine · Original English &amp; Urdu Copy
        </p>
        <h2 className="mt-1 font-serif text-3xl font-semibold">AI Post Studio</h2>
      </div>

      <div className="grid gap-8 lg:grid-cols-12">
        {/* Left: Source Selection & Editors */}
        <div className="space-y-6 lg:col-span-7">
          {/* Source Selector */}
          <section className="space-y-4 border border-[#E2DFD7] bg-white p-5 dark:border-white/10 dark:bg-[#111B2E]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-serif text-lg font-semibold">1. Source Story &amp; Attribution</h3>
              <span className={`text-xs font-medium ${vInfo.toneClass}`}>{vInfo.text}</span>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                Choose a discovered story
              </label>
              <select
                value={selectedStory?.id ?? ''}
                onChange={(e) => {
                  const found = stories.find((s) => s.id === e.target.value) ?? null;
                  onSelectStory(found);
                }}
                className="mt-1.5 w-full border border-[#E2DFD7] bg-[#F8F7F4] px-3 py-2.5 text-sm text-[#0F172A] outline-none focus:border-[#9A7424] dark:border-white/15 dark:bg-[#0B1220] dark:text-white dark:focus:border-[#C9A24D]"
              >
                <option value="">— Select from live newsroom wire or enter below —</option>
                {stories.slice(0, 50).map((s) => (
                  <option key={s.id} value={s.id}>
                    [{s.country}] {s.title.slice(0, 88)} ({s.sourceName})
                  </option>
                ))}
              </select>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                  Source headline
                </label>
                <input
                  type="text"
                  value={sourceTitle}
                  onChange={(e) => setSourceTitle(e.target.value)}
                  placeholder="Enter verified headline…"
                  className="mt-1 w-full border border-[#E2DFD7] bg-[#F8F7F4] px-3 py-2 text-sm outline-none focus:border-[#9A7424] dark:border-white/15 dark:bg-[#0B1220] dark:text-white dark:focus:border-[#C9A24D]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                  Original publisher
                </label>
                <input
                  type="text"
                  value={sourceName}
                  onChange={(e) => setSourceName(e.target.value)}
                  placeholder="e.g. BBC News, Dawn, Al Jazeera"
                  className="mt-1 w-full border border-[#E2DFD7] bg-[#F8F7F4] px-3 py-2 text-sm outline-none focus:border-[#9A7424] dark:border-white/15 dark:bg-[#0B1220] dark:text-white dark:focus:border-[#C9A24D]"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                Source summary / verified notes
              </label>
              <textarea
                rows={2}
                value={sourceSummary}
                onChange={(e) => setSourceSummary(e.target.value)}
                placeholder="Key verified points to summarize originally…"
                className="mt-1 w-full border border-[#E2DFD7] bg-[#F8F7F4] px-3 py-2 text-sm outline-none focus:border-[#9A7424] dark:border-white/15 dark:bg-[#0B1220] dark:text-white dark:focus:border-[#C9A24D]"
              />
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                  Editorial guidance (optional)
                </label>
                <input
                  type="text"
                  value={customGuidance}
                  onChange={(e) => setCustomGuidance(e.target.value)}
                  placeholder="e.g. Emphasize regional economic impact"
                  className="mt-1 w-full border border-[#E2DFD7] bg-[#F8F7F4] px-3 py-2 text-sm outline-none focus:border-[#9A7424] dark:border-white/15 dark:bg-[#0B1220] dark:text-white dark:focus:border-[#C9A24D]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                  Tone
                </label>
                <select
                  value={tone}
                  onChange={(e) => setTone(e.target.value as typeof tone)}
                  className="mt-1 w-full border border-[#E2DFD7] bg-[#F8F7F4] px-3 py-2 text-sm outline-none focus:border-[#9A7424] dark:border-white/15 dark:bg-[#0B1220] dark:text-white dark:focus:border-[#C9A24D]"
                >
                  <option value="authoritative">Authoritative</option>
                  <option value="concise">Concise Wire</option>
                  <option value="analytical">Analytical</option>
                </select>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Respects copyright: creates original summaries with attribution, never copies full articles.
              </p>
              <button
                type="button"
                onClick={handleGenerate}
                disabled={generating || !geminiConfigured}
                className="inline-flex items-center gap-2 bg-[#0B1220] px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-[#162238] disabled:opacity-50 dark:bg-[#C9A24D] dark:text-[#0B1220] dark:hover:bg-[#D9B768]"
              >
                {generating ? (
                  <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Wand2 className="h-3.5 w-3.5" />
                )}
                {generating ? 'Generating…' : 'Generate English & Urdu'}
              </button>
            </div>
            {!geminiConfigured && (
              <p className="text-xs text-amber-700 dark:text-[#D9B768]">
                Gemini API is not currently configured on the server environment. You can still write and edit posts manually.
              </p>
            )}
          </section>

          {/* Output Language Switch */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h3 className="font-serif text-lg font-semibold">2. Bilingual Editorial Editor</h3>
            <div className="flex items-center gap-1 border border-[#E2DFD7] bg-white p-1 dark:border-white/10 dark:bg-[#111B2E]">
              {(
                [
                  { id: 'both', label: 'Bilingual' },
                  { id: 'en', label: 'English' },
                  { id: 'ur', label: 'اردو (Urdu)' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setLanguage(tab.id)}
                  className={`px-3 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                    language === tab.id
                      ? 'bg-[#0B1220] text-white dark:bg-[#C9A24D] dark:text-[#0B1220]'
                      : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          {/* English Fields */}
          {(language === 'en' || language === 'both') && (
            <section className="space-y-3 border border-[#E2DFD7] bg-white p-5 dark:border-white/10 dark:bg-[#111B2E]">
              <p className="text-xs font-semibold text-[#9A7424] dark:text-[#C9A24D]">
                English Edition (LTR)
              </p>
              <div>
                <label className="block text-xs text-slate-500 dark:text-slate-400">Headline</label>
                <input
                  type="text"
                  value={headlineEn}
                  onChange={(e) => setHeadlineEn(e.target.value)}
                  className="mt-1 w-full border border-[#E2DFD7] bg-[#F8F7F4] px-3 py-2 font-serif text-base font-semibold outline-none focus:border-[#9A7424] dark:border-white/15 dark:bg-[#0B1220] dark:text-white dark:focus:border-[#C9A24D]"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-500 dark:text-slate-400">Short caption</label>
                <textarea
                  rows={2}
                  value={captionEn}
                  onChange={(e) => setCaptionEn(e.target.value)}
                  className="mt-1 w-full border border-[#E2DFD7] bg-[#F8F7F4] px-3 py-2 text-sm outline-none focus:border-[#9A7424] dark:border-white/15 dark:bg-[#0B1220] dark:text-white dark:focus:border-[#C9A24D]"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-500 dark:text-slate-400">
                  Detailed description
                </label>
                <textarea
                  rows={4}
                  value={descriptionEn}
                  onChange={(e) => setDescriptionEn(e.target.value)}
                  className="mt-1 w-full border border-[#E2DFD7] bg-[#F8F7F4] px-3 py-2 text-sm leading-relaxed outline-none focus:border-[#9A7424] dark:border-white/15 dark:bg-[#0B1220] dark:text-white dark:focus:border-[#C9A24D]"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-500 dark:text-slate-400">Hashtags</label>
                <input
                  type="text"
                  value={hashtagsEnText}
                  onChange={(e) => setHashtagsEnText(e.target.value)}
                  className="mt-1 w-full border border-[#E2DFD7] bg-[#F8F7F4] px-3 py-2 font-mono text-xs outline-none focus:border-[#9A7424] dark:border-white/15 dark:bg-[#0B1220] dark:text-white dark:focus:border-[#C9A24D]"
                />
              </div>
            </section>
          )}

          {/* Urdu Fields (RTL Nastaliq) */}
          {(language === 'ur' || language === 'both') && (
            <section className="space-y-3 border border-[#E2DFD7] bg-white p-5 dark:border-white/10 dark:bg-[#111B2E]">
              <p className="text-xs font-semibold text-[#9A7424] dark:text-[#C9A24D]">
                Urdu Edition · اردو (RTL)
              </p>
              <div>
                <label className="block text-xs text-slate-500 dark:text-slate-400">
                  Headline / سرخی
                </label>
                <input
                  type="text"
                  dir="rtl"
                  value={headlineUr}
                  onChange={(e) => setHeadlineUr(e.target.value)}
                  className="font-urdu mt-1 w-full border border-[#E2DFD7] bg-[#F8F7F4] px-3 py-2 text-right text-lg font-semibold outline-none focus:border-[#9A7424] dark:border-white/15 dark:bg-[#0B1220] dark:text-white dark:focus:border-[#C9A24D]"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-500 dark:text-slate-400">
                  Short caption / مختصر کیپشن
                </label>
                <textarea
                  rows={2}
                  dir="rtl"
                  value={captionUr}
                  onChange={(e) => setCaptionUr(e.target.value)}
                  className="font-urdu mt-1 w-full border border-[#E2DFD7] bg-[#F8F7F4] px-3 py-2 text-right text-sm outline-none focus:border-[#9A7424] dark:border-white/15 dark:bg-[#0B1220] dark:text-white dark:focus:border-[#C9A24D]"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-500 dark:text-slate-400">
                  Detailed description / تفصیل
                </label>
                <textarea
                  rows={4}
                  dir="rtl"
                  value={descriptionUr}
                  onChange={(e) => setDescriptionUr(e.target.value)}
                  className="font-urdu mt-1 w-full border border-[#E2DFD7] bg-[#F8F7F4] px-3 py-2 text-right text-sm outline-none focus:border-[#9A7424] dark:border-white/15 dark:bg-[#0B1220] dark:text-white dark:focus:border-[#C9A24D]"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-500 dark:text-slate-400">
                  Hashtags / ہیش ٹیگز
                </label>
                <input
                  type="text"
                  dir="rtl"
                  value={hashtagsUrText}
                  onChange={(e) => setHashtagsUrText(e.target.value)}
                  className="mt-1 w-full border border-[#E2DFD7] bg-[#F8F7F4] px-3 py-2 text-right text-xs outline-none focus:border-[#9A7424] dark:border-white/15 dark:bg-[#0B1220] dark:text-white dark:focus:border-[#C9A24D]"
                />
              </div>
            </section>
          )}
        </div>

        {/* Right: Live Preview, Graphic Attachment, Actions & Saved Drafts */}
        <div className="space-y-6 lg:col-span-5">
          <section className="border border-[#E2DFD7] bg-white p-5 dark:border-white/10 dark:bg-[#111B2E] space-y-4">
            <div className="flex items-center justify-between border-b border-[#E2DFD7] pb-3 dark:border-white/10">
              <h3 className="font-serif text-lg font-semibold">Live Social Preview</h3>
              <span className="font-mono text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
                {composedMessage.length} chars
              </span>
            </div>

            <div className="space-y-3 border border-[#E2DFD7] bg-[#F8F7F4] p-4 text-xs dark:border-white/10 dark:bg-[#0B1220]">
              <div className="flex items-center justify-between">
                <div>
                  <p className="font-serif text-sm font-bold text-[#0B1220] dark:text-[#C9A24D]">
                    BM NEWS
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    {attachedGraphicDataUrl
                      ? 'Picture Post Style · No link card'
                      : includeSourceLink
                        ? 'Link Post Style'
                        : 'Clean Post · No website link'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleCopy}
                  disabled={!composedMessage}
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500 hover:text-[#0B1220] dark:text-slate-400 dark:hover:text-white"
                >
                  <Copy className="h-3 w-3" />
                  {copied ? 'Copied' : 'Copy text'}
                </button>
              </div>

              {composedMessage ? (
                <div className="space-y-3 whitespace-pre-wrap text-[13px] leading-relaxed text-[#0F172A] dark:text-slate-200">
                  {(language === 'en' || language === 'both') && headlineEn && (
                    <div className="space-y-1.5">
                      <p className="font-semibold">{headlineEn}</p>
                      {captionEn && <p>{captionEn}</p>}
                      {descriptionEn && <p className="text-slate-600 dark:text-slate-300">{descriptionEn}</p>}
                      {hashtagsEnText && (
                        <p className="text-[#9A7424] dark:text-[#C9A24D]">
                          {parseTags(hashtagsEnText).join(' ')}
                        </p>
                      )}
                    </div>
                  )}
                  {(language === 'ur' || language === 'both') && headlineUr && (
                    <div
                      dir="rtl"
                      className="font-urdu space-y-1.5 border-t border-[#E2DFD7] pt-3 text-right dark:border-white/10"
                    >
                      <p className="font-semibold text-base">{headlineUr}</p>
                      {captionUr && <p>{captionUr}</p>}
                      {descriptionUr && <p className="text-slate-600 dark:text-slate-300">{descriptionUr}</p>}
                      {hashtagsUrText && (
                        <p className="font-sans text-xs text-[#9A7424] dark:text-[#C9A24D]">
                          {parseTags(hashtagsUrText).join(' ')}
                        </p>
                      )}
                    </div>
                  )}
                  {includeSourceLink && sourceName && (
                    <p className="border-t border-[#E2DFD7] pt-2 text-[11px] text-slate-500 dark:border-white/10 dark:text-slate-400">
                      Source: {sourceName}
                      {safeExternalHref(sourceUrl) && (
                        <>
                          {' · '}
                          <a
                            href={safeExternalHref(sourceUrl)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-0.5 text-[#9A7424] hover:underline dark:text-[#C9A24D]"
                          >
                            Link
                            <ExternalLink className="h-2.5 w-2.5" />
                          </a>
                        </>
                      )}
                    </p>
                  )}
                </div>
              ) : (
                <p className="py-6 text-center text-xs text-slate-500 dark:text-slate-400">
                  Generate bilingual copy or type in the editor to preview your Facebook picture post.
                </p>
              )}

              {attachedGraphicDataUrl ? (
                <div className="space-y-1.5 pt-2">
                  <img
                    src={attachedGraphicDataUrl}
                    alt="Attached BM NEWS graphic"
                    className="w-full border border-[#E2DFD7] object-contain dark:border-white/10"
                  />
                  <div className="flex justify-between text-[11px] text-slate-500">
                    <span>Attached PNG · Publishes as native Facebook Photo</span>
                    <button
                      type="button"
                      onClick={onClearAttachedGraphic}
                      className="text-rose-600 hover:underline dark:text-rose-400"
                    >
                      Remove
                    </button>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() =>
                    onSendToGraphics({
                      kicker: `${country.toUpperCase()} · ${category.toUpperCase()}`,
                      exactTitle: sourceTitle.trim(),
                      headlineEn: headlineEn.trim() || sourceTitle.trim(),
                      captionEn: captionEn.trim() || sourceSummary.trim().slice(0, 150),
                      headlineUr: headlineUr.trim(),
                      captionUr: captionUr.trim(),
                      sourceName: sourceName.trim(),
                      preferredLang: language === 'ur' ? 'ur' : 'en',
                    })
                  }
                  className="flex w-full items-center justify-center gap-2 border border-dashed border-[#9A7424]/60 py-4 text-xs font-semibold text-[#9A7424] hover:bg-[#9A7424]/5 dark:border-[#C9A24D]/50 dark:text-[#C9A24D]"
                >
                  <ImageIcon className="h-4 w-4" />
                  Put Exact Headline on Graphic Design →
                </button>
              )}
            </div>

            <div className="flex items-center justify-between gap-3 text-xs text-slate-600 dark:text-slate-300">
              <label className="inline-flex cursor-pointer items-center gap-2">
                <input
                  type="checkbox"
                  checked={includeSourceLink}
                  onChange={(e) => setIncludeSourceLink(e.target.checked)}
                  className="h-3.5 w-3.5 accent-[#C9A24D]"
                />
                <span>Include website link in caption</span>
              </label>
              <button
                type="button"
                onClick={() => onNavigate('graphics')}
                className="text-[11px] text-[#9A7424] hover:underline dark:text-[#C9A24D]"
              >
                Edit graphic
              </button>
            </div>

            {notice && (
              <div
                className={`border px-3 py-2.5 text-xs ${
                  notice.type === 'ok'
                    ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-800 dark:text-emerald-300'
                    : 'border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300'
                }`}
              >
                {notice.text}
              </div>
            )}

            {lastPublishRecord && (
              <div className="space-y-1.5 border border-[#E2DFD7] p-3 text-[11px] dark:border-white/10">
                <p className="font-semibold text-[#0F172A] dark:text-slate-200">
                  Publishing Audit · {lastPublishRecord.status.replace(/_/g, ' ')}
                </p>
                <ul className="space-y-1">
                  {lastPublishRecord.ruleChecks.map((rc, i) => (
                    <li key={i} className="flex items-start justify-between gap-2">
                      <span className={rc.passed ? 'text-emerald-700 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}>
                        {rc.passed ? 'PASS' : 'FAIL'} · {rc.label}
                      </span>
                      <span className="text-right text-slate-500 dark:text-slate-400">{rc.detail}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => void handleSaveDraft()}
                disabled={saving}
                className="inline-flex flex-1 items-center justify-center gap-2 border border-[#E2DFD7] px-4 py-2.5 text-xs font-semibold text-[#0F172A] transition-colors hover:border-[#9A7424] disabled:opacity-50 dark:border-white/15 dark:text-slate-200 dark:hover:border-[#C9A24D]"
              >
                <Save className="h-3.5 w-3.5" />
                {saving ? 'Saving…' : draftId ? 'Update Draft' : 'Save Draft'}
              </button>
              <button
                type="button"
                onClick={() => void handlePublish()}
                disabled={publishing || !composedMessage}
                className="inline-flex flex-1 items-center justify-center gap-2 bg-[#0B1220] px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-[#162238] disabled:opacity-50 dark:bg-[#C9A24D] dark:text-[#0B1220] dark:hover:bg-[#D9B768]"
              >
                <Send className="h-3.5 w-3.5" />
                {publishing ? 'Publishing…' : 'Publish to Facebook'}
              </button>
            </div>
          </section>

          {/* Saved Drafts */}
          <section className="border border-[#E2DFD7] bg-white p-5 dark:border-white/10 dark:bg-[#111B2E]">
            <h3 className="border-b border-[#E2DFD7] pb-3 font-serif text-base font-semibold dark:border-white/10">
              Saved Drafts ({drafts.length})
            </h3>
            {!authState.authenticated ? (
              <div className="py-5 text-center space-y-2">
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Sign in as an editor to save and manage private drafts.
                </p>
                <button
                  type="button"
                  onClick={onRequireAuth}
                  className="text-xs font-semibold text-[#9A7424] hover:underline dark:text-[#C9A24D]"
                >
                  Open Sign In
                </button>
              </div>
            ) : drafts.length === 0 ? (
              <p className="py-5 text-xs text-slate-500 dark:text-slate-400">
                No saved drafts yet. Generate or write copy and click Save Draft.
              </p>
            ) : (
              <ul className="divide-y divide-[#E2DFD7] dark:divide-white/10">
                {drafts.map((d) => (
                  <li key={d.id} className="flex items-start justify-between gap-3 py-3 text-xs">
                    <button
                      type="button"
                      onClick={() => handleLoadDraft(d)}
                      className="min-w-0 flex-1 text-left"
                    >
                      <p className="truncate font-medium text-[#0F172A] hover:text-[#9A7424] dark:text-slate-100 dark:hover:text-[#C9A24D]">
                        {d.headlineEn || d.headlineUr || 'Untitled Draft'}
                      </p>
                      <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                        {d.language.toUpperCase()} · {d.status} · {formatExactTime(d.updatedAt)}
                      </p>
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDeleteDraft(d.id)}
                      aria-label="Delete draft"
                      className="text-slate-400 hover:text-rose-600 dark:hover:text-rose-400"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
