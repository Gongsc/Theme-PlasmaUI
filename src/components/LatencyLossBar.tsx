import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Clock, Plugs } from '@phosphor-icons/react';
import type { PingState, TelemetryBlockPoint } from '../types';

export const BLOCK_COUNT = 18;

interface LatencyLossBarProps {
  online: boolean;
  deployed: boolean;
  pingState: PingState;
  pingMs: number | null;
  packetLoss: number | null;
  blocks: TelemetryBlockPoint[];
}

interface ActiveTooltip {
  kind: 'ping' | 'loss';
  index: number;
  point: TelemetryBlockPoint;
  anchorRect: DOMRect;
}

export function getLatencyTone(
  point: TelemetryBlockPoint,
  ready: boolean
): {
  cls: string;
  hex: string;
} {
  if (!ready || point.empty) {
    return { cls: 'pp-cell--offline', hex: '#475569' };
  }
  if (point.pingMs === null || point.pingMs <= 0) {
    return { cls: 'pp-cell--crit', hex: '#ef4444' };
  }
  if (point.pingMs < 85) {
    return { cls: 'pp-cell--good', hex: '#22bc66' };
  }
  if (point.pingMs <= 175) {
    return { cls: 'pp-cell--warn', hex: '#dfab11' };
  }
  return { cls: 'pp-cell--crit', hex: '#ef4444' };
}

export function getLossTone(
  point: TelemetryBlockPoint,
  ready: boolean
): {
  cls: string;
  hex: string;
} {
  if (!ready || point.empty || point.lossPct === null) {
    return { cls: 'pp-cell--offline', hex: '#475569' };
  }
  if (point.lossPct <= 0.01) {
    return { cls: 'pp-cell--good', hex: '#22bc66' };
  }
  if (point.lossPct < 10) {
    return { cls: 'pp-cell--warn', hex: '#dfab11' };
  }
  return { cls: 'pp-cell--crit', hex: '#ef4444' };
}

function formatSampleTime(ts: number): string {
  if (!ts) return '暂无采样';
  const d = new Date(ts);
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  const ss = String(d.getSeconds()).padStart(2, '0');
  return `${hh}:${mm}:${ss}`;
}

