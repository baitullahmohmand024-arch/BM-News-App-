import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Download,
  ImagePlus,
  RefreshCw,
  Send,
  Wand2,
} from 'lucide-react';
import { api, resolveApiUrl } from '../lib/api';
import {
  DEFAULT_PRESETS,
  SOCIAL_DIMENSIONS,
  composeNewsGraphic,
  type SocialDimension,
} from '../lib/canvasComposer';
import { readFileAsDataUrl } from '../lib/format';
import { hasUrduScript } from './NewsFeedTab';
import type {
  AuthState,
  GraphicLayoutTokens,
  NewsStory,
} from '../shared/types';

interface CreatePostTabProps {
  story: NewsStory | null;
  stories: NewsStory[];
  autoGenerateSignal: number;
  activeLogoUrl: string | null;
  activeTokens: GraphicLayoutTokens;
  activeStyleLabel: string;
  targetPageName: string;
  metaConnected: boolean;
  geminiConfigured: boolean;
  authState: AuthState;
  onRequireAuth: () => void;
  onSelectStory: (story: NewsStory) => void;
  onGoToBrand: () => void;
  onGoToAutoPost: () => void;
  onPublished: () => void;
}

export function CreatePostTab({
  story,
  stories,
  autoGenerateSignal,
  activeLogoUrl,
  activeTokens,
  activeStyleLabel,
  targetPageName,
  metaConnected,
  geminiConfigured,
  authState,
  onRequireAuth,
  onSelectStory,
  onGoToBrand,
  onGoToAutoPost,
  onPublished,
}: CreatePostTabProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const photoInputRef = useRef<HTMLInputElement | null>(null);

  const [dimension, setDimension] = useState<SocialDimension>(SOCIAL_DIMENSIONS[0]); // 1080x1080 Square
  const [postLang, setPostLang] = useState<'ur' | 'en'>('ur');

  // Graphic fields (Short Hook / Title + subline + badges + photo)
  const [badgeTop, setBadgeTop] = useState('BREAKING');
  const [badgeBottom, setBadgeBottom] = useState('NEWS');
  const [headline, setHeadline] = useState('وزیر اعظم کا قوم کے لیے بڑا اعلان');
  const [subline, setSubline] = useState('ملک ترقی کی نئی راہ پر گامزن');
  const [goldWords, setGoldWords] = useState('');
  const [activeCategory, setActiveCategory] = useState('Pakistan');
  const [photoSrc, setPhotoSrc] = useState<string | null>(null);
  const [customPhotoName, setCustomPhotoName] = useState<string | null>(null);

  // Facebook Urdu picture post description & hashtags (NO reference link!)
  const [description, setDescription] = useState('');
  const [hashtags, setHashtags] = useState('#BMNews #PakistanNews #UrduNews #BreakingNews');

  const [generating, setGenerating] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [queueing, setQueueing] = useState(false);
  const [notice, setNotice] = useState<{ type: 'ok' | 'err'; text: string; url?: string } | null>(
    null,
  );

  // Sync story fields when user selects a story
  useEffect(() => {
    if (!story) return;
    const isUr = hasUrduScript(story.title);
    setHeadline(story.title);
    setSubline(
      isUr
        ? story.summary.slice(0, 72)
        : 'تازہ ترین تفصیلات سامنے آ گئیں',
    );
    setGoldWords('');
    setActiveCategory(story.country === 'Pakistan' ? 'Pakistan' : story.category);
    setCustomPhotoName(null);
    setPhotoSrc(
      story.imageUrl
        ? resolveApiUrl(`/api/image-proxy?url=${encodeURIComponent(story.imageUrl)}`)
        : null,
    );
    if (isUr) {
      setDescription(`${story.title}\n\n${story.summary}`);
    } else {
      setDescription(story.summary);
    }
    setNotice(null);
  }, [story?.id]);

  // AI Write Urdu short Hook + Title + Description + Hashtags
  const handleAiWrite = useCallback(
    async (targetStory: NewsStory | null) => {
      if (!targetStory) {
        setNotice({ type: 'err', text: 'Select a news story first to write an Urdu hook & caption.' });
        return;
      }
      if (!geminiConfigured) {
        setNotice({ type: 'err', text: 'AI writer is unavailable right now. You can type directly.' });
        return;
      }
      setGenerating(true);
      setNotice(null);
      try {
        const { editorial } = await api.generateEditorial({
          storyId: targetStory.id,
          title: targetStory.title,
          summary: targetStory.summary,
          sourceName: targetStory.sourceName,
          sourceUrl: targetStory.url,
          country: targetStory.country,
          category: targetStory.category,
          verificationStatus: targetStory.verificationStatus,
          tone: 'authoritative',
          customGuidance:
            'Write like a legendary veteran Pakistani Urdu chief editor. Make headlineUr an unforgettable, scroll-stopping Urdu hook title (6–10 words) for the graphic card. Make captionUr a sharp 1-line sub-headline. Make descriptionUr the COMPLETE, self-contained journalistic Urdu story (4–5 balanced paragraphs, ~160–250 words, never cut off or incomplete) with zero boring source reference at the start and zero URLs.',
        });

        const srcCredit = targetStory.sourceName?.trim() || '';
        if (postLang === 'ur') {
          const cleanBody = (editorial.descriptionUr || '')
            .replace(/^حوالہ\s*[:：].*$/gm, '')
            .trim();
          setHeadline(editorial.headlineUr || targetStory.title);
          setSubline(editorial.captionUr || '');
          setDescription(
            [
              editorial.headlineUr,
              cleanBody,
              srcCredit ? `حوالہ: ${srcCredit}` : '',
            ]
              .filter(Boolean)
              .join('\n\n'),
          );
          setHashtags(
            (editorial.hashtagsUr?.length ? editorial.hashtagsUr : ['#BMNews', '#PakistanNews', '#UrduNews']).join(' '),
          );
        } else {
          const cleanBody = (editorial.descriptionEn || '')
            .replace(/^source\s*[:：].*$/gim, '')
            .trim();
          setHeadline(editorial.headlineEn || targetStory.title);
          setSubline(editorial.captionEn || '');
          setDescription(
            [
              editorial.headlineEn,
              cleanBody,
              srcCredit ? `Source: ${srcCredit}` : '',
            ]
              .filter(Boolean)
              .join('\n\n'),
          );
          setHashtags(
            (editorial.hashtagsEn?.length ? editorial.hashtagsEn : ['#BMNews', '#PakistanNews']).join(' '),
          );
        }
        setGoldWords('');
      } catch (err) {
        setNotice({
          type: 'err',
          text: err instanceof Error ? err.message : 'Could not generate Urdu copy.',
        });
      } finally {
        setGenerating(false);
      }
    },
    [geminiConfigured, postLang],
  );

  // Auto-generate when arriving from "Make Urdu Graphic & Share" button
  const lastSignalRef = useRef(0);
  useEffect(() => {
    if (autoGenerateSignal > 0 && autoGenerateSignal !== lastSignalRef.current && story) {
      lastSignalRef.current = autoGenerateSignal;
      void handleAiWrite(story);
    }
  }, [autoGenerateSignal, story, handleAiWrite]);

  // Live HTML5 Canvas rendering
  const renderCanvas = useCallback(async () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    await composeNewsGraphic(canvas, {
      dimension,
      tokens: activeTokens || DEFAULT_PRESETS['bm-urdu-card'].tokens,
      language: postLang,
      kicker: activeCategory.toUpperCase(),
      headline: headline.trim() || (postLang === 'ur' ? 'بی ایم نیوز تازہ ترین خبر' : 'BM NEWS Update'),
      deck: subline.trim(),
      sourceLabel: story?.sourceName || 'BM NEWS',
      dateLabel: new Date().toLocaleDateString('en-PK', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      }),
      backdropSrc: photoSrc,
      logoSrc: activeLogoUrl,
      badgeTop: badgeTop.trim() || 'BREAKING',
      badgeBottom: badgeBottom.trim() || 'NEWS',
      highlightText: goldWords.trim(),
      activeCategory,
    });
  }, [
    dimension,
    activeTokens,
    postLang,
    activeCategory,
    headline,
    subline,
    story?.sourceName,
    photoSrc,
    activeLogoUrl,
    badgeTop,
    badgeBottom,
    goldWords,
  ]);

  useEffect(() => {
    const id = window.setTimeout(() => {
      void renderCanvas();
    }, 120);
    return () => window.clearTimeout(id);
  }, [renderCanvas]);

  const handleUploadPhoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const { dataUrl } = await readFileAsDataUrl(file);
      setPhotoSrc(dataUrl);
      setCustomPhotoName(file.name);
    } catch (err) {
      setNotice({
        type: 'err',
        text: err instanceof Error ? err.message : 'Unable to read photo.',
      });
    } finally {
      e.target.value = '';
    }
  };

  const getPngDataUrl = async (): Promise<string> => {
    await renderCanvas();
    const canvas = canvasRef.current;
    if (!canvas) throw new Error('Graphic preview is not ready.');
    return canvas.toDataURL('image/png');
  };

  const handleDownload = async () => {
    try {
      const dataUrl = await getPngDataUrl();
      const a = document.createElement('a');
      a.href = dataUrl;
      a.download = `bm-news-${Date.now()}.png`;
      a.click();
    } catch {
      setNotice({ type: 'err', text: 'Could not export PNG. Try uploading the photo directly.' });
    }
  };

  const buildFinalCaption = () => {
    const cleanDesc = description
      .replace(/https?:\/\/\S+/gi, '')
      .trim();
    const cleanTags = hashtags.trim();
    const fallbackHead = headline.trim();
    return [cleanDesc || fallbackHead, cleanTags].filter(Boolean).join('\n\n');
  };

  const handleShareNow = async () => {
    if (!authState.authenticated) {
      onRequireAuth();
      return;
    }
    setPublishing(true);
    setNotice(null);
    try {
      const graphicDataUrl = await getPngDataUrl();
      const message = buildFinalCaption();
      const { record, ok } = await api.publishToFacebook({
        storyId: story?.id ?? null,
        storyTitle: headline.trim() || story?.title || 'BM News Update',
        message,
        sourceUrl: story?.url || '',
        language: postLang,
        verificationStatus: story?.verificationStatus || 'developing',
        graphicDataUrl,
        includeSourceLink: false,
        mode: 'manual',
      });
      onPublished();
      if (ok && record.status === 'published') {
        setNotice({
          type: 'ok',
          text: `Shared picture post to ${record.pageName?.trim() || targetPageName}!`,
          url: record.externalPostUrl || undefined,
        });
      } else {
        setNotice({
          type: 'err',
          text: record.errorMessage || 'Facebook publish failed. Check Auto-Post tab.',
        });
      }
    } catch (err) {
      setNotice({
        type: 'err',
        text: err instanceof Error ? err.message : 'Publishing failed.',
      });
    } finally {
      setPublishing(false);
    }
  };

  const handleQueueForAutoPost = async () => {
    if (!authState.authenticated) {
      onRequireAuth();
      return;
    }
    setQueueing(true);
    setNotice(null);
    try {
      const graphicDataUrl = await getPngDataUrl();
      const tagList = hashtags
        .split(/\s+/)
        .map((t) => t.trim())
        .filter(Boolean);
      await api.saveDraft({
        storyId: story?.id ?? null,
        sourceName: story?.sourceName || 'BM NEWS',
        sourceUrl: story?.url || '',
        verificationStatus: story?.verificationStatus || 'developing',
        language: postLang,
        headlineUr: postLang === 'ur' ? headline.trim() : '',
        captionUr: postLang === 'ur' ? subline.trim() : '',
        descriptionUr: postLang === 'ur' ? description.replace(/https?:\/\/\S+/gi, '').trim() : '',
        hashtagsUr: postLang === 'ur' ? tagList : [],
        headlineEn: postLang === 'en' ? headline.trim() : story?.title || headline.trim(),
        captionEn: postLang === 'en' ? subline.trim() : '',
        descriptionEn: postLang === 'en' ? description.replace(/https?:\/\/\S+/gi, '').trim() : '',
        hashtagsEn: postLang === 'en' ? tagList : [],
        graphicDataUrl,
        status: 'ready',
      });
      setNotice({
        type: 'ok',
        text: `Queued! Your BM News graphic will auto-post to ${targetPageName} on the next schedule cycle.`,
      });
    } catch (err) {
      setNotice({
        type: 'err',
        text: err instanceof Error ? err.message : 'Could not queue post.',
      });
    } finally {
      setQueueing(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 border-b border-[#E2DFD7] pb-5 dark:border-white/10 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-medium text-[#9A7424] dark:text-[#F0B93A]">
            Picture Post Studio · {activeStyleLabel} · No Website Links
          </p>
          <h1 className="mt-1 font-serif text-3xl font-bold tracking-tight">
            Create &amp; Share Post
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <button
            type="button"
            onClick={onGoToBrand}
            className="border border-[#E2DFD7] px-3 py-2 font-medium hover:border-[#9A7424] dark:border-white/15 dark:hover:border-[#F0B93A]"
          >
            Change Logo / Design
          </button>
          <div className="inline-flex bg-[#EBE7DE] p-0.5 dark:bg-[#0A1935]">
            {(
              [
                { id: 'ur', label: 'اردو' },
                { id: 'en', label: 'EN' },
              ] as const
            ).map((l) => (
              <button
                key={l.id}
                type="button"
                onClick={() => setPostLang(l.id)}
                className={`px-3 py-1.5 text-xs font-semibold ${
                  postLang === l.id
                    ? 'bg-white text-[#041029] dark:bg-[#F0B93A] dark:text-[#041029]'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                {l.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Notice Banner */}
      {notice && (
        <div
          className={`flex flex-wrap items-center justify-between gap-3 border px-4 py-3 text-xs ${
            notice.type === 'ok'
              ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-800 dark:text-emerald-300'
              : 'border-rose-500/35 bg-rose-500/10 text-rose-700 dark:text-rose-300'
          }`}
        >
          <span className="inline-flex items-center gap-2 font-medium">
            {notice.type === 'ok' && <CheckCircle2 className="h-4 w-4 shrink-0" />}
            {notice.text}
          </span>
          {notice.url && (
            <a
              href={notice.url}
              target="_blank"
              rel="noopener noreferrer"
              className="font-semibold underline"
            >
              View on Facebook →
            </a>
          )}
        </div>
      )}

      {!metaConnected && (
        <div className="flex flex-wrap items-center justify-between gap-3 border border-[#F0B93A]/40 bg-[#F0B93A]/10 px-4 py-3 text-xs text-[#7C5A10] dark:text-[#F8D67E]">
          <span>
            Connect your <strong>{targetPageName}</strong> Facebook Page once to publish directly.
          </span>
          <button
            type="button"
            onClick={onGoToAutoPost}
            className="font-semibold underline"
          >
            Open Facebook Setup →
          </button>
        </div>
      )}

      {/* Main 2-Column Workspace: Live Graphic Preview + Clean Controls */}
      <div className="grid gap-8 lg:grid-cols-12">
        {/* Left: Live 1080x1080 Broadcast Graphic Preview */}
        <div className="space-y-4 lg:col-span-6">
          <div className="overflow-hidden border border-[#E2DFD7] bg-[#02153E] dark:border-white/15">
            <canvas
              ref={canvasRef}
              className="block h-auto w-full"
              aria-label="Live BM News graphic preview"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="inline-flex bg-[#EBE7DE] p-0.5 dark:bg-[#0A1935]">
              {SOCIAL_DIMENSIONS.map((d) => (
                <button
                  key={d.id}
                  type="button"
                  onClick={() => setDimension(d)}
                  className={`px-2.5 py-1.5 font-mono text-[11px] font-semibold ${
                    dimension.id === d.id
                      ? 'bg-white text-[#041029] dark:bg-[#F0B93A] dark:text-[#041029]'
                      : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {d.ratio}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2">
              <input
                ref={photoInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={(e) => void handleUploadPhoto(e)}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => photoInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 border border-[#E2DFD7] bg-white px-3 py-2 font-semibold hover:border-[#9A7424] dark:border-white/15 dark:bg-[#0A1935] dark:hover:border-[#F0B93A]"
              >
                <ImagePlus className="h-3.5 w-3.5" />
                {customPhotoName ? 'Swap Photo' : 'Upload Photo'}
              </button>
              <button
                type="button"
                onClick={() => void handleDownload()}
                className="inline-flex items-center gap-1.5 border border-[#E2DFD7] bg-white px-3 py-2 font-semibold hover:border-[#9A7424] dark:border-white/15 dark:bg-[#0A1935] dark:hover:border-[#F0B93A]"
              >
                <Download className="h-3.5 w-3.5" />
                PNG
              </button>
            </div>
          </div>
        </div>

        {/* Right: Quick Story Picker + Image Hook + Urdu Description + Share */}
        <div className="space-y-5 lg:col-span-6">
          {/* Quick Story Switcher + AI Write */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="story-picker"
                className="text-xs font-semibold text-slate-600 dark:text-slate-300"
              >
                Selected News Story
              </label>
              <button
                type="button"
                onClick={() => void handleAiWrite(story)}
                disabled={generating || !story}
                className="inline-flex items-center gap-1.5 bg-[#041029] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#0B224E] disabled:opacity-45 dark:bg-[#F0B93A] dark:text-[#041029] dark:hover:bg-[#F8CB5C]"
              >
                {generating ? (
                  <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Wand2 className="h-3.5 w-3.5" />
                )}
                {generating ? 'Writing Urdu…' : 'AI Write Urdu Hook & Caption'}
              </button>
            </div>
            <select
              id="story-picker"
              value={story?.id || ''}
              onChange={(e) => {
                const found = stories.find((s) => s.id === e.target.value);
                if (found) onSelectStory(found);
              }}
              className="w-full border border-[#E2DFD7] bg-white px-3 py-2.5 text-xs focus:border-[#9A7424] focus:outline-none dark:border-white/15 dark:bg-[#0A1935] dark:focus:border-[#F0B93A]"
            >
              <option value="">Custom Post (type your own text below)</option>
              {stories.slice(0, 40).map((s) => (
                <option key={s.id} value={s.id}>
                  {s.sourceName} — {s.title.slice(0, 75)}
                </option>
              ))}
            </select>
          </div>

          {/* Image Short Hook / Title */}
          <div className="space-y-3 border-t border-[#E2DFD7] pt-4 dark:border-white/10">
            <label className="block text-xs">
              <span className="font-semibold text-slate-600 dark:text-slate-300">
                Image Short Hook / Title ({postLang === 'ur' ? 'اردو' : 'English'})
              </span>
              <textarea
                rows={2}
                dir={postLang === 'ur' ? 'rtl' : 'ltr'}
                value={headline}
                onChange={(e) => setHeadline(e.target.value)}
                className={`mt-1.5 w-full border border-[#E2DFD7] bg-white px-3.5 py-2.5 focus:border-[#9A7424] focus:outline-none dark:border-white/15 dark:bg-[#0A1935] dark:focus:border-[#F0B93A] ${
                  postLang === 'ur' ? 'font-urdu text-lg leading-[2]' : 'font-serif text-base'
                }`}
              />
            </label>

            <label className="block text-xs">
              <span className="font-semibold text-slate-600 dark:text-slate-300">
                Sub-line on Image (Optional)
              </span>
              <input
                type="text"
                dir={postLang === 'ur' ? 'rtl' : 'ltr'}
                value={subline}
                onChange={(e) => setSubline(e.target.value)}
                className={`mt-1.5 w-full border border-[#E2DFD7] bg-white px-3.5 py-2 focus:border-[#9A7424] focus:outline-none dark:border-white/15 dark:bg-[#0A1935] dark:focus:border-[#F0B93A] ${
                  postLang === 'ur' ? 'font-urdu text-sm leading-[1.9]' : 'text-xs'
                }`}
              />
            </label>

            <div className="grid grid-cols-3 gap-3 text-xs">
              <label className="block">
                <span className="text-slate-500 dark:text-slate-400">Red Badge</span>
                <input
                  type="text"
                  value={badgeTop}
                  onChange={(e) => setBadgeTop(e.target.value)}
                  className="mt-1 w-full border border-[#E2DFD7] bg-white px-2.5 py-2 text-xs font-semibold dark:border-white/15 dark:bg-[#0A1935]"
                />
              </label>
              <label className="block">
                <span className="text-slate-500 dark:text-slate-400">Blue Badge</span>
                <input
                  type="text"
                  value={badgeBottom}
                  onChange={(e) => setBadgeBottom(e.target.value)}
                  className="mt-1 w-full border border-[#E2DFD7] bg-white px-2.5 py-2 text-xs font-semibold dark:border-white/15 dark:bg-[#0A1935]"
                />
              </label>
              <label className="block">
                <span className="text-slate-500 dark:text-slate-400">Gold Words</span>
                <input
                  type="text"
                  dir={postLang === 'ur' ? 'rtl' : 'ltr'}
                  value={goldWords}
                  onChange={(e) => setGoldWords(e.target.value)}
                  placeholder="Auto last 2"
                  className="mt-1 w-full border border-[#E2DFD7] bg-white px-2.5 py-2 text-xs dark:border-white/15 dark:bg-[#0A1935]"
                />
              </label>
            </div>
          </div>

          {/* Facebook Description & Hashtags */}
          <div className="space-y-3 border-t border-[#E2DFD7] pt-4 dark:border-white/10">
            <label className="block text-xs">
              <span className="font-semibold text-slate-600 dark:text-slate-300">
                Facebook Description ({postLang === 'ur' ? 'اردو تفصیل' : 'English'}) — Picture Post
              </span>
              <textarea
                rows={9}
                dir={postLang === 'ur' ? 'rtl' : 'ltr'}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder={
                  postLang === 'ur'
                    ? 'فیس بک پوسٹ کی اردو تفصیل یہاں لکھیں یا AI بٹن دبائیں…'
                    : 'Write your engaging Facebook photo description…'
                }
                className={`mt-1.5 w-full border border-[#E2DFD7] bg-white px-3.5 py-2.5 focus:border-[#9A7424] focus:outline-none dark:border-white/15 dark:bg-[#0A1935] dark:focus:border-[#F0B93A] ${
                  postLang === 'ur' ? 'font-urdu text-sm leading-[2.1]' : 'text-xs leading-relaxed'
                }`}
              />
            </label>

            <label className="block text-xs">
              <span className="text-slate-500 dark:text-slate-400">Hashtags</span>
              <input
                type="text"
                value={hashtags}
                onChange={(e) => setHashtags(e.target.value)}
                className="mt-1 w-full border border-[#E2DFD7] bg-white px-3 py-2 text-xs text-[#9A7424] dark:border-white/15 dark:bg-[#0A1935] dark:text-[#F0B93A]"
              />
            </label>
          </div>

          {/* Primary Publish Actions */}
          <div className="flex flex-col gap-3 pt-2 sm:flex-row">
            <button
              type="button"
              onClick={() => void handleShareNow()}
              disabled={publishing || queueing}
              className="inline-flex flex-1 items-center justify-center gap-2 bg-[#041029] px-5 py-3.5 text-xs font-bold text-white transition-colors hover:bg-[#0B224E] disabled:opacity-50 dark:bg-[#F0B93A] dark:text-[#041029] dark:hover:bg-[#F8CB5C]"
            >
              <Send className="h-4 w-4" />
              {publishing ? 'Sharing to Facebook…' : `Share to ${targetPageName}`}
            </button>

            <button
              type="button"
              onClick={() => void handleQueueForAutoPost()}
              disabled={publishing || queueing}
              className="inline-flex items-center justify-center gap-2 border border-[#E2DFD7] bg-white px-4 py-3.5 text-xs font-semibold hover:border-[#9A7424] disabled:opacity-50 dark:border-white/15 dark:bg-[#0A1935] dark:hover:border-[#F0B93A]"
            >
              <Clock className="h-4 w-4" />
              {queueing ? 'Queueing…' : 'Queue for Auto-Post'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
