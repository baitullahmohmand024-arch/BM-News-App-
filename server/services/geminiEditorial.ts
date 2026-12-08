import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import type {
  GraphicLayoutTokens,
  RelatedArticle,
  VerificationReport,
  VerificationStatus,
} from '../../src/shared/types.ts';
import { isSafePublicUrl } from '../security.ts';

const TEXT_MODEL = 'gemini-4-hydrogen';
const FALLBACK_TEXT_MODEL = 'gemini-3.1-flash-lite';

function isQuotaError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err ?? '');
  return msg.includes('RESOURCE_EXHAUSTED') || msg.includes('"code":429') || msg.includes('quota');
}

export function isGeminiConfigured(): boolean {
  return Boolean(process.env.GEMINI_API_KEY?.trim());
}

function getClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured on the server.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function extractJsonBlock(raw: string): string {
  const trimmed = raw.trim();
  const fenced = /^```(?:json)?\s*([\s\S]*?)\s*```$/i.exec(trimmed);
  if (fenced) return fenced[1].trim();
  const firstBrace = trimmed.indexOf('{');
  const lastBrace = trimmed.lastIndexOf('}');
  if (firstBrace >= 0 && lastBrace > firstBrace) {
    return trimmed.slice(firstBrace, lastBrace + 1);
  }
  return trimmed;
}

/**
 * Cross-checks a news story using Google Search grounding + already clustered local RSS sources.
 * Strictly separates confirmed facts, developing reports, and unverified claims.
 */
