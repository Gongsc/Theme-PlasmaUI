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
  ThemeCustomConfig,
} from '../types';
import { PRESET_ORDER } from '../presets';

const DEFAULT_CONFIG: ThemeCustomConfig = {
  default_preset: 'lumen',
  allow_visitor_switch: true,
  default_layout: 'cluster',
  enable_inspector: true,
  render_engine: 'auto',
  admin_path: '/admin',
};

const REGION_NAMES: Record<string, string> = {
  HKG: '香港 HKG',
  TYO: '东京 TYO',
  SGP: '新加坡 SGP',
  LAX: '洛杉矶 LAX',
  FRA: '法兰克福 FRA',
  LON: '伦敦 LON',
  NRT: '东京 NRT',
  SIN: '新加坡 SIN',
  SJC: '圣何塞 SJC',
  KR: '首尔 ICN',
  US: '北美 US',
  DE: '德国 DE',
  JP: '日本 JP',
  HK: '香港 HKG',
  SG: '新加坡 SGP',
};

function normalizeRegionCode(raw?: string): { code: string; label: string } {
  if (!raw) return { code: 'GLB', label: '全球节点' };
  const upper = raw.trim().toUpperCase();
  const aliasMap: Record<string, string> = {
    HK: 'HKG',
    HONGKONG: 'HKG',
    JP: 'TYO',
    TOKYO: 'TYO',
    NRT: 'TYO',
    SG: 'SGP',
    SIN: 'SGP',
    US: 'LAX',
    SJC: 'LAX',
    DE: 'FRA',
    UK: 'LON',
    GB: 'LON',
  };
  const code = aliasMap[upper] ?? upper.slice(0, 3);
  return {
    code,
    label: REGION_NAMES[code] ?? REGION_NAMES[upper] ?? `${code} 集群`,
  };
}

function asNumber(val: unknown, fallback = 0): number {
  const n = typeof val === 'number' ? val : Number(val);
  return Number.isFinite(n) ? n : fallback;
}

/**
 * Normalizes node payloads from `monitor-probe/monitor` (/api/nodes & /api/ws)
 * as well as compatible community probe schemas (Komari / Nezha style keys).
 */
