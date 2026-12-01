import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Clock, Plugs } from '@phosphor-icons/react';
import type { NodeProbeTaskSummary, PingState, ProbeBlockSample } from '../types';

export const BLOCK_COUNT = 18;

interface LatencyLossBarProps {
  online: boolean;
  deployed: boolean;
  pingState: PingState;
  probeTasks: NodeProbeTaskSummary[];
  maxTasks: number;
}

interface ActiveTooltip {
  kind: 'ping' | 'loss';
  taskIndex: number;
  blockIndex: number;
  taskName: string;
  taskColor: string;
  point: ProbeBlockSample;
  anchorRect: DOMRect;
}

export function getLatencyTone(
  point: ProbeBlockSample,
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
  point: ProbeBlockSample,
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

function normalizeTaskBlocks(blocks: ProbeBlockSample[]): ProbeBlockSample[] {
  if (blocks.length >= BLOCK_COUNT) {
    return blocks.slice(-BLOCK_COUNT);
  }
  return [
    ...Array.from({ length: BLOCK_COUNT - blocks.length }, () => ({
      ts: 0,
      pingMs: null,
      lossPct: null,
      empty: true,
    })),
    ...blocks,
  ];
}

const EMPTY_BLOCKS: ProbeBlockSample[] = Array.from({ length: BLOCK_COUNT }, () => ({
  ts: 0,
  pingMs: null,
  lossPct: null,
  empty: true,
}));

export const LatencyLossBar: React.FC<LatencyLossBarProps> = ({
  online,
  deployed,
  pingState,
  probeTasks,
  maxTasks,
}) => {
  const [tooltip, setTooltip] = useState<ActiveTooltip | null>(null);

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

  // User set count to 0 -> hide latency/loss strips cleanly
  if (maxTasks <= 0) {
    return null;
  }

  const ready = deployed && pingState === 'ready' && probeTasks.length > 0;
  const visibleTasks = ready ? probeTasks.slice(0, maxTasks) : [];

  // Placeholder single row when unconfigured or still loading initial ping metrics
  if (!ready) {
    const isLoading = deployed && pingState === 'loading';
    return (
      <div className="pp-latloss-stack">
        <div className="pp-latloss-grid">
          <div className="pp-latloss-col">
            <div className="pp-latloss-head">
              <span className="pp-latloss-label">
                <Clock size={13} weight="regular" aria-hidden="true" />
                <span>延迟</span>
              </span>
              <span className="pp-latloss-readout pp-mono">
                <strong>{isLoading ? '…' : '—'}</strong>
              </span>
            </div>
            <div className="pp-cell-strip" aria-hidden="true">
              {EMPTY_BLOCKS.map((_, idx) => (
                <span key={`empty-ping-${idx}`} className="pp-cell pp-cell--offline" />
              ))}
            </div>
          </div>

          <div className="pp-latloss-col">
            <div className="pp-latloss-head">
              <span className="pp-latloss-label">
                <Plugs size={13} weight="regular" aria-hidden="true" />
                <span>丢包</span>
              </span>
              <span className="pp-latloss-readout pp-mono">
                <strong>{isLoading ? '…' : '—'}</strong>
              </span>
            </div>
            <div className="pp-cell-strip" aria-hidden="true">
              {EMPTY_BLOCKS.map((_, idx) => (
                <span key={`empty-loss-${idx}`} className="pp-cell pp-cell--offline" />
              ))}
            </div>
          </div>
        </div>
      </div>
    );
  }

  const activeTask = tooltip != null ? visibleTasks[tooltip.taskIndex] : undefined;
  const livePoint =
    tooltip != null && activeTask
      ? (normalizeTaskBlocks(activeTask.blocks)[tooltip.blockIndex] ?? tooltip.point)
      : tooltip?.point ?? null;

  const openTip = (
    kind: 'ping' | 'loss',
    taskIndex: number,
    blockIndex: number,
    task: NodeProbeTaskSummary,
    point: ProbeBlockSample,
    el: HTMLElement
  ) => {
    setTooltip({
      kind,
      taskIndex,
      blockIndex,
      taskName: task.name,
      taskColor: task.color,
      point,
      anchorRect: el.getBoundingClientRect(),
    });
  };

  return (
    <div className="pp-latloss-stack">
      {visibleTasks.map((task, tIdx) => {
        const normalizedBlocks = normalizeTaskBlocks(task.blocks);

        return (
          <div key={task.id} className="pp-latloss-grid">
            {/* Left Column: Probe Name + Latency Strip */}
            <div className="pp-latloss-col">
              <div className="pp-latloss-head">
                <span className="pp-latloss-label pp-latloss-label--probe" title={task.name}>
                  <i
                    className="pp-probe-dot"
                    style={{ backgroundColor: task.color }}
                    aria-hidden="true"
                  />
                  <span className="pp-probe-name">{task.name}</span>
                </span>
                <span className="pp-latloss-readout pp-mono">
                  {task.currentMs === null ? (
                    <strong>{online ? '超时' : '—'}</strong>
                  ) : (
                    <>
                      <strong>{task.currentMs}</strong>
                      <small>ms</small>
                    </>
                  )}
                </span>
              </div>

              <div
                className="pp-cell-strip"
                role="group"
                aria-label={`${task.name} 最近 ${BLOCK_COUNT} 次延迟采样`}
              >
                {normalizedBlocks.map((pt, bIdx) => {
                  const tone = getLatencyTone(pt, true);
                  const isHovered =
                    tooltip?.kind === 'ping' &&
                    tooltip.taskIndex === tIdx &&
                    tooltip.blockIndex === bIdx;
                  const valText = pt.empty
                    ? '无采样'
                    : pt.pingMs === null
                      ? '请求超时'
                      : `${pt.pingMs} ms`;
                  const label = `${task.name} ${formatSampleTime(pt.ts)} 延迟 ${valText}`;
                  return (
                    <span
                      key={`ping-${task.id}-${bIdx}`}
                      tabIndex={0}
                      role="img"
                      aria-label={label}
                      className={`pp-cell ${tone.cls} ${isHovered ? 'pp-cell--active' : ''}`}
                      onPointerEnter={(e) =>
                        openTip('ping', tIdx, bIdx, task, pt, e.currentTarget)
                      }
                      onPointerMove={(e) => {
                        if (
                          tooltip?.kind !== 'ping' ||
                          tooltip.taskIndex !== tIdx ||
                          tooltip.blockIndex !== bIdx
                        ) {
                          openTip('ping', tIdx, bIdx, task, pt, e.currentTarget);
                        }
                      }}
                      onPointerLeave={() =>
                        setTooltip((prev) =>
                          prev?.kind === 'ping' &&
                          prev.taskIndex === tIdx &&
                          prev.blockIndex === bIdx
                            ? null
                            : prev
                        )
                      }
                      onFocus={(e) => openTip('ping', tIdx, bIdx, task, pt, e.currentTarget)}
                      onBlur={() =>
                        setTooltip((prev) =>
                          prev?.kind === 'ping' &&
                          prev.taskIndex === tIdx &&
                          prev.blockIndex === bIdx
                            ? null
                            : prev
                        )
                      }
                    />
                  );
                })}
              </div>
            </div>

            {/* Right Column: Packet Loss Strip */}
            <div className="pp-latloss-col">
              <div className="pp-latloss-head">
                <span className="pp-latloss-label">
                  <Plugs size={12} weight="regular" aria-hidden="true" />
                  <span>丢包</span>
                </span>
                <span className="pp-latloss-readout pp-mono">
                  <strong>{task.lossPct.toFixed(1)}</strong>
                  <small>%</small>
                </span>
              </div>

              <div
                className="pp-cell-strip"
                role="group"
                aria-label={`${task.name} 最近 ${BLOCK_COUNT} 次丢包采样`}
              >
                {normalizedBlocks.map((pt, bIdx) => {
                  const tone = getLossTone(pt, true);
                  const isHovered =
                    tooltip?.kind === 'loss' &&
                    tooltip.taskIndex === tIdx &&
                    tooltip.blockIndex === bIdx;
                  const valText =
                    pt.empty || pt.lossPct === null ? '无采样' : `${pt.lossPct.toFixed(1)}%`;
                  const label = `${task.name} ${formatSampleTime(pt.ts)} 丢包 ${valText}`;
                  return (
                    <span
                      key={`loss-${task.id}-${bIdx}`}
                      tabIndex={0}
                      role="img"
                      aria-label={label}
                      className={`pp-cell ${tone.cls} ${isHovered ? 'pp-cell--active' : ''}`}
                      onPointerEnter={(e) =>
                        openTip('loss', tIdx, bIdx, task, pt, e.currentTarget)
                      }
                      onPointerMove={(e) => {
                        if (
                          tooltip?.kind !== 'loss' ||
                          tooltip.taskIndex !== tIdx ||
                          tooltip.blockIndex !== bIdx
                        ) {
                          openTip('loss', tIdx, bIdx, task, pt, e.currentTarget);
                        }
                      }}
                      onPointerLeave={() =>
                        setTooltip((prev) =>
                          prev?.kind === 'loss' &&
                          prev.taskIndex === tIdx &&
                          prev.blockIndex === bIdx
                            ? null
                            : prev
                        )
                      }
                      onFocus={(e) => openTip('loss', tIdx, bIdx, task, pt, e.currentTarget)}
                      onBlur={() =>
                        setTooltip((prev) =>
                          prev?.kind === 'loss' &&
                          prev.taskIndex === tIdx &&
                          prev.blockIndex === bIdx
                            ? null
                            : prev
                        )
                      }
                    />
                  );
                })}
              </div>
            </div>
          </div>
        );
      })}

      {tooltip &&
        livePoint &&
        typeof document !== 'undefined' &&
        createPortal(
          <InstantCellTooltip
            kind={tooltip.kind}
            taskName={tooltip.taskName}
            taskColor={tooltip.taskColor}
            point={livePoint}
            rect={tooltip.anchorRect}
          />,
          document.body
        )}
    </div>
  );
};

interface InstantCellTooltipProps {
  kind: 'ping' | 'loss';
  taskName: string;
  taskColor: string;
  point: ProbeBlockSample;
  rect: DOMRect;
}

const InstantCellTooltip: React.FC<InstantCellTooltipProps> = ({
  kind,
  taskName,
  taskColor,
  point,
  rect,
}) => {
  const rawCenterX = rect.left + rect.width / 2;
  const clampedX = Math.min(window.innerWidth - 110, Math.max(110, rawCenterX));
  const flipBelow = rect.top < 84;
  const topPx = flipBelow ? rect.bottom + 8 : rect.top - 8;

  const tone =
    kind === 'ping' ? getLatencyTone(point, true) : getLossTone(point, true);

  const metricLabel = kind === 'ping' ? '延迟' : '丢包';
  let metricValue: string;
  if (point.empty) {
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
      <div className="pp-cell-tooltip-probe">
        <i style={{ backgroundColor: taskColor }} aria-hidden="true" />
        <span>{taskName}</span>
      </div>
      <div className="pp-cell-tooltip-row">
        <span
          className="pp-cell-tooltip-dot"
          style={{ backgroundColor: tone.hex }}
          aria-hidden="true"
        />
        <span className="pp-cell-tooltip-name">{metricLabel}</span>
        <strong className="pp-cell-tooltip-val pp-mono">{metricValue}</strong>
      </div>
      {point.ts > 0 && (
        <div className="pp-cell-tooltip-time pp-mono">{formatSampleTime(point.ts)}</div>
      )}
    </div>
  );
};
