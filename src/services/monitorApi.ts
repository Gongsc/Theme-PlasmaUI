import themeManifest from '../../theme.json';
import type {
  LayoutMode,
  MetricSample,
  NodeMetricsDetail,
  PingCarrierSeries,
  PresetKey,
  ProbeNode,
  RenderEngineMode,
  SiteInfo,
  TelemetryBlockPoint,
  TelemetryCarrierSample,
  ThemeCustomConfig,
  TrafficMode,
  WsConnectionState,
} from '../types';
import { PRESET_ORDER } from '../presets';
import { cpuShortName } from '../utils/format';

interface ManifestConfigItem {
  key: string;
  type: 'select' | 'boolean' | 'number' | 'text' | 'color';
  default: unknown;
  min?: number;
  max?: number;
  maxLength?: number;
  options?: Array<{ value: string; label: string }>;
}

const THEME_SHORT = themeManifest.short || 'plasma-probe';
const SCHEMA = (themeManifest.config ?? []) as ManifestConfigItem[];

export const DEFAULT_THEME_CONFIG: ThemeCustomConfig = {
  default_preset: 'lumen',
  allow_visitor_switch: true,
  default_layout: 'cluster',
  show_summary: true,
  enable_inspector: true,
  render_engine: 'auto',
};

function fitsConfigItem(item: ManifestConfigItem, v: unknown): boolean {
  switch (item.type) {
    case 'boolean':
      return typeof v === 'boolean';
    case 'select':
      return typeof v === 'string' && Boolean(item.options?.some((o) => o.value === v));
    case 'number':
      return (
        typeof v === 'number' &&
        Number.isFinite(v) &&
        (item.min === undefined || v >= item.min) &&
        (item.max === undefined || v <= item.max)
      );
    case 'text':
      return typeof v === 'string' && v.length <= (item.maxLength ?? 200);
    case 'color':
      return typeof v === 'string' && /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/.test(v);
    default:
      return false;
  }
}

export function resolveThemeConfig(saved?: Record<string, unknown> | null): ThemeCustomConfig {
  const merged: Record<string, unknown> = { ...DEFAULT_THEME_CONFIG };
  for (const item of SCHEMA) {
    merged[item.key] = item.default;
    if (saved && Object.prototype.hasOwnProperty.call(saved, item.key)) {
      const candidate = saved[item.key];
      if (fitsConfigItem(item, candidate)) {
        merged[item.key] = candidate;
      }
    }
  }

  const preset = String(merged.default_preset) as PresetKey;
  const layout = String(merged.default_layout) as LayoutMode;
  const engine = String(merged.render_engine) as RenderEngineMode;

  return {
    default_preset: PRESET_ORDER.includes(preset) ? preset : 'lumen',
    allow_visitor_switch:
      typeof merged.allow_visitor_switch === 'boolean' ? merged.allow_visitor_switch : true,
    default_layout: ['cluster', 'grid', 'compact', 'stage'].includes(layout) ? layout : 'cluster',
    show_summary: typeof merged.show_summary === 'boolean' ? merged.show_summary : true,
    enable_inspector:
      typeof merged.enable_inspector === 'boolean' ? merged.enable_inspector : true,
    render_engine: ['auto', 'webgl', 'lite'].includes(engine) ? engine : 'auto',
  };
}

/**
 * Persists theme defaults for the entire Monitor site (`PUT /api/themes/{short}/config`).
 * Only available when the administrator is signed in (`site.loggedIn === true`).
 */
export async function saveSiteThemeConfig(
  patch: Partial<ThemeCustomConfig>
): Promise<ThemeCustomConfig> {
  const url = `/api/themes/${encodeURIComponent(THEME_SHORT)}/config`;
  let rawSaved: Record<string, unknown> = {};

  const getRes = await fetch(url, {
    credentials: 'same-origin',
    headers: { Accept: 'application/json' },
  });
  if (getRes.ok && (getRes.headers.get('content-type') ?? '').includes('application/json')) {
    const parsed = (await getRes.json()) as unknown;
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      rawSaved = { ...(parsed as Record<string, unknown>) };
    }
  }

  for (const [k, v] of Object.entries(patch)) {
    const schemaItem = SCHEMA.find((i) => i.key === k);
    if (schemaItem && v === schemaItem.default) {
      delete rawSaved[k];
    } else if (v !== undefined) {
      rawSaved[k] = v;
    }
  }

  const putRes = await fetch(url, {
    method: 'PUT',
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(rawSaved),
  });
  if (!putRes.ok) {
    const msg = (await putRes.text()).trim();
    throw new Error(msg || `保存配置失败 (HTTP ${putRes.status})`);
  }
  return resolveThemeConfig(rawSaved);
}

const REGION_NAMES: Record<string, string> = {
  HK: '中国香港 · HK',
  HKG: '中国香港 · HK',
  TW: '中国台湾 · TW',
  MO: '中国澳门 · MO',
  CN: '中国内地 · CN',
  JP: '日本 · JP',
  TYO: '日本 · JP',
  KR: '韩国 · KR',
  SG: '新加坡 · SG',
  SGP: '新加坡 · SG',
  US: '美国 · US',
  LAX: '美国 · US',
  CA: '加拿大 · CA',
  DE: '德国 · DE',
  FRA: '德国 · DE',
  GB: '英国 · GB',
  UK: '英国 · GB',
  LON: '英国 · GB',
  NL: '荷兰 · NL',
  FR: '法国 · FR',
  AU: '澳大利亚 · AU',
  RU: '俄罗斯 · RU',
  IN: '印度 · IN',
};

function resolveFallbackRegion(country: string): { code: string; label: string } {
  const upper = country.trim().toUpperCase();
  if (!upper) {
    return { code: 'NODE', label: '全部节点' };
  }
  return {
    code: upper,
    label: REGION_NAMES[upper] ?? `${upper} 区域`,
  };
}

function asFinite(val: unknown, fallback = 0): number {
  const n = typeof val === 'number' ? val : Number(val);
  return Number.isFinite(n) ? n : fallback;
}

function isFiniteNumber(val: unknown): val is number {
  return typeof val === 'number' && Number.isFinite(val);
}

function computeFallbackExpiresIn(expiresAt: string): number | null {
  if (!expiresAt) return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(expiresAt.trim());
  if (!match) {
    const ts = Date.parse(expiresAt);
    if (!Number.isFinite(ts)) return null;
    return Math.ceil((ts - Date.now()) / 86400000);
  }
  const targetUtc = Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  const now = new Date();
  const todayUtc = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.round((targetUtc - todayUtc) / 86400000);
}

function computeTrafficUsed(rx: number, tx: number, mode: TrafficMode): number {
  switch (mode) {
    case 'up':
      return tx;
    case 'down':
      return rx;
    case 'max':
      return Math.max(rx, tx);
    case 'both':
    default:
      return rx + tx;
  }
}

export function sortNodesByOrder(list: ProbeNode[]): ProbeNode[] {
  return [...list].sort((a, b) => a.sort - b.sort || a.numId - b.numId || a.id.localeCompare(b.id));
}

/**
 * Extracts distinct non-empty `node.group` names in first-appearance order (already sorted by `sort`).
 */