export function normalizeApiNode(raw: Record<string, unknown>, prev?: ProbeNode): ProbeNode {
  const stats = (raw.metrics ?? raw.stats ?? raw.status ?? raw) as Record<string, unknown>;
  const id = String(raw.id ?? raw.uuid ?? raw.name ?? Math.random().toString(36).slice(2));
  const name = String(raw.name ?? raw.host ?? `Node-${id.slice(0, 4)}`);

  const operatorGroup = typeof raw.group === 'string' ? raw.group.trim() : '';
  const countryCode = typeof raw.country === 'string' ? raw.country.trim() : '';
  const inferredFromName = name.includes('·') ? name.split('·')[0].trim() : name.split('-')[0].trim();
  const regionInfo = operatorGroup
    ? { code: operatorGroup, label: operatorGroup }
    : normalizeRegionCode(countryCode || String(raw.region ?? raw.location ?? '') || inferredFromName);

  const online =
    typeof raw.online === 'boolean'
      ? raw.online
      : typeof stats.online === 'boolean'
        ? stats.online
        : asNumber(stats.uptime ?? raw.uptime, 0) > 0;

  const cpu = Math.min(100, Math.max(0, asNumber(stats.cpu ?? stats.cpu_usage ?? raw.cpu, 0)));
  const memTotal = asNumber(stats.mem_total ?? raw.mem_total ?? stats.memory_total, 4 * 1024 ** 3);
  const memUsed = asNumber(stats.mem_used ?? raw.mem_used ?? stats.memory_used, 0);
  const swapTotal = asNumber(stats.swap_total ?? raw.swap_total, 0);
  const swapUsed = asNumber(stats.swap_used ?? raw.swap_used, 0);
  const diskTotal = asNumber(stats.disk_total ?? raw.disk_total, 80 * 1024 ** 3);
  const diskUsed = asNumber(stats.disk_used ?? raw.disk_used, 0);

  const netRx = online ? asNumber(stats.net_rx ?? stats.net_in_speed ?? raw.net_rx, 0) : 0;
  const netTx = online ? asNumber(stats.net_tx ?? stats.net_out_speed ?? raw.net_tx, 0) : 0;

  // Prefer monthly traffic figures (`month_rx`/`month_tx`) from Monitor Hub when traffic_limit is set,
  // falling back to lifetime `total_rx`/`total_tx` or `net_rx_total`/`net_tx_total`.
  const hasMonth = raw.month_rx != null || raw.month_tx != null;
  const netRxTotal = hasMonth
    ? asNumber(raw.month_rx ?? stats.month_rx, 0)
    : asNumber(raw.total_rx ?? stats.total_rx ?? stats.net_rx_total ?? raw.net_rx_total, 0);
  const netTxTotal = hasMonth
    ? asNumber(raw.month_tx ?? stats.month_tx, 0)
    : asNumber(raw.total_tx ?? stats.total_tx ?? stats.net_tx_total ?? raw.net_tx_total, 0);

  const loadArr = Array.isArray(stats.load)
    ? stats.load
    : [stats.load1 ?? 0, stats.load5 ?? 0, stats.load15 ?? 0];
  const load: [number, number, number] = [
    asNumber(loadArr[0], 0),
    asNumber(loadArr[1], 0),
    asNumber(loadArr[2], 0),
  ];

  // Preserve previously synced ping/loss blockHistory from `/api/nodes/:id/metrics?series=ping`
  const hasInlinePing = stats.ping != null || stats.ping_ms != null || raw.ping != null;
  const pingMs = hasInlinePing
    ? Math.max(1, Math.round(asNumber(stats.ping ?? stats.ping_ms ?? raw.ping, 0)))
    : (prev?.pingMs ?? 0);
  const packetLoss =
    stats.loss != null || raw.loss != null
      ? Math.max(0, asNumber(stats.loss ?? raw.loss, 0))
      : (prev?.packetLoss ?? 0);

  const prevHistory = prev?.pingHistory ?? Array.from({ length: 18 }, () => pingMs);
  const pingHistory = hasInlinePing ? [...prevHistory.slice(-17), pingMs] : prevHistory;

  const nowTs = Date.now();
  const blockHistory: TelemetryBlockPoint[] =
    prev?.blockHistory ??
    Array.from({ length: 18 }, (_, idx) => ({
      ts: nowTs - (17 - idx) * 60000,
      pingMs,
      lossPct: packetLoss,
    }));

  // Monitor Hub supplies `expires_in` (days on billing calendar) and `expires_at` ("YYYY-MM-DD")
  let expireAt: number | undefined;
  if (typeof raw.expires_in === 'number' && Number.isFinite(raw.expires_in)) {
    expireAt = Date.now() + raw.expires_in * 86400000;
  } else {
    const rawExpire = raw.expires_at ?? raw.expire_at ?? raw.expired_at ?? raw.billing_end;
    expireAt =
      typeof rawExpire === 'number'
        ? rawExpire < 1e12
          ? rawExpire * 1000
          : rawExpire
        : typeof rawExpire === 'string' && rawExpire
          ? Date.parse(rawExpire)
          : undefined;
  }

  const rawCpuName = raw.cpu_name ?? raw.cpu_model;
  const rawCores = asNumber(raw.cpu_cores ?? raw.cores, 0);
  const cpuModel = rawCpuName
    ? `${String(rawCpuName)}${rawCores > 0 ? ` · ${rawCores}C` : ''}`
    : rawCores > 0
      ? `${rawCores} vCPU`
      : undefined;

  const limitNum = asNumber(raw.traffic_limit, 0);

  return {
    id,
    name,
    region: regionInfo.code,
    regionLabel: regionInfo.label,
    os: String(raw.os ?? stats.os ?? 'Linux'),
    arch: String(raw.arch ?? stats.arch ?? 'x86_64'),
    cpuModel,
    cores: rawCores > 0 ? rawCores : undefined,
    online,
    uptime: asNumber(stats.uptime ?? raw.uptime, 0),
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
    netRxTotal,
    netTxTotal,
    trafficLimit: limitNum > 0 ? limitNum : undefined,
    expireAt: Number.isFinite(expireAt) ? expireAt : undefined,
    pingMs,
    pingHistory,
    packetLoss,
    blockHistory,
  };
}

