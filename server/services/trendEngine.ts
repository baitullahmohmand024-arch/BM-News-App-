import type { NewsCategory, PlatformSettings, TrendBreakdown } from '../../src/shared/types.ts';

const STOP_WORDS = new Set([
  'the', 'a', 'an', 'and', 'or', 'but', 'in', 'on', 'at', 'to', 'for', 'of',
  'with', 'by', 'from', 'as', 'is', 'was', 'are', 'were', 'be', 'been', 'being',
  'have', 'has', 'had', 'do', 'does', 'did', 'will', 'would', 'could', 'should',
  'may', 'might', 'can', 'this', 'that', 'these', 'those', 'it', 'its', 'they',
  'their', 'them', 'he', 'she', 'his', 'her', 'we', 'our', 'you', 'your', 'after',
  'before', 'over', 'under', 'into', 'out', 'about', 'up', 'down', 'new', 'says',
  'say', 'said', 'report', 'reports', 'amid', 'news', 'latest', 'live', 'update',
  'اور', 'کا', 'کی', 'کے', 'کو', 'میں', 'سے', 'پر', 'نے', 'ہے', 'ہیں', 'تھا',
  'تھی', 'تھے', 'ہو', 'کر', 'لئے', 'لیے', 'بھی', 'یہ', 'وہ', 'اس', 'ان', 'ایک',
  'گیا', 'گئی', 'گئے', 'دیا', 'دی', 'نہیں', 'بعد', 'قبل', 'تک', 'کہ', 'جو',
]);

