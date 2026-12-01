import type { MoodName } from '@cruxgarden/plasma-ui';

export type PresetKey = 'lumen' | 'studio' | 'slate' | 'aqua' | 'neon' | 'entropy';

export type LayoutMode = 'cluster' | 'grid' | 'compact' | 'stage';

export type RenderEngineMode = 'auto' | 'webgl' | 'lite';

export type WsConnectionState = 'connected' | 'polling' | 'reconnecting' | 'demo';

export type PingState = 'loading' | 'ready' | 'unconfigured';

export interface PlasmaShaderParams {
  mood: MoodName;
  blend: number;
  refraction: number;
  dispersion: number;
  rim: number;
  rimColor: 'iridescent' | 'tint' | string;
  rimWidth: number;
  tint: string;
  opacity: number;
  frost: number;
  elevation: number;
  viscosity: number;
  stretch: number;
  flow: number;
  highlight: number;
  edgeLine: number;
  shimmer: number;
  glow: number;
  wash: number;
  grain: number;
  backgroundBlur: number;
  ambientDrops: boolean;
  pointerDrop: boolean;
}

export interface PresetDefinition {
  key: PresetKey;
  index: string;
  label: string;
  cnTitle: string;
  subtitle: string;
  shader: PlasmaShaderParams;
  tokens: {
    bg: string;
    bgSecondary: string;
    contourStroke: string;
    plate: string;
    plateHover: string;
    plateBorder: string;
    accent: string;
    accentSoft: string;
    liteGlassBg: string;
    liteRimShadow: string;
  };
}

export interface SiteInfo {
  siteName: string;
  version: string;
  loggedIn: boolean;
  publicEnabled: boolean;
  retentionDays: number;
  isLiveDemo: boolean;
}

export interface ThemeCustomConfig {
  default_preset: PresetKey;
  allow_visitor_switch: boolean;
  default_layout: LayoutMode;
  show_summary: boolean;
  max_ping_tasks: number;
  enable_inspector: boolean;
  render_engine: RenderEngineMode;
}

export interface ProbeBlockSample {
  ts: number; // unix ms (0 when empty)
  pingMs: number | null; // null when probe timed out or slot has no sample
  lossPct: number | null; // null when slot has no sample
  empty?: boolean;
}

export interface NodeProbeTaskSummary {
  id: string;
  name: string;
  color: string;
  currentMs: number | null;
  lossPct: number;
  blocks: ProbeBlockSample[];
}

export type TrafficMode = 'both' | 'up' | 'down' | 'max';

export interface ProbeNode {
  id: string;
  numId: number;
  sort: number;
  name: string;
  country: string; // 2-letter uppercase ISO 3166-1 alpha-2 or ''
  group: string; // raw operator group ('' when ungrouped)
  region: string; // fallback short code for display when country is empty
  regionLabel: string; // cluster heading label when no operator groups exist
  os: string;
  arch: string;
  virt: string;
  publicRemark: string;
  privateRemark?: string;
  cpuName: string;
  cpuModel?: string;
  cores: number;
  online: boolean;
  deployed: boolean; // false when cpu_cores === 0 && mem_total === 0 (never connected)
  hasMetrics: boolean; // false when metrics === null (just connected / waiting for first report)
  lastSeen: number; // unix sec (0 = never)
  lastSeenAgo: number | null; // seconds since last report on Hub clock (null = never)
  uptime: number; // seconds
  cpu: number; // 0 - 100
  load: [number, number, number];
  memUsed: number; // bytes
  memTotal: number; // bytes
  swapUsed: number; // bytes
  swapTotal: number; // bytes
  diskUsed: number; // bytes
  diskTotal: number; // bytes
  netRx: number; // bytes/sec (down)
  netTx: number; // bytes/sec (up)
  monthRx: number; // current billing cycle rx bytes
  monthTx: number; // current billing cycle tx bytes
  monthUsed: number; // current cycle used bytes per traffic_mode
  totalRx: number; // cumulative rx bytes since boot
  totalTx: number; // cumulative tx bytes since boot
  trafficLimit: number; // bytes (0 = unlimited)
  trafficResetDay: number; // 0 = lifetime, 1..31 = monthly billing day
  trafficMode: TrafficMode;
  trafficBase: 1000 | 1024;
  expiresAt: string; // "YYYY-MM-DD" or ""
  expiresIn: number | null; // integer days on Hub calendar (0 = today, <0 = expired, null = permanent)
  pingState: PingState;
  pingMs: number | null; // current multi-probe average RTT ms (null = loading / unconfigured / timeout)
  pingHistory: number[]; // recent 18 points for KPI sparkline
  packetLoss: number | null; // 0 - 100 % across all configured probes
  probeTasks: NodeProbeTaskSummary[]; // ordered per-probe 18-block latency & loss strips
}

export interface MetricSample {
  ts: number; // unix ms
  cpu: number;
  memPct: number;
  diskPct: number;
  netRx: number;
  netTx: number;
}

export interface PingCarrierSeries {
  id: string;
  name: string;
  color: string;
  lossPct: number;
  currentMs: number | null;
  points: Array<{ ts: number; ms: number | null }>;
}

export interface NodeMetricsDetail {
  nodeId: string;
  hours: number;
  metrics: MetricSample[];
  probes: PingCarrierSeries[];
  error?: string;
}