export async function fetchSiteAndConfig(): Promise<{
  site: SiteInfo;
  config: ThemeCustomConfig;
}> {
  let site: SiteInfo = {
    siteName: 'PlasmaProbe',
    loggedIn: false,
    publicEnabled: true,
    retentionDays: 7,
    isLiveDemo: true,
  };
  let config: ThemeCustomConfig = { ...DEFAULT_CONFIG };

  try {
    const meRes = await fetch('/api/me', { headers: { Accept: 'application/json' } });
    const ct = meRes.headers.get('content-type') ?? '';
    if (meRes.ok && ct.includes('application/json')) {
      const data = (await meRes.json()) as Record<string, unknown>;
      site = {
        siteName: String(data.site_name ?? data.title ?? 'PlasmaProbe'),
        loggedIn: Boolean(data.authed ?? data.logged_in ?? data.authenticated ?? false),
        publicEnabled: Boolean(data.public_page ?? data.public ?? data.public_enabled ?? true),
        retentionDays: asNumber(data.history_days ?? data.retention_days, 7),
        isLiveDemo: false,
      };
    }
  } catch {
    // Standalone / preview mode
  }

  try {
    const cfgRes = await fetch('/api/themes/plasma-probe/config', {
      headers: { Accept: 'application/json' },
    });
    const ct = cfgRes.headers.get('content-type') ?? '';
    if (cfgRes.ok && ct.includes('application/json')) {
      const rawCfg = (await cfgRes.json()) as Record<string, unknown>;
      const presetCandidate = String(rawCfg.default_preset ?? 'lumen') as PresetKey;
      const layoutCandidate = String(rawCfg.default_layout ?? 'cluster') as LayoutMode;
      const engineCandidate = String(rawCfg.render_engine ?? 'auto') as RenderEngineMode;

      config = {
        default_preset: PRESET_ORDER.includes(presetCandidate) ? presetCandidate : 'lumen',
        allow_visitor_switch:
          typeof rawCfg.allow_visitor_switch === 'boolean' ? rawCfg.allow_visitor_switch : true,
        default_layout: ['cluster', 'grid', 'compact', 'stage'].includes(layoutCandidate)
          ? layoutCandidate
          : 'cluster',
        enable_inspector:
          typeof rawCfg.enable_inspector === 'boolean' ? rawCfg.enable_inspector : true,
        render_engine: ['auto', 'webgl', 'lite'].includes(engineCandidate)
          ? engineCandidate
          : 'auto',
        admin_path:
          typeof rawCfg.admin_path === 'string' && rawCfg.admin_path.trim()
            ? rawCfg.admin_path.trim()
            : '/admin',
      };
    }
  } catch {
    // Use default theme.json values
  }

  return { site, config };
}

export async function fetchInitialNodes(): Promise<{ nodes: ProbeNode[]; isLiveDemo: boolean }> {
  try {
    const res = await fetch('/api/nodes', { headers: { Accept: 'application/json' } });
    const ct = res.headers.get('content-type') ?? '';
    if (res.ok && ct.includes('application/json')) {
      const payload = (await res.json()) as unknown;
      const arr = Array.isArray(payload)
        ? payload
        : Array.isArray((payload as Record<string, unknown>)?.nodes)
          ? ((payload as Record<string, unknown>).nodes as unknown[])
          : null;
      if (arr) {
        return {
          nodes: arr.map((item) => normalizeApiNode(item as Record<string, unknown>)),
          isLiveDemo: false,
        };
      }
    }
  } catch {
    // Fall through to live simulated nodes
  }

  return {
    nodes: createDemoFleet(),
    isLiveDemo: true,
  };
}

async function decodeWsPayload(data: unknown): Promise<unknown> {
  if (typeof data === 'string') {
    return JSON.parse(data);
  }
  if (data instanceof Blob || data instanceof ArrayBuffer) {
    const blob = data instanceof Blob ? data : new Blob([data]);
    if ('DecompressionStream' in window) {
      try {
        const ds = new DecompressionStream('gzip');
        const text = await new Response(blob.stream().pipeThrough(ds)).text();
        return JSON.parse(text);
      } catch {
        const rawText = await blob.text();
        return JSON.parse(rawText);
      }
    }
    const fallbackText = await blob.text();
    return JSON.parse(fallbackText);
  }
  return null;
}