export function normalizeTitle(title: string): string {
  return title
    .toLowerCase()
    .replace(/['’`]/g, '')
    .replace(/[^a-z0-9\u0600-\u06FF\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function extractSignificantTokens(title: string): Set<string> {
  const norm = normalizeTitle(title);
  const tokens = norm
    .split(' ')
    .filter((t) => t.length >= 2 && !STOP_WORDS.has(t));
  return new Set(tokens);
}

export function jaccardSimilarity(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 || b.size === 0) return 0;
  let intersection = 0;
  for (const token of a) {
    if (b.has(token)) intersection++;
  }
  const union = a.size + b.size - intersection;
  return union === 0 ? 0 : intersection / union;
}

/**
 * Classifies a story into one of the 12 supported BM NEWS categories using transparent keyword rules.
 */
export function classifyCategory(
  title: string,
  summary: string,
  fallbackCategory: string,
): NewsCategory {
  const text = `${title} ${summary}`.toLowerCase();

  if (/\b(breaking|urgent|just in|developing story|flash alert)\b/.test(text) || /بریکنگ|اہم خبر|فوری/.test(text)) {
    return 'Breaking News';
  }
  if (
    /\b(war|airstrike|airstrikes|missile|ceasefire|troops|military|invasion|conflict|shelling|hostage|border clash|drone strike|artillery|nato|pentagon)\b/.test(
      text,
    ) ||
    /حملہ|حملے|فوج|جنگ|میزائل|دھماکہ|سرحد|اسرائیل|فلسطین|غزہ/.test(text)
  ) {
    return 'International Conflicts';
  }
  if (
    /\b(climate|emissions|carbon|wildfire|heatwave|flood|floods|earthquake|hurricane|cyclone|glacier|renewable|solar|drought|cop\d{2}|global warming)\b/.test(
      text,
    ) ||
    /زلزلہ|سیلاب|بارش|موسم|گرمی|سموگ|آلودگی/.test(text)
  ) {
    return 'Climate';
  }
  if (
    /\b(ai|artificial intelligence|cyber|software|semiconductor|chip|apple|google|microsoft|meta|openai|nvidia|smartphone|robot|robotics|tech|startup|algorithm|quantum)\b/.test(
      text,
    ) ||
    /ٹیکنالوجی|انٹرنیٹ|موبائل|سائبر|گوگل|مصنوعی ذہانت/.test(text)
  ) {
    return 'Technology';
  }
  if (
    /\b(economy|economic|inflation|gdp|imf|world bank|stock|stocks|market|trade|tariff|tariffs|oil price|central bank|fed|interest rate|billion|million|export|import|currency|rupee|dollar|bank|investment)\b/.test(
      text,
    ) ||
    /معیشت|ڈالر|روپیہ|پیٹرول|بجٹ|آئی ایم ایف|اسٹاک|سونا|مہنگائی|کاروبار|بینک|ٹیکس/.test(text)
  ) {
    return 'Business';
  }
  if (
    /\b(election|parliament|senate|congress|president|prime minister|minister|cabinet|diplomat|diplomacy|summit|sanctions|treaty|government|policy|supreme court|coalition|vote|ballot|pm |foreign office)\b/.test(
      text,
    ) ||
    /وزیراعظم|وزیر|پارلیمنٹ|قومی اسمبلی|سینیٹ|حکومت|الیکشن|عدالت|سپریم کورٹ|صدر|سیاست|کابینہ/.test(text)
  ) {
    return 'Politics';
  }
  if (
    /\b(nasa|space|mars|moon|asteroid|telescope|physics|researchers|scientists|study finds|discovery|biology|genetics|fossil|satellite|orbit|laboratory)\b/.test(
      text,
    ) ||
    /سائنس|خلا|تحقیق|سائنسدان/.test(text)
  ) {
    return 'Science';
  }
  if (
    /\b(health|hospital|vaccine|virus|disease|who |cancer|medical|doctor|patients|pandemic|outbreak|mental health|clinical trial|drug approval|polio)\b/.test(
      text,
    ) ||
    /صحت|ہسپتال|اسپتال|ڈاکٹر|ویکسین|پولیو|وائرس/.test(text)
  ) {
    return 'Health';
  }
  if (
    /\b(cricket|football|soccer|fifa|olympics|tennis|nba|nfl|match|tournament|championship|world cup|goal|wicket|test series|athlete|coach|league)\b/.test(
      text,
    ) ||
    /کرکٹ|میچ|پی ایس ایل|فٹبال|ہاکی|ورلڈ کپ|کپتان|کھلاڑی|وکٹ|بابر|شاہین/.test(text)
  ) {
    return 'Sports';
  }
  if (
    /\b(school|university|students|education|curriculum|exam|scholarship|teacher|college|literacy|campus|degree)\b/.test(
      text,
    )
  ) {
    return 'Education';
  }
  if (
    /\b(film|movie|cinema|actor|actress|music|album|concert|oscar|grammy|box office|netflix|celebrity|festival|drama|television)\b/.test(
      text,
    )
  ) {
    return 'Entertainment';
  }

  return (fallbackCategory as NewsCategory) || 'World';
}

const REGION_MATCHERS: { region: string; pattern: RegExp }[] = [
  {
    region: 'Pakistan',
    pattern: /\b(pakistan|pakistani|islamabad|karachi|lahore|peshawar|quetta|rawalpindi|punjab|sindh|balochistan|khyber|kpk|imran khan|shehbaz|cpec|pcb|rupee)\b/i,
  },
  {
    region: 'Afghanistan',
    pattern: /\b(afghanistan|afghan|kabul|kandahar|taliban|herat|helmand|durand)\b/i,
  },
  {
    region: 'Middle East',
    pattern: /\b(gaza|israel|israeli|palestine|palestinian|iran|iranian|tehran|saudi|riyadh|uae|dubai|abu dhabi|qatar|doha|lebanon|beirut|syria|damascus|iraq|baghdad|yemen|jordan|egypt|cairo|red sea|middle east)\b/i,
  },
  {
    region: 'Turkey',
    pattern: /\b(turkey|turkiye|türkiye|turkish|ankara|istanbul|erdogan|erdoğan)\b/i,
  },
  {
    region: 'India',
    pattern: /\b(india|indian|new delhi|delhi|mumbai|modi|bengaluru|kashmir|hyderabad|chennai|kolkata|isro|bcci)\b/i,
  },
  {
    region: 'China',
    pattern: /\b(china|chinese|beijing|shanghai|hong kong|taiwan|xi jinping|shenzhen|south china sea|yuan)\b/i,
  },
  {
    region: 'United States',
    pattern: /\b(united states|u\.s\.|us |usa|american|washington|white house|pentagon|wall street|congress|senate|california|new york|texas|federal reserve|trump|biden)\b/i,
  },
  {
    region: 'United Kingdom',
    pattern: /\b(united kingdom|u\.k\.|uk |britain|british|london|downing street|westminster|scotland|england|wales|bank of england|starmer|nhs)\b/i,
  },
];

export function detectRegion(title: string, summary: string, providerCountry: string): string {
  const text = `${title} ${summary}`;
  for (const matcher of REGION_MATCHERS) {
    if (matcher.pattern.test(text)) {
      return matcher.region;
    }
  }
  return providerCountry || 'Global';
}

const CATEGORY_IMPORTANCE: Record<string, number> = {
  'Breaking News': 15,
  'International Conflicts': 14,
  Politics: 12,
  World: 11,
  Business: 11,
  Technology: 11,
  Climate: 11,
  Health: 10,
  Science: 10,
  Education: 8,
  Sports: 8,
  Entertainment: 6,
};

/**
 * Computes a transparent, explainable Trend Score (0-100).
 * Clearly separates MEASURED signals (freshness, independent source count, configured priority, feed position)
 * from ESTIMATED engagement potential (never invents traffic or pageview figures).
 */
export function computeTrendScore(params: {
  publishedAt: string;
  sourceCount: number;
  country: string;
  category: string;
  feedRank: number;
  title: string;
  settings: PlatformSettings;
}): { score: number; breakdown: TrendBreakdown } {
  const nowMs = Date.now();
  const pubMs = Date.parse(params.publishedAt);
  const ageHours = Number.isFinite(pubMs) ? Math.max(0, (nowMs - pubMs) / (1000 * 60 * 60)) : 24;

  // 1. Freshness (0-25, measured from publication timestamp)
  const freshnessScore = Math.round(Math.max(2, 25 * Math.exp(-ageHours / 14)) * 10) / 10;

  // 2. Coverage across independent sources (0-25, measured cluster count)
  const effectiveSources = Math.max(1, params.sourceCount);
  const coverageScore = Math.min(25, Math.round((6 + (effectiveSources - 1) * 7.5) * 10) / 10);

  // 3. Regional priority weight (0-20, configured editorial weight)
  const regionWeight = params.settings.regionPriorities[params.country] ?? 55;
  const regionScore = Math.round(((Math.min(100, Math.max(0, regionWeight)) / 100) * 20) * 10) / 10;

  // 4. Category / story importance (0-15)
  const importanceScore = CATEGORY_IMPORTANCE[params.category] ?? 9;

  // 5. Estimated engagement potential (0-15) — EXPLICITLY estimated from RSS prominence & multi-source pickup
  //    NOT measured traffic or pageviews.
  const rankSignal = Math.max(0, 1 - Math.min(20, Math.max(0, params.feedRank)) / 20); // top of feed = 1.0
  const pickupBoost = effectiveSources >= 3 ? 4 : effectiveSources === 2 ? 2.5 : 0;
  const urgencyCue = /\b(breaking|urgent|summit|deal|historic|crisis|alert|ban|launches|record|warns)\b/i.test(
    params.title,
  )
    ? 2
    : 0;
  const engagementPotential = Math.min(
    15,
    Math.round((rankSignal * 9 + pickupBoost + urgencyCue) * 10) / 10,
  );

  const measuredSubtotal = Math.round((freshnessScore + coverageScore + regionScore) * 10) / 10;
  const estimatedSubtotal = Math.round((importanceScore + engagementPotential) * 10) / 10;
  const score = Math.min(100, Math.round((measuredSubtotal + estimatedSubtotal) * 10) / 10);

  const reasons: string[] = [];
  if (ageHours <= 2) {
    reasons.push('Published within the last 2 hours');
  } else if (ageHours <= 6) {
    reasons.push(`Published ${Math.round(ageHours)}h ago`);
  } else {
    reasons.push(`Published ${Math.round(ageHours)}h ago`);
  }
  if (effectiveSources > 1) {
    reasons.push(`corroborated across ${effectiveSources} independent sources`);
  } else {
    reasons.push('single-source report (awaiting wider pickup)');
  }
  if (regionWeight >= 80) {
    reasons.push(`priority region (${params.country})`);
  }
  if (params.feedRank <= 3) {
    reasons.push('top-of-feed editorial placement');
  }

  return {
    score,
    breakdown: {
      freshnessScore,
      coverageScore,
      regionScore,
      importanceScore,
      engagementPotential,
      measuredSubtotal,
      estimatedSubtotal,
      explanation: reasons.join(' · '),
    },
  };
}