export function extractNodeGroups(nodes: ProbeNode[]): {
  groups: string[];
  hasUngrouped: boolean;
} {
  const seen = new Set<string>();
  const groups: string[] = [];
  let hasUngrouped = false;

  for (const n of nodes) {
    if (n.group) {
      if (!seen.has(n.group)) {
        seen.add(n.group);
        groups.push(n.group);
      }
    } else {
      hasUngrouped = true;
    }
  }
  return { groups, hasUngrouped };
}

/**
 * Normalizes a node payload from Monitor Hub (`/api/nodes` & `/api/ws`)
 * strictly adhering to https://monitor-document.pages.dev/dev/theme:
 * - Preserves `metrics === null` (`hasMetrics: false`) vs `!deployed` (`cpu_cores === 0 && mem_total === 0`)
 * - Uses Hub-side `last_seen_ago`, `expires_in`, `month_used`, and `traffic_base`
 * - Validates numeric metrics so malformed payloads degrade to `hasMetrics: false` instead of crashing render
 */
export function normalizeApiNode(raw: Record<string, unknown>, prev?: ProbeNode): ProbeNode {
  const numId = asFinite(raw.id, 0);
  const id = String(raw.id ?? raw.uuid ?? raw.name ?? '0');
  const sort = asFinite(raw.sort, 0);
  const name = String(raw.name ?? raw.host ?? `Node-${id}`);

  const country = typeof raw.country === 'string' ? raw.country.trim().toUpperCase().slice(0, 2) : '';
  const group = typeof raw.group === 'string' ? raw.group.trim() : '';
  const fallbackRegion = resolveFallbackRegion(country);

  const rawOs = typeof raw.os === 'string' ? raw.os.trim() : '';
  const rawArch = typeof raw.arch === 'string' ? raw.arch.trim() : '';
  const virt = typeof raw.virt === 'string' ? raw.virt.trim() : '';
  const publicRemark = typeof raw.public_remark === 'string' ? raw.public_remark.trim() : '';
  const privateRemark =
    typeof raw.remark === 'string' && raw.remark.trim() ? raw.remark.trim() : undefined;

  const cores = Math.max(0, Math.trunc(asFinite(raw.cpu_cores ?? raw.cores, 0)));
  const topMemTotal = Math.max(0, asFinite(raw.mem_total, 0));
  const topSwapTotal = Math.max(0, asFinite(raw.swap_total, 0));
  const topDiskTotal = Math.max(0, asFinite(raw.disk_total, 0));

  const rawMetricsCandidate = raw.metrics;
  const hasRawMetricsObj =
    rawMetricsCandidate !== null &&
    typeof rawMetricsCandidate === 'object' &&
    !Array.isArray(rawMetricsCandidate);
  const m = hasRawMetricsObj ? (rawMetricsCandidate as Record<string, unknown>) : null;

  // Validate essential numeric metrics if `metrics` object is present
  const hasValidMetrics =
    m !== null &&
    isFiniteNumber(asFinite(m.cpu, NaN)) &&
    isFiniteNumber(asFinite(m.mem_used, NaN)) &&
    isFiniteNumber(asFinite(m.net_rx, NaN)) &&
    isFiniteNumber(asFinite(m.net_tx, NaN));

  const memTotal = hasValidMetrics ? Math.max(topMemTotal, asFinite(m.mem_total, 0)) : topMemTotal;
  const swapTotal = hasValidMetrics
    ? Math.max(topSwapTotal, asFinite(m.swap_total, 0))
    : topSwapTotal;
  const diskTotal = hasValidMetrics
    ? Math.max(topDiskTotal, asFinite(m.disk_total, 0))
    : topDiskTotal;

  const deployed = !(cores === 0 && memTotal === 0);
  const online = Boolean(raw.online);

  const lastSeen = Math.max(0, asFinite(raw.last_seen, 0));
  let lastSeenAgo: number | null = null;
  if (raw.last_seen_ago === null) {
    lastSeenAgo = null;
  } else if (isFiniteNumber(raw.last_seen_ago)) {
    lastSeenAgo = Math.max(0, raw.last_seen_ago);
  } else if (lastSeen > 0) {
    // Fallback only for older Hub versions where `last_seen_ago` is undefined
    lastSeenAgo = Math.max(0, Math.floor(Date.now() / 1000 - lastSeen));
  }

  const cpu = hasValidMetrics ? Math.min(100, Math.max(0, asFinite(m.cpu, 0))) : 0;
  const memUsed = hasValidMetrics ? Math.max(0, asFinite(m.mem_used, 0)) : 0;
  const swapUsed = hasValidMetrics ? Math.max(0, asFinite(m.swap_used, 0)) : 0;
  const diskUsed = hasValidMetrics ? Math.max(0, asFinite(m.disk_used, 0)) : 0;
  const netRx = online && hasValidMetrics ? Math.max(0, asFinite(m.net_rx, 0)) : 0;
  const netTx = online && hasValidMetrics ? Math.max(0, asFinite(m.net_tx, 0)) : 0;
  const uptime = hasValidMetrics ? Math.max(0, asFinite(m.uptime, 0)) : 0;

  const load: [number, number, number] = hasValidMetrics
    ? [
        Math.max(0, asFinite(m.load1, 0)),
        Math.max(0, asFinite(m.load5, 0)),
        Math.max(0, asFinite(m.load15, 0)),
      ]
    : [0, 0, 0];

  const totalRx = hasValidMetrics ? Math.max(0, asFinite(m.total_rx, 0)) : 0;
  const totalTx = hasValidMetrics ? Math.max(0, asFinite(m.total_tx, 0)) : 0;
  const monthRx = Math.max(0, asFinite(raw.month_rx, totalRx));
  const monthTx = Math.max(0, asFinite(raw.month_tx, totalTx));

  const modeCandidate = String(raw.traffic_mode ?? 'both') as TrafficMode;
  const trafficMode: TrafficMode = ['both', 'up', 'down', 'max'].includes(modeCandidate)
    ? modeCandidate
    : 'both';
  const trafficBase: 1000 | 1024 = raw.traffic_base === 1000 ? 1000 : 1024;
  const trafficLimit = Math.max(0, asFinite(raw.traffic_limit, 0));
  const trafficResetDay = Math.max(0, Math.trunc(asFinite(raw.traffic_reset_day, 0)));

  const monthUsed = isFiniteNumber(raw.month_used)
    ? Math.max(0, raw.month_used)
    : computeTrafficUsed(monthRx, monthTx, trafficMode);

  const expiresAt = typeof raw.expires_at === 'string' ? raw.expires_at.trim() : '';
  let expiresIn: number | null = null;
  if (raw.expires_in === null) {
    expiresIn = null;
  } else if (isFiniteNumber(raw.expires_in)) {
    expiresIn = Math.trunc(raw.expires_in);
  } else if (raw.expires_in === undefined && expiresAt) {
    expiresIn = computeFallbackExpiresIn(expiresAt);
  }

  const rawCpuName = typeof raw.cpu_name === 'string' ? raw.cpu_name.trim() : '';
  const shortCpu = cpuShortName(rawCpuName);
  const cpuModel = shortCpu
    ? `${shortCpu}${cores > 0 ? ` · ${cores}C` : ''}`
    : cores > 0
      ? `${cores} vCPU`
      : undefined;

  return {
    id,
    numId,
    sort,
    name,
    country,
    group,
    region: country || fallbackRegion.code,
    regionLabel: group || fallbackRegion.label,
    os: rawOs || (deployed ? 'Linux' : ''),
    arch: rawArch,
    virt,
    publicRemark,
    privateRemark,
    cpuName: rawCpuName,
    cpuModel,
    cores,
    online,
    deployed,
    hasMetrics: hasValidMetrics,
    lastSeen,
    lastSeenAgo,
    uptime,
    cpu,
    load,
    memUsed,
    memTotal,
    swapUsed,
    swapTotal,
    diskUsed,
    diskTotal,
    netRx,
    netTx,
    monthRx,
    monthTx,
    monthUsed,
    totalRx,
    totalTx,
    trafficLimit,
    trafficResetDay,
    trafficMode,
    trafficBase,
    expiresAt,
    expiresIn,
    pingState: prev?.pingState ?? (deployed ? 'loading' : 'unconfigured'),
    pingMs: prev?.pingMs ?? null,
    pingHistory: prev?.pingHistory ?? [],
    packetLoss: prev?.packetLoss ?? null,
    blockHistory: prev?.blockHistory ?? [],
  };
}