export async function verifyStoryCrossSource(params: {
  title: string;
  summary: string;
  sourceName: string;
  url: string;
  publishedAt: string;
  country: string;
  category: string;
  relatedArticles: RelatedArticle[];
}): Promise<VerificationReport> {
  const ai = getClient();

  const relatedText =
    params.relatedArticles.length > 0
      ? params.relatedArticles
          .map((a) => `- ${a.sourceName} (${a.publishedAt}): "${a.title}" [${a.url}]`)
          .join('\n')
      : 'None yet in local RSS database.';

  const prompt = `You are a senior newsroom fact-checker for BM NEWS.
Cross-check the following news story using Google Search grounding across independent, reliable news organizations.

PRIMARY REPORT:
- Headline: ${params.title}
- Summary: ${params.summary}
- Publisher: ${params.sourceName}
- Region: ${params.country} | Category: ${params.category}
- Published: ${params.publishedAt}
- URL: ${params.url}

OTHER LOCAL CLUSTERED REPORTS:
${relatedText}

STRICT EDITORIAL RULES:
1. Never describe unverified or single-source claims as confirmed facts.
2. Mark status as "confirmed" ONLY if at least 2 independent, reputable sources corroborate the core facts.
3. Mark status as "developing" if the event is actively unfolding or partially corroborated.
4. Mark status as "disputed" if credible sources contradict each other.
5. Mark status as "unverified" if only one source reports it or independent confirmation is absent.
6. Return ONLY a valid JSON object matching this exact structure (no markdown commentary outside JSON):
{
  "status": "confirmed" | "developing" | "unverified" | "disputed",
  "summary": "2-3 sentence neutral editorial assessment.",
  "confirmedFacts": ["concise verified fact 1", "..."],
  "developingReports": ["aspect still unfolding", "..."],
  "unverifiedClaims": ["claim lacking independent confirmation", "..."]
}`;

  const response = await ai.models.generateContent({
    model: TEXT_MODEL,
    contents: prompt,
    config: {
      tools: [{ googleSearch: {} }],
      thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
    },
  });

  const text = response.text ?? '';
  let parsed: {
    status?: string;
    summary?: string;
    confirmedFacts?: string[];
    developingReports?: string[];
    unverifiedClaims?: string[];
  } = {};

  try {
    parsed = JSON.parse(extractJsonBlock(text));
  } catch {
    parsed = {
      status: params.relatedArticles.length >= 1 ? 'developing' : 'unverified',
      summary: text.slice(0, 420) || 'Verification check completed with partial structured output.',
      confirmedFacts: [],
      developingReports: [params.title],
      unverifiedClaims: [],
    };
  }

  const allowedStatuses: VerificationStatus[] = ['confirmed', 'developing', 'unverified', 'disputed'];
  const status: VerificationStatus = allowedStatuses.includes(parsed.status as VerificationStatus)
    ? (parsed.status as VerificationStatus)
    : 'unverified';

  // Extract real grounded source URLs from Gemini Search Grounding metadata
  const seenUrls = new Set<string>();
  const crossCheckedSources: { title: string; url: string; publisher?: string }[] = [];

  const chunks = response.candidates?.[0]?.groundingMetadata?.groundingChunks ?? [];
  for (const chunk of chunks) {
    const web = chunk.web;
    if (web?.uri && isSafePublicUrl(web.uri) && !seenUrls.has(web.uri)) {
      seenUrls.add(web.uri);
      let publisher: string | undefined;
      try {
        publisher = new URL(web.uri).hostname.replace(/^www\./, '');
      } catch {
        publisher = undefined;
      }
      crossCheckedSources.push({
        title: (web.title || publisher || 'Web Source').slice(0, 140),
        url: web.uri,
        publisher,
      });
    }
  }

  // Include local clustered RSS reports as corroborated references
  for (const rel of params.relatedArticles) {
    if (isSafePublicUrl(rel.url) && !seenUrls.has(rel.url)) {
      seenUrls.add(rel.url);
      crossCheckedSources.push({
        title: rel.title.slice(0, 140),
        url: rel.url,
        publisher: rel.sourceName,
      });
    }
  }

  // Guardrail: never allow "confirmed" if zero corroborating independent sources exist
  const finalStatus: VerificationStatus =
    status === 'confirmed' && crossCheckedSources.length === 0 ? 'developing' : status;

  return {
    status: finalStatus,
    summary:
      typeof parsed.summary === 'string' && parsed.summary.trim()
        ? parsed.summary.trim().slice(0, 600)
        : 'Cross-source assessment completed.',
    confirmedFacts: Array.isArray(parsed.confirmedFacts)
      ? parsed.confirmedFacts.filter((s): s is string => typeof s === 'string').slice(0, 6)
      : [],
    developingReports: Array.isArray(parsed.developingReports)
      ? parsed.developingReports.filter((s): s is string => typeof s === 'string').slice(0, 6)
      : [],
    unverifiedClaims: Array.isArray(parsed.unverifiedClaims)
      ? parsed.unverifiedClaims.filter((s): s is string => typeof s === 'string').slice(0, 6)
      : [],
    crossCheckedSources: crossCheckedSources.slice(0, 8),
    checkedAt: new Date().toISOString(),
  };
}

export interface GeneratedEditorial {
  headlineEn: string;
  captionEn: string;
  descriptionEn: string;
  hashtagsEn: string[];
  headlineUr: string;
  captionUr: string;
  descriptionUr: string;
  hashtagsUr: string[];
}

const BOILERPLATE_RE =
  /واٹس ایپ|یوٹیوب چینل|فیس بک پیج|مزید پڑھیے|تصویر کا ذریعہ|ای میل درج|کاپی رائٹ|subscribe|newsletter|follow us|copyright|all rights reserved|sign up for/i;

function extractKeywordTokens(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]+/gu, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 3)
    .slice(0, 12);
}

/**
 * Safely fetches clean, deduplicated, verified lead paragraphs from the original news article
 * so editorial copy can cover the full story instead of a truncated 1-sentence RSS snippet.
 */