export function subscribeLiveSnapshots(
  isLiveDemo: boolean,
  onSnapshot: (updater: (prev: ProbeNode[]) => ProbeNode[]) => void,
  onWsState: (state: 'connected' | 'reconnecting' | 'demo') => void,
  onHeartbeat?: () => void
): () => void {
  if (isLiveDemo) {
    onWsState('demo');
    const timer = window.setInterval(() => {
      onSnapshot((prev) => stepDemoFleet(prev));
      onHeartbeat?.();
    }, 2000);
    return () => window.clearInterval(timer);
  }

  let disposed = false;
  let ws: WebSocket | null = null;
  let retryTimer: number | undefined;
  let attempt = 0;

  const connect = () => {
    if (disposed) return;
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const supportsGzip = 'DecompressionStream' in window;
    const url = `${proto}//${window.location.host}/api/ws${supportsGzip ? '?gzip' : ''}`;

    onWsState('reconnecting');
    ws = new WebSocket(url);
    ws.binaryType = 'arraybuffer';

    ws.onopen = () => {
      attempt = 0;
      onWsState('connected');
    };

    ws.onmessage = async (ev) => {
      try {
        const parsed = (await decodeWsPayload(ev.data)) as Record<string, unknown> | unknown[];
        const list = Array.isArray(parsed)
          ? parsed
          : Array.isArray(parsed?.nodes)
            ? (parsed.nodes as unknown[])
            : null;
        if (list) {
          onSnapshot((prev) => {
            const prevMap = new Map(prev.map((n) => [n.id, n]));
            return list.map((raw) => {
              const obj = raw as Record<string, unknown>;
              const id = String(obj.id ?? obj.uuid ?? obj.name ?? '');
              return normalizeApiNode(obj, prevMap.get(id));
            });
          });
          onHeartbeat?.();
        }
      } catch {
        // Ignore malformed frame
      }
    };

    ws.onclose = () => {
      if (disposed) return;
      onWsState('reconnecting');
      const delay = Math.min(10000, 1500 * Math.pow(1.5, attempt++));
      retryTimer = window.setTimeout(connect, delay);
    };

    ws.onerror = () => {
      ws?.close();
    };
  };

  connect();

  // Polite background 1h ping-block hydrator for real Monitor Hub deployments
  // (max 2 concurrent requests to respect Monitor Hub's `HISTORY_SLOTS = 4` gate).
  let pingSyncDisposed = false;
  const hydrateHubPingBlocks = async () => {
    let targetIds: string[] = [];
    onSnapshot((prev) => {
      targetIds = prev.filter((n) => n.online).map((n) => n.id);
      return prev;
    });

    const concurrency = 2;
    for (let i = 0; i < targetIds.length; i += concurrency) {
      if (pingSyncDisposed || disposed) return;
      const batch = targetIds.slice(i, i + concurrency);
      await Promise.all(
        batch.map(async (nodeId) => {
          try {
            const res = await fetch(
              `/api/nodes/${encodeURIComponent(nodeId)}/metrics?hours=1&points=60&series=ping`,
              { headers: { Accept: 'application/json' } }
            );
            if (!res.ok) return;
            const data = (await res.json()) as Record<string, unknown>;
            const rawPing = (data.ping ?? []) as Array<Record<string, unknown>>;
            if (!Array.isArray(rawPing) || rawPing.length === 0) return;

            // Group samples by timestamp bucket across configured probes
            const byTs = new Map<number, { lats: number[]; losses: number[] }>();
            for (const row of rawPing) {
              const tsSec = asNumber(row.ts, 0);
              const tsMs = tsSec < 1e12 ? tsSec * 1000 : tsSec;
              const bucket = byTs.get(tsMs) ?? { lats: [], losses: [] };
              if (row.latency != null) bucket.lats.push(asNumber(row.latency, 0));
              bucket.losses.push(asNumber(row.loss, row.latency == null ? 100 : 0));
              byTs.set(tsMs, bucket);
            }

            const sortedBuckets = Array.from(byTs.entries())
              .sort((a, b) => a[0] - b[0])
              .slice(-18);
            if (sortedBuckets.length === 0) return;

            const blocks: TelemetryBlockPoint[] = sortedBuckets.map(([ts, b]) => {
              const avgLat =
                b.lats.length > 0
                  ? Math.round(b.lats.reduce((s, v) => s + v, 0) / b.lats.length)
                  : 0;
              const avgLoss =
                b.losses.length > 0
                  ? Number((b.losses.reduce((s, v) => s + v, 0) / b.losses.length).toFixed(1))
                  : 0;
              return { ts, pingMs: avgLat, lossPct: avgLoss };
            });

            const lossMap = (data.loss ?? {}) as Record<string, number>;
            const lossVals = Object.values(lossMap).filter((v) => typeof v === 'number');
            const windowLoss =
              lossVals.length > 0
                ? Number((lossVals.reduce((s, v) => s + v, 0) / lossVals.length).toFixed(1))
                : blocks[blocks.length - 1].lossPct;

            const latestNonZero = [...blocks].reverse().find((b) => b.pingMs > 0);
            const currentPing = latestNonZero ? latestNonZero.pingMs : 0;

            onSnapshot((prev) =>
              prev.map((n) =>
                n.id === nodeId
                  ? {
                      ...n,
                      pingMs: currentPing,
                      packetLoss: windowLoss,
                      pingHistory: blocks.map((b) => b.pingMs || currentPing),
                      blockHistory: blocks,
                    }
                  : n
              )
            );
          } catch {
            // Ignore transient fetch errors
          }
        })
      );
    }
  };

  const initialHydrateTimer = window.setTimeout(hydrateHubPingBlocks, 250);
  const periodicHydrateTimer = window.setInterval(hydrateHubPingBlocks, 60000);

  return () => {
    disposed = true;
    pingSyncDisposed = true;
    window.clearTimeout(initialHydrateTimer);
    window.clearInterval(periodicHydrateTimer);
    if (retryTimer) window.clearTimeout(retryTimer);
    ws?.close();
  };
}

