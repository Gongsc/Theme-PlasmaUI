import React, { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { ArrowClockwise, X } from '@phosphor-icons/react';
import type { NodeMetricsDetail, ProbeNode } from '../types';
import { fetchNodeHistory } from '../services/monitorApi';
import {
  buildHistoryWindows,
  formatBytes,
  formatExpiryBadge,
  formatNodeStatusBadge,
  formatRate,
  formatUptime,
  osName,
  splitRemarkTags,
} from '../utils/format';

interface NodeDetailDialogProps {
  node: ProbeNode | null;
  retentionDays: number;
  isLiveDemo: boolean;
  loggedIn: boolean;
  onClose: () => void;
}

export const NodeDetailDialog: React.FC<NodeDetailDialogProps> = ({
  node,
  retentionDays,
  isLiveDemo,
  loggedIn,
  onClose,
}) => {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  const availableWindows = useMemo(
    () => buildHistoryWindows(retentionDays),
    [retentionDays]
  );

  const [hours, setHours] = useState<number>(() => {
    const preferred = availableWindows.find((w) => w.hours === 24);
    return preferred ? preferred.hours : availableWindows[availableWindows.length - 1]?.hours ?? 24;
  });

  const [detail, setDetail] = useState<NodeMetricsDetail | null>(null);
  const [loading, setLoading] = useState<boolean>(false);
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const [reloadSeq, setReloadSeq] = useState<number>(0);

  // Keep selected window valid whenever `retentionDays` updates from `/api/me`
  useEffect(() => {
    if (!availableWindows.some((w) => w.hours === hours)) {
      const preferred = availableWindows.find((w) => w.hours === 24);
      setHours(
        preferred ? preferred.hours : availableWindows[availableWindows.length - 1]?.hours ?? 24
      );
    }
  }, [availableWindows, hours]);

  // Open via showModal() + Safari light-dismiss fallback per `light-dismiss-a-dialog`
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (node) {
      if (!dialog.open) {
        dialog.showModal();
      }
    } else if (dialog.open) {
      dialog.close();
    }
  }, [node]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (!('closedBy' in HTMLDialogElement.prototype)) {
      const handleBackdropClick = (event: MouseEvent) => {
        if (event.target !== dialog) return;
        const rect = dialog.getBoundingClientRect();
        const isDialogContent =
          rect.top <= event.clientY &&
          event.clientY <= rect.top + rect.height &&
          rect.left <= event.clientX &&
          event.clientX <= rect.left + rect.width;
        if (!isDialogContent) {
          dialog.close();
        }
      };
      dialog.addEventListener('click', handleBackdropClick);
      return () => dialog.removeEventListener('click', handleBackdropClick);
    }
  }, []);

  useEffect(() => {
    if (!node) return;
    let active = true;
    setLoading(true);
    setHoverIdx(null);
    fetchNodeHistory(node, hours, isLiveDemo).then((res) => {
      if (active) {
        setDetail(res);
        setLoading(false);
      }
    });
    return () => {
      active = false;
    };
  }, [node?.id, hours, isLiveDemo, reloadSeq]);

  const triggerRetry = useCallback(() => {
    setReloadSeq((s) => s + 1);
  }, []);

  const formatTimeTick = (ts: number) => {
    const d = new Date(ts);
    if (hours <= 24) {
      return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
    }
    return `${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, '0')}h`;
  };

  const statusInfo = node ? formatNodeStatusBadge(node) : null;
  const expiryInfo = node ? formatExpiryBadge(node.expiresIn) : null;
  const publicTags = node ? splitRemarkTags(node.publicRemark) : [];
  const adminTags = node && loggedIn ? splitRemarkTags(node.privateRemark) : [];

  return (
    <dialog
      ref={dialogRef}
      className="pp-dialog"
      aria-labelledby={titleId}
      onClose={onClose}
      {...({ closedby: 'any' } as Record<string, string>)}
    >
      {node && statusInfo && (
        <div className="pp-dialog-sheet">
          <header className="pp-dialog-head">
            <div className="pp-dialog-head-info">
              <div className="pp-dialog-title-row">
                {node.country && <span className="pp-region-tag pp-mono">{node.country}</span>}
                <h2 id={titleId} className="pp-dialog-title">
                  {node.name}
                </h2>
                <span
                  className={`pp-online-pill ${
                    node.online ? 'pp-online-pill--ok' : 'pp-online-pill--off'
                  }`}
                >
                  <span className="pp-online-dot" aria-hidden="true" />
                  {statusInfo.label}
                </span>
              </div>

              <p className="pp-dialog-sub pp-mono">
                {[
                  node.cpuModel,
                  node.deployed
                    ? `${osName(node.os)}${node.arch ? ` (${node.arch})` : ''}`
                    : '尚未接入上报',
                  node.virt ? node.virt.toUpperCase() : '',
                  node.memTotal > 0 ? `RAM ${formatBytes(node.memTotal, 0, 1024)}` : '',
                  node.diskTotal > 0 ? `Disk ${formatBytes(node.diskTotal, 0, 1024)}` : '',
                  node.uptime > 0 ? `在线 ${formatUptime(node.uptime)}` : '',
                  expiryInfo ? expiryInfo.text : '',
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </p>

              {(publicTags.length > 0 || adminTags.length > 0) && (
                <div className="pp-dialog-remarks">
                  {publicTags.map((tag, idx) => (
                    <span key={`pub-${idx}-${tag}`} className="pp-remark-tag">
                      {tag}
                    </span>
                  ))}
                  {adminTags.map((tag, idx) => (
                    <span key={`adm-${idx}-${tag}`} className="pp-remark-tag pp-remark-tag--admin">
                      {tag}
                    </span>
                  ))}
                </div>
              )}
            </div>

            <div className="pp-dialog-controls">
              <div className="pp-seg" role="group" aria-label="历史指标时间窗口">
                {availableWindows.map((w) => (
                  <button
                    key={w.hours}
                    type="button"
                    className="pp-seg-btn"
                    aria-pressed={hours === w.hours}
                    onClick={() => setHours(w.hours)}
                  >
                    {w.label}
                  </button>
                ))}
              </div>

              <button
                type="button"
                className="pp-close-btn"
                onClick={() => dialogRef.current?.close()}
                aria-label="关闭节点详情窗口"
              >
                <X size={16} aria-hidden="true" />
              </button>
            </div>
          </header>

          <div className="pp-dialog-stats-grid pp-mono">
            <div className="pp-mini-stat">
              <span>Load (1 / 5 / 15m)</span>
              <strong>
                {node.hasMetrics
                  ? `${node.load[0].toFixed(2)} / ${node.load[1].toFixed(2)} / ${node.load[2].toFixed(2)}`
                  : '—'}
              </strong>
            </div>
            <div className="pp-mini-stat">
              <span>Memory / Swap</span>
              <strong>
                {node.hasMetrics
                  ? `${formatBytes(node.memUsed, 1, 1024)} / ${
                      node.swapTotal > 0 ? formatBytes(node.swapUsed, 1, 1024) : '无 Swap'
                    }`
                  : '—'}
              </strong>
            </div>
            <div className="pp-mini-stat">
              <span>实时上下行速率</span>
              <strong>
                {node.online && node.hasMetrics
                  ? `↑ ${formatRate(node.netTx)} · ↓ ${formatRate(node.netRx)}`
                  : '—'}
              </strong>
            </div>
            <div className="pp-mini-stat">
              <span>
                {node.trafficLimit > 0 ? '周期流量 / 配额' : '累计流量 (↓RX / ↑TX)'}
              </span>
              <strong>
                {node.deployed
                  ? node.trafficLimit > 0
                    ? `${formatBytes(node.monthUsed, 1, node.trafficBase)} / ${formatBytes(node.trafficLimit, 1, node.trafficBase)}`
                    : `↓ ${formatBytes(node.totalRx, 1, node.trafficBase)} · ↑ ${formatBytes(node.totalTx, 1, node.trafficBase)}`
                  : '—'}
              </strong>
            </div>
          </div>

          <div className="pp-dialog-charts">
            {/* Chart 1: CPU & Memory History */}
            <section className="pp-chart-box" aria-label="资源历史曲线">
              <div className="pp-chart-head">
                <div className="pp-chart-title">
                  资源负载历史{' '}
                  <span className="pp-mono">/api/nodes/{node.id}/metrics</span>
                </div>
                <div className="pp-chart-legend pp-mono">
                  <span>
                    <i style={{ background: '#67e8f9' }} /> CPU{' '}
                    {hoverIdx != null && detail?.metrics[hoverIdx]
                      ? `${detail.metrics[hoverIdx].cpu.toFixed(1)}%`
                      : node.hasMetrics
                        ? `${node.cpu.toFixed(1)}%`
                        : '—'}
                  </span>
                  <span>
                    <i style={{ background: '#a78bfa' }} /> 内存{' '}
                    {hoverIdx != null && detail?.metrics[hoverIdx]
                      ? `${detail.metrics[hoverIdx].memPct.toFixed(1)}%`
                      : node.hasMetrics
                        ? `${((node.memUsed / Math.max(1, node.memTotal)) * 100).toFixed(1)}%`
                        : '—'}
                  </span>
                </div>
              </div>

              {loading || !detail ? (
                <div className="pp-chart-skeleton">正在同步采样序列…</div>
              ) : detail.error ? (
                <div className="pp-chart-skeleton pp-chart-skeleton--err">
                  <span>{detail.error}</span>
                  <button type="button" className="pp-pill-btn" onClick={triggerRetry}>
                    <ArrowClockwise size={13} aria-hidden="true" />
                    <span>重试</span>
                  </button>
                </div>
              ) : detail.metrics.length < 2 ? (
                <div className="pp-chart-skeleton">当前时间窗口暂无足够资源采样记录</div>
              ) : (
                <DualAreaChart
                  samples={detail.metrics}
                  hoverIdx={hoverIdx}
                  onHover={setHoverIdx}
                  formatTick={formatTimeTick}
                />
              )}
            </section>

            {/* Chart 2: Multi-Carrier Ping & Packet Loss */}
            <section className="pp-chart-box" aria-label="网络延迟与丢包率曲线">
              <div className="pp-chart-head">
                <div className="pp-chart-title">多线探测延迟与丢包率</div>
                <div className="pp-chart-legend pp-mono">
                  {detail?.probes.map((p) => {
                    const hoveredMs =
                      hoverIdx != null && p.points[hoverIdx]
                        ? p.points[hoverIdx].ms
                        : p.currentMs;
                    return (
                      <span key={p.id}>
                        <i style={{ background: p.color }} /> {p.name}{' '}
                        {hoveredMs != null ? `${hoveredMs}ms` : '超时'} (丢 {p.lossPct}%)
                      </span>
                    );
                  })}
                </div>
              </div>

              {loading || !detail ? (
                <div className="pp-chart-skeleton">正在计算延迟曲线…</div>
              ) : detail.error ? (
                <div className="pp-chart-skeleton">{detail.error}</div>
              ) : detail.probes.length === 0 ? (
                <div className="pp-chart-skeleton">该节点暂未配置网络探测任务或尚无记录</div>
              ) : (
                <MultiLinePingChart
                  probes={detail.probes}
                  hoverIdx={hoverIdx}
                  onHover={setHoverIdx}
                  formatTick={formatTimeTick}
                />
              )}
            </section>
          </div>
        </div>
      )}
    </dialog>
  );
};

// ---------------------------------------------------------------------------
// Lightweight Zero-Dependency SVG Telemetry Charts
// ---------------------------------------------------------------------------

interface DualAreaChartProps {
  samples: NodeMetricsDetail['metrics'];
  hoverIdx: number | null;
  onHover: (idx: number | null) => void;
  formatTick: (ts: number) => string;
}

const DualAreaChart: React.FC<DualAreaChartProps> = ({
  samples,
  hoverIdx,
  onHover,
  formatTick,
}) => {
  const W = 720;
  const H = 165;
  const padL = 38;
  const padR = 14;
  const padT = 12;
  const padB = 24;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;

  if (samples.length < 2) return null;

  const xOf = (i: number) => padL + (i / (samples.length - 1)) * plotW;
  const yOf = (pct: number) => padT + plotH - (Math.min(100, Math.max(0, pct)) / 100) * plotH;

  const cpuPath = samples
    .map((s, i) => `${i === 0 ? 'M' : 'L'}${xOf(i).toFixed(1)},${yOf(s.cpu).toFixed(1)}`)
    .join(' ');
  const cpuArea = `${cpuPath} L${xOf(samples.length - 1).toFixed(1)},${padT + plotH} L${padL},${padT + plotH} Z`;

  const memPath = samples
    .map((s, i) => `${i === 0 ? 'M' : 'L'}${xOf(i).toFixed(1)},${yOf(s.memPct).toFixed(1)}`)
    .join(' ');
  const memArea = `${memPath} L${xOf(samples.length - 1).toFixed(1)},${padT + plotH} L${padL},${padT + plotH} Z`;

  const ticks = Array.from(
    new Set([
      0,
      Math.floor(samples.length * 0.33),
      Math.floor(samples.length * 0.66),
      samples.length - 1,
    ])
  );

  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      className="pp-svg-chart"
      onMouseLeave={() => onHover(null)}
      onMouseMove={(e) => {
        const rect = e.currentTarget.getBoundingClientRect();
        const relX = ((e.clientX - rect.left) / rect.width) * W;
        const ratio = Math.min(1, Math.max(0, (relX - padL) / plotW));
        onHover(Math.round(ratio * (samples.length - 1)));
      }}
    >
      <defs>
        <linearGradient id="ppCpuGrad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#67e8f9" stopOpacity="0.34" />
          <stop offset="100%" stopColor="#67e8f9" stopOpacity="0.0" />
        </linearGradient>
        <linearGradient id="ppMemGrad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#a78bfa" stopOpacity="0.28" />
          <stop offset="100%" stopColor="#a78bfa" stopOpacity="0.0" />
        </linearGradient>
      </defs>

      {[0, 25, 50, 75, 100].map((val) => {
        const y = yOf(val);
        return (
          <g key={val}>
            <line x1={padL} y1={y} x2={W - padR} y2={y} stroke="rgba(238,244,246,0.08)" />
            <text x={padL - 6} y={y + 3.5} textAnchor="end" className="pp-svg-tick">
              {val}%
            </text>
          </g>
        );
      })}

      <path d={memArea} fill="url(#ppMemGrad)" />
      <path d={cpuArea} fill="url(#ppCpuGrad)" />
      <path d={memPath} fill="none" stroke="#a78bfa" strokeWidth="1.8" />
      <path d={cpuPath} fill="none" stroke="#67e8f9" strokeWidth="1.9" />

      {hoverIdx != null && samples[hoverIdx] && (
        <g>
          <line
            x1={xOf(hoverIdx)}
            y1={padT}
            x2={xOf(hoverIdx)}
            y2={padT + plotH}
            stroke="rgba(238,244,246,0.35)"
            strokeDasharray="3 3"
          />
          <circle cx={xOf(hoverIdx)} cy={yOf(samples[hoverIdx].cpu)} r="3.5" fill="#67e8f9" />
          <circle cx={xOf(hoverIdx)} cy={yOf(samples[hoverIdx].memPct)} r="3.5" fill="#a78bfa" />
        </g>
      )}

      {ticks.map((idx) => (
        <text
          key={idx}
          x={xOf(idx)}
          y={H - 5}
          textAnchor={idx === 0 ? 'start' : idx === samples.length - 1 ? 'end' : 'middle'}
          className="pp-svg-tick"
        >
          {idx === samples.length - 1 ? 'Now' : formatTick(samples[idx].ts)}
        </text>
      ))}
    </svg>
  );
};

