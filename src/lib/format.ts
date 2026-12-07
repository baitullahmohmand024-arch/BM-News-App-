import type { VerificationStatus } from '../shared/types';

export function formatRelativeTime(iso: string | null | undefined): string {
  if (!iso) return 'Never';
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return 'Unknown';
  const diffSec = Math.floor((Date.now() - ms) / 1000);
  if (diffSec < 45) return 'Just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay < 7) return `${diffDay}d ago`;
  return new Date(ms).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

export function formatExactTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return '—';
  return new Date(ms).toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatCountdown(targetIso: string | null | undefined): string {
  if (!targetIso) return '—';
  const diffMs = Date.parse(targetIso) - Date.now();
  if (!Number.isFinite(diffMs) || diffMs <= 0) return 'Due now';
  const mins = Math.floor(diffMs / 60000);
  const secs = Math.floor((diffMs % 60000) / 1000);
  if (mins >= 1) return `${mins}m ${String(secs).padStart(2, '0')}s`;
  return `${secs}s`;
}

export function verificationLabel(status: VerificationStatus): {
  text: string;
  toneClass: string;
} {
  switch (status) {
    case 'confirmed':
      return {
        text: 'Confirmed across sources',
        toneClass: 'text-emerald-700 dark:text-emerald-400',
      };
    case 'developing':
      return {
        text: 'Developing report',
        toneClass: 'text-amber-700 dark:text-[#D9B768]',
      };
    case 'disputed':
      return {
        text: 'Disputed claims',
        toneClass: 'text-rose-700 dark:text-rose-400',
      };
    default:
      return {
        text: 'Single-source · Unverified',
        toneClass: 'text-slate-600 dark:text-slate-400',
      };
  }
}

export function safeExternalHref(url: string | null | undefined): string | undefined {
  if (!url) return undefined;
  try {
    const u = new URL(url);
    return u.protocol === 'http:' || u.protocol === 'https:' ? u.toString() : undefined;
  } catch {
    return undefined;
  }
}

export function readFileAsDataUrl(file: File): Promise<{
  dataUrl: string;
  width: number;
  height: number;
}> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read file.'));
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      const img = new Image();
      img.onload = () => resolve({ dataUrl, width: img.naturalWidth, height: img.naturalHeight });
      img.onerror = () => resolve({ dataUrl, width: 0, height: 0 });
      img.src = dataUrl;
    };
    reader.readAsDataURL(file);
  });
}