export interface BootstrapResult {
  site: SiteInfo;
  config: ThemeCustomConfig;
  nodes: ProbeNode[];
  redirectToAdmin: boolean;
  error: string | null;
}

/**
 * Bootstraps `/api/me`, `/api/themes/plasma-probe/config`, and `/api/nodes`.
 * Cleanly separates standalone local Vite preview (no `/api/*` backend) from real Monitor Hub errors.
 */
export async function bootstrapMonitorApp(): Promise<BootstrapResult> {
  let isHub = false;
  let site: SiteInfo = {
    siteName: 'PlasmaProbe',
    version: '',
    loggedIn: false,
    publicEnabled: true,
    retentionDays: 7,
    isLiveDemo: true,
  };
  let config: ThemeCustomConfig = resolveThemeConfig(null);

  try {
    const meRes = await fetch('/api/me', {
      credentials: 'same-origin',
      headers: { Accept: 'application/json' },
    });
    const ct = meRes.headers.get('content-type') ?? '';

    if (meRes.ok && ct.includes('application/json')) {
      isHub = true;
      const data = (await meRes.json()) as Record<string, unknown>;
      site = {
        siteName: String(data.site_name ?? 'Monitor'),
        version: String(data.version ?? ''),
        loggedIn: Boolean(data.authed ?? false),
        publicEnabled: Boolean(data.public_page ?? true),
        retentionDays: Math.max(1, asFinite(data.history_days, 7)),
        isLiveDemo: false,
      };
    } else if (!meRes.ok && !ct.includes('text/html') && meRes.status !== 404) {
      // Real reverse-proxy or Hub error (`text/plain` 502/503/500)
      isHub = true;
      const errText = (await meRes.text()).trim();
      return {
        site: { ...site, isLiveDemo: false },
        config,
        nodes: [],
        redirectToAdmin: false,
        error: errText || `连接探针服务异常 (HTTP ${meRes.status})`,
      };
    }
  } catch {
    // Standalone preview without backend
  }

  if (!isHub) {
    return {
      site,
      config,
      nodes: createDemoFleet(),
      redirectToAdmin: false,
      error: null,
    };
  }

  // Redirect unauthenticated visitors immediately if public status page is disabled
  if (!site.publicEnabled && !site.loggedIn) {
    return {
      site,
      config,
      nodes: [],
      redirectToAdmin: true,
      error: null,
    };
  }

  const [cfgOutcome, nodesOutcome] = await Promise.allSettled([
    fetch(`/api/themes/${encodeURIComponent(THEME_SHORT)}/config`, {
      credentials: 'same-origin',
      headers: { Accept: 'application/json' },
    }),
    fetch('/api/nodes', {
      credentials: 'same-origin',
      headers: { Accept: 'application/json' },
    }),
  ]);

  if (cfgOutcome.status === 'fulfilled' && cfgOutcome.value.ok) {
    const ct = cfgOutcome.value.headers.get('content-type') ?? '';
    if (ct.includes('application/json')) {
      try {
        const rawCfg = (await cfgOutcome.value.json()) as Record<string, unknown>;
        config = resolveThemeConfig(rawCfg);
      } catch {
        // Keep defaults on malformed JSON
      }
    }
  }

  if (nodesOutcome.status === 'rejected') {
    return {
      site,
      config,
      nodes: [],
      redirectToAdmin: false,
      error: '无法获取节点列表，请检查网络连接后重试',
    };
  }

  const nodesRes = nodesOutcome.value;
  if (nodesRes.status === 401) {
    return {
      site,
      config,
      nodes: [],
      redirectToAdmin: true,
      error: null,
    };
  }

  if (!nodesRes.ok) {
    const msg = (await nodesRes.text()).trim();
    return {
      site,
      config,
      nodes: [],
      redirectToAdmin: false,
      error: msg || `加载节点失败 (HTTP ${nodesRes.status})`,
    };
  }

  const payload = (await nodesRes.json()) as unknown;
  const rawList = Array.isArray(payload)
    ? payload
    : Array.isArray((payload as Record<string, unknown>)?.nodes)
      ? ((payload as Record<string, unknown>).nodes as unknown[])
      : [];

  const nodes = sortNodesByOrder(
    rawList.map((item) => normalizeApiNode(item as Record<string, unknown>))
  );

  return {
    site,
    config,
    nodes,
    redirectToAdmin: false,
    error: null,
  };
}

async function decodeWsFrame(data: unknown): Promise<unknown> {
  if (typeof data === 'string') {
    return JSON.parse(data);
  }
  if (data instanceof Blob || data instanceof ArrayBuffer) {
    const blob = data instanceof Blob ? data : new Blob([data]);
    if ('DecompressionStream' in window) {
      const ds = new DecompressionStream('gzip');
      const text = await new Response(blob.stream().pipeThrough(ds)).text();
      return JSON.parse(text);
    }
    return JSON.parse(await blob.text());
  }
  return null;
}

/**
 * Real-time node stream following Monitor Hub's exact WebSocket & fallback protocol:
 * - Connects to `/api/ws?gzip` with default `binaryType = 'blob'`
 * - Decodes frames serially in arrival order and ignores frames resolved after socket close
 * - Resets a 10s silent-connection watchdog ONLY on valid parsed frames
 * - Falls back to 5s `/api/nodes` HTTP polling whenever WS is closed or hits 503 capacity limit
 * - Pauses background traffic when tab is hidden (`visibilitychange`) and resumes on focus
 */