interface MultiLinePingChartProps {
  probes: NodeMetricsDetail['probes'];
  hoverIdx: number | null;
  onHover: (idx: number | null) => void;
  formatTick: (ts: number) => string;
}

const MultiLinePingChart: React.FC<MultiLinePingChartProps> = ({
  probes,
  hoverIdx,
  onHover,
  formatTick,
}) => {
  const W = 720;
  const H = 155;
  const padL = 42;
  const padR = 14;
  const padT = 12;
  const padB = 24;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;

  const primarySerie = probes.reduce(
    (best, cur) => (cur.points.length > best.points.length ? cur : best),
    probes[0]
  );
  const len = primarySerie?.points.length ?? 0;
  if (len < 2) return null;

  const allMs = probes.flatMap((p) =>
    p.points.map((pt) => pt.ms).filter((v): v is number => v != null)
  );
  const minMs = allMs.length > 0 ? Math.max(0, Math.floor((Math.min(...allMs) - 6) / 5) * 5) : 0;
  const maxMs = allMs.length > 0 ? Math.ceil((Math.max(...allMs) + 8) / 5) * 5 : 100;
  const span = Math.max(15, maxMs - minMs);

  const minTs = primarySerie.points[0].ts;
  const maxTs = primarySerie.points[len - 1].ts;
  const tsSpan = Math.max(1, maxTs - minTs);

  const xByTs = (ts: number, fallbackIdx: number, serieLen: number) =>
    tsSpan > 1
      ? padL + Math.min(1, Math.max(0, (ts - minTs) / tsSpan)) * plotW
      : padL + (fallbackIdx / Math.max(1, serieLen - 1)) * plotW;

  const yOf = (ms: number) => padT + plotH - ((ms - minMs) / span) * plotH;

  const yTicks = [minMs, Math.round(minMs + span / 2), maxMs];
  const xTicks = Array.from(new Set([0, Math.floor(len * 0.5), len - 1]));

  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      className="pp-svg-chart"
      onMouseLeave={() => onHover(null)}
      onMouseMove={(e) => {
        const rect = e.currentTarget.getBoundingClientRect();
        const relX = ((e.clientX - rect.left) / rect.width) * W;
        const ratio = Math.min(1, Math.max(0, (relX - padL) / plotW));
        onHover(Math.round(ratio * (len - 1)));
      }}
    >
      {yTicks.map((val) => {
        const y = yOf(val);
        return (
          <g key={val}>
            <line x1={padL} y1={y} x2={W - padR} y2={y} stroke="rgba(238,244,246,0.08)" />
            <text x={padL - 6} y={y + 3.5} textAnchor="end" className="pp-svg-tick">
              {val}ms
            </text>
          </g>
        );
      })}

      {probes.map((serie) => {
        let started = false;
        const d = serie.points
          .map((pt, i) => {
            if (pt.ms == null) {
              started = false;
              return '';
            }
            const cmd = started ? 'L' : 'M';
            started = true;
            return `${cmd}${xByTs(pt.ts, i, serie.points.length).toFixed(1)},${yOf(pt.ms).toFixed(1)}`;
          })
          .filter(Boolean)
          .join(' ');
        return <path key={serie.id} d={d} fill="none" stroke={serie.color} strokeWidth="1.8" />;
      })}

      {hoverIdx != null && primarySerie.points[hoverIdx] && (
        <g>
          <line
            x1={xByTs(primarySerie.points[hoverIdx].ts, hoverIdx, len)}
            y1={padT}
            x2={xByTs(primarySerie.points[hoverIdx].ts, hoverIdx, len)}
            y2={padT + plotH}
            stroke="rgba(238,244,246,0.35)"
            strokeDasharray="3 3"
          />
          {probes.map((serie) => {
            const idx = Math.min(
              serie.points.length - 1,
              Math.round((hoverIdx / Math.max(1, len - 1)) * Math.max(0, serie.points.length - 1))
            );
            const pt = serie.points[idx];
            if (!pt || pt.ms == null) return null;
            return (
              <circle
                key={serie.id}
                cx={xByTs(pt.ts, idx, serie.points.length)}
                cy={yOf(pt.ms)}
                r="3.5"
                fill={serie.color}
              />
            );
          })}
        </g>
      )}

      {xTicks.map((idx) => (
        <text
          key={idx}
          x={xByTs(primarySerie.points[idx].ts, idx, len)}
          y={H - 5}
          textAnchor={idx === 0 ? 'start' : idx === len - 1 ? 'end' : 'middle'}
          className="pp-svg-tick"
        >
          {idx === len - 1 ? 'Now' : formatTick(primarySerie.points[idx].ts)}
        </text>
      ))}
    </svg>
  );
};
