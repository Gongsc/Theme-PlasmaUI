import type { MoodName } from '@cruxgarden/plasma-ui';

export type PresetKey = 'lumen' | 'studio' | 'slate' | 'aqua' | 'neon' | 'entropy';

export type LayoutMode = 'cluster' | 'grid' | 'compact' | 'stage';

export type RenderEngineMode = 'auto' | 'webgl' | 'lite';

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
  loggedIn: boolean;
  publicEnabled: boolean;
  retentionDays: number;
  isLiveDemo: boolean;
}

export interface ThemeCustomConfig {
  default_preset: PresetKey;
  allow_visitor_switch: boolean;
  default_layout: LayoutMode;
  enable_inspector: boolean;
  render_engine: RenderEngineMode;
  admin_path: string;
}

export interface TelemetryBlockPoint {
  ts: number; // unix ms
  pingMs: number;
  lossPct: number;
}

export interface ProbeNode {
  id: string;
  name: string;
  region: string;
  regionLabel: string;
  os: string;
  arch: string;
  cpuModel?: string;
  cores?: number;
  online: boolean;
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
  netRxTotal: number; // cumulative bytes
  netTxTotal: number; // cumulative bytes
  trafficLimit?: number; // bytes (optional monthly quota)
  expireAt?: number; // unix ms timestamp
  pingMs: number; // median/current ping ms
  pingHistory: number[]; // recent 18 sparkline points
  packetLoss: number; // 0 - 100 %
  blockHistory: TelemetryBlockPoint[]; // recent 18 blocks for latency & packet loss
}

export interface MetricSample {
  ts: number; // unix ms
  cpu: number;
  memPct: number;
  netRx: number;
  netTx: number;
}

export interface PingCarrierSeries {
  id: string;
  name: string;
  color: string;
  lossPct: number;
  currentMs: number;
  points: Array<{ ts: number; ms: number | null }>;
}

export interface NodeMetricsDetail {
  nodeId: string;
  hours: number;
  metrics: MetricSample[];
  probes: PingCarrierSeries[];
}
