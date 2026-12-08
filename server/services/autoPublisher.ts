import crypto from 'node:crypto';
import { db, getPlatformSettings } from '../db.ts';
import { decryptSecret, isSafePublicUrl } from '../security.ts';
import {
  fetchArticleContextExcerpt,
  generateBilingualEditorial,
  isGeminiConfigured,
  verifyStoryCrossSource,
} from './geminiEditorial.ts';
import { publishToFacebookPage } from './metaPublisher.ts';
import { renderBmBroadcastFallbackPng } from './serverGraphic.ts';
import type {
  AutoPublishRunResult,
  PublishingRecord,
  RelatedArticle,
  VerificationStatus,
} from '../../src/shared/types.ts';

let autoPublishInProgress = false;

export function isAutoPublishRunning(): boolean {
  return autoPublishInProgress;
}

function getHourInTimezone(date: Date, timeZone: string): number {
  try {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone,
      hour: '2-digit',
      hourCycle: 'h23',
    }).formatToParts(date);
    const hourStr = parts.find((p) => p.type === 'hour')?.value;
    const h = Number(hourStr);
    if (Number.isInteger(h) && h >= 0 && h <= 23) return h;
  } catch {
    // Fallback to PKT (UTC+5) if timezone string is unavailable
  }
  return (date.getUTCHours() + 5) % 24;
}

function formatHour12(hour: number): string {
  const h = ((hour % 24) + 24) % 24;
  if (h === 0) return '12:00 AM';
  if (h === 12) return '12:00 PM';
  return h < 12 ? `${h}:00 AM` : `${h - 12}:00 PM`;
}

export function isWithinQuietHours(
  startHour: number,
  endHour: number,
  timeZone: string,
  now = new Date(),
): boolean {
  if (startHour === endHour) return false;
  const currentHour = getHourInTimezone(now, timeZone);
  if (startHour < endHour) {
    return currentHour >= startHour && currentHour < endHour;
  }
  return currentHour >= startHour || currentHour < endHour;
}

const ALLOWED_IMAGE_MIME = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/gif',
]);
const MAX_REMOTE_IMAGE_BYTES = 5 * 1024 * 1024;

