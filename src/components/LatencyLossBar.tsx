import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Clock, Plugs } from '@phosphor-icons/react';
import type { TelemetryBlockPoint } from '../types';

export const BLOCK_COUNT = 18;

interface LatencyLossBarProps {
  online: boolean;
  pingMs: number;
  packetLoss: number;
  blocks: TelemetryBlockPoint[];
}

interface ActiveTooltip {
  kind: 'ping' | 'loss';
  index: number;
  point: TelemetryBlockPoint;
  anchorRect: DOMRect;
  toneColor: string;
}

export function getLatencyTone(online: boolean, ms: number): {
  cls: string;
  hex: string;
} {
  if (!online || ms <= 0) {
    return { cls: 'pp-cell--offline', hex: '#475569' };
  }
  if (ms < 85) {
    return { cls: 'pp-cell--good', hex: '#22bc66' };
  }
  if (ms <= 175) {
    return { cls: 'pp-cell--warn', hex: '#dfab11' };
  }
  return { cls: 'pp-cell--crit', hex: '#ef4444' };
}

export function getLossTone(online: boolean, lossPct: number): {
  cls: string;
  hex: string;
} {
  if (!online) {
    return { cls: 'pp-cell--offline', hex: '#475569' };
  }
  if (lossPct <= 0.01) {
    return { cls: 'pp-cell--good', hex: '#22bc66' };
  }
  if (lossPct < 8) {
    return { cls: 'pp-cell--warn', hex: '#dfab11' };
  }
  return { cls: 'pp-cell--crit', hex: '#ef4444' };
}

function formatSampleTime(ts: number): string {
  const d = new Date(ts);
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  const ss = String(d.getSeconds()).padStart(2, '0');
  return `${hh}:${mm}:${ss}`;
}