export function subscribeLiveSnapshots(
  isLiveDemo: boolean,
  onSnapshot: (updater: (prev: ProbeNode[]) => ProbeNode[]) => void,
  onWsState: (state: WsConnectionState) => void
): () => void {
  if (isLiveDemo) {
    onWsState('demo');
    const timer = window.setInterval(() => {
      if (!document.hidden) {
        onSnapshot((prev) => stepDemoFleet(prev));
      }
    }, 2000);
    return () => window.clearInterval(timer);
  }

  let disposed = false;
  let ws: WebSocket | null = null;
  let reconnectTimer: number | undefined;
  let watchdogTimer: number | undefined;
  let fallbackPollTimer: number | undefined;
  let attempt = 0;

  const applyRawList = (list: unknown[]) => {
    onSnapshot((prev) => {
      const prevMap = new Map(prev.map((n) => [n.id, n]));
      const next = list.map((raw) => {
        const obj = raw as Record<string, unknown>;
        const id = String(obj.id ?? obj.uuid ?? obj.name ?? '');
        return normalizeApiNode(obj, prevMap.get(id));
      });
      return sortNodesByOrder(next);
    });
  };

  const clearWatchdog = () => {
    if (watchdogTimer !== undefined) {
      window.clearTimeout(watchdogTimer);
      watchdogTimer = undefined;
    }
  };

  const armWatchdog = (sock: WebSocket) => {
    clearWatchdog();
    watchdogTimer = window.setTimeout(() => {
      if (ws === sock) {
        sock.close();
      }
    }, 10000);
  };

  const pollOnce = async () => {
    if (disposed || document.hidden) return;
    try {
      const res = await fetch('/api/nodes', {
        credentials: 'same-origin',
        headers: { Accept: 'application/json' },
      });
      if (!res.ok) return;
      const payload = (await res.json()) as unknown;
      const list = Array.isArray(payload)
        ? payload
        : Array.isArray((payload as Record<string, unknown>)?.nodes)
          ? ((payload as Record<string, unknown>).nodes as unknown[])
          : null;
      if (list && !disposed) {
        applyRawList(list);
        if (!ws || ws.readyState !== WebSocket.OPEN) {
          onWsState('polling');
        }
      }
    } catch {
      // Keep retrying cleanly
    }
  };

  const startFallbackPolling = () => {
    if (fallbackPollTimer !== undefined || disposed || document.hidden) return;
    fallbackPollTimer = window.setInterval(pollOnce, 5000);
  };

  const stopFallbackPolling = () => {
    if (fallbackPollTimer !== undefined) {
      window.clearInterval(fallbackPollTimer);
      fallbackPollTimer = undefined;
    }
  };

  const disconnectCurrent = () => {
    clearWatchdog();
    if (reconnectTimer !== undefined) {
      window.clearTimeout(reconnectTimer);
      reconnectTimer = undefined;
    }
    if (ws) {
      const stale = ws;
      ws = null;
      stale.onopen = null;
      stale.onmessage = null;
      stale.onclose = null;
      stale.onerror = null;
      try {
        stale.close();
      } catch {
        // Ignore close error
      }
    }
  };

  const connect = () => {
    if (disposed || document.hidden) return;
    disconnectCurrent();

    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const canGzip = 'DecompressionStream' in window;
    const url = `${proto}//${window.location.host}/api/ws${canGzip ? '?gzip' : ''}`;

    onWsState(fallbackPollTimer !== undefined ? 'polling' : 'reconnecting');
    const sock = new WebSocket(url);
    ws = sock;

    let decodeChain = Promise.resolve();

    sock.onopen = () => {
      if (disposed || ws !== sock) return;
      armWatchdog(sock);
    };

    sock.onmessage = (ev) => {
      const rawData = ev.data;
      decodeChain = decodeChain
        .then(async () => {
          if (disposed || ws !== sock) return;
          const parsed = (await decodeWsFrame(rawData)) as Record<string, unknown> | unknown[];
          if (disposed || ws !== sock) return;

          const list = Array.isArray(parsed)
            ? parsed
            : Array.isArray(parsed?.nodes)
              ? (parsed.nodes as unknown[])
              : null;

          if (list) {
            attempt = 0;
            stopFallbackPolling();
            armWatchdog(sock);
            onWsState('connected');
            applyRawList(list);
          }
        })
        .catch(() => {
          // Malformed frame: intentionally do NOT reset watchdog
        });
    };

    sock.onclose = () => {
      if (disposed || ws !== sock) return;
      ws = null;
      clearWatchdog();
      startFallbackPolling();
      onWsState('reconnecting');
      const delay = Math.min(15000, 1000 * Math.pow(2, Math.min(4, attempt++)));
      reconnectTimer = window.setTimeout(connect, delay);
    };

    sock.onerror = () => {
      sock.close();
    };
  };

  const onVisibilityChange = () => {
    if (disposed) return;
    if (document.hidden) {
      stopFallbackPolling();
      disconnectCurrent();
    } else {
      attempt = 0;
      void pollOnce();
      connect();
    }
  };

  document.addEventListener('visibilitychange', onVisibilityChange);
  connect();

  return () => {
    disposed = true;
    document.removeEventListener('visibilitychange', onVisibilityChange);
    stopFallbackPolling();
    disconnectCurrent();
  };
}

const BLOCK_COUNT = 18;

async function fetchMetricsJsonWithRetry(url: string, maxRetries = 2): Promise<Response> {
  let lastRes: Response | null = null;
  for (let i = 0; i <= maxRetries; i++) {
    const res = await fetch(url, {
      credentials: 'same-origin',
      headers: { Accept: 'application/json' },
    });
    lastRes = res;
    if (res.status !== 503 || i === maxRetries) {
      return res;
    }
    // Monitor Hub limits concurrent history queries (`HISTORY_SLOTS = 4`) and returns 503 when busy
    await new Promise((r) => window.setTimeout(r, 550 + Math.random() * 450));
  }
  return lastRes!;
}

function medianStepMs(timestamps: number[]): number {
  if (timestamps.length < 2) return 60000;
  const sorted = [...timestamps].sort((a, b) => a - b);
  const diffs: number[] = [];
  for (let i = 1; i < sorted.length; i++) {
    const d = sorted[i] - sorted[i - 1];
    if (d >= 5000 && d <= 900000) {
      diffs.push(d);
    }
  }
  if (diffs.length === 0) return 60000;
  diffs.sort((a, b) => a - b);
  return diffs[Math.floor(diffs.length / 2)];
}

/**
 * Hydrates 18-block latency & packet-loss summaries for deployed nodes on a real Monitor Hub.
 * Respects `HISTORY_SLOTS = 4` by limiting concurrency to 2 and retrying 503 responses.
 */
