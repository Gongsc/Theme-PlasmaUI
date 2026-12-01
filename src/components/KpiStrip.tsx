import React, { useMemo } from 'react';
import type { ProbeNode } from '../types';
import { formatBitsPerSec, formatBytes } from '../utils/format';
import { PlasmaSurface } from './PlasmaSurface';
import { Sparkline } from './Sparkline';

interface KpiStripProps {
  nodes: ProbeNode[];
  liteMode: boolean;
}

export const KpiStrip: React.FC<KpiStripProps> = ({ nodes, liteMode }) => {
  const summary = useMemo(() => {
    const total = nodes.length;
    const onlineNodes = nodes.filter((n) => n.online);
    const onlineCount = onlineNodes.length;
    const sla =
      total > 0 ? ((onlineCount / total) * 100).toFixed(total === onlineCount ? 0 : 1) : '100';

    const sumRx = onlineNodes.reduce((acc, n) => acc + n.netRx, 0);
    const sumTx = onlineNodes.reduce((acc, n) => acc + n.netTx, 0);
    const upRate = formatBitsPerSec(sumTx);
    const downRate = formatBitsPerSec(sumRx);

    const usedTraffic = nodes.reduce((acc, n) => acc + n.monthUsed, 0);
    const quotaTraffic = nodes.reduce((acc, n) => acc + n.trafficLimit, 0);

    const pingReadyNodes = onlineNodes.filter((n) => n.pingMs !== null && n.pingMs > 0);
    const sortedPings = pingReadyNodes
      .map((n) => n.pingMs as number)
      .sort((a, b) => a - b);
    const medianPing =
      sortedPings.length > 0 ? sortedPings[Math.floor(sortedPings.length / 2)] : null;

    const maxSparkLen = Math.max(
      18,
      ...pingReadyNodes.map((n) => n.pingHistory.length)
    );
    const sparkLen = Math.min(36, maxSparkLen);
    const fleetSpark = Array.from({ length: sparkLen }, (_, i) => {
      if (pingReadyNodes.length === 0) return 0;
      const vals = pingReadyNodes
        .map((n) => {
          const hist = n.pingHistory;
          if (hist.length === 0) return n.pingMs as number;
          const idx = Math.max(0, hist.length - sparkLen + i);
          return hist[Math.min(hist.length - 1, idx)] ?? (n.pingMs as number);
        })
        .filter((v) => v > 0);
      if (vals.length === 0) return medianPing ?? 0;
      vals.sort((a, b) => a - b);
      return vals[Math.floor(vals.length / 2)];
    });

    return {
      total,
      onlineCount,
      sla,
      upRate,
      downRate,
      usedTraffic,
      quotaTraffic,
      medianPing,
      fleetSpark,
    };
  }, [nodes]);

  return (
    <section className="pp-kpi-strip" aria-label="实时核心指标总览">
      <PlasmaSurface liteMode={liteMode} fuse={true} lean={4} radius={24} className="pp-kpi-card">
        <div className="pp-kpi-label">Nodes Online · 在线节点</div>
        <div className="pp-kpi-row">
          <div className="pp-kpi-hero">
            <span className="pp-serif-num">{summary.onlineCount}</span>
            <span className="pp-kpi-denom">/ {summary.total}</span>
          </div>
          <span className="pp-kpi-badge pp-kpi-badge--ok pp-mono">{summary.sla}% 在线</span>
        </div>
      </PlasmaSurface>

      <PlasmaSurface liteMode={liteMode} fuse={true} lean={4} radius={24} className="pp-kpi-card">
        <div className="pp-kpi-label">Live Throughput · 实时总带宽</div>
        <div className="pp-kpi-row pp-kpi-row--rates pp-mono">
          <span>
            <em className="pp-dir-up">↑</em> {summary.upRate.value}{' '}
            <small>{summary.upRate.unit}</small>
          </span>
          <span>
            <em className="pp-dir-down">↓</em> {summary.downRate.value}{' '}
            <small>{summary.downRate.unit}</small>
          </span>
        </div>
      </PlasmaSurface>

      <PlasmaSurface liteMode={liteMode} fuse={true} lean={4} radius={24} className="pp-kpi-card">
        <div className="pp-kpi-label">Cycle Traffic · 周期流量</div>
        <div className="pp-kpi-row">
          <div className="pp-kpi-hero pp-mono">
            <span>{formatBytes(summary.usedTraffic, 1, 1024)}</span>
            {summary.quotaTraffic > 0 && (
              <span className="pp-kpi-denom">
                {' '}
                / {formatBytes(summary.quotaTraffic, 1, 1024)}
              </span>
            )}
          </div>
        </div>
      </PlasmaSurface>

      <PlasmaSurface liteMode={liteMode} fuse={true} lean={4} radius={24} className="pp-kpi-card">
        <div className="pp-kpi-label">Median RTT · 中位延迟</div>
        <div className="pp-kpi-row pp-kpi-row--spark">
          <div className="pp-kpi-hero pp-kpi-hero--shrink">
            <span className="pp-serif-num">
              {summary.medianPing !== null ? summary.medianPing : '—'}
            </span>
            {summary.medianPing !== null && <span className="pp-kpi-denom"> ms</span>}
          </div>
          {summary.medianPing !== null && (
            <Sparkline points={summary.fleetSpark} height={30} />
          )}
        </div>
      </PlasmaSurface>
    </section>
  );
};
