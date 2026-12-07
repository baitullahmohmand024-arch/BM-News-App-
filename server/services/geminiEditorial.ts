import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import type {
  GraphicLayoutTokens,
  RelatedArticle,
  VerificationReport,
  VerificationStatus,
} from '../../src/shared/types.ts';
import { isSafePublicUrl } from '../security.ts';

const TEXT_MODEL = 'gemini-4-hydrogen';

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

  const cautionNote =
    params.verificationStatus === 'confirmed'
      ? 'This story has multi-source confirmation. Keep phrasing factual and attributed.'
      : params.verificationStatus === 'developing'
        ? 'This is a DEVELOPING story. Use careful, attributed language ("according to reports", "as reported by"). Do not state developing details as final.'
        : params.verificationStatus === 'disputed'
          ? 'This story contains DISPUTED claims. Clearly frame differing reports neutrally.'
          : 'This is a SINGLE-SOURCE / UNVERIFIED report. Explicitly attribute every claim to the original publisher (e.g., "According to <Publisher>...") and NEVER present it as independently confirmed.';

  const prompt = `Draft original, copyright-respecting newsroom social media copy for BM NEWS in BOTH English and authentic, natural newsroom Urdu (Nastaliq-appropriate standard journalistic Urdu, NOT awkward literal translation).

SOURCE MATERIAL (DO NOT COPY VERBATIM):
- Original Headline: ${params.title}
- Summary: ${params.summary}
- Publisher: ${params.sourceName}
- Region: ${params.country}
- Category: ${params.category}
- Verification Status: ${params.verificationStatus.toUpperCase()}
- Tone: ${params.tone || 'authoritative'}
${params.customGuidance ? `- Editor Guidance: ${params.customGuidance}` : ''}

FACTUALITY & COPYRIGHT RULES:
- ${cautionNote}
- Never fabricate quotations, statistics, dates, casualties, or unnamed officials.
- Avoid clickbait, sensationalism, or misleading headlines.
- Include natural attribution to ${params.sourceName}.
- English hashtags: 4 to 6 relevant tags starting with # (including #BMNews).
- Urdu hashtags: 4 to 6 relevant Urdu/bilingual tags starting with # (including #BMNews).`;

  const response = await ai.models.generateContent({
    model: TEXT_MODEL,
    contents: prompt,
    config: {
      systemInstruction:
        'You are the chief bilingual (English & Urdu) social editor at BM NEWS, an authoritative global newsroom. Write crisp, accurate, non-sensational headlines, short captions (1-2 sentences), detailed descriptions (2 short paragraphs), and clean hashtags.',
      thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          headlineEn: { type: Type.STRING, description: 'Original English newsroom headline (max 95 chars).' },
          captionEn: { type: Type.STRING, description: 'Short engaging factual English social caption (1-2 sentences).' },
          descriptionEn: { type: Type.STRING, description: 'Detailed original English post body (2 concise paragraphs with publisher attribution).' },
          hashtagsEn: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
            description: '4-6 English hashtags starting with #.',
          },
          headlineUr: { type: Type.STRING, description: 'Natural journalistic Urdu headline in Urdu script.' },
          captionUr: { type: Type.STRING, description: 'Short factual Urdu social caption (1-2 sentences).' },
          descriptionUr: { type: Type.STRING, description: 'Detailed original Urdu post body (2 concise paragraphs with publisher attribution).' },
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
    },
  });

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

  const validLayouts = ['broadsheet-split', 'navy-gold-frame', 'minimal-dark', 'editorial-banner'] as const;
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
