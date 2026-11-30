import React, { useEffect, useId, useRef, useState } from 'react';
import { X } from '@phosphor-icons/react';
import type { NodeMetricsDetail, ProbeNode } from '../types';
import { fetchNodeHistory } from '../services/monitorApi';
import { formatBytes, formatRate, formatUptime } from '../utils/format';

interface NodeDetailDialogProps {
  node: ProbeNode | null;
  retentionDays: number;
  isLiveDemo: boolean;
  onClose: () => void;
}

const WINDOWS = [
  { hours: 1, label: '1h' },
  { hours: 6, label: '6h' },
  { hours: 24, label: '24h' },
  { hours: 168, label: '7d' },
];

export const NodeDetailDialog: React.FC<NodeDetailDialogProps> = ({
  node,
  retentionDays,
  isLiveDemo,
  onClose,
}) => {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const [hours, setHours] = useState<number>(24);
  const [detail, setDetail] = useState<NodeMetricsDetail | null>(null);
  const [loading, setLoading] = useState<boolean>(false);
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const maxHours = Math.max(1, retentionDays * 24);
  const availableWindows = WINDOWS.filter((w) => w.hours <= maxHours);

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
    fetchNodeHistory(node, hours, isLiveDemo).then((res) => {
      if (active) {
        setDetail(res);
        setLoading(false);
      }
    });
    return () => {
      active = false;
    };
  }, [node?.id, hours, isLiveDemo]);

  const formatTimeTick = (ts: number) => {
    const d = new Date(ts);
    if (hours <= 24) {
      return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
    }
    return `${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, '0')}h`;
  };

  return (
    <dialog
      ref={dialogRef}
      className="pp-dialog"
      aria-labelledby={titleId}
      onClose={onClose}
      {...({ closedby: 'any' } as Record<string, string>)}
    >
      {node && (
        <div className="pp-dialog-sheet">
          <header className="pp-dialog-head">
            <div>
              <div className="pp-dialog-title-row">
                <h2 id={titleId} className="pp-dialog-title">
                  {node.region} · {node.name}
                </h2>
                <span
                  className={`pp-online-pill ${node.online ? 'pp-online-pill--ok' : 'pp-online-pill--off'}`}
                >
                  <span className="pp-online-dot" aria-hidden="true" />
                  {node.online ? 'Online' : 'Offline'}
                </span>
              </div>
              <p className="pp-dialog-sub pp-mono">
                {node.cpuModel ? `${node.cpuModel} · ` : ''}
                {node.os} ({node.arch}) · RAM {formatBytes(node.memTotal, 0)} · NVMe{' '}
                {formatBytes(node.diskTotal, 0)} · Uptime {formatUptime(node.uptime)}
              </p>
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
                {node.load[0].toFixed(2)} / {node.load[1].toFixed(2)} / {node.load[2].toFixed(2)}
              </strong>
            </div>
            <div className="pp-mini-stat">
              <span>Memory / Swap</span>
              <strong>
                {formatBytes(node.memUsed, 1)} / {formatBytes(node.swapUsed, 1)}
              </strong>
            </div>
            <div className="pp-mini-stat">
              <span>Live Throughput</span>
              <strong>
                ↑ {formatRate(node.netTx)} · ↓ {formatRate(node.netRx)}
              </strong>
            </div>
            <div className="pp-mini-stat">
              <span>Cumulative RX / TX</span>
              <strong>
                ↓ {formatBytes(node.netRxTotal, 1)} · ↑ {formatBytes(node.netTxTotal, 1)}
              </strong>
            </div>
          </div>

          <div className="pp-dialog-charts">
            {/* Chart 1: CPU & Memory History */}
            <section className="pp-chart-box" aria-label="资源历史曲线">
              <div className="pp-chart-head">
                <div className="pp-chart-title">
                  Resource History{' '}
                  <span className="pp-mono">/api/nodes/{node.id}/metrics</span>
                </div>
                <div className="pp-chart-legend pp-mono">
                  <span>
                    <i style={{ background: '#67e8f9' }} /> CPU{' '}
                    {hoverIdx != null && detail?.metrics[hoverIdx]
                      ? `${detail.metrics[hoverIdx].cpu.toFixed(1)}%`
                      : `${node.cpu.toFixed(1)}%`}
                  </span>
                  <span>
                    <i style={{ background: '#a78bfa' }} /> Memory{' '}
                    {hoverIdx != null && detail?.metrics[hoverIdx]
                      ? `${detail.metrics[hoverIdx].memPct.toFixed(1)}%`
                      : `${((node.memUsed / Math.max(1, node.memTotal)) * 100).toFixed(1)}%`}
                  </span>
                </div>
              </div>

              {loading || !detail ? (
                <div className="pp-chart-skeleton">正在同步采样序列…</div>
              ) : (
                <DualAreaChart
                  samples={detail.metrics}
                  hoverIdx={hoverIdx}
                  onHover={setHoverIdx}
                  formatTick={formatTimeTick}
                />
              )}
            </section>

            {/* Chart 2: 3-Carrier TCP Ping & Packet Loss */}
            <section className="pp-chart-box" aria-label="三网延迟与丢包率曲线">
              <div className="pp-chart-head">
                <div className="pp-chart-title">3-Carrier TCP Ping &amp; Packet Loss</div>
                <div className="pp-chart-legend pp-mono">
                  {detail?.probes.map((p) => {
                    const hoveredMs =
                      hoverIdx != null ? p.points[hoverIdx]?.ms : p.currentMs;
                    return (
                      <span key={p.id}>
                        <i style={{ background: p.color }} /> {p.name}{' '}
                        {hoveredMs != null ? `${hoveredMs}ms` : '丢包'} ({p.lossPct}% loss)
                      </span>
                    );
                  })}
                </div>
              </div>

              {loading || !detail ? (
                <div className="pp-chart-skeleton">正在计算延迟曲线…</div>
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

  const ticks = [0, Math.floor(samples.length * 0.33), Math.floor(samples.length * 0.66), samples.length - 1];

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
  const padL = 38;
  const padR = 14;
  const padT = 12;
  const padB = 24;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;

  const len = probes[0]?.points.length ?? 0;
  if (len < 2) return null;

  const allMs = probes.flatMap((p) => p.points.map((pt) => pt.ms).filter((v): v is number => v != null));
  const minMs = Math.max(0, Math.floor((Math.min(...allMs) - 6) / 5) * 5);
  const maxMs = Math.ceil((Math.max(...allMs) + 8) / 5) * 5;
  const span = Math.max(15, maxMs - minMs);

  const xOf = (i: number) => padL + (i / (len - 1)) * plotW;
  const yOf = (ms: number) => padT + plotH - ((ms - minMs) / span) * plotH;

  const yTicks = [minMs, Math.round(minMs + span / 2), maxMs];
  const xTicks = [0, Math.floor(len * 0.5), len - 1];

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
            return `${cmd}${xOf(i).toFixed(1)},${yOf(pt.ms).toFixed(1)}`;
          })
          .filter(Boolean)
          .join(' ');
        return <path key={serie.id} d={d} fill="none" stroke={serie.color} strokeWidth="1.8" />;
      })}

      {hoverIdx != null && (
        <g>
          <line
            x1={xOf(hoverIdx)}
            y1={padT}
            x2={xOf(hoverIdx)}
            y2={padT + plotH}
            stroke="rgba(238,244,246,0.35)"
            strokeDasharray="3 3"
          />
          {probes.map((serie) => {
            const ms = serie.points[hoverIdx]?.ms;
            if (ms == null) return null;
            return (
              <circle
                key={serie.id}
                cx={xOf(hoverIdx)}
                cy={yOf(ms)}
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
          x={xOf(idx)}
          y={H - 5}
          textAnchor={idx === 0 ? 'start' : idx === len - 1 ? 'end' : 'middle'}
          className="pp-svg-tick"
        >
          {idx === len - 1 ? 'Now' : formatTick(probes[0].points[idx].ts)}
        </text>
      ))}
    </svg>
  );
};