export async function fetchArticleContextExcerpt(
  url: string,
  titleHint = '',
  maxChars = 4200,
): Promise<string> {
  if (!url || !isSafePublicUrl(url)) return '';
  try {
    const res = await fetch(url, {
      headers: {
        'User-Agent':
          'Mozilla/5.0 (compatible; BM-NEWS-Editorial-Desk/1.0; +https://bmnews.local)',
        Accept: 'text/html,application/xhtml+xml;q=0.9,*/*;q=0.5',
      },
      redirect: 'follow',
      signal: AbortSignal.timeout(5500),
    });
    if (!res.ok) return '';
    if (res.url && !isSafePublicUrl(res.url)) return '';
    const ctype = (res.headers.get('content-type') || '').toLowerCase();
    if (!ctype.includes('text/html') && !ctype.includes('application/xhtml')) return '';

    const isLiveBlog = /\/live\//i.test(res.url || url);
    const html = (await res.text()).slice(0, 220_000);
    const cleaned = html
      .replace(/<script[\s\S]*?<\/script>/gi, ' ')
      .replace(/<style[\s\S]*?<\/style>/gi, ' ')
      .replace(/<noscript[\s\S]*?<\/noscript>/gi, ' ')
      .replace(/<footer[\s\S]*?<\/footer>/gi, ' ')
      .replace(/<nav[\s\S]*?<\/nav>/gi, ' ');

    const seen = new Set<string>();
    const allParagraphs: string[] = [];
    const pRegex = /<p\b[^>]*>([\s\S]*?)<\/p>/gi;
    let match: RegExpExecArray | null;
    while ((match = pRegex.exec(cleaned)) !== null && allParagraphs.length < 40) {
      const text = match[1]
        .replace(/<[^>]+>/g, ' ')
        .replace(/&nbsp;/gi, ' ')
        .replace(/&amp;/gi, '&')
        .replace(/&quot;/gi, '"')
        .replace(/&#39;|&apos;/gi, "'")
        .replace(/&lsquo;|&rsquo;/gi, '’')
        .replace(/&ldquo;|&rdquo;/gi, '"')
        .replace(/&lt;/gi, '<')
        .replace(/&gt;/gi, '>')
        .replace(/\s+/g, ' ')
        .trim();
      if (text.length < 45 || /^https?:\/\//i.test(text) || BOILERPLATE_RE.test(text)) continue;
      const key = text.slice(0, 90);
      if (seen.has(key)) continue;
      seen.add(key);
      allParagraphs.push(text);
    }

    if (allParagraphs.length === 0) return '';

    // On live-blog URLs (e.g. BBC Urdu /live/...), only keep paragraphs relevant to this story's headline
    if (isLiveBlog && titleHint.trim()) {
      const tokens = extractKeywordTokens(titleHint);
      const relevant = allParagraphs.filter((p) => {
        const lower = p.toLowerCase();
        const hits = tokens.filter((t) => lower.includes(t)).length;
        return hits >= Math.min(2, Math.max(1, Math.floor(tokens.length / 4)));
      });
      if (relevant.length === 0) return '';
      return relevant.slice(0, 8).join('\n\n').slice(0, maxChars).trim();
    }

    return allParagraphs.slice(0, 12).join('\n\n').slice(0, maxChars).trim();
  } catch {
    return '';
  }
}

/**
 * Generates original bilingual English and Urdu social editorial copy using Gemini structured output.
 */
export async function generateBilingualEditorial(params: {
  title: string;
  summary: string;
  sourceName: string;
  sourceUrl: string;
  country: string;
  category: string;
  verificationStatus: VerificationStatus;
  tone?: 'authoritative' | 'concise' | 'analytical';
  customGuidance?: string;
}): Promise<GeneratedEditorial> {
  const ai = getClient();

  const extraExcerpt = params.sourceUrl
    ? await fetchArticleContextExcerpt(params.sourceUrl, params.title, 4200)
    : '';

  const cautionNote =
    params.verificationStatus === 'confirmed'
      ? 'This story has multi-source confirmation. Keep phrasing sharp, authoritative, and factual.'
      : params.verificationStatus === 'developing'
        ? 'This is a developing news story. Keep facts accurate and avoid stating unconfirmed outcomes as final.'
        : params.verificationStatus === 'disputed'
          ? 'This story contains differing viewpoints. Present the news neutrally and accurately.'
          : 'Stay strictly faithful to the reported facts without adding unsupported details or fabricated quotes.';

  const prompt = `You are a legendary master Pakistani Urdu newsroom chief editor writing for BM NEWS Facebook picture posts.
Write original, copyright-respecting copy in BOTH authentic, gripping, prime-time journalistic Urdu (Nastaliq-ready, like a seasoned BBC Urdu / Geo / Dawn News veteran editor — NEVER robotic or literal translation) and English.

SOURCE MATERIAL (DO NOT COPY VERBATIM):
- Original Headline: ${params.title}
- Summary: ${params.summary}
${extraExcerpt ? `- Full Verified Article Context:\n${extraExcerpt}` : ''}
- Publisher: ${params.sourceName}
- Region: ${params.country}
- Category: ${params.category}
- Verification Status: ${params.verificationStatus.toUpperCase()}
- Tone: ${params.tone || 'authoritative'}
${params.customGuidance ? `- Editor Guidance: ${params.customGuidance}` : ''}

STRICT JOURNALISTIC PATTERN FOR URDU & ENGLISH:
- ${cautionNote}
- NEVER start the headline or description with boring source attribution like "رپورٹ کے مطابق", "بی بی سی اردو کے مطابق", "جنگ نیوز کے مطابق", "ذرائع کے مطابق", or "According to <Publisher>...".
- headlineUr (PICTURE TITLE ON GRAPHIC): Write an UNFORGETTABLE, powerful, crisp Urdu hook headline (6 to 10 words max) crafted like a veteran chief editor — immediately stops the scroll, highlights the strongest human or national angle, crystal clear for large white Nastaliq text on a news card.
- captionUr: Write a sharp 1-line Urdu sub-headline (5 to 9 words) that adds punch right under the title.
- descriptionUr (COMPLETE FACEBOOK POST DESCRIPTION): Write the **COMPLETE, self-contained news story** in polished, flowing journalistic Urdu — NEVER leave it short, vague, or cut off mid-thought! Cover ALL important facts from the source material cleanly in **4 to 5 well-paced paragraphs** (aim for **160 to 250 Urdu words** when full article context is available, or **120 to 160 Urdu words** for brief breaking items):
  1) Opening lead: punchy, direct opening giving the biggest news right away (zero boring "حوالہ" or "رپورٹ کے مطابق").
  2) Key details: who, what, where, when, exact numbers/figures or official announcements reported in the story.
  3) Reactions / statements / background: important context, previous events, or viewpoints mentioned in the report.
  4) Clear closing paragraph: why it matters to readers/Pakistan and what happens next — always end on a complete, satisfying sentence.
  Do NOT paste any website URL or link, and do NOT write "حوالہ:" inside descriptionUr (the app appends "حوالہ: ${params.sourceName}" cleanly at the very end).
- descriptionEn: Same **COMPLETE, self-contained journalistic style** (**4 concise paragraphs, ~140 to 210 English words**), ending cleanly with zero URLs and no "Source:" footer.
- Never fabricate quotations, statistics, dates, casualties, or unnamed officials beyond the provided source material.
- English hashtags: 4 to 6 relevant tags starting with # (including #BMNews).
- Urdu hashtags: 4 to 6 relevant Urdu/bilingual tags starting with # (including #BMNews #PakistanNews #UrduNews).`;

  const requestConfig = {
    systemInstruction:
      'You are the legendary chief bilingual (English & Urdu) newsroom editor at BM NEWS. Your graphic hook headlines are magnetic, sharp, and unforgettable (6-10 words). Your Facebook post descriptions are ALWAYS complete, thorough, well-structured, and never cut off (4-5 crisp journalistic paragraphs, 160-250 Urdu words / 140-210 English words), reading like a master journalist.',
    thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
    responseMimeType: 'application/json',
    responseSchema: {
      type: Type.OBJECT,
      properties: {
        headlineEn: { type: Type.STRING, description: 'Sharp, magnetic English newsroom hook headline (max 90 chars).' },
        captionEn: { type: Type.STRING, description: 'Crisp 1-line English sub-headline.' },
        descriptionEn: {
          type: Type.STRING,
          description:
            'Complete, self-contained journalistic English story: 4 balanced paragraphs (~140-210 words), covering all key facts with a clean ending. No URLs and no Source footer.',
        },
        hashtagsEn: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
          description: '4-6 English hashtags starting with #.',
        },
        headlineUr: {
          type: Type.STRING,
          description:
            'Unforgettable, magnetic veteran-journalist Urdu hook headline for the graphic card (6-10 words in Urdu script).',
        },
        captionUr: { type: Type.STRING, description: 'Crisp 1-line Urdu sub-headline (5-9 words).' },
        descriptionUr: {
          type: Type.STRING,
          description:
            'Complete, self-contained journalistic Urdu story: 4-5 balanced paragraphs (~160-250 Urdu words), covering all key facts, background, and impact with a complete closing sentence. No URLs and no حوالہ footer.',
        },
        hashtagsUr: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
          description: '4-6 Urdu hashtags starting with #.',
        },
      },
      required: [
        'headlineEn',
        'captionEn',
        'descriptionEn',
        'hashtagsEn',
        'headlineUr',
        'captionUr',
        'descriptionUr',
        'hashtagsUr',
      ],
    },
  };

  const callWithRetry = async (model: string, cfg: typeof requestConfig | Omit<typeof requestConfig, 'thinkingConfig'>) => {
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        return await ai.models.generateContent({ model, contents: prompt, config: cfg });
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err ?? '');
        const isTransient = msg.includes('"code":503') || msg.includes('UNAVAILABLE') || msg.includes('high demand');
        if (isTransient && attempt === 0) {
          await new Promise((r) => setTimeout(r, 1400));
          continue;
        }
        throw err;
      }
    }
    throw new Error('Editorial generation failed after retry.');
  };

  let response;
  try {
    response = await callWithRetry(TEXT_MODEL, requestConfig);
  } catch (err) {
    if (isQuotaError(err)) {
      console.warn(
        `[BM NEWS] ${TEXT_MODEL} quota exhausted; retrying editorial generation with ${FALLBACK_TEXT_MODEL}.`,
      );
      const { thinkingConfig: _omit, ...liteConfig } = requestConfig;
      response = await callWithRetry(FALLBACK_TEXT_MODEL, liteConfig);
    } else {
      throw err;
    }
  }

  const raw = (response.text ?? '{}').trim();
  const parsed = JSON.parse(raw) as GeneratedEditorial;

  const normalizeTag = (t: string) => {
    const clean = t.trim().replace(/\s+/g, '');
    if (!clean) return '';
    return clean.startsWith('#') ? clean : `#${clean}`;
  };

  return {
    headlineEn: String(parsed.headlineEn || '').trim(),
    captionEn: String(parsed.captionEn || '').trim(),
    descriptionEn: String(parsed.descriptionEn || '').trim(),
    hashtagsEn: (parsed.hashtagsEn ?? []).map(normalizeTag).filter(Boolean).slice(0, 8),
    headlineUr: String(parsed.headlineUr || '').trim(),
    captionUr: String(parsed.captionUr || '').trim(),
    descriptionUr: String(parsed.descriptionUr || '').trim(),
    hashtagsUr: (parsed.hashtagsUr ?? []).map(normalizeTag).filter(Boolean).slice(0, 8),
  };
}