export async function hydrateNodesPingSummary(
  targets: Array<{ id: string; retentionDays: number }>,
  signal: { cancelled: boolean },
  onNodePing: (
    nodeId: string,
    patch: Pick<ProbeNode, 'pingState' | 'pingMs' | 'packetLoss' | 'pingHistory' | 'blockHistory'>
  ) => void
): Promise<void> {
  const concurrency = 2;

  for (let i = 0; i < targets.length; i += concurrency) {
    if (signal.cancelled) return;
    const batch = targets.slice(i, i + concurrency);

    await Promise.all(
      batch.map(async ({ id: nodeId, retentionDays }) => {
        if (signal.cancelled) return;
        const queryHours = Math.min(2, Math.max(1, Math.floor(retentionDays) * 24));
        try {
          const res = await fetchMetricsJsonWithRetry(
            `/api/nodes/${encodeURIComponent(nodeId)}/metrics?hours=${queryHours}&points=240&series=ping`,
            2
          );
          if (!res.ok || signal.cancelled) return;

          const data = (await res.json()) as Record<string, unknown>;
          const rawPing = Array.isArray(data.ping)
            ? (data.ping as Array<Record<string, unknown>>)
            : [];
          const probeNames =
            data.probes && typeof data.probes === 'object' && !Array.isArray(data.probes)
              ? (data.probes as Record<string, string>)
              : {};
          const lossMap =
            data.loss && typeof data.loss === 'object' && !Array.isArray(data.loss)
              ? (data.loss as Record<string, number>)
              : {};

          const taskIdSet = new Set<string>(Object.keys(probeNames));
          for (const row of rawPing) {
            if (row.task_id != null) {
              taskIdSet.add(String(row.task_id));
            }
          }
          const taskIds = Array.from(taskIdSet);

          if (rawPing.length === 0 && taskIds.length === 0) {
            onNodePing(nodeId, {
              pingState: 'unconfigured',
              pingMs: null,
              packetLoss: null,
              pingHistory: [],
              blockHistory: [],
            });
            return;
          }

          interface ParsedRow {
            taskId: string;
            tsMs: number;
            ms: number | null;
            lossPct: number;
          }

          const rows: ParsedRow[] = rawPing.map((r) => {
            const rawTs = asFinite(r.ts, 0);
            const tsMs = rawTs < 1e12 ? rawTs * 1000 : rawTs;
            const ms = r.latency == null ? null : Math.max(0, Math.round(asFinite(r.latency, 0)));
            const lossPct = isFiniteNumber(r.loss)
              ? Math.min(100, Math.max(0, r.loss))
              : ms === null
                ? 100
                : 0;
            return {
              taskId: String(r.task_id ?? '0'),
              tsMs,
              ms,
              lossPct,
            };
          });

          rows.sort((a, b) => a.tsMs - b.tsMs);

          // True window packet loss across ALL active probes (probes with 0% loss are omitted from `data.loss`)
          const avgWindowLoss =
            taskIds.length > 0
              ? Number(
                  (
                    taskIds.reduce((sum, tid) => sum + Math.max(0, asFinite(lossMap[tid], 0)), 0) /
                    taskIds.length
                  ).toFixed(1)
                )
              : 0;

          if (rows.length === 0) {
            onNodePing(nodeId, {
              pingState: 'unconfigured',
              pingMs: null,
              packetLoss: avgWindowLoss,
              pingHistory: [],
              blockHistory: [],
            });
            return;
          }

          // Estimate probe cycle interval from the primary task so all carriers in one cycle land in the same block
          const primaryTid = taskIds[0] ?? rows[0].taskId;
          const primaryTs = rows.filter((r) => r.taskId === primaryTid).map((r) => r.tsMs);
          const stepMs = Math.min(360000, Math.max(15000, medianStepMs(primaryTs)));
          const maxTs = rows[rows.length - 1].tsMs;
          const windowStart = maxTs - BLOCK_COUNT * stepMs;

          const buckets: Array<Map<string, ParsedRow>> = Array.from(
            { length: BLOCK_COUNT },
            () => new Map<string, ParsedRow>()
          );

          for (const r of rows) {
            if (r.tsMs <= windowStart) continue;
            const rawIdx = Math.floor((r.tsMs - windowStart - 1) / stepMs);
            const idx = Math.min(BLOCK_COUNT - 1, Math.max(0, rawIdx));
            buckets[idx].set(r.taskId, r);
          }

          const blocks: TelemetryBlockPoint[] = buckets.map((slotMap, idx) => {
            const slotTs = Math.round(windowStart + (idx + 1) * stepMs);
            if (slotMap.size === 0) {
              return {
                ts: slotTs,
                pingMs: null,
                lossPct: null,
                empty: true,
              };
            }

            const carriers: TelemetryCarrierSample[] = taskIds
              .map((tid) => {
                const sample = slotMap.get(tid);
                if (!sample) return null;
                return {
                  name: probeNames[tid] ?? `探测 #${tid}`,
                  ms: sample.ms,
                  lossPct: Number(sample.lossPct.toFixed(1)),
                };
              })
              .filter((c): c is TelemetryCarrierSample => c !== null);

            const validMs = carriers.map((c) => c.ms).filter((v): v is number => v !== null);
            const avgPing =
              validMs.length > 0
                ? Math.round(validMs.reduce((s, v) => s + v, 0) / validMs.length)
                : null;
            const avgLoss =
              carriers.length > 0
                ? Number(
                    (carriers.reduce((s, c) => s + c.lossPct, 0) / carriers.length).toFixed(1)
                  )
                : null;

            return {
              ts: Array.from(slotMap.values()).reduce((m, s) => Math.max(m, s.tsMs), slotTs),
              pingMs: avgPing,
              lossPct: avgLoss,
              empty: false,
              carriers,
            };
          });

          // Headline current RTT: average latest sample of each configured task
          const latestByTask = new Map<string, ParsedRow>();
          for (const r of rows) {
            latestByTask.set(r.taskId, r);
          }
          const latestValidMs = Array.from(latestByTask.values())
            .map((r) => r.ms)
            .filter((v): v is number => v !== null);
          const currentPing =
            latestValidMs.length > 0
              ? Math.round(latestValidMs.reduce((s, v) => s + v, 0) / latestValidMs.length)
              : null;

          const sparkHistory = blocks
            .filter((b) => b.pingMs !== null)
            .map((b) => b.pingMs as number);

          onNodePing(nodeId, {
            pingState: 'ready',
            pingMs: currentPing,
            packetLoss: avgWindowLoss,
            pingHistory: sparkHistory,
            blockHistory: blocks,
          });
        } catch {
          // Transient network error — keep existing state and retry next cycle
        }
      })
    );
  }
}

export async function fetchNodeHistory(
  node: ProbeNode,
  hours: number,
  isLiveDemo: boolean
): Promise<NodeMetricsDetail> {
  if (isLiveDemo) {
    return generateDemoNodeHistory(node, hours);
  }

  try {
    const res = await fetchMetricsJsonWithRetry(
      `/api/nodes/${encodeURIComponent(node.id)}/metrics?hours=${hours}&points=120`,
      2
    );
    if (!res.ok) {
      const msg = (await res.text()).trim();
      return {
        nodeId: node.id,
        hours,
        metrics: [],
        probes: [],
        error: msg || `查询历史数据失败 (HTTP ${res.status})`,
      };
    }

    const data = (await res.json()) as Record<string, unknown>;
    const rawSamples = Array.isArray(data.metrics)
      ? (data.metrics as Array<Record<string, unknown>>)
      : [];

    const metrics: MetricSample[] = rawSamples.map((s) => {
      const tsRaw = asFinite(s.ts, Date.now() / 1000);
      const memTot = Math.max(1, node.memTotal);
      const diskTot = Math.max(1, node.diskTotal);
      const memUsed = Math.max(0, asFinite(s.mem_used, 0));
      const diskUsed = Math.max(0, asFinite(s.disk_used, 0));
      return {
        ts: tsRaw < 1e12 ? tsRaw * 1000 : tsRaw,
        cpu: Math.min(100, Math.max(0, asFinite(s.cpu, 0))),
        memPct: node.memTotal > 0 ? Math.min(100, (memUsed / memTot) * 100) : 0,
        diskPct: node.diskTotal > 0 ? Math.min(100, (diskUsed / diskTot) * 100) : 0,
        netRx: Math.max(0, asFinite(s.net_rx, 0)),
        netTx: Math.max(0, asFinite(s.net_tx, 0)),
      };
    });

    const palette = ['#67e8f9', '#fbbf24', '#c084fc', '#34d399', '#f472b6', '#60a5fa'];
    const lossMap =
      data.loss && typeof data.loss === 'object' && !Array.isArray(data.loss)
        ? (data.loss as Record<string, number>)
        : {};
    const probeNames =
      data.probes && typeof data.probes === 'object' && !Array.isArray(data.probes)
        ? (data.probes as Record<string, string>)
        : {};

    let probes: PingCarrierSeries[] = [];
    if (Array.isArray(data.ping) && data.ping.length > 0) {
      const rawPing = data.ping as Array<Record<string, unknown>>;
      const taskIds = Array.from(
        new Set([...Object.keys(probeNames), ...rawPing.map((p) => String(p.task_id ?? '0'))])
      );

      probes = taskIds
        .map((tid, idx) => {
          const pts = rawPing
            .filter((p) => String(p.task_id ?? '0') === tid)
            .map((pt) => {
              const t = asFinite(pt.ts, Date.now() / 1000);
              const msVal = pt.latency;
              return {
                ts: t < 1e12 ? t * 1000 : t,
                ms: msVal == null ? null : Math.round(asFinite(msVal, 0)),
              };
            })
            .sort((a, b) => a.ts - b.ts);

          if (pts.length === 0) return null;
          const validPts = pts.filter((pt) => pt.ms !== null);
          const latest = validPts.length > 0 ? validPts[validPts.length - 1].ms : null;

          return {
            id: tid,
            name: probeNames[tid] ?? `探测 #${tid}`,
            color: palette[idx % palette.length],
            lossPct: Number(Math.max(0, asFinite(lossMap[tid], 0)).toFixed(2)),
            currentMs: latest,
            points: pts,
          };
        })
        .filter((s): s is PingCarrierSeries => s !== null);
    }

    return { nodeId: node.id, hours, metrics, probes };
  } catch {
    return {
      nodeId: node.id,
      hours,
      metrics: [],
      probes: [],
      error: '读取历史指标超时，请稍后重试',
    };
  }
}

