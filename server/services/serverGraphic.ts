import fs from 'node:fs';
import path from 'node:path';
import sharp, { type OverlayOptions } from 'sharp';

const OFFICIAL_BLANK_TEMPLATE_CANDIDATES = [
  path.resolve(process.cwd(), 'public/assets/aistudio/square-1-1-1796660485753_d41ef3dd.jpeg'),
  path.resolve(process.cwd(), 'dist/assets/aistudio/square-1-1-1796660485753_d41ef3dd.jpeg'),
];

const OFFICIAL_LOGO_CANDIDATES = [
  path.resolve(process.cwd(), 'public/assets/aistudio/file_0000000073448230ba7753929df0e56e_31d0a658.png'),
  path.resolve(process.cwd(), 'dist/assets/aistudio/file_0000000073448230ba7753929df0e56e_31d0a658.png'),
];

function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function escapePango(str: string): string {
  return escapeXml(str.replace(/\r?\n+/g, ' ').replace(/\s+/g, ' ').trim());
}

const URDU_RE = /[\u0600-\u06FF]/;

/**
 * Generates a crisp 1080x1080 BM NEWS Urdu Card PNG on the server using the user's
 * exact official blank template (ہر خبر سے باخبر + red BM News logo badge + deep navy center
 * + yellow STAYED UPDATED WITH BM NEWS bar) and native Pango/HarfBuzz Noto Nastaliq Urdu text.
 * Used automatically whenever an auto-posted news story has no real article photograph.
 */
export async function renderBmBroadcastFallbackPng(params: {
  headline: string;
  subheadline?: string;
  category?: string;
  country?: string;
  sourceName?: string;
  isBreaking?: boolean;
}): Promise<string | null> {
  try {
    const W = 1080;
    const H = 1080;
    const cleanHead = params.headline.replace(/\s+/g, ' ').trim().slice(0, 130);
    const cleanSub = (params.subheadline || '').replace(/\s+/g, ' ').trim().slice(0, 80);
    const isUrdu = URDU_RE.test(cleanHead);

    const templatePath = OFFICIAL_BLANK_TEMPLATE_CANDIDATES.find((p) => fs.existsSync(p));
    const composites: OverlayOptions[] = [];

    let basePipeline;
    if (templatePath) {
      basePipeline = sharp(templatePath).resize(W, H, { fit: 'cover', position: 'center' });
    } else {
      // Minimal navy + gold fallback frame if template file is unavailable
      const fallbackSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">
        <rect width="${W}" height="${H}" fill="#062A53"/>
        <rect width="${W}" height="170" fill="#FFFFFF"/>
        <rect x="130" y="900" width="820" height="108" rx="34" fill="#FFD100"/>
        <text x="540" y="968" text-anchor="middle" font-family="DejaVu Sans, sans-serif" font-size="38" font-weight="800" fill="#062A53">STAYED UPDATED WITH BM NEWS</text>
      </svg>`;
      basePipeline = sharp(Buffer.from(fallbackSvg));
      const logoPath = OFFICIAL_LOGO_CANDIDATES.find((p) => fs.existsSync(p));
      if (logoPath) {
        const logoBuf = await sharp(logoPath).resize(220, 140, { fit: 'inside' }).png().toBuffer();
        composites.push({ input: logoBuf, top: 15, left: 32 });
      }
    }

    // Center safe navy zone of the official template: y = 345 to 790 (height = 445px)
    const safeTop = 345;
    const safeH = 445;
    const showSub = cleanSub.length > 0 && cleanSub !== cleanHead && cleanHead.length < 85;

    // Pick balanced font size matching the user's sample card
    const urPt = cleanHead.length > 75 ? 36 : cleanHead.length > 48 ? 42 : 48;
    const enPt = cleanHead.length > 70 ? 34 : 42;

    const headlineMarkup = isUrdu
      ? `<span font_desc="Noto Nastaliq Urdu ${urPt}" foreground="#FFFFFF">${escapePango(cleanHead)}</span>`
      : `<span font_desc="DejaVu Serif Bold ${enPt}" foreground="#FFFFFF">${escapePango(cleanHead)}</span>`;

    const headBoxH = showSub ? 315 : 395;
    const headImg = await sharp({
      text: {
        text: headlineMarkup,
        rgba: true,
        width: W - 130,
        height: headBoxH,
        align: 'centre',
        wrap: 'word',
        spacing: isUrdu ? 14 : 10,
      },
    })
      .png()
      .toBuffer();

    const headMeta = await sharp(headImg).metadata();
    const renderedHeadH = headMeta.height || 180;
    const renderedHeadW = headMeta.width || W - 130;

    if (showSub) {
      const subIsUrdu = URDU_RE.test(cleanSub);
      const subMarkup = subIsUrdu
        ? `<span font_desc="Noto Nastaliq Urdu 20" foreground="#FFD100">${escapePango(cleanSub)}</span>`
        : `<span font_desc="DejaVu Sans Bold 22" foreground="#FFD100">${escapePango(cleanSub)}</span>`;

      const subImg = await sharp({
        text: {
          text: subMarkup,
          rgba: true,
          width: W - 180,
          height: 92,
          align: 'centre',
          wrap: 'word',
        },
      })
        .png()
        .toBuffer();

      const subMeta = await sharp(subImg).metadata();
      const renderedSubH = subMeta.height || 45;
      const renderedSubW = subMeta.width || W - 180;
      const gap = 18;
      const groupH = renderedHeadH + gap + renderedSubH;
      const headTop = Math.max(safeTop + 10, Math.round(safeTop + (safeH - groupH) / 2));
      const subTop = Math.min(safeTop + safeH - renderedSubH - 6, headTop + renderedHeadH + gap);

      composites.push({
        input: headImg,
        top: headTop,
        left: Math.max(40, Math.round((W - renderedHeadW) / 2)),
      });
      composites.push({
        input: subImg,
        top: subTop,
        left: Math.max(40, Math.round((W - renderedSubW) / 2)),
      });
    } else {
      const headTop = Math.max(safeTop + 12, Math.round(safeTop + (safeH - renderedHeadH) / 2));
      composites.push({
        input: headImg,
        top: headTop,
        left: Math.max(40, Math.round((W - renderedHeadW) / 2)),
      });
    }

    const pngBuf = await basePipeline.composite(composites).png({ compressionLevel: 8 }).toBuffer();
    return `data:image/png;base64,${pngBuf.toString('base64')}`;
  } catch (err) {
    console.error('[BM NEWS] Server graphic render error:', err);
    return null;
  }
}
