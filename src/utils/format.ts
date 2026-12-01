import type { ProbeNode } from '../types';

/**
 * Splits remark text on Chinese/English commas and semicolons into individual badge items.
 */
export function splitRemarkTags(raw?: string): string[] {
  if (!raw) return [];
  return raw
    .split(/[,，;；]+/)
    .map((item) => item.trim())
    .filter(Boolean);
}

/**
 * Strips verbose `/etc/os-release` PRETTY_NAME suffixes so card subtitles stay compact.
 * Example: "Debian GNU/Linux 12 (bookworm)" -> "Debian 12"
 *          "Ubuntu 24.04.1 LTS (Noble Numbat)" -> "Ubuntu 24.04.1 LTS"
 */
export function osName(raw: string): string {
  if (!raw) return 'Linux';
  const cleaned = raw
    .replace(/GNU\/Linux\s+/gi, '')
    .replace(/\s*\([^)]*\)\s*$/, '')
    .trim();
  return cleaned || raw.trim() || 'Linux';
}

/**
 * Condenses verbose `/proc/cpuinfo` model strings for the detail header.
 */
export function cpuShortName(raw: string): string {
  if (!raw) return '';
  return raw
    .replace(/\(R\)|\(TM\)|\(tm\)/g, '')
    .replace(/\b(CPU|Processor)\b/gi, '')
    .replace(/@\s*[\d.]+\s*GHz/gi, '')
    .replace(/\s+\d+-Core\b/gi, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

export function formatBytes(
  bytes: number,
  decimals = 1,
  base: 1000 | 1024 = 1024
): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB', 'TB', 'PB'];
  const i = Math.min(units.length - 1, Math.floor(Math.log(bytes) / Math.log(base)));
  const val = bytes / Math.pow(base, i);
  return `${val.toFixed(i === 0 ? 0 : decimals)} ${units[i]}`;
}

export function formatBytesCompact(bytes: number, base: 1000 | 1024 = 1024): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0B';
  const units = ['B', 'K', 'M', 'G', 'T', 'P'];
  const i = Math.min(units.length - 1, Math.floor(Math.log(bytes) / Math.log(base)));
  const val = bytes / Math.pow(base, i);
  return `${val >= 100 || i === 0 ? val.toFixed(0) : val.toFixed(1).replace(/\.0$/, '')}${units[i]}`;
}

export function formatPair(used: number, total: number, base: 1000 | 1024 = 1024): string {
  if (!Number.isFinite(total) || total <= 0) return '0/0B';
  const units = ['B', 'K', 'M', 'G', 'T', 'P'];
  const i = Math.min(units.length - 1, Math.floor(Math.log(total) / Math.log(base)));
  const scale = Math.pow(base, i);
  const u = Math.max(0, used) / scale;
  const t = total / scale;
  const fmt = (v: number) => (v >= 100 || i === 0 ? v.toFixed(0) : v.toFixed(1).replace(/\.0$/, ''));
  return `${fmt(u)}/${fmt(t)}${units[i]}`;
}

export function formatRate(bytesPerSec: number): string {
  if (!Number.isFinite(bytesPerSec) || bytesPerSec <= 0) return '0B/s';
  const k = 1024;
  if (bytesPerSec < k) {
    return `${Math.round(bytesPerSec)}B/s`;
  }
  if (bytesPerSec < k * 1024) {
    return `${(bytesPerSec / k).toFixed(0)}K/s`;
  }
  if (bytesPerSec < k * k * 1024) {
    const mb = bytesPerSec / (k * k);
    return `${mb >= 100 ? mb.toFixed(0) : mb.toFixed(1)}M/s`;
  }
  return `${(bytesPerSec / (k * k * k)).toFixed(2)}G/s`;
}

export function formatBitsPerSec(bytesPerSec: number): { value: string; unit: string } {
  const bits = Math.max(0, bytesPerSec * 8);
  if (bits >= 1e9) {
    return { value: (bits / 1e9).toFixed(2), unit: 'Gbps' };
  }
  if (bits >= 1e6) {
    return { value: (bits / 1e6).toFixed(1), unit: 'Mbps' };
  }
  return { value: (bits / 1e3).toFixed(0), unit: 'Kbps' };
}

export function formatUptime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return '—';
  const days = Math.floor(seconds / 86400);
  const hours = Math.floor((seconds % 86400) / 3600);
  if (days > 0) return `${days}天 ${hours}小时`;
  const mins = Math.floor((seconds % 3600) / 60);
  if (hours > 0) return `${hours}小时 ${mins}分`;
  return `${Math.max(1, mins)}分钟`;
}