// ---------------------------------------------------------------------------
// Standalone Live Preview Fleet (ONLY activated when no `/api/*` Hub exists)
// ---------------------------------------------------------------------------

const GiB = 1024 ** 3;
const TiB = 1024 ** 4;
const MiB = 1024 ** 2;
const GB_DEC = 1000 ** 3;
const TB_DEC = 1000 ** 4;

function makeSpark(base: number, jitter: number): number[] {
  return Array.from({ length: BLOCK_COUNT }, (_, i) =>
    Math.max(4, Math.round(base + Math.sin(i * 0.7) * jitter + (Math.random() - 0.5) * jitter))
  );
}

function makeBlocks(
  now: number,
  basePing: number,
  jitter: number,
  avgLoss: number
): TelemetryBlockPoint[] {
  return Array.from({ length: BLOCK_COUNT }, (_, i) => {
    const ct = Math.max(
      4,
      Math.round(basePing + Math.sin(i * 0.65) * jitter + (Math.random() - 0.48) * jitter)
    );
    const cu = Math.max(5, ct + 4 + Math.round((Math.random() - 0.5) * 4));
    const cm = Math.max(6, ct + 8 + Math.round((Math.random() - 0.5) * 5));
    let lossPct = 0;
    if (avgLoss > 0 && (i % 6 === 4 || Math.random() < avgLoss * 0.35)) {
      lossPct = Number((avgLoss * (0.8 + Math.random() * 1.8)).toFixed(1));
    }
    const pingMs = Math.round((ct + cu + cm) / 3);
    return {
      ts: now - (BLOCK_COUNT - 1 - i) * 60000,
      pingMs,
      lossPct,
      carriers: [
        { name: '电信 CT · TCP', ms: ct, lossPct },
        { name: '联通 CU · TCP', ms: cu, lossPct: 0 },
        { name: '移动 CM · TCP', ms: cm, lossPct: lossPct > 0 ? Number((lossPct * 0.5).toFixed(1)) : 0 },
      ],
    };
  });
}

