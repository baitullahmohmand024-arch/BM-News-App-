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

export const OFFICIAL_LOGO_URL =
  '/assets/aistudio/file_0000000073448230ba7753929df0e56e_31d0a658.png';

export const OFFICIAL_URDU_TEMPLATE_URL =
  '/assets/aistudio/square-1-1-1796660485753_d41ef3dd.jpeg';

export const OFFICIAL_URDU_SAMPLE_URL =
  '/assets/aistudio/square-1-1-1796660747148_2fea0eff.jpeg';

export const OFFICIAL_REFERENCE_PREVIEW =
  '/assets/aistudio/file_00000000a92c82468ac5b3d60b6c8803_1ee28560.png';

export const DEFAULT_PRESETS: Record<string, { label: string; tokens: GraphicLayoutTokens }> = {
  'bm-urdu-card': {
    label: 'BM Urdu Card (ہر خبر سے باخبر)',
    tokens: {
      layoutStyle: 'bm-urdu-card',
      backgroundColor: '#062A53',
      surfaceColor: '#062A53',
      accentColor: '#FFD100',
      textColor: '#FFFFFF',
      mutedTextColor: '#E2E8F0',
      headlineAlignment: 'center',
      logoPosition: 'top-left',
      showAccentRule: false,
      showSourceFooter: false,
      designNotes:
        'Official BM News blank Urdu card template: white top bar with ہر خبر سے باخبر, red circular BM News logo badge, deep navy center for bold white Noto Nastaliq Urdu headline, and yellow bottom banner.',
    },
  },
  'bm-broadcast': {
    label: 'BM Broadcast (Photo Split)',
    tokens: {
      layoutStyle: 'bm-broadcast',
      backgroundColor: '#02153E',
      surfaceColor: '#032A6B',
      accentColor: '#F5C13A',
      textColor: '#FFFFFF',
      mutedTextColor: '#E2E8F0',
      headlineAlignment: 'center',
      logoPosition: 'top-left',
      showAccentRule: true,
      showSourceFooter: false,
      designNotes:
        'Official BM NEWS TV-broadcast template: royal navy & gold globe lockup, Stay Informed tagline, feathered news photo, slanted red/blue BREAKING NEWS badge, gold-highlighted Urdu/English headline band, 5-desk category bar, and gold footer.',
    },
  },
  'navy-gold-frame': {
    label: 'Navy & Gold Editorial',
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
      showSourceFooter: false,
      designNotes: 'Minimal dark navy broadsheet frame with warm gold rule.',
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
      showSourceFooter: false,
      designNotes: 'Clean archival paper canvas with high-contrast serif typography.',
    },
  },
  'minimal-dark': {
    label: 'Minimal Statement Dark',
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
      showSourceFooter: false,
      designNotes: 'Centered statement card for rapid verified updates.',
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

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

function drawGoldFlare(ctx: CanvasRenderingContext2D, cx: number, cy: number, rx: number, ry: number) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(1, ry / Math.max(1, rx));
  const g = ctx.createRadialGradient(0, 0, 0, 0, 0, rx);
  g.addColorStop(0, 'rgba(255, 248, 200, 0.95)');
  g.addColorStop(0.25, 'rgba(245, 193, 58, 0.55)');
  g.addColorStop(1, 'rgba(245, 193, 58, 0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(0, 0, rx, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawCategoryIcon(
  ctx: CanvasRenderingContext2D,
  kind: 'world' | 'pakistan' | 'business' | 'sports' | 'tech',
  cx: number,
  cy: number,
  r: number,
  color: string,
) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = Math.max(2, r * 0.11);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  if (kind === 'world') {
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(cx, cy, r * 0.48, r, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(cx - r, cy);
    ctx.lineTo(cx + r, cy);
    ctx.moveTo(cx - r * 0.84, cy - r * 0.48);
    ctx.lineTo(cx + r * 0.84, cy - r * 0.48);
    ctx.moveTo(cx - r * 0.84, cy + r * 0.48);
    ctx.lineTo(cx + r * 0.84, cy + r * 0.48);
    ctx.stroke();
  } else if (kind === 'pakistan') {
    // Stylized silhouette + crescent star badge representing Pakistan
    ctx.beginPath();
    ctx.arc(cx - r * 0.08, cy, r * 0.82, 0.45, Math.PI * 2 - 0.45);
    ctx.arc(cx + r * 0.22, cy, r * 0.64, Math.PI * 2 - 0.72, 0.72, true);
    ctx.closePath();
    ctx.fill();
    // 5-point star
    const sx = cx + r * 0.36;
    const sy = cy - r * 0.18;
    const sr = r * 0.3;
    ctx.beginPath();
    for (let i = 0; i < 5; i++) {
      const a1 = -Math.PI / 2 + (i * Math.PI * 2) / 5;
      const a2 = a1 + Math.PI / 5;
      ctx.lineTo(sx + Math.cos(a1) * sr, sy + Math.sin(a1) * sr);
      ctx.lineTo(sx + Math.cos(a2) * sr * 0.45, sy + Math.sin(a2) * sr * 0.45);
    }
    ctx.closePath();
    ctx.fill();
  } else if (kind === 'business') {
    ctx.beginPath();
    ctx.arc(cx, cy, r * 1.04, 0, Math.PI * 2);
    ctx.lineWidth = Math.max(1.5, r * 0.08);
    ctx.stroke();
    const bw = r * 0.22;
    ctx.fillRect(cx - r * 0.56, cy + r * 0.08, bw, r * 0.44);
    ctx.fillRect(cx - r * 0.22, cy - r * 0.14, bw, r * 0.66);
    ctx.fillRect(cx + r * 0.12, cy - r * 0.36, bw, r * 0.88);
    ctx.lineWidth = Math.max(2, r * 0.11);
    ctx.beginPath();
    ctx.moveTo(cx - r * 0.58, cy - r * 0.05);
    ctx.lineTo(cx - r * 0.1, cy - r * 0.36);
    ctx.lineTo(cx + r * 0.45, cy - r * 0.58);
    ctx.stroke();
  } else if (kind === 'sports') {
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();
    // Center pentagon
    const pr = r * 0.36;
    ctx.beginPath();
    for (let i = 0; i < 5; i++) {
      const a = -Math.PI / 2 + (i * Math.PI * 2) / 5;
      const px = cx + Math.cos(a) * pr;
      const py = cy + Math.sin(a) * pr;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    for (let i = 0; i < 5; i++) {
      const a = -Math.PI / 2 + (i * Math.PI * 2) / 5;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * pr, cy + Math.sin(a) * pr);
      ctx.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
      ctx.stroke();
    }
  } else {
    // Technology microchip
    const s = r * 0.64;
    ctx.strokeRect(cx - s, cy - s, s * 2, s * 2);
    ctx.fillRect(cx - s * 0.42, cy - s * 0.42, s * 0.84, s * 0.84);
    const pins = [-0.36, 0, 0.36];
    for (const p of pins) {
      ctx.beginPath();
      ctx.moveTo(cx + p * r, cy - s);
      ctx.lineTo(cx + p * r, cy - r);
      ctx.moveTo(cx + p * r, cy + s);
      ctx.lineTo(cx + p * r, cy + r);
      ctx.moveTo(cx - s, cy + p * r);
      ctx.lineTo(cx - r, cy + p * r);
      ctx.moveTo(cx + s, cy + p * r);
      ctx.lineTo(cx + r, cy + p * r);
      ctx.stroke();
    }
  }
  ctx.restore();
}

/**
 * Draws a headline line while optionally highlighting specific words in warm metallic gold
 * (mirrors the exact white + gold keyword style in the user's BM NEWS reference graphic).
 */
function drawHighlightedLine(
  ctx: CanvasRenderingContext2D,
  line: string,
  cx: number,
  y: number,
  isUrdu: boolean,
  highlightWords: Set<string>,
  normalColor: string,
  goldColor: string,
) {
  if (highlightWords.size === 0) {
    ctx.direction = isUrdu ? 'rtl' : 'ltr';
    ctx.textAlign = 'center';
    ctx.fillStyle = normalColor;
    ctx.fillText(line, cx, y);
    return;
  }

  const words = line.split(/\s+/).filter(Boolean);
  const spaceW = ctx.measureText(' ').width;
  const widths = words.map((w) => ctx.measureText(w).width);
  const totalW = widths.reduce((a, b) => a + b, 0) + spaceW * Math.max(0, words.length - 1);

  ctx.textAlign = 'left';
  ctx.direction = isUrdu ? 'rtl' : 'ltr';

  if (isUrdu) {
    let cursorX = cx + totalW / 2;
    ctx.textAlign = 'right';
    for (let i = 0; i < words.length; i++) {
      const clean = words[i].replace(/[.,!?:;'"،۔]/g, '').toLowerCase();
      ctx.fillStyle = highlightWords.has(clean) ? goldColor : normalColor;
      ctx.fillText(words[i], cursorX, y);
      cursorX -= widths[i] + spaceW;
    }
  } else {
    let cursorX = cx - totalW / 2;
    for (let i = 0; i < words.length; i++) {
      const clean = words[i].replace(/[.,!?:;'"،۔]/g, '').toLowerCase();
      ctx.fillStyle = highlightWords.has(clean) ? goldColor : normalColor;
      ctx.fillText(words[i], cursorX, y);
      cursorX += widths[i] + spaceW;
    }
  }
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
  badgeTop?: string;
  badgeBottom?: string;
  highlightText?: string;
  activeCategory?: string;
}

/**
 * Pixel-accurate BM NEWS TV-Broadcast graphic renderer matching the user's official reference style.
 */
async function drawBmBroadcastLayout(
  ctx: CanvasRenderingContext2D,
  opts: ComposeGraphicOptions,
  backdropImg: HTMLImageElement | null,
  logoImg: HTMLImageElement | null,
) {
  const { width: W, height: H } = opts.dimension;
  const { tokens } = opts;
  const isUrdu = opts.language === 'ur';
  const isLandscape = W > H;
  const accent = tokens.accentColor || '#F5C13A';

  // Proportional vertical bands matching the reference 1:1 graphic
  const heroH = Math.round(H * (isLandscape ? 0.56 : 0.57));
  const bannerH = Math.round(H * (isLandscape ? 0.25 : 0.205));
  const catBarH = isLandscape ? Math.round(H * 0.105) : Math.round(H * 0.135);
  const footerH = H - heroH - bannerH - catBarH;

  const bannerY = heroH;
  const catBarY = bannerY + bannerH;
  const footerY = catBarY + catBarH;

  // 1. Deep royal navy hero backdrop
  const bgGrad = ctx.createLinearGradient(0, 0, W, heroH);
  bgGrad.addColorStop(0, tokens.backgroundColor || '#02153E');
  bgGrad.addColorStop(0.5, tokens.surfaceColor || '#032B6E');
  bgGrad.addColorStop(1, '#041C4F');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, W, H);

  // Subtle dotted world-map texture in top center of hero
  ctx.save();
  ctx.fillStyle = 'rgba(125, 195, 255, 0.22)';
  const dotStep = Math.max(8, Math.round(Math.min(W, H) * 0.011));
  for (let x = W * 0.34; x < W * 0.72; x += dotStep) {
    for (let y = H * 0.02; y < heroH * 0.42; y += dotStep) {
      const wave = Math.sin(x * 0.028) * Math.cos(y * 0.045) + Math.sin((x + y) * 0.018);
      if (wave > 0.45) {
        ctx.beginPath();
        ctx.arc(x, y, dotStep * 0.21, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
  ctx.restore();

  // 2. Right-side feathered news photograph
  if (backdropImg) {
    const photoX = Math.round(W * 0.32);
    const photoW = W - photoX;
    const off = document.createElement('canvas');
    off.width = photoW;
    off.height = heroH + Math.round(bannerH * 0.28);
    const octx = off.getContext('2d');
    if (octx) {
      drawCoverImage(octx, backdropImg, 0, 0, off.width, off.height);
      // Soft left blend into the royal navy left zone
      octx.globalCompositeOperation = 'destination-in';
      const mask = octx.createLinearGradient(0, 0, photoW * 0.48, 0);
      mask.addColorStop(0, 'rgba(0,0,0,0)');
      mask.addColorStop(0.45, 'rgba(0,0,0,0.72)');
      mask.addColorStop(1, 'rgba(0,0,0,1)');
      octx.fillStyle = mask;
      octx.fillRect(0, 0, off.width, off.height);
      octx.globalCompositeOperation = 'source-over';
      ctx.drawImage(off, photoX, 0);
    }

    // Subtle dark-navy top-right vignette so "Stay Informed... Stay Ahead..." always pops
    const topRightShade = ctx.createRadialGradient(W * 0.88, H * 0.04, 10, W * 0.86, H * 0.08, W * 0.38);
    topRightShade.addColorStop(0, 'rgba(2, 18, 54, 0.88)');
    topRightShade.addColorStop(0.65, 'rgba(2, 18, 54, 0.48)');
    topRightShade.addColorStop(1, 'rgba(2, 18, 54, 0)');
    ctx.fillStyle = topRightShade;
    ctx.fillRect(0, 0, W, heroH);
  }

  // Sweeping left golden arc framing the BM NEWS globe emblem
  ctx.save();
  const arcCx = W * 0.27;
  const arcCy = heroH * 0.45;
  const arcR = Math.min(W * 0.34, heroH * 0.56);
  const arcGrad = ctx.createLinearGradient(0, 0, W * 0.4, heroH);
  arcGrad.addColorStop(0, '#FFF5C2');
  arcGrad.addColorStop(0.35, accent);
  arcGrad.addColorStop(0.7, '#B87B0E');
  arcGrad.addColorStop(1, accent);
  ctx.strokeStyle = arcGrad;
  ctx.lineWidth = Math.max(3, Math.round(W * 0.0055));
  ctx.beginPath();
  ctx.arc(arcCx, arcCy, arcR * 1.15, Math.PI * 0.52, Math.PI * 1.44);
  ctx.stroke();

  ctx.lineWidth = Math.max(1.5, Math.round(W * 0.002));
  ctx.globalAlpha = 0.65;
  ctx.beginPath();
  ctx.arc(arcCx, arcCy, arcR * 1.24, Math.PI * 0.58, Math.PI * 1.38);
  ctx.stroke();
  ctx.restore();

  // Ambient lens flare on upper-left arc
  drawGoldFlare(ctx, W * 0.04, heroH * 0.16, W * 0.11, heroH * 0.09);

  // 3. Top-left BM NEWS Official Brand Lockup (or uploaded logo)
  const lockCx = W * 0.27;
  const lockCy = heroH * 0.44;
  if (logoImg) {
    const maxW = W * 0.4;
    const maxH = heroH * 0.68;
    const r = logoImg.naturalWidth / Math.max(1, logoImg.naturalHeight);
    let dw = maxW;
    let dh = dw / r;
    if (dh > maxH) {
      dh = maxH;
      dw = dh * r;
    }
    ctx.drawImage(logoImg, lockCx - dw / 2, lockCy - dh / 2, dw, dh);
  } else {
    const globeR = Math.min(W * 0.195, heroH * 0.32);
    const globeCy = heroH * 0.36;

    // Blue glowing wireframe globe
    ctx.save();
    const gGrad = ctx.createRadialGradient(
      lockCx - globeR * 0.25,
      globeCy - globeR * 0.35,
      globeR * 0.1,
      lockCx,
      globeCy,
      globeR,
    );
    gGrad.addColorStop(0, '#49B6FF');
    gGrad.addColorStop(0.42, '#0A55B8');
    gGrad.addColorStop(0.85, '#032058');
    gGrad.addColorStop(1, '#010D29');
    ctx.fillStyle = gGrad;
    ctx.beginPath();
    ctx.arc(lockCx, globeCy, globeR, 0, Math.PI * 2);
    ctx.fill();

    // Subtle specular rim
    ctx.strokeStyle = 'rgba(170, 224, 255, 0.55)';
    ctx.lineWidth = Math.max(2, globeR * 0.02);
    ctx.stroke();

    // Latitude / longitude dotted wireframe clipped inside globe
    ctx.clip();
    ctx.strokeStyle = 'rgba(186, 230, 253, 0.28)';
    ctx.lineWidth = Math.max(1, globeR * 0.008);
    for (let i = -3; i <= 3; i++) {
      ctx.beginPath();
      ctx.ellipse(lockCx, globeCy, globeR * Math.abs(i * 0.27 + 0.12), globeR, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(lockCx - globeR, globeCy + i * globeR * 0.26);
      ctx.lineTo(lockCx + globeR, globeCy + i * globeR * 0.26);
      ctx.stroke();
    }
    ctx.restore();

    // Diagonal metallic gold swooping orbital ring around BM
    ctx.save();
    ctx.translate(lockCx, globeCy + globeR * 0.12);
    ctx.rotate(-0.34);
    const ringGrad = ctx.createLinearGradient(-globeR * 1.4, 0, globeR * 1.4, 0);
    ringGrad.addColorStop(0, '#FFF2B2');
    ringGrad.addColorStop(0.35, accent);
    ringGrad.addColorStop(0.7, '#D98E0F');
    ringGrad.addColorStop(1, '#FFE680');
    ctx.strokeStyle = ringGrad;
    ctx.lineWidth = Math.max(5, globeR * 0.075);
    ctx.beginPath();
    ctx.ellipse(0, 0, globeR * 1.32, globeR * 0.36, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    // Bold "B" (metallic silver-white) + "M" (metallic gold)
    const bmSize = Math.round(globeR * 0.96);
    ctx.save();
    ctx.font = `900 ${bmSize}px "Plus Jakarta Sans", Arial Black, sans-serif`;
    ctx.textBaseline = 'middle';
    ctx.shadowColor = 'rgba(0, 8, 28, 0.72)';
    ctx.shadowBlur = Math.round(bmSize * 0.14);
    ctx.shadowOffsetY = Math.round(bmSize * 0.05);

    const bW = ctx.measureText('B').width;
    const mW = ctx.measureText('M').width;
    const totalBmW = bW + mW * 0.96;
    const bmStartX = lockCx - totalBmW / 2;
    const bmY = globeCy + globeR * 0.14;

    const bGrad = ctx.createLinearGradient(0, bmY - bmSize * 0.45, 0, bmY + bmSize * 0.45);
    bGrad.addColorStop(0, '#FFFFFF');
    bGrad.addColorStop(0.55, '#F1F5F9');
    bGrad.addColorStop(1, '#CBD5E1');
    ctx.fillStyle = bGrad;
    ctx.textAlign = 'left';
    ctx.fillText('B', bmStartX, bmY);

    const mGrad = ctx.createLinearGradient(0, bmY - bmSize * 0.45, 0, bmY + bmSize * 0.45);
    mGrad.addColorStop(0, '#FFF1A8');
    mGrad.addColorStop(0.45, accent);
    mGrad.addColorStop(1, '#C57F0A');
    ctx.fillStyle = mGrad;
    ctx.fillText('M', bmStartX + bW * 0.96, bmY);
    ctx.restore();

    // Slanted rounded metallic gold "NEWS" plate
    const plateW = globeR * 2.02;
    const plateH = globeR * 0.49;
    const plateX = lockCx - plateW / 2;
    const plateY = globeCy + globeR * 0.56;
    ctx.save();
    ctx.translate(lockCx, plateY + plateH / 2);
    ctx.transform(1, 0, -0.16, 1, 0, 0);
    const pGrad = ctx.createLinearGradient(-plateW / 2, -plateH / 2, plateW / 2, plateH / 2);
    pGrad.addColorStop(0, '#FFE985');
    pGrad.addColorStop(0.4, accent);
    pGrad.addColorStop(1, '#CC860B');
    ctx.fillStyle = pGrad;
    drawRoundedRectPath(ctx, -plateW / 2, -plateH / 2, plateW, plateH, plateH * 0.16);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 250, 214, 0.75)';
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = '#02153E';
    ctx.font = `900 ${Math.round(plateH * 0.76)}px "Plus Jakarta Sans", Arial Black, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('NEWS', 0, plateH * 0.03);
    ctx.restore();

    // Subtitle: REAL NEWS • REAL TIME
    ctx.save();
    ctx.font = `italic 700 ${Math.round(globeR * 0.125)}px "Plus Jakarta Sans", sans-serif`;
    ctx.fillStyle = '#F8FAFC';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillText('REAL NEWS  •  REAL TIME', lockCx, plateY + plateH + globeR * 0.11);
    ctx.restore();
  }

  // 4. Top-right tagline: "Stay Informed... Stay Ahead..." with gold swoosh
  ctx.save();
  const tagX = W - Math.round(W * 0.045);
  const tagY = Math.round(heroH * 0.085);
  const tagSize = Math.round(Math.min(W, H) * (isLandscape ? 0.045 : 0.036));
  ctx.translate(tagX, tagY);
  ctx.rotate(-0.07);
  ctx.font = `italic 800 ${tagSize}px "Plus Jakarta Sans", sans-serif`;
  ctx.textAlign = 'right';
  ctx.textBaseline = 'top';
  ctx.shadowColor = 'rgba(0,0,0,0.65)';
  ctx.shadowBlur = 10;

  ctx.fillStyle = '#FFFFFF';
  ctx.fillText('Stay Informed...', 0, 0);

  const aheadW = ctx.measureText('Ahead...').width;
  ctx.fillStyle = accent;
  ctx.fillText('Ahead...', 0, tagSize * 1.15);
  ctx.fillStyle = '#FFFFFF';
  ctx.fillText('Stay ', -aheadW, tagSize * 1.15);

  // Tapered golden swoosh underneath
  ctx.shadowBlur = 0;
  ctx.strokeStyle = accent;
  ctx.lineWidth = Math.max(3, Math.round(tagSize * 0.12));
  ctx.beginPath();
  ctx.moveTo(-tagSize * 5.2, tagSize * 2.48);
  ctx.quadraticCurveTo(-tagSize * 2.4, tagSize * 2.18, -tagSize * 0.1, tagSize * 2.34);
  ctx.stroke();
  ctx.restore();

  // Warm ambient glow behind BREAKING badge on left horizon
  drawGoldFlare(ctx, W * 0.05, bannerY - bannerH * 0.1, W * 0.22, bannerH * 0.45);

  // 5. Lower-Third Breaking News & Headline Band
  const bandGrad = ctx.createLinearGradient(0, bannerY, W, bannerY + bannerH);
  bandGrad.addColorStop(0, '#021233');
  bandGrad.addColorStop(0.55, '#031946');
  bandGrad.addColorStop(1, '#010D29');
  ctx.fillStyle = bandGrad;
  ctx.fillRect(0, bannerY, W, bannerH);

  // Crisp gold top & bottom hairline rules on banner
  ctx.fillStyle = accent;
  ctx.fillRect(0, bannerY + Math.round(bannerH * 0.14), W, Math.max(2, Math.round(H * 0.0035)));
  ctx.fillRect(0, bannerY + bannerH - Math.max(2, Math.round(H * 0.0035)), W, Math.max(2, Math.round(H * 0.0035)));

  // Left red backing ribbon + slanted "BREAKING" / "NEWS" stacked parallelogram badges
  const badgeTopText = (opts.badgeTop || 'BREAKING').trim().toUpperCase();
  const badgeBottomText = (opts.badgeBottom || 'NEWS').trim().toUpperCase();
  const badgeW = Math.round(W * (isLandscape ? 0.30 : 0.39));
  const topBarH = Math.round(bannerH * 0.42);
  const botBarH = Math.round(bannerH * 0.46);
  const slant = Math.round(topBarH * 0.28);
  const topBarY = bannerY - Math.round(topBarH * 0.34);
  const botBarY = topBarY + topBarH - 2;

  // Far-left red horizontal bleed ribbon
  ctx.fillStyle = '#C90011';
  ctx.fillRect(0, topBarY + topBarH * 0.24, Math.round(W * 0.08), topBarH * 0.76);

  // Top RED slanted bar ("BREAKING")
  ctx.save();
  const redGrad = ctx.createLinearGradient(0, topBarY, badgeW, topBarY + topBarH);
  redGrad.addColorStop(0, '#E30613');
  redGrad.addColorStop(0.55, '#B8000D');
  redGrad.addColorStop(1, '#850008');
  ctx.fillStyle = redGrad;
  ctx.beginPath();
  ctx.moveTo(W * 0.045 + slant, topBarY);
  ctx.lineTo(W * 0.045 + badgeW + slant, topBarY);
  ctx.lineTo(W * 0.045 + badgeW, topBarY + topBarH);
  ctx.lineTo(W * 0.045, topBarY + topBarH);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 220, 220, 0.45)';
  ctx.lineWidth = 2;
  ctx.stroke();

  const bTopFontSize = Math.round(topBarH * (badgeTopText.length > 9 ? 0.48 : 0.62));
  ctx.font = `italic 900 ${bTopFontSize}px "Plus Jakarta Sans", Arial Black, sans-serif`;
  ctx.fillStyle = '#FFFFFF';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(badgeTopText, W * 0.045 + badgeW / 2 + slant * 0.45, topBarY + topBarH * 0.54);
  ctx.restore();

  // Bottom DEEP NAVY slanted bar ("NEWS") with gold border
  ctx.save();
  const blueW = Math.round(badgeW * 0.84);
  const blueX = W * 0.075;
  const blueGrad = ctx.createLinearGradient(blueX, botBarY, blueX + blueW, botBarY + botBarH);
  blueGrad.addColorStop(0, '#093482');
  blueGrad.addColorStop(0.55, '#042058');
  blueGrad.addColorStop(1, '#021235');
  ctx.fillStyle = blueGrad;
  ctx.beginPath();
  ctx.moveTo(blueX + slant, botBarY);
  ctx.lineTo(blueX + blueW + slant, botBarY);
  ctx.lineTo(blueX + blueW, botBarY + botBarH);
  ctx.lineTo(blueX, botBarY + botBarH);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = accent;
  ctx.lineWidth = Math.max(2, Math.round(H * 0.0028));
  ctx.stroke();

  const bBotFontSize = Math.round(botBarH * (badgeBottomText.length > 6 ? 0.54 : 0.72));
  ctx.font = `italic 900 ${bBotFontSize}px "Plus Jakarta Sans", Arial Black, sans-serif`;
  ctx.fillStyle = '#F8FAFC';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(badgeBottomText, blueX + blueW / 2 + slant * 0.42, botBarY + botBarH * 0.54);
  ctx.restore();

  // Golden flares along the top & bottom of the Breaking bar (just like reference)
  drawGoldFlare(ctx, W * 0.94, bannerY + Math.round(bannerH * 0.14), W * 0.12, bannerH * 0.16);
  drawGoldFlare(ctx, blueX + blueW * 0.52, botBarY + botBarH, W * 0.14, bannerH * 0.18);

  // Right-side Exact News Headline / Hook (Urdu RTL or English LTR with gold highlight words)
  const textZoneX = W * 0.045 + badgeW + Math.round(W * 0.025);
  const textZoneW = W - textZoneX - Math.round(W * 0.032);
  const textZoneCx = textZoneX + textZoneW / 2;
  const contentTopY = bannerY + Math.round(bannerH * 0.21);
  const contentBotY = bannerY + bannerH - Math.round(bannerH * 0.09);
  const contentH = contentBotY - contentTopY;

  const rawHeadline =
    opts.headline.trim() ||
    (isUrdu ? 'وزیراعظم کا قوم کے لیے بڑا اعلان' : 'Major Global Policy Announcement');

  // Auto-detect or use explicit gold highlight words
  const highlightSet = new Set<string>();
  const customHighlight = (opts.highlightText || '').trim();
  if (customHighlight) {
    for (const w of customHighlight.split(/\s+/)) {
      const c = w.replace(/[.,!?:;'"،۔]/g, '').toLowerCase();
      if (c) highlightSet.add(c);
    }
  } else {
    // Highlight last 2 words automatically in gold to match the iconic reference contrast
    const parts = rawHeadline.split(/\s+/).filter(Boolean);
    if (parts.length >= 3) {
      for (const w of parts.slice(-2)) {
        const c = w.replace(/[.,!?:;'"،۔]/g, '').toLowerCase();
        if (c) highlightSet.add(c);
      }
    }
  }

  const hasDeck = Boolean(opts.deck.trim());
  let hSize = Math.round(
    Math.min(
      contentH * (hasDeck ? (isUrdu ? 0.31 : 0.34) : isUrdu ? 0.42 : 0.44),
      textZoneW * (isUrdu ? 0.095 : 0.082),
    ),
  );
  ctx.font = isUrdu
    ? `700 ${hSize}px "Noto Nastaliq Urdu", serif`
    : `800 ${hSize}px "Plus Jakarta Sans", sans-serif`;

  let hLines = wrapText(ctx, rawHeadline, textZoneW, 2);
  // Shrink slightly if headline wrapped onto 2 tall lines
  if (hLines.length > 1) {
    hSize = Math.round(hSize * (isUrdu ? 0.76 : 0.8));
    ctx.font = isUrdu
      ? `700 ${hSize}px "Noto Nastaliq Urdu", serif`
      : `800 ${hSize}px "Plus Jakarta Sans", sans-serif`;
    hLines = wrapText(ctx, rawHeadline, textZoneW, 2);
  }

  ctx.save();
  ctx.textBaseline = 'middle';
  const lineGap = Math.round(hSize * (isUrdu ? 1.55 : 1.18));
  const blockH = hLines.length * lineGap;
  let lineY =
    contentTopY +
    (hasDeck ? contentH * 0.35 : contentH * 0.5) -
    blockH / 2 +
    lineGap * 0.5;

  for (const line of hLines) {
    drawHighlightedLine(
      ctx,
      line,
      textZoneCx,
      lineY,
      isUrdu,
      highlightSet,
      tokens.textColor || '#FFFFFF',
      accent,
    );
    lineY += lineGap;
  }

  // Optional subheadline/hook with delicate flanking horizontal rules (—— text ——)
  if (hasDeck) {
    const dSize = Math.round(Math.min(contentH * (isUrdu ? 0.165 : 0.175), textZoneW * 0.044));
    ctx.font = isUrdu
      ? `400 ${dSize}px "Noto Nastaliq Urdu", serif`
      : `500 ${dSize}px "Plus Jakarta Sans", sans-serif`;
    const deckLine = wrapText(ctx, opts.deck.trim(), textZoneW * 0.82, 1)[0] || '';
    const deckY = contentBotY - Math.round(contentH * 0.17);
    ctx.direction = isUrdu ? 'rtl' : 'ltr';
    ctx.textAlign = 'center';
    ctx.fillStyle = tokens.mutedTextColor || '#E2E8F0';
    ctx.fillText(deckLine, textZoneCx, deckY);

    const dw = ctx.measureText(deckLine).width;
    const ruleGap = Math.round(W * 0.014);
    const ruleLen = Math.max(12, Math.min(48, (textZoneW - dw) / 2 - ruleGap * 1.4));
    if (ruleLen > 12) {
      ctx.strokeStyle = 'rgba(226, 232, 240, 0.55)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(textZoneCx - dw / 2 - ruleGap - ruleLen, deckY);
      ctx.lineTo(textZoneCx - dw / 2 - ruleGap, deckY);
      ctx.moveTo(textZoneCx + dw / 2 + ruleGap, deckY);
      ctx.lineTo(textZoneCx + dw / 2 + ruleGap + ruleLen, deckY);
      ctx.stroke();
    }
  }
  ctx.restore();

  // 6. Five-Column Broadcast Category Icon Strip
  const catGrad = ctx.createLinearGradient(0, catBarY, 0, catBarY + catBarH);
  catGrad.addColorStop(0, '#02153A');
  catGrad.addColorStop(1, '#010F2B');
  ctx.fillStyle = catGrad;
  ctx.fillRect(0, catBarY, W, catBarH);

  // Subtle gold bottom line
  ctx.fillStyle = accent;
  ctx.fillRect(0, catBarY + catBarH - Math.max(2, Math.round(H * 0.0028)), W, Math.max(2, Math.round(H * 0.0028)));

  const desks: Array<{
    kind: 'world' | 'pakistan' | 'business' | 'sports' | 'tech';
    line1: string;
    line2: string;
    match: RegExp;
  }> = [
    { kind: 'world', line1: 'World', line2: 'News', match: /world|conflict|climate|politics|global|united|china|india|turkey|middle east|afghanistan/i },
    { kind: 'pakistan', line1: 'Pakistan', line2: 'News', match: /pakistan/i },
    { kind: 'business', line1: 'Business', line2: 'News', match: /business|econom|market|trade/i },
    { kind: 'sports', line1: 'Sports', line2: 'News', match: /sport|cricket|football/i },
    { kind: 'tech', line1: 'Technology', line2: 'News', match: /tech|science|ai|health|education/i },
  ];

  const colW = W / desks.length;
  const activeHint = `${opts.kicker} ${opts.activeCategory || ''}`;

  for (let i = 0; i < desks.length; i++) {
    const desk = desks[i];
    const colCx = colW * i + colW / 2;
    const isHighlighted = desk.match.test(activeHint);

    if (isHighlighted) {
      const glow = ctx.createRadialGradient(colCx, catBarY + catBarH * 0.42, 4, colCx, catBarY + catBarH * 0.42, colW * 0.48);
      glow.addColorStop(0, 'rgba(245, 193, 58, 0.22)');
      glow.addColorStop(1, 'rgba(245, 193, 58, 0)');
      ctx.fillStyle = glow;
      ctx.fillRect(colW * i, catBarY, colW, catBarH);
    }

    // Vertical gold divider between columns
    if (i > 0) {
      ctx.fillStyle = `${accent}AA`;
      ctx.fillRect(colW * i, catBarY + catBarH * 0.14, 1.5, catBarH * 0.72);
    }

    const iconR = Math.round(catBarH * (isLandscape ? 0.21 : 0.19));
    const iconY = catBarY + Math.round(catBarH * (isLandscape ? 0.34 : 0.34));
    drawCategoryIcon(ctx, desk.kind, colCx, iconY, iconR, accent);

    const lblSize = Math.round(catBarH * (isLandscape ? 0.175 : 0.145));
    ctx.font = `700 ${lblSize}px "Plus Jakarta Sans", sans-serif`;
    ctx.fillStyle = isHighlighted ? '#FFF7CC' : '#F8FAFC';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    if (isLandscape) {
      ctx.fillText(desk.line1, colCx, iconY + iconR + Math.round(catBarH * 0.08));
    } else {
      ctx.fillText(desk.line1, colCx, iconY + iconR + Math.round(catBarH * 0.09));
      ctx.fillText(desk.line2, colCx, iconY + iconR + Math.round(catBarH * 0.09) + lblSize * 1.18);
    }
  }

  // 7. Bottom Footer Bar (Gold BM NEWS plate + "Your Trusted News Partner" + angled gold stripes)
  const footGrad = ctx.createLinearGradient(0, footerY, W, H);
  footGrad.addColorStop(0, '#021233');
  footGrad.addColorStop(0.75, '#041C4F');
  footGrad.addColorStop(1, '#082E73');
  ctx.fillStyle = footGrad;
  ctx.fillRect(0, footerY, W, footerH);

  // Subtle decorative skyline silhouette on bottom right
  ctx.save();
  ctx.fillStyle = 'rgba(147, 197, 253, 0.18)';
  const skyStart = W * 0.72;
  const barCount = 18;
  const bw = (W - skyStart) / barCount;
  for (let i = 0; i < barCount; i++) {
    const bh = footerH * (0.25 + ((Math.sin(i * 1.9) + 1) / 2) * 0.52);
    ctx.fillRect(skyStart + i * bw + 1, H - bh, bw - 2, bh);
  }
  // Stylized dome/tent peak echoing iconic Islamabad mosque silhouette
  ctx.beginPath();
  ctx.moveTo(W * 0.80, H);
  ctx.lineTo(W * 0.885, footerY + footerH * 0.22);
  ctx.lineTo(W * 0.97, H);
  ctx.closePath();
  ctx.fillStyle = 'rgba(226, 232, 240, 0.26)';
  ctx.fill();
  ctx.restore();

  // Left angled metallic gold plate
  const plateRight = Math.round(W * 0.24);
  const footSlant = Math.round(footerH * 0.34);
  const goldFoot = ctx.createLinearGradient(0, footerY, plateRight + footSlant, H);
  goldFoot.addColorStop(0, '#FFE882');
  goldFoot.addColorStop(0.5, accent);
  goldFoot.addColorStop(1, '#C9850B');
  ctx.fillStyle = goldFoot;
  ctx.beginPath();
  ctx.moveTo(0, footerY);
  ctx.lineTo(plateRight, footerY);
  ctx.lineTo(plateRight + footSlant, H);
  ctx.lineTo(0, H);
  ctx.closePath();
  ctx.fill();

  const footBrandSize = Math.round(footerH * 0.38);
  ctx.font = `900 ${footBrandSize}px "Plus Jakarta Sans", Arial Black, sans-serif`;
  ctx.fillStyle = '#021233';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('BM NEWS', Math.round(W * 0.03), footerY + footerH * 0.52);

  // Subtle vertical separator inside gold plate
  ctx.fillStyle = 'rgba(2, 18, 51, 0.55)';
  ctx.fillRect(plateRight - Math.round(W * 0.012), footerY + footerH * 0.28, 2, footerH * 0.44);

  // Center tagline (or optional source credit if user checks "Show footer credit on graphic")
  const footText =
    tokens.showSourceFooter && opts.sourceLabel.trim()
      ? `Source: ${opts.sourceLabel.trim()}`
      : 'Your Trusted News Partner';
  ctx.font = `italic 600 ${Math.round(footerH * 0.31)}px "Plus Jakarta Sans", sans-serif`;
  ctx.fillStyle = '#FFFFFF';
  ctx.textAlign = 'left';
  ctx.fillText(footText, plateRight + footSlant + Math.round(W * 0.022), footerY + footerH * 0.52);

  // Twin slanted gold accent stripes before right skyline
  const stripeX = Math.round(W * 0.685);
  const stripeW = Math.max(8, Math.round(W * 0.014));
  ctx.fillStyle = accent;
  for (let s = 0; s < 2; s++) {
    const sx = stripeX + s * (stripeW * 1.9);
    const wThis = s === 0 ? stripeW : stripeW * 1.45;
    ctx.beginPath();
    ctx.moveTo(sx + footSlant, footerY);
    ctx.lineTo(sx + footSlant + wThis, footerY);
    ctx.lineTo(sx + wThis, H);
    ctx.lineTo(sx, H);
    ctx.closePath();
    ctx.fill();
  }
}

/**
 * Renders the user's exact blank BM News Urdu Card template
 * (ہر خبر سے باخبر + red logo circle + deep navy headline area + yellow bottom banner)
 * with crisp centered Noto Nastaliq Urdu typography.
 */
async function drawBmUrduCardLayout(
  ctx: CanvasRenderingContext2D,
  opts: ComposeGraphicOptions,
  templateImg: HTMLImageElement | null,
  backdropImg: HTMLImageElement | null,
  logoImg: HTMLImageElement | null,
): Promise<void> {
  const { width: W, height: H } = opts.dimension;
  const isUrdu = opts.language === 'ur' || /[\u0600-\u06FF]/.test(opts.headline);

  // Base fill matching template navy
  ctx.fillStyle = '#062A53';
  ctx.fillRect(0, 0, W, H);

  if (templateImg) {
    // Draw the exact user-provided blank BM News template
    drawCoverImage(ctx, templateImg, 0, 0, W, H);
  } else {
    // Clean fallback navy frame if asset is still loading
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, W, Math.round(H * 0.16));
    ctx.fillStyle = '#FFD100';
    ctx.fillRect(Math.round(W * 0.12), Math.round(H * 0.84), Math.round(W * 0.76), Math.round(H * 0.1));
  }

  // Optional subtle news photo tint inside the center navy band (keeps Urdu text 100% legible)
  const safeTop = Math.round(H * 0.33);
  const safeBottom = Math.round(H * 0.77);
  const safeH = safeBottom - safeTop;
  if (backdropImg) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, safeTop, W, safeH);
    ctx.clip();
    ctx.globalAlpha = 0.22;
    drawCoverImage(ctx, backdropImg, 0, safeTop, W, safeH);
    ctx.globalAlpha = 1;
    const shade = ctx.createLinearGradient(0, safeTop, 0, safeBottom);
    shade.addColorStop(0, 'rgba(6, 42, 83, 0.96)');
    shade.addColorStop(0.18, 'rgba(6, 42, 83, 0.58)');
    shade.addColorStop(0.82, 'rgba(6, 42, 83, 0.58)');
    shade.addColorStop(1, 'rgba(6, 42, 83, 0.96)');
    ctx.fillStyle = shade;
    ctx.fillRect(0, safeTop, W, safeH);
    ctx.restore();
  }

  // If user uploaded a custom non-default logo, gently place it inside the top-left red circle
  if (logoImg && opts.logoSrc && !opts.logoSrc.includes('file_0000000073448230ba7753929df0e56e')) {
    const cx = Math.round(W * 0.185);
    const cy = Math.round(H * 0.16);
    const r = Math.round(Math.min(W, H) * 0.115);
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fillStyle = '#8F2100';
    ctx.fill();
    ctx.clip();
    const ratio = logoImg.naturalWidth / Math.max(1, logoImg.naturalHeight);
    const drawW = ratio >= 1 ? r * 1.75 : r * 1.55 * ratio;
    const drawH = drawW / ratio;
    ctx.drawImage(logoImg, cx - drawW / 2, cy - drawH / 2, drawW, drawH);
    ctx.restore();
  }

  // Wait for Noto Nastaliq Urdu font if available
  try {
    if (typeof document !== 'undefined' && document.fonts) {
      await document.fonts.ready;
    }
  } catch {
    // ignore
  }

  const maxTextW = Math.round(W * 0.84);
  const rawHeadline = (
    opts.headline ||
    (isUrdu ? 'پاکستان میں اہم خبر، تازہ ترین تفصیلات جاری' : 'BM NEWS Latest Update')
  )
    .replace(/\s+/g, ' ')
    .trim();

  const rawDeck = (opts.deck || '').replace(/\s+/g, ' ').trim();
  const hasDeck = rawDeck.length > 0 && rawDeck !== rawHeadline;

  ctx.save();
  ctx.direction = isUrdu ? 'rtl' : 'ltr';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  // Auto-size headline cleanly so 2-3 lines fit inside the deep navy center like the user's sample
  let fontSize = Math.round(
    Math.min(W, H) * (isUrdu ? (rawHeadline.length > 62 ? 0.052 : 0.064) : 0.058),
  );
  const minFont = Math.round(Math.min(W, H) * 0.036);
  let lines: string[] = [];

  while (fontSize >= minFont) {
    ctx.font = isUrdu
      ? `700 ${fontSize}px "Noto Nastaliq Urdu", "Jameel Noori Nastaleeq", serif`
      : `700 ${fontSize}px "Playfair Display", Georgia, serif`;
    lines = wrapText(ctx, rawHeadline, maxTextW, 4);
    const lineH = fontSize * (isUrdu ? 1.92 : 1.28);
    const neededH = lines.length * lineH + (hasDeck ? fontSize * 1.15 : 0);
    if (neededH <= safeH * 0.88) break;
    fontSize -= 3;
  }

  const lineH = fontSize * (isUrdu ? 1.92 : 1.28);
  const deckSize = Math.round(fontSize * (isUrdu ? 0.48 : 0.44));
  const totalBlockH = lines.length * lineH + (hasDeck ? deckSize * 2.1 : 0);
  const startY = safeTop + (safeH - totalBlockH) / 2 + lineH * 0.5;

  // Subtle dark shadow for crisp contrast matching broadcast card
  ctx.shadowColor = 'rgba(0, 0, 0, 0.35)';
  ctx.shadowBlur = 10;
  ctx.shadowOffsetY = 3;

  const highlightTarget = (opts.highlightText || '').trim();

  lines.forEach((line, i) => {
    const y = startY + i * lineH;
    // Highlight explicit gold words if user typed them; otherwise keep classic crisp white like the user's sample!
    if (highlightTarget && line.includes(highlightTarget)) {
      ctx.fillStyle = '#FFD100';
    } else {
      ctx.fillStyle = '#FFFFFF';
    }
    ctx.fillText(line, W / 2, y);
  });

  if (hasDeck) {
    ctx.shadowBlur = 4;
    ctx.font = isUrdu
      ? `400 ${deckSize}px "Noto Nastaliq Urdu", "Jameel Noori Nastaleeq", serif`
      : `500 ${deckSize}px "Plus Jakarta Sans", sans-serif`;
    ctx.fillStyle = '#FFD100';
    const deckLines = wrapText(ctx, rawDeck, Math.round(W * 0.78), 1);
    const deckY = startY + (lines.length - 0.5) * lineH + deckSize * 1.15;
    ctx.fillText(deckLines[0] || '', W / 2, deckY);
  }

  ctx.restore();
}

/**
 * Renders a crisp, print-grade social media news graphic onto an HTMLCanvasElement
 * respecting the user's official BM NEWS Broadcast style or editorial presets.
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

  const [backdropImg, logoImg] = await Promise.all([
    opts.backdropSrc ? loadImageSafe(opts.backdropSrc) : Promise.resolve(null),
    opts.logoSrc ? loadImageSafe(opts.logoSrc) : Promise.resolve(null),
  ]);

  if (opts.tokens.layoutStyle === 'bm-urdu-card') {
    const templateImg = await loadImageSafe(OFFICIAL_URDU_TEMPLATE_URL);
    await drawBmUrduCardLayout(ctx, opts, templateImg, backdropImg, logoImg);
    return;
  }

  if (opts.tokens.layoutStyle === 'bm-broadcast') {
    await drawBmBroadcastLayout(ctx, opts, backdropImg, logoImg);
    return;
  }

  const { tokens } = opts;
  const isUrdu = opts.language === 'ur';
  const pad = Math.round(Math.min(width, height) * 0.075);

  ctx.fillStyle = tokens.backgroundColor;
  ctx.fillRect(0, 0, width, height);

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

  if (tokens.layoutStyle === 'navy-gold-frame') {
    const inset = Math.round(pad * 0.42);
    ctx.strokeStyle = `${tokens.accentColor}66`;
    ctx.lineWidth = 2;
    ctx.strokeRect(inset, inset, width - inset * 2, height - inset * 2);
  }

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

  if (splitMode && !isLandscape && backdropImg && !logoBottom) {
    const topGrad = ctx.createLinearGradient(0, 0, 0, height * 0.18);
    topGrad.addColorStop(0, 'rgba(11,18,32,0.72)');
    topGrad.addColorStop(1, 'rgba(11,18,32,0)');
    ctx.fillStyle = topGrad;
    ctx.fillRect(0, 0, width, height * 0.18);
  }

  drawBrandMark(brandX, brandY, logoRight ? 'right' : 'left');

  const contentX = pad;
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

  const kickerSize = Math.round(Math.min(width, height) * 0.022);
  ctx.font = `600 ${kickerSize}px "Plus Jakarta Sans", sans-serif`;
  ctx.fillStyle = tokens.accentColor;
  ctx.fillText(opts.kicker.trim() || 'GLOBAL BRIEFING', anchorX, contentStartY);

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