async function fetchImageAsDataUrl(url: string | null): Promise<string | null> {
  if (!url || !isSafePublicUrl(url)) return null;
  try {
    const res = await fetch(url, {
      headers: {
        'User-Agent': 'BM-NEWS-Editorial-Publisher/1.0',
        Accept: 'image/png,image/jpeg,image/webp,image/*;q=0.8',
      },
      redirect: 'follow',
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) return null;
    if (res.url && !isSafePublicUrl(res.url)) return null;

    const rawType = (res.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
    const mime = rawType === 'image/jpg' ? 'image/jpeg' : rawType;
    if (!ALLOWED_IMAGE_MIME.has(mime)) return null;

    const contentLength = Number(res.headers.get('content-length') || 0);
    if (contentLength > MAX_REMOTE_IMAGE_BYTES) return null;

    const arrayBuf = await res.arrayBuffer();
    if (arrayBuf.byteLength < 1024 || arrayBuf.byteLength > MAX_REMOTE_IMAGE_BYTES) return null;

    const b64 = Buffer.from(arrayBuf).toString('base64');
    return `data:${mime};base64,${b64}`;
  } catch {
    return null;
  }
}

function stripUrls(text: string): string {
  return text.replace(/https?:\/\/\S+/gi, '').replace(/[ \t]{2,}/g, ' ').trim();
}

function formatPictureCaption(params: {
  language: 'en' | 'ur' | 'both';
  sourceName?: string;
  headlineEn: string;
  captionEn: string;
  descriptionEn: string;
  hashtagsEn: string[];
  headlineUr: string;
  captionUr: string;
  descriptionUr: string;
  hashtagsUr: string[];
}): string {
  const sections: string[] = [];
  const cleanSource = (params.sourceName || '').trim();

  if (params.language === 'ur' || params.language === 'both') {
    const bodyUr = stripUrls(params.descriptionUr)
      .replace(/^حوالہ\s*[:：].*$/gm, '')
      .trim();
    const urParts = [
      stripUrls(params.headlineUr),
      bodyUr || stripUrls(params.captionUr),
      cleanSource ? `حوالہ: ${cleanSource}` : '',
      params.hashtagsUr.map((t) => t.trim()).filter(Boolean).join(' '),
    ].filter(Boolean);
    if (urParts.length > 0) sections.push(urParts.join('\n\n'));
  }

  if (params.language === 'en' || params.language === 'both') {
    const bodyEn = stripUrls(params.descriptionEn)
      .replace(/^source\s*[:：].*$/gim, '')
      .trim();
    const enParts = [
      stripUrls(params.headlineEn),
      bodyEn || stripUrls(params.captionEn),
      cleanSource ? `Source: ${cleanSource}` : '',
      params.hashtagsEn.map((t) => t.trim()).filter(Boolean).join(' '),
    ].filter(Boolean);
    if (enParts.length > 0) sections.push(enParts.join('\n\n'));
  }

  return sections.join('\n\n—\n\n').slice(0, 7500);
}

/**
 * Evaluates qualifying trending news stories and automatically publishes
 * at most ONE native picture-style Facebook post (no website link card)
 * to the connected Facebook Page (defaulting to BM News).
 */
export async function runAutoPublishCycle(
  trigger: 'scheduled' | 'manual' = 'scheduled',
  forceUserId?: string,
): Promise<AutoPublishRunResult> {
  if (autoPublishInProgress) {
    return {
      attempted: false,
      published: false,
      pageName: null,
      record: null,
      skippedReason: 'An automatic publishing check is already in progress.',
    };
  }

  const settings = getPlatformSettings();
  if (settings.globalPaused) {
    return {
      attempted: false,
      published: false,
      pageName: null,
      record: null,
      skippedReason: 'Global Pause switch is enabled in Settings.',
    };
  }

  if (trigger === 'scheduled' && !settings.autoPublishEnabled) {
    return {
      attempted: false,
      published: false,
      pageName: null,
      record: null,
      skippedReason: 'Automatic publishing is disabled in Settings.',
    };
  }

  if (
    trigger === 'scheduled' &&
    settings.quietHoursEnabled &&
    isWithinQuietHours(
      settings.quietHoursStartHour,
      settings.quietHoursEndHour,
      settings.quietHoursTimezone || 'Asia/Karachi',
    )
  ) {
    const tzLabel =
      (settings.quietHoursTimezone || 'Asia/Karachi') === 'Asia/Karachi'
        ? 'PKT'
        : settings.quietHoursTimezone;
    const startLabel = formatHour12(settings.quietHoursStartHour);
    const endLabel = formatHour12(settings.quietHoursEndHour);
    const reason = `Night pause active (${startLabel} – ${endLabel} ${tzLabel}). Auto-posting will resume automatically at ${endLabel} ${tzLabel}.`;
    console.log(`[BM NEWS] Auto-publish (scheduled) skipped — ${reason}`);
    return {
      attempted: false,
      published: false,
      pageName: null,
      record: null,
      skippedReason: reason,
    };
  }

  const ownConn = forceUserId
    ? (db
        .prepare(
          `SELECT user_id, selected_page_id, selected_page_name, token_expires_at, selected_page_token_enc
           FROM meta_connection
           WHERE user_id = ? AND selected_page_id IS NOT NULL AND selected_page_token_enc IS NOT NULL
           LIMIT 1`,
        )
        .get(forceUserId) as
        | {
            user_id: string;
            selected_page_id: string | null;
            selected_page_name: string | null;
            token_expires_at: string | null;
            selected_page_token_enc: string | null;
          }
        | undefined)
    : undefined;

  const latestConn =
    ownConn ||
    (db
      .prepare(
        `SELECT user_id, selected_page_id, selected_page_name, token_expires_at, selected_page_token_enc
         FROM meta_connection
         WHERE selected_page_id IS NOT NULL AND selected_page_token_enc IS NOT NULL
         ORDER BY updated_at DESC LIMIT 1`,
      )
      .get() as
      | {
          user_id: string;
          selected_page_id: string | null;
          selected_page_name: string | null;
          token_expires_at: string | null;
          selected_page_token_enc: string | null;
        }
      | undefined);

  const envPageId = process.env.META_PAGE_ID?.trim();
  const envPageToken = process.env.META_PAGE_ACCESS_TOKEN?.trim();
  const envPageName = process.env.META_PAGE_NAME?.trim() || 'BM News';
  const dbTokenReadable = Boolean(
    latestConn?.selected_page_token_enc && decryptSecret(latestConn.selected_page_token_enc),
  );

  if (!dbTokenReadable && (!envPageId || !envPageToken)) {
    return {
      attempted: false,
      published: false,
      pageName: latestConn?.selected_page_name?.trim() || null,
      record: null,
      skippedReason: latestConn
        ? 'Stored Facebook Page token needs a one-time reconnect after a server reset. Open Auto-Post and tap Connect Facebook Page.'
        : 'No connected Facebook Page found. Connect BM News in Auto-Post.',
    };
  }

  const fallbackUser = db.prepare('SELECT id FROM users ORDER BY created_at ASC LIMIT 1').get() as
    | { id: string }
    | undefined;
  const conn = {
    user_id: forceUserId || latestConn?.user_id || fallbackUser?.id || 'system',
    selected_page_id: dbTokenReadable ? latestConn!.selected_page_id! : envPageId!,
    selected_page_name: dbTokenReadable ? latestConn!.selected_page_name : envPageName,
  };
  const pageName = conn.selected_page_name?.trim() || 'BM News';

  autoPublishInProgress = true;
  try {
    const cooldownIso = new Date(
      Date.now() - Math.max(1, settings.duplicateCooldownHours) * 60 * 60 * 1000,
    ).toISOString();
    const recentFailIso = new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString();
    const freshStoryIso = new Date(Date.now() - 36 * 60 * 60 * 1000).toISOString();

    // 1. First check if editor explicitly marked a composed draft as 'ready'
    const readyDraft = db
      .prepare(
        `SELECT * FROM drafts
         WHERE user_id = ? AND status = 'ready'
           AND (story_id IS NULL OR story_id NOT IN (
             SELECT story_id FROM publishing_history
             WHERE story_id IS NOT NULL AND status = 'published' AND created_at >= ?
           ))
         ORDER BY updated_at ASC
         LIMIT 1`,
      )
      .get(conn.user_id, cooldownIso) as Record<string, unknown> | undefined;

    if (readyDraft) {
      const parseTags = (v: unknown): string[] => {
        try {
          const arr = JSON.parse(String(v || '[]'));
          return Array.isArray(arr) ? arr.filter((x): x is string => typeof x === 'string') : [];
        } catch {
          return [];
        }
      };
      const lang = (readyDraft.language as 'en' | 'ur' | 'both') || settings.defaultPostLanguage;
      const message = formatPictureCaption({
        language: lang,
        sourceName: String(readyDraft.source_name || ''),
        headlineEn: String(readyDraft.headline_en || ''),
        captionEn: String(readyDraft.caption_en || ''),
        descriptionEn: String(readyDraft.description_en || ''),
        hashtagsEn: parseTags(readyDraft.hashtags_en_json),
        headlineUr: String(readyDraft.headline_ur || ''),
        captionUr: String(readyDraft.caption_ur || ''),
        descriptionUr: String(readyDraft.description_ur || ''),
        hashtagsUr: parseTags(readyDraft.hashtags_ur_json),
      });

      const storyMeta = readyDraft.story_id
        ? (db
            .prepare('SELECT trend_score, source_count FROM stories WHERE id = ?')
            .get(String(readyDraft.story_id)) as
            | { trend_score: number; source_count: number }
            | undefined)
        : undefined;

      const record: PublishingRecord = await publishToFacebookPage({
        userId: conn.user_id,
        draftId: String(readyDraft.id),
        storyId: readyDraft.story_id ? String(readyDraft.story_id) : null,
        storyTitle: String(readyDraft.headline_en || readyDraft.headline_ur || 'BM NEWS Update'),
        message: message || String(readyDraft.headline_en || 'BM NEWS Update'),
        sourceUrl: String(readyDraft.source_url || ''),
        language: lang,
        verificationStatus:
          (readyDraft.verification_status as VerificationStatus) || 'developing',
        trendScore: storyMeta?.trend_score ?? settings.minTrendScoreToPublish,
        sourceCount: storyMeta?.source_count ?? settings.minSourcesToPublish,
        graphicDataUrl: readyDraft.graphic_data_url ? String(readyDraft.graphic_data_url) : null,
        includeSourceLink: false,
        mode: 'automated',
      });

      if (record.status === 'published') {
        return {
          attempted: true,
          published: true,
          pageName,
          record,
          skippedReason: null,
        };
      }

      // Mark blocked/failed queued draft so it never stalls future auto-publish cycles
      db.prepare('UPDATE drafts SET status = ?, updated_at = ? WHERE id = ?').run(
        'failed',
        new Date().toISOString(),
        String(readyDraft.id),
      );

      // If it was only blocked by a duplicate rule, immediately continue to a fresh news story
      if (record.status !== 'blocked_by_rule') {
        return {
          attempted: true,
          published: false,
          pageName,
          record,
          skippedReason: record.errorMessage,
        };
      }
    }

    // 2. Otherwise pick the strongest qualifying Pakistani / Urdu trending story (preferring stories with a photo)
    const candidates = db
      .prepare(
        `SELECT * FROM stories
         WHERE is_primary = 1
           AND trend_score >= ?
           AND source_count >= ?
           AND verification_status != 'disputed'
           AND published_at >= ?
           AND id NOT IN (
             SELECT story_id FROM publishing_history
             WHERE story_id IS NOT NULL AND status = 'published' AND created_at >= ?
           )
           AND id NOT IN (
             SELECT story_id FROM publishing_history
             WHERE story_id IS NOT NULL AND mode = 'automated' AND created_at >= ?
           )
         ORDER BY
           (country = 'Pakistan') DESC,
           (source_id IN ('rss-bbc-urdu','rss-express-urdu','rss-jang-urdu','rss-dw-urdu')) DESC,
           (image_url IS NOT NULL) DESC,
           trend_score DESC,
           published_at DESC
         LIMIT 5`,
      )
      .all(
        settings.minTrendScoreToPublish,
        settings.minSourcesToPublish,
        freshStoryIso,
        cooldownIso,
        recentFailIso,
      ) as Array<Record<string, unknown>>;

    if (candidates.length === 0) {
      return {
        attempted: false,
        published: false,
        pageName,
        record: null,
        skippedReason: `No new qualifying stories found (requires trend score ≥ ${settings.minTrendScoreToPublish} and ≥ ${settings.minSourcesToPublish} independent sources).`,
      };
    }

    let chosen: Record<string, unknown> | null = null;
    let chosenStatus: VerificationStatus = 'unverified';

    for (const c of candidates) {
      let vStatus = (c.verification_status as VerificationStatus) || 'unverified';
      if (
        settings.requireVerificationForAutoPublish &&
        vStatus === 'unverified' &&
        isGeminiConfigured()
      ) {
        try {
          const relRows = db
            .prepare(
              `SELECT id, title, source_name, url, published_at
               FROM stories WHERE cluster_id = ? AND is_primary = 0 LIMIT 6`,
            )
            .all(String(c.cluster_id)) as Array<{
            id: string;
            title: string;
            source_name: string;
            url: string;
            published_at: string;
          }>;
          const related: RelatedArticle[] = relRows.map((r) => ({
            id: r.id,
            title: r.title,
            sourceName: r.source_name,
            url: r.url,
            publishedAt: r.published_at,
          }));
          const report = await verifyStoryCrossSource({
            title: String(c.title),
            summary: String(c.summary),
            sourceName: String(c.source_name),
            url: String(c.url),
            publishedAt: String(c.published_at),
            country: String(c.country),
            category: String(c.category),
            relatedArticles: related,
          });
          vStatus = report.status;
          db.prepare(
            'UPDATE stories SET verification_status = ?, verification_report_json = ? WHERE id = ?',
          ).run(report.status, JSON.stringify(report), String(c.id));
        } catch {
          // Keep existing status if verification API is temporarily unavailable
        }
      }

      if (
        !settings.requireVerificationForAutoPublish ||
        vStatus === 'confirmed' ||
        vStatus === 'developing'
      ) {
        chosen = c;
        chosenStatus = vStatus;
        break;
      }
    }

    if (!chosen) {
      return {
        attempted: false,
        published: false,
        pageName,
        record: null,
        skippedReason: 'Top trending stories have not passed independent verification yet.',
      };
    }

    const storyId = String(chosen.id);
    const storyTitle = String(chosen.title);
    const storySummary = String(chosen.summary);
    const sourceName = String(chosen.source_name);
    const sourceUrl = String(chosen.url);
    const country = String(chosen.country);
    const category = String(chosen.category);
    const trendScore = Number(chosen.trend_score ?? 0);
    const sourceCount = Number(chosen.source_count ?? 1);
    const imageUrl = chosen.image_url ? String(chosen.image_url) : null;

    // 3. Draft original senior-journalist Urdu/English picture-post copy (hook first, NO boring hwala at start, hwala cleanly at end)
    let editorial = {
      headlineEn: storyTitle,
      captionEn: `Key development in ${country}.`,
      descriptionEn: storySummary,
      hashtagsEn: ['#BMNews', `#${category.replace(/\s+/g, '')}`, '#BreakingNews', '#PakistanNews'],
      headlineUr: storyTitle,
      captionUr: `${country} سے اہم خبر`,
      descriptionUr: storySummary,
      hashtagsUr: ['#BMNews', '#PakistanNews', '#UrduNews', '#تازہ_ترین'],
    };

    let usedAi = false;
    if (isGeminiConfigured()) {
      try {
        editorial = await generateBilingualEditorial({
          title: storyTitle,
          summary: storySummary,
          sourceName,
          sourceUrl,
          country,
          category,
          verificationStatus: chosenStatus,
          tone: 'authoritative',
          customGuidance:
            'Craft a magnetic, scroll-stopping Urdu hook title (6–10 words) for the picture card like a veteran master Pakistani journalist. Write a COMPLETE, self-contained Urdu description (4–5 crisp paragraphs, ~160–250 words, never cut off or incomplete) covering all key facts, context, and impact. Never start with boring حوالہ / رپورٹ کے مطابق and never include URLs.',
        });
        usedAi = true;
      } catch (err) {
        console.warn(
          `[BM NEWS] Auto-publish editorial AI fallback for "${storyTitle.slice(0, 60)}":`,
          err instanceof Error ? err.message.slice(0, 180) : err,
        );
      }
    }

    if (!usedAi && sourceUrl) {
      const fullExcerpt = await fetchArticleContextExcerpt(sourceUrl, storyTitle, 1800);
      if (fullExcerpt.length > storySummary.length + 80) {
        editorial.descriptionUr = fullExcerpt;
        editorial.descriptionEn = fullExcerpt;
      }
    }

    // 4. Use the real news photo if available; otherwise generate a crisp 1080x1080 BM NEWS Nastaliq Urdu graphic card!
    const postLang = settings.defaultPostLanguage || 'ur';
    let graphicDataUrl = await fetchImageAsDataUrl(imageUrl);
    if (!graphicDataUrl) {
      graphicDataUrl = await renderBmBroadcastFallbackPng({
        headline: postLang === 'en' ? editorial.headlineEn : editorial.headlineUr || storyTitle,
        subheadline: postLang === 'en' ? editorial.captionEn : editorial.captionUr,
        category,
        country,
        sourceName,
        isBreaking: category === 'Breaking News' || trendScore >= 65,
      });
    }

    // 5. Save draft record so editors can inspect or retry from History
    const draftId = crypto.randomUUID();
    const now = new Date().toISOString();
    db.prepare(
      `INSERT INTO drafts (
        id, user_id, story_id, source_name, source_url, verification_status, language,
        headline_en, caption_en, description_en, hashtags_en_json,
        headline_ur, caption_ur, description_ur, hashtags_ur_json,
        graphic_asset_id, graphic_data_url, status, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, 'draft', ?, ?)`,
    ).run(
      draftId,
      conn.user_id,
      storyId,
      sourceName,
      sourceUrl,
      chosenStatus,
      postLang,
      editorial.headlineEn,
      editorial.captionEn,
      editorial.descriptionEn,
      JSON.stringify(editorial.hashtagsEn),
      editorial.headlineUr,
      editorial.captionUr,
      editorial.descriptionUr,
      JSON.stringify(editorial.hashtagsUr),
      graphicDataUrl,
      now,
      now,
    );

    const message = formatPictureCaption({
      language: postLang,
      sourceName,
      ...editorial,
    });

    const record = await publishToFacebookPage({
      userId: conn.user_id,
      draftId,
      storyId,
      storyTitle,
      message,
      sourceUrl,
      language: postLang,
      verificationStatus: chosenStatus,
      trendScore,
      sourceCount,
      graphicDataUrl,
      includeSourceLink: false,
      mode: 'automated',
    });

    if (record.status !== 'published') {
      db.prepare('UPDATE drafts SET status = ?, updated_at = ? WHERE id = ?').run(
        'failed',
        new Date().toISOString(),
        draftId,
      );
    }

    console.log(
      `[BM NEWS] Auto-publish (${trigger}) → ${pageName}: ${record.status}${
        record.externalPostId ? ` (${record.externalPostId})` : ` — ${record.errorMessage}`
      }`,
    );

    return {
      attempted: true,
      published: record.status === 'published',
      pageName,
      record,
      skippedReason: record.status === 'published' ? null : record.errorMessage,
    };
  } finally {
    autoPublishInProgress = false;
  }
}
