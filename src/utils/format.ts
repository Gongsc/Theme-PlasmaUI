export function formatBytes(bytes: number, decimals = 1): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  const k = 1024;
  const units = ['B', 'KB', 'MB', 'GB', 'TB', 'PB'];
  const i = Math.min(units.length - 1, Math.floor(Math.log(bytes) / Math.log(k)));
  const val = bytes / Math.pow(k, i);
  return `${val.toFixed(i === 0 ? 0 : decimals)} ${units[i]}`;
}

export function formatBytesCompact(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0B';
  const k = 1024;
  const units = ['B', 'K', 'M', 'G', 'T', 'P'];
  const i = Math.min(units.length - 1, Math.floor(Math.log(bytes) / Math.log(k)));
  const val = bytes / Math.pow(k, i);
  return `${val >= 100 || i === 0 ? val.toFixed(0) : val.toFixed(1).replace(/\.0$/, '')}${units[i]}`;
}

export function formatRate(bytesPerSec: number): string {
  if (!Number.isFinite(bytesPerSec) || bytesPerSec <= 0) return '0K/s';
  const k = 1024;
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
  if (days > 0) return `${days}d ${String(hours).padStart(2, '0')}h`;
  const mins = Math.floor((seconds % 3600) / 60);
  return `${hours}h ${mins}m`;
}

export function formatUptimeCompact(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return '离线';
  const days = Math.floor(seconds / 86400);
  if (days >= 1) return `${days}d`;
  const hours = Math.floor(seconds / 3600);
  return `${Math.max(1, hours)}h`;
}

export function formatExpiryDays(expireAt?: number): { text: string; urgent: boolean } | null {
  if (!expireAt) return null;
  const diffMs = expireAt - Date.now();
  const days = Math.ceil(diffMs / 86400000);
  if (days < 0) return { text: '已到期', urgent: true };
  return { text: `${days}d`, urgent: days <= 7 };
}

export type HealthSeverity = 'normal' | 'warn' | 'critical' | 'offline';

export function getNodeSeverity(online: boolean, cpu: number, memPct: number): HealthSeverity {
  if (!online) return 'offline';
  const peak = Math.max(cpu, memPct);
  if (peak >= 90) return 'critical';
  if (peak >= 78) return 'warn';
  return 'normal';
}
