import type { GraphicLayoutTokens } from '../shared/types';

export interface SocialDimension {
  id: 'square' | 'portrait' | 'landscape' | 'story';
  label: string;
  ratio: string;
  width: number;
  height: number;
}

export const SOCIAL_DIMENSIONS: SocialDimension[] = [
  { id: 'square', label: 'Square Post', ratio: '1:1', width: 1080, height: 1080 },
  { id: 'portrait', label: 'Portrait Feed', ratio: '4:5', width: 1080, height: 1350 },
  { id: 'landscape', label: 'Link / Banner', ratio: '1.91:1', width: 1200, height: 630 },
  { id: 'story', label: 'Vertical Story', ratio: '9:16', width: 1080, height: 1920 },
];

export const DEFAULT_PRESETS: Record<string, { label: string; tokens: GraphicLayoutTokens }> = {
  'navy-gold-frame': {
    label: 'BM News Navy & Gold',
    tokens: {
      layoutStyle: 'navy-gold-frame',
      backgroundColor: '#0B1220',
      surfaceColor: '#111B2E',
      accentColor: '#C9A24D',
      textColor: '#F8FAFC',
      mutedTextColor: '#CBD5E1',
      headlineAlignment: 'left',
      logoPosition: 'top-left',
      showAccentRule: true,
      showSourceFooter: true,
      designNotes: 'Signature BM NEWS dark navy broadsheet frame with warm gold rule.',
    },
  },
  'broadsheet-split': {
    label: 'Archival Broadsheet Light',
    tokens: {
      layoutStyle: 'broadsheet-split',
      backgroundColor: '#F8F7F4',
      surfaceColor: '#EFECE5',
      accentColor: '#9A7424',
      textColor: '#0B1220',
      mutedTextColor: '#475569',
      headlineAlignment: 'left',
      logoPosition: 'top-left',
      showAccentRule: true,
      showSourceFooter: true,
      designNotes: 'Clean archival paper canvas with high-contrast serif typography.',
    },
  },
  'minimal-dark': {
    label: 'Minimal Editorial Dark',
    tokens: {
      layoutStyle: 'minimal-dark',
      backgroundColor: '#080E1A',
      surfaceColor: '#0F172A',
      accentColor: '#D9B768',
      textColor: '#FFFFFF',
      mutedTextColor: '#94A3B8',
      headlineAlignment: 'center',
      logoPosition: 'top-left',
      showAccentRule: true,
      showSourceFooter: true,
      designNotes: 'Centered statement card designed for breaking verified updates.',
    },
  },
  'editorial-banner': {
    label: 'Diplomatic Feature Banner',
    tokens: {
      layoutStyle: 'editorial-banner',
      backgroundColor: '#0D1729',
      surfaceColor: '#16243D',
      accentColor: '#C9A24D',
      textColor: '#F1F5F9',
      mutedTextColor: '#CBD5E1',
      headlineAlignment: 'left',
      logoPosition: 'top-right',
      showAccentRule: true,
      showSourceFooter: true,
      designNotes: 'Full-bleed photographic scrim with bottom-anchored editorial panel.',
    },
  },
};

function loadImageSafe(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function drawCoverImage(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  x: number,
  y: number,
  w: number,
  h: number,
) {
  const imgRatio = img.naturalWidth / Math.max(1, img.naturalHeight);
  const boxRatio = w / Math.max(1, h);
  let sx = 0;
  let sy = 0;
  let sw = img.naturalWidth;
  let sh = img.naturalHeight;

  if (imgRatio > boxRatio) {
    sw = img.naturalHeight * boxRatio;
    sx = (img.naturalWidth - sw) / 2;
  } else {
    sh = img.naturalWidth / boxRatio;
    sy = (img.naturalHeight - sh) / 2;
  }
  ctx.drawImage(img, sx, sy, sw, sh, x, y, w, h);
}

function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number,
): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const lines: string[] = [];
  let current = words[0];

  for (let i = 1; i < words.length; i++) {
    const candidate = `${current} ${words[i]}`;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      lines.push(current);
      current = words[i];
      if (lines.length === maxLines - 1) {
        const rest = words.slice(i).join(' ');
        let clipped = rest;
        while (ctx.measureText(`${clipped}…`).width > maxWidth && clipped.length > 4) {
          clipped = clipped.slice(0, -1).trimEnd();
        }
        lines.push(rest === clipped ? clipped : `${clipped}…`);
        return lines;
      }
    }
  }
  lines.push(current);
  return lines;
}

export interface ComposeGraphicOptions {
  dimension: SocialDimension;
  tokens: GraphicLayoutTokens;
  language: 'en' | 'ur';
  kicker: string;
  headline: string;
  deck: string;
  sourceLabel: string;
  dateLabel: string;
  backdropSrc?: string | null;
  logoSrc?: string | null;
  backdropOpacity?: number;
}