export const LatencyLossBar: React.FC<LatencyLossBarProps> = ({
  online,
  pingMs,
  packetLoss,
  blocks,
}) => {
  const [tooltip, setTooltip] = useState<ActiveTooltip | null>(null);

  // Normalize to exact 18 blocks
  const normalizedBlocks: TelemetryBlockPoint[] =
    blocks.length >= BLOCK_COUNT
      ? blocks.slice(-BLOCK_COUNT)
      : [
          ...Array.from({ length: BLOCK_COUNT - blocks.length }, (_, i) => ({
            ts: Date.now() - (BLOCK_COUNT - i) * 2000,
            pingMs,
            lossPct: packetLoss,
          })),
          ...blocks,
        ];

  // WCAG 1.4.13: Dismissible with Escape key without moving hover or focus
  useEffect(() => {
    if (!tooltip) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setTooltip(null);
      }
    };
    const onScrollOrResize = () => setTooltip(null);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('scroll', onScrollOrResize, { passive: true, capture: true });
    window.addEventListener('resize', onScrollOrResize, { passive: true });
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('scroll', onScrollOrResize, true);
      window.removeEventListener('resize', onScrollOrResize);
    };
  }, [tooltip]);

  // Keep live value synced if WebSocket updates while hovering a block index
  const livePoint =
    tooltip != null ? (normalizedBlocks[tooltip.index] ?? tooltip.point) : null;

  const openTip = (
    kind: 'ping' | 'loss',
    index: number,
    point: TelemetryBlockPoint,
    toneColor: string,
    el: HTMLElement
  ) => {
    setTooltip({
      kind,
      index,
      point,
      anchorRect: el.getBoundingClientRect(),
      toneColor,
    });
  };

  return (
    <div className="pp-latloss-grid">
      {/* Left Column: 延迟 (Latency) */}
      <div className="pp-latloss-col">
        <div className="pp-latloss-head">
          <span className="pp-latloss-label">
            <Clock size={14} weight="regular" aria-hidden="true" />
            <span>延迟</span>
          </span>
          <span className="pp-latloss-readout pp-mono">
            <strong>{online ? pingMs : '—'}</strong>
            <small>ms</small>
          </span>
        </div>

        <div className="pp-cell-strip" role="group" aria-label="最近 18 次延迟采样方格">
          {normalizedBlocks.map((pt, idx) => {
            const tone = getLatencyTone(online, pt.pingMs);
            const isHovered = tooltip?.kind === 'ping' && tooltip.index === idx;
            const label = `${formatSampleTime(pt.ts)} 延迟 ${online ? `${pt.pingMs} ms` : '离线'}`;
            return (
              <span
                key={`ping-${idx}`}
                tabIndex={0}
                role="img"
                aria-label={label}
                className={`pp-cell ${tone.cls} ${isHovered ? 'pp-cell--active' : ''}`}
                onPointerEnter={(e) => openTip('ping', idx, pt, tone.hex, e.currentTarget)}
                onPointerMove={(e) => {
                  if (tooltip?.kind !== 'ping' || tooltip.index !== idx) {
                    openTip('ping', idx, pt, tone.hex, e.currentTarget);
                  }
                }}
                onPointerLeave={() =>
                  setTooltip((prev) =>
                    prev?.kind === 'ping' && prev.index === idx ? null : prev
                  )
                }
                onFocus={(e) => openTip('ping', idx, pt, tone.hex, e.currentTarget)}
                onBlur={() =>
                  setTooltip((prev) =>
                    prev?.kind === 'ping' && prev.index === idx ? null : prev
                  )
                }
              />
            );
          })}
        </div>
      </div>

      {/* Right Column: 丢包 (Packet Loss) */}
      <div className="pp-latloss-col">
        <div className="pp-latloss-head">
          <span className="pp-latloss-label">
            <Plugs size={14} weight="regular" aria-hidden="true" />
            <span>丢包</span>
          </span>
          <span className="pp-latloss-readout pp-mono">
            <strong>{online ? packetLoss.toFixed(1) : '—'}</strong>
            <small>%</small>
          </span>
        </div>

        <div className="pp-cell-strip" role="group" aria-label="最近 18 次丢包采样方格">
          {normalizedBlocks.map((pt, idx) => {
            const tone = getLossTone(online, pt.lossPct);
            const isHovered = tooltip?.kind === 'loss' && tooltip.index === idx;
            const label = `${formatSampleTime(pt.ts)} 丢包 ${online ? `${pt.lossPct.toFixed(1)}%` : '离线'}`;
            return (
              <span
                key={`loss-${idx}`}
                tabIndex={0}
                role="img"
                aria-label={label}
                className={`pp-cell ${tone.cls} ${isHovered ? 'pp-cell--active' : ''}`}
                onPointerEnter={(e) => openTip('loss', idx, pt, tone.hex, e.currentTarget)}
                onPointerMove={(e) => {
                  if (tooltip?.kind !== 'loss' || tooltip.index !== idx) {
                    openTip('loss', idx, pt, tone.hex, e.currentTarget);
                  }
                }}
                onPointerLeave={() =>
                  setTooltip((prev) =>
                    prev?.kind === 'loss' && prev.index === idx ? null : prev
                  )
                }
                onFocus={(e) => openTip('loss', idx, pt, tone.hex, e.currentTarget)}
                onBlur={() =>
                  setTooltip((prev) =>
                    prev?.kind === 'loss' && prev.index === idx ? null : prev
                  )
                }
              />
            );
          })}
        </div>
      </div>

      {/* Instant 0ms Floating Portal Tooltip */}
      {tooltip &&
        livePoint &&
        typeof document !== 'undefined' &&
        createPortal(
          <InstantCellTooltip
            kind={tooltip.kind}
            point={livePoint}
            online={online}
            rect={tooltip.anchorRect}
          />,
          document.body
        )}
    </div>
  );
};

interface InstantCellTooltipProps {
  kind: 'ping' | 'loss';
  point: TelemetryBlockPoint;
  online: boolean;
  rect: DOMRect;
}

const InstantCellTooltip: React.FC<InstantCellTooltipProps> = ({
  kind,
  point,
  online,
  rect,
}) => {
  const rawCenterX = rect.left + rect.width / 2;
  const clampedX = Math.min(window.innerWidth - 96, Math.max(96, rawCenterX));
  const flipBelow = rect.top < 62;
  const topPx = flipBelow ? rect.bottom + 8 : rect.top - 8;

  const tone =
    kind === 'ping'
      ? getLatencyTone(online, point.pingMs)
      : getLossTone(online, point.lossPct);

  const metricTitle = kind === 'ping' ? '延迟' : '丢包';
  const metricValue = !online
    ? '节点离线'
    : kind === 'ping'
      ? `${point.pingMs} ms`
      : `${point.lossPct.toFixed(1)} %`;

  return (
    <div
      role="tooltip"
      className={`pp-cell-tooltip ${flipBelow ? 'pp-cell-tooltip--below' : ''}`}
      style={{
        left: `${clampedX}px`,
        top: `${topPx}px`,
      }}
    >
      <div className="pp-cell-tooltip-row">
        <span
          className="pp-cell-tooltip-dot"
          style={{ backgroundColor: tone.hex }}
          aria-hidden="true"
        />
        <span className="pp-cell-tooltip-name">{metricTitle}</span>
        <strong className="pp-cell-tooltip-val pp-mono">{metricValue}</strong>
      </div>
      <div className="pp-cell-tooltip-time pp-mono">{formatSampleTime(point.ts)}</div>
    </div>
  );
};