export function createDemoFleet(): ProbeNode[] {
  const now = Date.now();
  return [
    {
      id: '1',
      numId: 1,
      sort: 1,
      name: 'Victoria-HKG-01',
      country: 'HK',
      group: '亚太直连',
      region: 'HK',
      regionLabel: '亚太直连',
      os: 'Debian GNU/Linux 12 (bookworm)',
      arch: 'aarch64',
      virt: 'kvm',
      publicRemark: 'CMI, CN2 GIA; 三网直连',
      privateRemark: '账单 #8821; 自动续费',
      cpuName: 'Ampere(R) Altra(R) Processor',
      cpuModel: 'Ampere Altra · 4C',
      cores: 4,
      online: true,
      deployed: true,
      hasMetrics: true,
      lastSeen: Math.floor(now / 1000),
      lastSeenAgo: 1,
      uptime: 142 * 86400 + 31200,
      cpu: 18.4,
      load: [0.42, 0.38, 0.31],
      memUsed: 1.72 * GiB,
      memTotal: 4 * GiB,
      swapUsed: 0,
      swapTotal: 1 * GiB,
      diskUsed: 12.4 * GiB,
      diskTotal: 40 * GiB,
      netRx: 118.4 * MiB,
      netTx: 42.8 * MiB,
      monthRx: 540 * GiB,
      monthTx: 280 * GiB,
      monthUsed: 820 * GiB,
      totalRx: 1.8 * TiB,
      totalTx: 0.9 * TiB,
      trafficLimit: 2 * TiB,
      trafficResetDay: 1,
      trafficMode: 'both',
      trafficBase: 1024,
      expiresAt: '2026-12-29',
      expiresIn: 28,
      pingState: 'ready',
      pingMs: 25,
      pingHistory: makeSpark(25, 3),
      packetLoss: 0,
      blockHistory: makeBlocks(now, 21, 3, 0),
    },
    {
      id: '2',
      numId: 2,
      sort: 2,
      name: 'Kowloon-HKG-02',
      country: 'HK',
      group: '亚太直连',
      region: 'HK',
      regionLabel: '亚太直连',
      os: 'Ubuntu 24.04.1 LTS (Noble Numbat)',
      arch: 'x86_64',
      virt: 'kvm',
      publicRemark: '',
      cpuName: 'AMD EPYC 9654 96-Core Processor',
      cpuModel: 'AMD EPYC 9654 · 4C',
      cores: 4,
      online: true,
      deployed: true,
      hasMetrics: true,
      lastSeen: Math.floor(now / 1000),
      lastSeenAgo: 1,
      uptime: 89 * 86400 + 14400,
      cpu: 34.2,
      load: [0.95, 0.82, 0.76],
      memUsed: 4.64 * GiB,
      memTotal: 8 * GiB,
      swapUsed: 0.12 * GiB,
      swapTotal: 2 * GiB,
      diskUsed: 37.6 * GiB,
      diskTotal: 80 * GiB,
      netRx: 94.6 * MiB,
      netTx: 61.2 * MiB,
      monthRx: 710 * GiB,
      monthTx: 390 * GiB,
      monthUsed: 1100 * GiB,
      totalRx: 3.1 * TiB,
      totalTx: 1.7 * TiB,
      trafficLimit: 4 * TiB,
      trafficResetDay: 15,
      trafficMode: 'both',
      trafficBase: 1024,
      expiresAt: '2026-12-15',
      expiresIn: 14,
      pingState: 'ready',
      pingMs: 23,
      pingHistory: makeSpark(23, 2.5),
      packetLoss: 0,
      blockHistory: makeBlocks(now, 19, 2.5, 0),
    },
    {
      id: '3',
      numId: 3,
      sort: 3,
      name: 'Shinagawa-TYO-01',
      country: 'JP',
      group: '亚太直连',
      region: 'JP',
      regionLabel: '亚太直连',
      os: 'Debian GNU/Linux 12 (bookworm)',
      arch: 'x86_64',
      virt: 'kvm',
      publicRemark: 'IIJ, SoftBank; 混合BGP',
      privateRemark: '季付 $24, 机柜 A3',
      cpuName: 'AMD EPYC 7763 64-Core Processor',
      cpuModel: 'AMD EPYC 7763 · 4C',
      cores: 4,
      online: true,
      deployed: true,
      hasMetrics: true,
      lastSeen: Math.floor(now / 1000),
      lastSeenAgo: 2,
      uptime: 218 * 86400 + 50400,
      cpu: 14.6,
      load: [0.31, 0.29, 0.25],
      memUsed: 2.32 * GiB,
      memTotal: 8 * GiB,
      swapUsed: 0,
      swapTotal: 2 * GiB,
      diskUsed: 18.2 * GiB,
      diskTotal: 80 * GiB,
      netRx: 142.0 * MiB,
      netTx: 28.4 * MiB,
      monthRx: 420 * GB_DEC,
      monthTx: 220 * GB_DEC,
      monthUsed: 640 * GB_DEC,
      totalRx: 1.4 * TB_DEC,
      totalTx: 0.8 * TB_DEC,
      trafficLimit: 2 * TB_DEC,
      trafficResetDay: 1,
      trafficMode: 'both',
      trafficBase: 1000,
      expiresAt: '2026-12-22',
      expiresIn: 21,
      pingState: 'ready',
      pingMs: 42,
      pingHistory: makeSpark(42, 4),
      packetLoss: 0,
      blockHistory: makeBlocks(now, 38, 4, 0),
    },
    {
      id: '4',
      numId: 4,
      sort: 4,
      name: 'Jurong-SGP-01',
      country: 'SG',
      group: '亚太直连',
      region: 'SG',
      regionLabel: '亚太直连',
      os: 'Alpine Linux v3.20',
      arch: 'aarch64',
      virt: 'kvm',
      publicRemark: '',
      cpuName: 'AWS Graviton3',
      cpuModel: 'AWS Graviton3 · 2C',
      cores: 2,
      online: true,
      deployed: true,
      hasMetrics: true,
      lastSeen: Math.floor(now / 1000),
      lastSeenAgo: 1,
      uptime: 64 * 86400 + 18000,
      cpu: 23.8,
      load: [0.46, 0.41, 0.39],
      memUsed: 2.04 * GiB,
      memTotal: 4 * GiB,
      swapUsed: 0,
      swapTotal: 1 * GiB,
      diskUsed: 15.2 * GiB,
      diskTotal: 40 * GiB,
      netRx: 67.3 * MiB,
      netTx: 19.5 * MiB,
      monthRx: 310 * GiB,
      monthTx: 180 * GiB,
      monthUsed: 490 * GiB,
      totalRx: 920 * GiB,
      totalTx: 540 * GiB,
      trafficLimit: 1 * TiB,
      trafficResetDay: 1,
      trafficMode: 'both',
      trafficBase: 1024,
      expiresAt: '2026-12-20',
      expiresIn: 19,
      pingState: 'ready',
      pingMs: 56,
      pingHistory: makeSpark(56, 5),
      packetLoss: 0,
      blockHistory: makeBlocks(now, 52, 5, 0),
    },
    {
      id: '5',
      numId: 5,
      sort: 5,
      name: 'Wilshire-LAX-01',
      country: 'US',
      group: '北美优化',
      region: 'US',
      regionLabel: '北美优化',
      os: 'Ubuntu 24.04.1 LTS (Noble Numbat)',
      arch: 'x86_64',
      virt: 'kvm',
      publicRemark: 'CN2 GIA, 9929, CMIN2',
      cpuName: 'AMD Ryzen 9 7950X 16-Core Processor',
      cpuModel: 'AMD Ryzen 9 7950X · 4C',
      cores: 4,
      online: true,
      deployed: true,
      hasMetrics: true,
      lastSeen: Math.floor(now / 1000),
      lastSeenAgo: 1,
      uptime: 310 * 86400 + 9200,
      cpu: 41.5,
      load: [1.32, 1.18, 1.05],
      memUsed: 10.24 * GiB,
      memTotal: 16 * GiB,
      swapUsed: 0.4 * GiB,
      swapTotal: 4 * GiB,
      diskUsed: 88.0 * GiB,
      diskTotal: 160 * GiB,
      netRx: 210.5 * MiB,
      netTx: 88.1 * MiB,
      monthRx: 1.48 * TiB,
      monthTx: 0.92 * TiB,
      monthUsed: 2.4 * TiB,
      totalRx: 8.4 * TiB,
      totalTx: 5.1 * TiB,
      trafficLimit: 5 * TiB,
      trafficResetDay: 1,
      trafficMode: 'both',
      trafficBase: 1024,
      expiresAt: '2026-12-10',
      expiresIn: 9,
      pingState: 'ready',
      pingMs: 142,
      pingHistory: makeSpark(142, 7),
      packetLoss: 0,
      blockHistory: makeBlocks(now, 138, 7, 0),
    },
    {
      id: '6',
      numId: 6,
      sort: 6,
      name: 'CoreSite-LAX-02',
      country: 'US',
      group: '北美优化',
      region: 'US',
      regionLabel: '北美优化',
      os: 'Debian GNU/Linux 12 (bookworm)',
      arch: 'x86_64',
      virt: 'kvm',
      publicRemark: '',
      cpuName: 'AMD EPYC 9554 64-Core Processor',
      cpuModel: 'AMD EPYC 9554 · 2C',
      cores: 2,
      online: true,
      deployed: true,
      hasMetrics: true,
      lastSeen: Math.floor(now / 1000),
      lastSeenAgo: 1,
      uptime: 176 * 86400 + 22100,
      cpu: 19.2,
      load: [0.38, 0.35, 0.31],
      memUsed: 1.92 * GiB,
      memTotal: 4 * GiB,
      swapUsed: 0,
      swapTotal: 1 * GiB,
      diskUsed: 21.0 * GiB,
      diskTotal: 60 * GiB,
      netRx: 76.4 * MiB,
      netTx: 34.2 * MiB,
      monthRx: 620 * GiB,
      monthTx: 410 * GiB,
      monthUsed: 1030 * GiB,
      totalRx: 2.8 * TiB,
      totalTx: 1.9 * TiB,
      trafficLimit: 3 * TiB,
      trafficResetDay: 1,
      trafficMode: 'both',
      trafficBase: 1024,
      expiresAt: '',
      expiresIn: null,
      pingState: 'ready',
      pingMs: 146,
      pingHistory: makeSpark(146, 6),
      packetLoss: 0,
      blockHistory: makeBlocks(now, 142, 6, 0),
    },
    {
      id: '7',
      numId: 7,
      sort: 7,
      name: 'Hesse-FRA-01',
      country: 'DE',
      group: '欧洲核心',
      region: 'DE',
      regionLabel: '欧洲核心',
      os: 'Debian GNU/Linux 12 (bookworm)',
      arch: 'x86_64',
      virt: 'kvm',
      publicRemark: '9929; 联通欧线高防',
      cpuName: 'AMD Ryzen 9 9950X 16-Core Processor',
      cpuModel: 'AMD Ryzen 9 9950X · 8C',
      cores: 8,
      online: true,
      deployed: true,
      hasMetrics: true,
      lastSeen: Math.floor(now / 1000),
      lastSeenAgo: 1,
      uptime: 45 * 86400 + 11200,
      cpu: 88.6,
      load: [6.42, 5.88, 5.12],
      memUsed: 6.12 * GiB,
      memTotal: 8 * GiB,
      swapUsed: 0.85 * GiB,
      swapTotal: 2 * GiB,
      diskUsed: 50.4 * GiB,
      diskTotal: 80 * GiB,
      netRx: 284.7 * MiB,
      netTx: 112.0 * MiB,
      monthRx: 1.12 * TiB,
      monthTx: 0.68 * TiB,
      monthUsed: 1.8 * TiB,
      totalRx: 4.2 * TiB,
      totalTx: 2.6 * TiB,
      trafficLimit: 2 * TiB,
      trafficResetDay: 1,
      trafficMode: 'both',
      trafficBase: 1024,
      expiresAt: '2026-12-06',
      expiresIn: 5,
      pingState: 'ready',
      pingMs: 182,
      pingHistory: makeSpark(182, 12),
      packetLoss: 0.8,
      blockHistory: makeBlocks(now, 178, 12, 0.8),
    },
  ];
}