export function formatUptimeCompact(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return '<1m';
  const days = Math.floor(seconds / 86400);
  if (days >= 1) return `${days}天`;
  const hours = Math.floor(seconds / 3600);
  if (hours >= 1) return `${hours}h`;
  const mins = Math.max(1, Math.floor(seconds / 60));
  return `${mins}m`;
}

export function formatAgo(seconds: number | null): string {
  if (seconds == null || !Number.isFinite(seconds) || seconds < 0) return '';
  if (seconds < 60) return '刚刚';
  if (seconds < 3600) return `${Math.floor(seconds / 60)}分钟前`;
  if (seconds < 86400) return `${Math.floor(seconds / 3600)}小时前`;
  return `${Math.floor(seconds / 86400)}天前`;
}

export interface ExpiryBadgeInfo {
  text: string;
  shortText: string;
  urgent: boolean;
  expired: boolean;
}

/**
 * Uses Monitor Hub's integer `expires_in` directly:
 *   null -> permanent (no badge)
 *   < 0  -> expired |expires_in| days ago
 *   === 0 -> expires today
 *   > 0  -> expires in N days
 */
export function formatExpiryBadge(expiresIn: number | null): ExpiryBadgeInfo | null {
  if (expiresIn == null || !Number.isFinite(expiresIn)) return null;
  const days = Math.trunc(expiresIn);
  if (days < 0) {
    const abs = Math.abs(days);
    return {
      text: `已过期 ${abs} 天`,
      shortText: `过期 ${abs}天`,
      urgent: true,
      expired: true,
    };
  }
  if (days === 0) {
    return {
      text: '今天到期',
      shortText: '今天到期',
      urgent: true,
      expired: true,
    };
  }
  return {
    text: `${days} 天后到期`,
    shortText: `${days}天`,
    urgent: days <= 7,
    expired: false,
  };
}

/**
 * Generates history query windows dynamically from `/api/me`'s `history_days`
 * following the official Monitor theme specification:
 *   WINDOWS = [1, 6, 24, 168, 720, 2160]
 *   whole = Math.max(1, Math.floor(days)) * 24
 *   [...WINDOWS.filter(h => h * 1.25 <= whole), whole]
 */
const PRESET_HISTORY_HOURS = [1, 6, 24, 168, 720, 2160];

export function buildHistoryWindows(historyDays: number): Array<{ hours: number; label: string }> {
  const safeDays = Number.isFinite(historyDays) && historyDays > 0 ? historyDays : 1;
  const whole = Math.max(1, Math.floor(safeDays)) * 24;
  const list = [...PRESET_HISTORY_HOURS.filter((h) => h * 1.25 <= whole), whole];
  const unique = Array.from(new Set(list));
  return unique.map((h) => ({
    hours: h,
    label: h < 24 ? `${h}h` : `${Math.round(h / 24)}d`,
  }));
}

export type HealthSeverity = 'normal' | 'warn' | 'critical' | 'pending' | 'offline' | 'unregistered';

export function getNodeSeverity(
  node: Pick<ProbeNode, 'online' | 'deployed' | 'hasMetrics' | 'cpu' | 'memUsed' | 'memTotal'>
): HealthSeverity {
  if (!node.online) {
    return node.deployed ? 'offline' : 'unregistered';
  }
  if (!node.hasMetrics) {
    return 'pending';
  }
  const memPct = node.memTotal > 0 ? (node.memUsed / node.memTotal) * 100 : 0;
  const peak = Math.max(node.cpu, memPct);
  if (peak >= 90) return 'critical';
  if (peak >= 78) return 'warn';
  return 'normal';
}

export function formatNodeStatusBadge(node: ProbeNode): {
  label: string;
  detail: string;
  severity: HealthSeverity;
} {
  const severity = getNodeSeverity(node);
  if (severity === 'unregistered') {
    return { label: '未接入', detail: '尚未上报硬件信息', severity };
  }
  if (severity === 'offline') {
    const ago = formatAgo(node.lastSeenAgo);
    return {
      label: ago ? `离线 · ${ago}` : '离线',
      detail: ago ? `最后上报于 ${ago}` : '连接已断开',
      severity,
    };
  }
  if (severity === 'pending') {
    return { label: '采集中', detail: '已连接，等待首帧指标上报', severity };
  }
  return {
    label: formatUptimeCompact(node.uptime),
    detail: `在线 ${formatUptime(node.uptime)}`,
    severity,
  };
}