export async function fetchNodeHistory(
  node: ProbeNode,
  hours: number,
  isLiveDemo: boolean
): Promise<NodeMetricsDetail> {
  if (!isLiveDemo) {
    try {
      const res = await fetch(
        `/api/nodes/${encodeURIComponent(node.id)}/metrics?hours=${hours}&points=96`,
        { headers: { Accept: 'application/json' } }
      );
      const ct = res.headers.get('content-type') ?? '';
      if (res.ok && ct.includes('application/json')) {
        const data = (await res.json()) as Record<string, unknown>;
        const rawSamples = (data.metrics ?? data.samples ?? []) as Array<Record<string, unknown>>;
        const metrics: MetricSample[] = rawSamples.map((s) => {
          const tsRaw = asNumber(s.ts ?? s.time ?? s.timestamp, Date.now());
          const memTot = asNumber(s.mem_total, node.memTotal || 1);
          const memUsed = asNumber(s.mem_used, 0);
          return {
            ts: tsRaw < 1e12 ? tsRaw * 1000 : tsRaw,
            cpu: asNumber(s.cpu, 0),
            memPct:
              typeof s.mem_pct === 'number'
                ? s.mem_pct
                : Math.min(100, (memUsed / Math.max(1, memTot)) * 100),
            netRx: asNumber(s.net_rx, 0),
            netTx: asNumber(s.net_tx, 0),
          };
        });

        const palette = ['#67e8f9', '#fbbf24', '#c084fc', '#34d399', '#f472b6'];
        const lossMap = (data.loss ?? {}) as Record<string, number>;
        let probes: PingCarrierSeries[] = [];

        // Monitor Hub native schema: `ping` flat array of `{ task_id, ts, latency, loss }` + `probes` Record<id, name>
        if (Array.isArray(data.ping) && data.ping.length > 0) {
          const rawPing = data.ping as Array<Record<string, unknown>>;
          const probeNames = (data.probes ?? {}) as Record<string, string>;
          const taskIds = [...new Set(rawPing.map((p) => String(p.task_id ?? '0')))];

          probes = taskIds.map((tid, idx) => {
            const pts = rawPing
              .filter((p) => String(p.task_id ?? '0') === tid)
              .map((pt) => {
                const t = asNumber(pt.ts, Date.now());
                const msVal = pt.latency ?? pt.ms ?? pt.rtt;
                return {
                  ts: t < 1e12 ? t * 1000 : t,
                  ms: msVal == null ? null : Math.round(asNumber(msVal, 0)),
                };
              });
            const validPts = pts.filter((pt) => pt.ms != null);
            const latest =
              validPts.length > 0 ? (validPts[validPts.length - 1].ms ?? 0) : node.pingMs;
            return {
              id: tid,
              name: probeNames[tid] ?? `探测 ${tid}`,
              color: palette[idx % palette.length],
              lossPct: Number(asNumber(lossMap[tid], 0).toFixed(2)),
              currentMs: Math.round(latest),
              points: pts,
            };
          });
        } else if (Array.isArray(data.probes)) {
          const rawProbes = data.probes as Array<Record<string, unknown>>;
          probes = rawProbes.map((p, idx) => {
            const pid = String(p.id ?? idx);
            const pts = ((p.points ?? p.samples ?? []) as Array<Record<string, unknown>>).map(
              (pt) => {
                const t = asNumber(pt.ts ?? pt.time, Date.now());
                const msVal = pt.ms ?? pt.rtt ?? pt.latency;
                return {
                  ts: t < 1e12 ? t * 1000 : t,
                  ms: msVal == null ? null : asNumber(msVal, 0),
                };
              }
            );
            const validPts = pts.filter((pt) => pt.ms != null);
            const latest =
              validPts.length > 0 ? (validPts[validPts.length - 1].ms ?? 0) : node.pingMs;
            return {
              id: pid,
              name: String(p.name ?? `Probe ${idx + 1}`),
              color: palette[idx % palette.length],
              lossPct: asNumber(lossMap[pid] ?? p.loss, 0),
              currentMs: Math.round(latest),
              points: pts,
            };
          });
        }

        return { nodeId: node.id, hours, metrics, probes };
      }
    } catch {
      // Fallback to synthesized curve
    }
  }

  return generateDemoNodeHistory(node, hours);
}