/**
 * Renders a crisp, print-grade social media news graphic onto an HTMLCanvasElement
 * respecting the uploaded reference design tokens, logo placement, and RTL Urdu typography.
 */
export async function composeNewsGraphic(
  canvas: HTMLCanvasElement,
  opts: ComposeGraphicOptions,
): Promise<void> {
  const { width, height } = opts.dimension;
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const { tokens } = opts;
  const isUrdu = opts.language === 'ur';
  const pad = Math.round(Math.min(width, height) * 0.075);

  // Base fill
  ctx.fillStyle = tokens.backgroundColor;
  ctx.fillRect(0, 0, width, height);

  // Load optional backdrop & logo
  const [backdropImg, logoImg] = await Promise.all([
    opts.backdropSrc ? loadImageSafe(opts.backdropSrc) : Promise.resolve(null),
    opts.logoSrc ? loadImageSafe(opts.logoSrc) : Promise.resolve(null),
  ]);

  const isLandscape = width > height;
  const splitMode = tokens.layoutStyle === 'broadsheet-split';

  if (backdropImg) {
    ctx.save();
    if (splitMode) {
      if (isLandscape) {
        drawCoverImage(ctx, backdropImg, width * 0.56, 0, width * 0.44, height);
      } else {
        drawCoverImage(ctx, backdropImg, 0, 0, width, height * 0.44);
      }
    } else {
      ctx.globalAlpha = opts.backdropOpacity ?? 0.34;
      drawCoverImage(ctx, backdropImg, 0, 0, width, height);
      ctx.globalAlpha = 1;
      const grad = ctx.createLinearGradient(0, 0, 0, height);
      grad.addColorStop(0, `${tokens.backgroundColor}CC`);
      grad.addColorStop(0.45, `${tokens.backgroundColor}99`);
      grad.addColorStop(1, `${tokens.backgroundColor}F5`);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, width, height);
    }
    ctx.restore();
  }

  // Subtle architectural outer hairline frame for navy-gold-frame
  if (tokens.layoutStyle === 'navy-gold-frame') {
    const inset = Math.round(pad * 0.42);
    ctx.strokeStyle = `${tokens.accentColor}66`;
    ctx.lineWidth = 2;
    ctx.strokeRect(inset, inset, width - inset * 2, height - inset * 2);
  }

  // Brand header / Logo placement
  const drawBrandMark = (x: number, y: number, align: 'left' | 'right') => {
    if (logoImg) {
      const maxH = Math.round(Math.min(width, height) * 0.068);
      const maxW = Math.round(width * 0.28);
      const ratio = logoImg.naturalWidth / Math.max(1, logoImg.naturalHeight);
      let drawH = maxH;
      let drawW = drawH * ratio;
      if (drawW > maxW) {
        drawW = maxW;
        drawH = drawW / ratio;
      }
      const dx = align === 'right' ? x - drawW : x;
      ctx.drawImage(logoImg, dx, y, drawW, drawH);
    } else {
      ctx.save();
      ctx.font = `700 ${Math.round(Math.min(width, height) * 0.036)}px "Playfair Display", Georgia, serif`;
      ctx.fillStyle = tokens.accentColor;
      ctx.textAlign = align;
      ctx.textBaseline = 'top';
      ctx.fillText('BM NEWS', x, y);
      ctx.restore();
    }
  };

  const logoRight =
    tokens.logoPosition === 'top-right' || tokens.logoPosition === 'bottom-right' || isUrdu;
  const logoBottom =
    tokens.logoPosition === 'bottom-left' || tokens.logoPosition === 'bottom-right';

  const brandX = logoRight ? width - pad : pad;
  const brandY = logoBottom ? height - pad - Math.round(Math.min(width, height) * 0.05) : pad;

  // In split light vertical mode, keep brand legible over top area with soft scrim if image is behind it
  if (splitMode && !isLandscape && backdropImg && !logoBottom) {
    const topGrad = ctx.createLinearGradient(0, 0, 0, height * 0.18);
    topGrad.addColorStop(0, 'rgba(11,18,32,0.72)');
    topGrad.addColorStop(1, 'rgba(11,18,32,0)');
    ctx.fillStyle = topGrad;
    ctx.fillRect(0, 0, width, height * 0.18);
  }

  drawBrandMark(brandX, brandY, logoRight ? 'right' : 'left');

  // Content box calculation
  let contentX = pad;
  let contentW = width - pad * 2;
  let contentStartY = Math.round(height * 0.34);

  if (splitMode && isLandscape) {
    contentW = Math.round(width * 0.56) - pad * 1.6;
    contentStartY = Math.round(height * 0.28);
  } else if (splitMode && !isLandscape) {
    contentStartY = Math.round(height * 0.51);
  } else if (tokens.layoutStyle === 'editorial-banner') {
    contentStartY = Math.round(height * 0.48);
  } else if (tokens.layoutStyle === 'minimal-dark') {
    contentStartY = Math.round(height * 0.32);
  } else if (isLandscape) {
    contentStartY = Math.round(height * 0.28);
  }

  const textAlign: CanvasTextAlign = isUrdu
    ? 'right'
    : tokens.headlineAlignment === 'center' && !splitMode
      ? 'center'
      : tokens.headlineAlignment === 'right'
        ? 'right'
        : 'left';

  const anchorX =
    textAlign === 'center'
      ? contentX + contentW / 2
      : textAlign === 'right'
        ? contentX + contentW
        : contentX;

  ctx.direction = isUrdu ? 'rtl' : 'ltr';
  ctx.textAlign = textAlign;
  ctx.textBaseline = 'top';

  // Kicker (clean editorial text, zero pill)
  const kickerSize = Math.round(Math.min(width, height) * 0.022);
  ctx.font = `600 ${kickerSize}px "Plus Jakarta Sans", sans-serif`;
  ctx.fillStyle = tokens.accentColor;
  const kickerText = opts.kicker.trim() || 'GLOBAL BRIEFING';
  ctx.fillText(kickerText, anchorX, contentStartY);

  // Optional gold hairline rule under kicker
  let cursorY = contentStartY + kickerSize * 1.8;
  if (tokens.showAccentRule) {
    const ruleW = Math.round(Math.min(110, contentW * 0.22));
    const ruleX =
      textAlign === 'center'
        ? anchorX - ruleW / 2
        : textAlign === 'right'
          ? anchorX - ruleW
          : anchorX;
    ctx.fillStyle = tokens.accentColor;
    ctx.fillRect(ruleX, cursorY - kickerSize * 0.35, ruleW, 3);
    cursorY += Math.round(kickerSize * 0.9);
  }

  // Headline
  const baseScale = isLandscape ? 0.068 : splitMode ? 0.052 : 0.061;
  const headlineSize = Math.round(Math.min(width, height) * (isUrdu ? baseScale * 0.9 : baseScale));
  ctx.font = isUrdu
    ? `700 ${headlineSize}px "Noto Nastaliq Urdu", serif`
    : `700 ${headlineSize}px "Playfair Display", Georgia, serif`;
  ctx.fillStyle = tokens.textColor;

  const headlineLines = wrapText(
    ctx,
    opts.headline || (isUrdu ? 'بی ایم نیوز تازہ ترین عالمی خبر' : 'Verified Global News Update'),
    contentW,
    isLandscape ? 3 : 4,
  );
  const headlineLineHeight = Math.round(headlineSize * (isUrdu ? 1.95 : 1.18));

  for (const line of headlineLines) {
    ctx.fillText(line, anchorX, cursorY);
    cursorY += headlineLineHeight;
  }

  // Short deck / caption
  if (opts.deck.trim()) {
    cursorY += Math.round(headlineSize * 0.42);
    const deckSize = Math.round(Math.min(width, height) * (isUrdu ? 0.026 : 0.027));
    ctx.font = isUrdu
      ? `400 ${deckSize}px "Noto Nastaliq Urdu", serif`
      : `400 ${deckSize}px "Plus Jakarta Sans", sans-serif`;
    ctx.fillStyle = tokens.mutedTextColor;
    const deckLines = wrapText(ctx, opts.deck, contentW, isLandscape ? 2 : 3);
    const deckLineHeight = Math.round(deckSize * (isUrdu ? 2.0 : 1.48));
    for (const line of deckLines) {
      if (cursorY + deckLineHeight > height - pad * 1.9) break;
      ctx.fillText(line, anchorX, cursorY);
      cursorY += deckLineHeight;
    }
  }

  // Attribution footer
  if (tokens.showSourceFooter) {
    const footerY = height - pad - Math.round(Math.min(width, height) * 0.025);
    const footerW = splitMode && isLandscape ? contentW : width - pad * 2;
    ctx.fillStyle = `${tokens.mutedTextColor}33`;
    ctx.fillRect(pad, footerY - 18, footerW, 1);

    const metaSize = Math.round(Math.min(width, height) * 0.019);
    ctx.font = `500 ${metaSize}px "JetBrains Mono", monospace`;
    ctx.fillStyle = tokens.mutedTextColor;
    ctx.direction = 'ltr';
    ctx.textAlign = 'left';
    const attribution = opts.sourceLabel.trim()
      ? `Source: ${opts.sourceLabel.trim()}`
      : 'BM NEWS Desk';
    ctx.fillText(attribution, pad, footerY);

    if (!logoBottom) {
      ctx.textAlign = 'right';
      ctx.fillText(opts.dateLabel || 'bmnews', pad + footerW, footerY);
    }
  }
}