function stepDemoFleet(prev: ProbeNode[]): ProbeNode[] {
  const nowTs = Date.now();
  return prev.map((node) => {
    if (!node.online || !node.hasMetrics) return node;
    const isHot = node.id === '7';
    const cpuDelta = (Math.random() - 0.48) * (isHot ? 4.2 : 5.6);
    const nextCpu = isHot
      ? Math.min(96, Math.max(81, node.cpu + cpuDelta))
      : Math.min(76, Math.max(6, node.cpu + cpuDelta));

    const memRatio = node.memUsed / Math.max(1, node.memTotal);
    const nextMemRatio = Math.min(0.94, Math.max(0.18, memRatio + (Math.random() - 0.5) * 0.014));
    const nextMemUsed = nextMemRatio * node.memTotal;

    const rxFactor = 0.86 + Math.random() * 0.28;
    const txFactor = 0.85 + Math.random() * 0.3;
    const nextRx = Math.max(1.2 * MiB, node.netRx * rxFactor);
    const nextTx = Math.max(0.8 * MiB, node.netTx * txFactor);

    const basePing =
      node.country === 'HK'
        ? 23
        : node.country === 'JP'
          ? 42
          : node.country === 'SG'
            ? 56
            : node.country === 'US'
              ? 142
              : 182;
    const jitter = isHot ? 18 : 8;
    const ct = Math.max(8, Math.round(basePing - 4 + (Math.random() - 0.46) * jitter));
    const cu = ct + 4 + Math.round((Math.random() - 0.5) * 4);
    const cm = ct + 8 + Math.round((Math.random() - 0.5) * 5);
    const nextPing = Math.round((ct + cu + cm) / 3);
    const sampleLoss =
      isHot && Math.random() < 0.28 ? Number((Math.random() * 3.2 + 0.4).toFixed(1)) : 0;

    const nextBlockHistory: TelemetryBlockPoint[] = [
      ...node.blockHistory.slice(-(BLOCK_COUNT - 1)),
      {
        ts: nowTs,
        pingMs: nextPing,
        lossPct: sampleLoss,
        carriers: [
          { name: '电信 CT · TCP', ms: ct, lossPct: sampleLoss },
          { name: '联通 CU · TCP', ms: cu, lossPct: 0 },
          { name: '移动 CM · TCP', ms: cm, lossPct: 0 },
        ],
      },
    ];
    const validBlocks = nextBlockHistory.filter((b) => b.lossPct !== null);
    const avgLoss =
      validBlocks.length > 0
        ? Number(
            (
              validBlocks.reduce((acc, b) => acc + (b.lossPct ?? 0), 0) / validBlocks.length
            ).toFixed(1)
          )
        : 0;

    const addedRx = nextRx * 2;
    const addedTx = nextTx * 2;

    return {
      ...node,
      uptime: node.uptime + 2,
      lastSeen: Math.floor(nowTs / 1000),
      cpu: Number(nextCpu.toFixed(1)),
      memUsed: nextMemUsed,
      netRx: nextRx,
      netTx: nextTx,
      monthRx: node.monthRx + addedRx,
      monthTx: node.monthTx + addedTx,
      monthUsed: node.monthUsed + addedRx + addedTx,
      totalRx: node.totalRx + addedRx,
      totalTx: node.totalTx + addedTx,
      pingMs: nextPing,
      pingHistory: [...node.pingHistory.slice(-(BLOCK_COUNT - 1)), nextPing],
      packetLoss: avgLoss,
      blockHistory: nextBlockHistory,
    };
  });
}

function generateDemoNodeHistory(node: ProbeNode, hours: number): NodeMetricsDetail {
  const count = 60;
  const now = Date.now();
  const stepMs = (hours * 3600 * 1000) / count;
  const baseMemPct = (node.memUsed / Math.max(1, node.memTotal)) * 100;
  const baseDiskPct = (node.diskUsed / Math.max(1, node.diskTotal)) * 100;

  const metrics: MetricSample[] = Array.from({ length: count }, (_, idx) => {
    const ts = now - (count - 1 - idx) * stepMs;
    const wave = Math.sin(idx * 0.22) * 11 + Math.cos(idx * 0.09) * 6;
    const cpu = Math.min(98, Math.max(4, node.cpu + wave + (Math.random() - 0.5) * 5));
    const memPct = Math.min(
      96,
      Math.max(15, baseMemPct + Math.sin(idx * 0.11) * 4 + (Math.random() - 0.5) * 1.8)
    );
    return {
      ts,
      cpu: Number(cpu.toFixed(1)),
      memPct: Number(memPct.toFixed(1)),
      diskPct: Number(baseDiskPct.toFixed(1)),
      netRx: Math.max(
        0.5 * MiB,
        node.netRx * (0.65 + Math.sin(idx * 0.3) * 0.25 + Math.random() * 0.2)
      ),
      netTx: Math.max(
        0.3 * MiB,
        node.netTx * (0.65 + Math.cos(idx * 0.25) * 0.25 + Math.random() * 0.2)
      ),
    };
  });

  const base = node.pingMs ?? 30;
  const baseLoss = node.packetLoss ?? 0;
  const makeCarrier = (
    id: string,
    name: string,
    color: string,
    offset: number,
    lossPct: number
  ): PingCarrierSeries => {
    const points = Array.from({ length: count }, (_, idx) => {
      const ts = now - (count - 1 - idx) * stepMs;
      const dropped = Math.random() * 100 < lossPct * 0.6;
      if (dropped) return { ts, ms: null };
      const val = Math.max(
        6,
        Math.round(base + offset + Math.sin(idx * 0.19 + offset) * 5 + (Math.random() - 0.45) * 4)
      );
      return { ts, ms: val };
    });
    return {
      id,
      name,
      color,
      lossPct,
      currentMs: base + offset,
      points,
    };
  };

  return {
    nodeId: node.id,
    hours,
    metrics,
    probes: [
      makeCarrier('ct', '电信 CT · TCP', '#67e8f9', -3, baseLoss),
      makeCarrier('cu', '联通 CU · TCP', '#fbbf24', 1, Number((baseLoss * 0.5).toFixed(1))),
      makeCarrier('cm', '移动 CM · TCP', '#c084fc', 5, Number((baseLoss + 0.1).toFixed(1))),
    ],
  };
}