// ---------------------------------------------------------------------------
// Realistic Live Simulation Fleet (for standalone preview & showcase)
// ---------------------------------------------------------------------------

const GiB = 1024 ** 3;
const TiB = 1024 ** 4;
const MiB = 1024 ** 2;

function makeSpark(base: number, jitter: number): number[] {
  return Array.from({ length: 18 }, (_, i) =>
    Math.max(4, Math.round(base + Math.sin(i * 0.7) * jitter + (Math.random() - 0.5) * jitter))
  );
}

function makeBlocks(
  now: number,
  basePing: number,
  jitter: number,
  avgLoss: number
): TelemetryBlockPoint[] {
  return Array.from({ length: 18 }, (_, i) => {
    const pingMs = Math.max(
      4,
      Math.round(basePing + Math.sin(i * 0.65) * jitter + (Math.random() - 0.48) * jitter)
    );
    let lossPct = 0;
    if (avgLoss > 0 && (i % 6 === 4 || Math.random() < avgLoss * 0.35)) {
      lossPct = Number((avgLoss * (0.8 + Math.random() * 1.8)).toFixed(1));
    }
    return {
      ts: now - (17 - i) * 2000,
      pingMs,
      lossPct,
    };
  });
}

export function createDemoFleet(): ProbeNode[] {
  const now = Date.now();
  const day = 86400 * 1000;
  return [
    {
      id: 'hkg-01',
      name: 'Victoria-01',
      region: 'HKG',
      regionLabel: '香港 HKG',
      os: 'Debian 12',
      arch: 'ARM64',
      cpuModel: 'Ampere Altra · 4 vCPU',
      cores: 4,
      online: true,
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
      netRxTotal: 540 * GiB,
      netTxTotal: 280 * GiB,
      trafficLimit: 2 * TiB,
      expireAt: now + 28 * day,
      pingMs: 21,
      pingHistory: makeSpark(21, 3),
      packetLoss: 0,
      blockHistory: makeBlocks(now, 21, 3, 0),
    },
    {
      id: 'hkg-02',
      name: 'Kowloon-02',
      region: 'HKG',
      regionLabel: '香港 HKG',
      os: 'Ubuntu 24.04',
      arch: 'x86_64',
      cpuModel: 'AMD EPYC 9654 · 4 vCPU',
      cores: 4,
      online: true,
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
      netRxTotal: 710 * GiB,
      netTxTotal: 390 * GiB,
      trafficLimit: 4 * TiB,
      expireAt: now + 14 * day,
      pingMs: 19,
      pingHistory: makeSpark(19, 2.5),
      packetLoss: 0,
      blockHistory: makeBlocks(now, 19, 2.5, 0),
    },
    {
      id: 'tyo-01',
      name: 'Shinagawa-01',
      region: 'TYO',
      regionLabel: '东京 TYO',
      os: 'Debian 12',
      arch: 'x86_64',
      cpuModel: 'AMD EPYC 7763 · 4 vCPU',
      cores: 4,
      online: true,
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
      netRxTotal: 420 * GiB,
      netTxTotal: 220 * GiB,
      trafficLimit: 2 * TiB,
      expireAt: now + 21 * day,
      pingMs: 38,
      pingHistory: makeSpark(38, 4),
      packetLoss: 0,
      blockHistory: makeBlocks(now, 38, 4, 0),
    },
    {
      id: 'tyo-02',
      name: 'Otemachi-02',
      region: 'TYO',
      regionLabel: '东京 TYO',
      os: 'Alpine 3.20',
      arch: 'x86_64',
      cpuModel: 'Intel Xeon Platinum · 2 vCPU',
      cores: 2,
      online: true,
      uptime: 105 * 86400 + 7200,
      cpu: 27.1,
      load: [0.54, 0.48, 0.44],
      memUsed: 1.48 * GiB,
      memTotal: 4 * GiB,
      swapUsed: 0,
      swapTotal: 1 * GiB,
      diskUsed: 14.5 * GiB,
      diskTotal: 40 * GiB,
      netRx: 54.2 * MiB,
      netTx: 39.8 * MiB,
      netRxTotal: 310 * GiB,
      netTxTotal: 295 * GiB,
      trafficLimit: 2 * TiB,
      expireAt: now + 42 * day,
      pingMs: 41,
      pingHistory: makeSpark(41, 4.5),
      packetLoss: 0,
      blockHistory: makeBlocks(now, 41, 4.5, 0),
    },
    {
      id: 'sgp-01',
      name: 'Jurong-01',
      region: 'SGP',
      regionLabel: '新加坡 SGP',
      os: 'Alpine 3.20',
      arch: 'ARM64',
      cpuModel: 'AWS Graviton3 · 2 vCPU',
      cores: 2,
      online: true,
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
      netRxTotal: 310 * GiB,
      netTxTotal: 180 * GiB,
      trafficLimit: 1 * TiB,
      expireAt: now + 19 * day,
      pingMs: 52,
      pingHistory: makeSpark(52, 5),
      packetLoss: 0,
      blockHistory: makeBlocks(now, 52, 5, 0),
    },
    {
      id: 'lax-01',
      name: 'Wilshire-01',
      region: 'LAX',
      regionLabel: '洛杉矶 LAX',
      os: 'Ubuntu 24.04',
      arch: 'x86_64',
      cpuModel: 'AMD Ryzen 9 7950X · 4 vCPU',
      cores: 4,
      online: true,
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
      netRxTotal: 1.48 * TiB,
      netTxTotal: 0.92 * TiB,
      trafficLimit: 5 * TiB,
      expireAt: now + 9 * day,
      pingMs: 138,
      pingHistory: makeSpark(138, 7),
      packetLoss: 0,
      blockHistory: makeBlocks(now, 138, 7, 0),
    },
    {
      id: 'lax-02',
      name: 'CoreSite-02',
      region: 'LAX',
      regionLabel: '洛杉矶 LAX',
      os: 'Debian 12',
      arch: 'x86_64',
      cpuModel: 'AMD EPYC 9554 · 2 vCPU',
      cores: 2,
      online: true,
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
      netRxTotal: 620 * GiB,
      netTxTotal: 410 * GiB,
      trafficLimit: 3 * TiB,
      expireAt: now + 53 * day,
      pingMs: 142,
      pingHistory: makeSpark(142, 6),
      packetLoss: 0,
      blockHistory: makeBlocks(now, 142, 6, 0),
    },
    {
      id: 'fra-01',
      name: 'Hesse-01',
      region: 'FRA',
      regionLabel: '法兰克福 FRA',
      os: 'Debian 12',
      arch: 'x86_64',
      cpuModel: 'AMD Ryzen 9 9950X · 8 vCPU',
      cores: 8,
      online: true,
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
      netRxTotal: 1.12 * TiB,
      netTxTotal: 0.68 * TiB,
      trafficLimit: 2 * TiB,
      expireAt: now + 5 * day,
      pingMs: 178,
      pingHistory: makeSpark(178, 12),
      packetLoss: 0.8,
      blockHistory: makeBlocks(now, 178, 12, 0.8),
    },
  ];
}