/**
 * Inspects an uploaded reference graphic with Gemini multimodal vision to extract its
 * exact color palette, typography hierarchy, logo placement, and structural layout tokens.
 */
export async function analyzeReferenceGraphic(
  imageBuffer: Buffer,
  mimeType: string,
): Promise<GraphicLayoutTokens> {
  const ai = getClient();

  const response = await ai.models.generateContent({
    model: TEXT_MODEL,
    contents: {
      parts: [
        {
          inlineData: {
            mimeType,
            data: imageBuffer.toString('base64'),
          },
        },
        {
          text: `Analyze this uploaded social media news graphic reference design for BM NEWS.
Extract its visual palette (hex codes), layout structure, headline alignment, and logo placement so we can faithfully recreate original news graphics in this style without copying copyrighted content.
Ensure high contrast between backgroundColor/surfaceColor and textColor (WCAG AA readable).`,
        },
      ],
    },
    config: {
      thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          layoutStyle: {
            type: Type.STRING,
            description: 'One of: broadsheet-split, navy-gold-frame, minimal-dark, editorial-banner',
          },
          backgroundColor: { type: Type.STRING, description: 'Primary hex background color, e.g. #0B1220' },
          surfaceColor: { type: Type.STRING, description: 'Secondary panel hex color, e.g. #111B2E' },
          accentColor: { type: Type.STRING, description: 'Primary brand accent hex color, e.g. #C9A24D' },
          textColor: { type: Type.STRING, description: 'Main headline text hex color, e.g. #F8FAFC' },
          mutedTextColor: { type: Type.STRING, description: 'Metadata/source caption hex color, e.g. #94A3B8' },
          headlineAlignment: { type: Type.STRING, description: 'One of: left, center, right' },
          logoPosition: { type: Type.STRING, description: 'One of: top-left, top-right, bottom-left, bottom-right' },
          showAccentRule: { type: Type.BOOLEAN },
          showSourceFooter: { type: Type.BOOLEAN },
          designNotes: { type: Type.STRING, description: 'Concise 1-2 sentence summary of the detected visual hierarchy and mood.' },
        },
        required: [
          'layoutStyle',
          'backgroundColor',
          'surfaceColor',
          'accentColor',
          'textColor',
          'mutedTextColor',
          'headlineAlignment',
          'logoPosition',
          'showAccentRule',
          'showSourceFooter',
          'designNotes',
        ],
      },
    },
  });

  const parsed = JSON.parse((response.text ?? '{}').trim()) as Partial<GraphicLayoutTokens>;
  const safeHex = (val: unknown, fallback: string) =>
    typeof val === 'string' && /^#[0-9a-fA-F]{6}$/.test(val.trim()) ? val.trim() : fallback;

  const validLayouts = [
    'bm-urdu-card',
    'bm-broadcast',
    'broadsheet-split',
    'navy-gold-frame',
    'minimal-dark',
    'editorial-banner',
  ] as const;
  const validAlign = ['left', 'center', 'right'] as const;
  const validLogo = ['top-left', 'top-right', 'bottom-left', 'bottom-right'] as const;

  return {
    layoutStyle: validLayouts.includes(parsed.layoutStyle as (typeof validLayouts)[number])
      ? (parsed.layoutStyle as GraphicLayoutTokens['layoutStyle'])
      : 'navy-gold-frame',
    backgroundColor: safeHex(parsed.backgroundColor, '#0B1220'),
    surfaceColor: safeHex(parsed.surfaceColor, '#132038'),
    accentColor: safeHex(parsed.accentColor, '#C9A24D'),
    textColor: safeHex(parsed.textColor, '#F8FAFC'),
    mutedTextColor: safeHex(parsed.mutedTextColor, '#CBD5E1'),
    headlineAlignment: validAlign.includes(parsed.headlineAlignment as (typeof validAlign)[number])
      ? (parsed.headlineAlignment as GraphicLayoutTokens['headlineAlignment'])
      : 'left',
    logoPosition: validLogo.includes(parsed.logoPosition as (typeof validLogo)[number])
      ? (parsed.logoPosition as GraphicLayoutTokens['logoPosition'])
      : 'top-left',
    showAccentRule: parsed.showAccentRule !== false,
    showSourceFooter: parsed.showSourceFooter !== false,
    designNotes:
      typeof parsed.designNotes === 'string' && parsed.designNotes.trim()
        ? parsed.designNotes.trim().slice(0, 280)
        : 'Extracted balanced editorial hierarchy from uploaded reference.',
  };
}