export const LatencyLossBar: React.FC<LatencyLossBarProps> = ({
  online,
  deployed,
  pingState,
  pingMs,
  packetLoss,
  blocks,
}) => {
  const [tooltip, setTooltip] = useState<ActiveTooltip | null>(null);
  const ready = deployed && pingState === 'ready';

  // Pad missing older slots with explicit `empty: true` rather than fabricating historical values
  const normalizedBlocks: TelemetryBlockPoint[] =
    blocks.length >= BLOCK_COUNT
      ? blocks.slice(-BLOCK_COUNT)
      : [
          ...Array.from({ length: BLOCK_COUNT - blocks.length }, () => ({
            ts: 0,
            pingMs: null,
            lossPct: null,
            empty: true,
          })),
          ...blocks,
        ];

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

  const livePoint =
    tooltip != null ? (normalizedBlocks[tooltip.index] ?? tooltip.point) : null;

  const openTip = (
    kind: 'ping' | 'loss',
    index: number,
    point: TelemetryBlockPoint,
    el: HTMLElement
  ) => {
    setTooltip({
      kind,
      index,
      point,
      anchorRect: el.getBoundingClientRect(),
    });
  };

  const renderLatencyReadout = () => {
    if (!deployed || pingState === 'unconfigured') {
      return <strong>—</strong>;
    }
    if (pingState === 'loading' && blocks.length === 0) {
      return <strong>…</strong>;
    }
    if (pingMs === null) {
      return <strong>{online ? '超时' : '—'}</strong>;
    }
    return (
      <>
        <strong>{pingMs}</strong>
        <small>ms</small>
      </>
    );
  };

  const renderLossReadout = () => {
    if (!deployed || pingState === 'unconfigured') {
      return <strong>—</strong>;
    }
    if (pingState === 'loading' && blocks.length === 0) {
      return <strong>…</strong>;
    }
    if (packetLoss === null) {
      return <strong>—</strong>;
    }
    return (
      <>
        <strong>{packetLoss.toFixed(1)}</strong>
        <small>%</small>
      </>
    );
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
          <span className="pp-latloss-readout pp-mono">{renderLatencyReadout()}</span>
        </div>

        <div className="pp-cell-strip" role="group" aria-label="最近 18 次延迟采样方格">
          {normalizedBlocks.map((pt, idx) => {
            const tone = getLatencyTone(pt, ready);
            const isHovered = tooltip?.kind === 'ping' && tooltip.index === idx;
            const valText =
              !ready || pt.empty
                ? '无采样'
                : pt.pingMs === null
                  ? '请求超时'
                  : `${pt.pingMs} ms`;
            const label = `${formatSampleTime(pt.ts)} 延迟 ${valText}`;
            return (
              <span
                key={`ping-${idx}`}
                tabIndex={0}
                role="img"
                aria-label={label}
                className={`pp-cell ${tone.cls} ${isHovered ? 'pp-cell--active' : ''}`}
                onPointerEnter={(e) => openTip('ping', idx, pt, e.currentTarget)}
                onPointerMove={(e) => {
                  if (tooltip?.kind !== 'ping' || tooltip.index !== idx) {
                    openTip('ping', idx, pt, e.currentTarget);
                  }
                }}
                onPointerLeave={() =>
                  setTooltip((prev) =>
                    prev?.kind === 'ping' && prev.index === idx ? null : prev
                  )
                }
                onFocus={(e) => openTip('ping', idx, pt, e.currentTarget)}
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
          <span className="pp-latloss-readout pp-mono">{renderLossReadout()}</span>
        </div>

        <div className="pp-cell-strip" role="group" aria-label="最近 18 次丢包采样方格">
          {normalizedBlocks.map((pt, idx) => {
            const tone = getLossTone(pt, ready);
            const isHovered = tooltip?.kind === 'loss' && tooltip.index === idx;
            const valText =
              !ready || pt.empty || pt.lossPct === null ? '无采样' : `${pt.lossPct.toFixed(1)}%`;
            const label = `${formatSampleTime(pt.ts)} 丢包 ${valText}`;
            return (
              <span
                key={`loss-${idx}`}
                tabIndex={0}
                role="img"
                aria-label={label}
                className={`pp-cell ${tone.cls} ${isHovered ? 'pp-cell--active' : ''}`}
                onPointerEnter={(e) => openTip('loss', idx, pt, e.currentTarget)}
                onPointerMove={(e) => {
                  if (tooltip?.kind !== 'loss' || tooltip.index !== idx) {
                    openTip('loss', idx, pt, e.currentTarget);
                  }
                }}
                onPointerLeave={() =>
                  setTooltip((prev) =>
                    prev?.kind === 'loss' && prev.index === idx ? null : prev
                  )
                }
                onFocus={(e) => openTip('loss', idx, pt, e.currentTarget)}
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

      {tooltip &&
        livePoint &&
        typeof document !== 'undefined' &&
        createPortal(
          <InstantCellTooltip
            kind={tooltip.kind}
            point={livePoint}
            pingState={pingState}
            deployed={deployed}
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
  pingState: PingState;
  deployed: boolean;
  rect: DOMRect;
}

const InstantCellTooltip: React.FC<InstantCellTooltipProps> = ({
  kind,
  point,
  pingState,
  deployed,
  rect,
}) => {
  const ready = deployed && pingState === 'ready';
  const rawCenterX = rect.left + rect.width / 2;
  const clampedX = Math.min(window.innerWidth - 115, Math.max(115, rawCenterX));
  const flipBelow = rect.top < 110;
  const topPx = flipBelow ? rect.bottom + 8 : rect.top - 8;

  const tone =
    kind === 'ping' ? getLatencyTone(point, ready) : getLossTone(point, ready);

  const metricTitle = kind === 'ping' ? '平均延迟' : '周期丢包';
  let metricValue: string;
  if (!deployed) {
    metricValue = '节点未接入';
  } else if (pingState === 'unconfigured') {
    metricValue = '未配置探测';
  } else if (pingState === 'loading') {
    metricValue = '读取中…';
  } else if (point.empty) {
    metricValue = '无历史采样';
  } else if (kind === 'ping') {
    metricValue = point.pingMs === null ? '请求超时' : `${point.pingMs} ms`;
  } else {
    metricValue = point.lossPct === null ? '—' : `${point.lossPct.toFixed(1)} %`;
  }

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

      {ready && !point.empty && point.carriers && point.carriers.length > 0 && (
        <div className="pp-cell-tooltip-carriers pp-mono">
          {point.carriers.slice(0, 5).map((c) => (
            <div key={c.name} className="pp-cell-tooltip-carrier">
              <span>{c.name}</span>
              <strong>
                {kind === 'ping'
                  ? c.ms === null
                    ? '超时'
                    : `${c.ms} ms`
                  : `${c.lossPct.toFixed(0)}%`}
              </strong>
            </div>
          ))}
        </div>
      )}

      {point.ts > 0 && (
        <div className="pp-cell-tooltip-time pp-mono">{formatSampleTime(point.ts)}</div>
      )}
    </div>
  );
};