function stepDemoFleet(prev: ProbeNode[]): ProbeNode[] {
  const nowTs = Date.now();
  return prev.map((node) => {
    if (!node.online) return node;
    const isHot = node.id === 'fra-01';
    const cpuDelta = (Math.random() - 0.48) * (isHot ? 4.2 : 5.6);
    const nextCpu = isHot
      ? Math.min(96, Math.max(81, node.cpu + cpuDelta))
      : Math.min(76, Math.max(6, node.cpu + cpuDelta));

    const memRatio = node.memUsed / node.memTotal;
    const nextMemRatio = Math.min(0.94, Math.max(0.18, memRatio + (Math.random() - 0.5) * 0.014));
    const nextMemUsed = nextMemRatio * node.memTotal;

    const rxFactor = 0.86 + Math.random() * 0.28;
    const txFactor = 0.85 + Math.random() * 0.3;
    const nextRx = Math.max(1.2 * MiB, node.netRx * rxFactor);
    const nextTx = Math.max(0.8 * MiB, node.netTx * txFactor);

    const basePing =
      node.region === 'HKG'
        ? 20
        : node.region === 'TYO'
          ? 39
          : node.region === 'SGP'
            ? 52
            : node.region === 'LAX'
              ? 138
              : 178;
    const jitter = isHot ? 18 : 8;
    const nextPing = Math.max(8, Math.round(basePing + (Math.random() - 0.46) * jitter));
    const sampleLoss = isHot && Math.random() < 0.28 ? Number((Math.random() * 3.2 + 0.4).toFixed(1)) : 0;
    const nextBlockHistory: TelemetryBlockPoint[] = [
      ...node.blockHistory.slice(-17),
      { ts: nowTs, pingMs: nextPing, lossPct: sampleLoss },
    ];
    const avgLoss = Number(
      (
        nextBlockHistory.reduce((acc, b) => acc + b.lossPct, 0) / nextBlockHistory.length
      ).toFixed(1)
    );

    return {
      ...node,
      uptime: node.uptime + 2,
      cpu: Number(nextCpu.toFixed(1)),
      memUsed: nextMemUsed,
      netRx: nextRx,
      netTx: nextTx,
      netRxTotal: node.netRxTotal + nextRx * 2,
      netTxTotal: node.netTxTotal + nextTx * 2,
      pingMs: nextPing,
      pingHistory: [...node.pingHistory.slice(-17), nextPing],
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
      netRx: Math.max(0.5 * MiB, node.netRx * (0.65 + Math.sin(idx * 0.3) * 0.25 + Math.random() * 0.2)),
      netTx: Math.max(0.3 * MiB, node.netTx * (0.65 + Math.cos(idx * 0.25) * 0.25 + Math.random() * 0.2)),
    };
  });

  const base = node.pingMs;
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
      makeCarrier('ct', '电信 CT · TCP', '#67e8f9', 0, node.packetLoss),
      makeCarrier('cu', '联通 CU · TCP', '#fbbf24', 4, Number((node.packetLoss * 0.5).toFixed(1))),
      makeCarrier('cm', '移动 CM · TCP', '#c084fc', 9, Number((node.packetLoss + 0.1).toFixed(1))),
    ],
  };
}
