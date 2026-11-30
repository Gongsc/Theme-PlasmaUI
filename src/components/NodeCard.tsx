import React, { useRef, useState } from 'react';
import type { Offset } from '@cruxgarden/plasma-ui';
import type { ProbeNode } from '../types';
import {
  formatBytesCompact,
  formatExpiryDays,
  formatRate,
  formatUptimeCompact,
  getNodeSeverity,
} from '../utils/format';
import { PlasmaSurface } from './PlasmaSurface';
import { Sparkline } from './Sparkline';

interface NodeCardProps {
  node: ProbeNode;
  liteMode: boolean;
  fuse: boolean;
  draggable?: boolean;
  bounds?: React.RefObject<HTMLElement | null>;
  group?: string;
  offset?: Offset;
  onDragEnd?: (id: string, offset: Offset) => void;
  onSelect: (node: ProbeNode) => void;
  showJoinStatus?: boolean;
}

export const NodeCard: React.FC<NodeCardProps> = ({
  node,
  liteMode,
  fuse,
  draggable = false,
  bounds,
  group,
  offset,
  onDragEnd,
  onSelect,
  showJoinStatus = false,
}) => {
  const [joined, setJoined] = useState(false);
  const draggedRef = useRef(false);

  const memPct = node.memTotal > 0 ? (node.memUsed / node.memTotal) * 100 : 0;
  const diskPct = node.diskTotal > 0 ? (node.diskUsed / node.diskTotal) * 100 : 0;
  const severity = getNodeSeverity(node.online, node.cpu, memPct);
  const expiry = formatExpiryDays(node.expireAt);
  const totalTraffic = node.netRxTotal + node.netTxTotal;

  const surfaceTint =
    severity === 'critical'
      ? '#c26a1b'
      : severity === 'offline'
        ? '#7f1d1d'
        : undefined;
  const surfaceOpacity =
    severity === 'critical' ? 0.34 : severity === 'offline' ? 0.42 : undefined;

  const barToneClass = (pct: number) => {
    if (!node.online) return 'pp-meter-fill pp-meter-fill--offline';
    if (pct >= 85) return 'pp-meter-fill pp-meter-fill--crit';
    if (pct >= 72) return 'pp-meter-fill pp-meter-fill--warn';
    return 'pp-meter-fill';
  };

  const sparkColor =
    severity === 'critical'
      ? '#fbbf24'
      : severity === 'offline'
        ? '#f87171'
        : 'var(--pp-accent)';

  const handleClick = () => {
    if (draggedRef.current) {
      draggedRef.current = false;
      return;
    }
    onSelect(node);
  };

  return (
    <PlasmaSurface
      as="article"
      liteMode={liteMode}
      fuse={fuse}
      lean={draggable ? 8 : 5}
      radius={26}
      tint={surfaceTint}
      opacity={surfaceOpacity}
      draggable={draggable}
      bounds={bounds}
      group={group}
      offset={offset}
      onDragEnd={(nextOffset) => {
        if (
          Math.abs(nextOffset.x - (offset?.x ?? 0)) > 3 ||
          Math.abs(nextOffset.y - (offset?.y ?? 0)) > 3
        ) {
          draggedRef.current = true;
          window.setTimeout(() => {
            draggedRef.current = false;
          }, 120);
        }
        onDragEnd?.(node.id, nextOffset);
      }}
      onJoinChange={setJoined}
      onClick={handleClick}
      className={`pp-node-card pp-node-card--${severity}`}
      plateClassName={`pp-node-plate pp-node-plate--${severity}`}
      ariaLabel={`${node.region} ${node.name} 节点详情`}
    >
      <header className="pp-node-head">
        <div className="pp-node-ident">
          <span
            className={`pp-status-dot pp-status-dot--${severity}`}
            title={node.online ? '在线' : '离线'}
            aria-hidden="true"
          />
          <span className="pp-region-tag pp-mono">{node.region}</span>
          <h3 className="pp-node-title">{node.name}</h3>
        </div>

        <div className="pp-node-meta">
          {showJoinStatus ? (
            <span className={`pp-join-chip ${joined ? 'pp-join-chip--joined' : ''}`}>
              {joined ? 'Joined' : 'Standalone'}
            </span>
          ) : (
            <span className="pp-spec-chip">
              {node.os} · {node.arch}
            </span>
          )}
          <span className="pp-uptime pp-mono">{formatUptimeCompact(node.uptime)}</span>
        </div>
      </header>

      <div className="pp-meters">
        <div className="pp-meter-row">
          <span className="pp-meter-label">CPU</span>
          <div className="pp-meter-track" aria-hidden="true">
            <div
              className={barToneClass(node.cpu)}
              style={{ width: `${Math.min(100, Math.max(2, node.cpu))}%` }}
            />
          </div>
          <span className="pp-meter-val pp-mono">{node.cpu.toFixed(0)}%</span>
        </div>

        <div className="pp-meter-row">
          <span className="pp-meter-label">MEM</span>
          <div className="pp-meter-track" aria-hidden="true">
            <div
              className={barToneClass(memPct)}
              style={{ width: `${Math.min(100, Math.max(2, memPct))}%` }}
            />
          </div>
          <span className="pp-meter-val pp-meter-val--wide pp-mono">
            {memPct.toFixed(0)}%
            <small>
              {' · '}
              {(node.memUsed / 1024 ** 3).toFixed(1)}/{(node.memTotal / 1024 ** 3).toFixed(0)}G
            </small>
          </span>
        </div>

        <div className="pp-meter-row">
          <span className="pp-meter-label">DISK</span>
          <div className="pp-meter-track" aria-hidden="true">
            <div
              className={barToneClass(diskPct)}
              style={{ width: `${Math.min(100, Math.max(2, diskPct))}%` }}
            />
          </div>
          <span className="pp-meter-val pp-mono">{diskPct.toFixed(0)}%</span>
        </div>
      </div>

      <footer className="pp-node-foot">
        <div className="pp-rates pp-mono">
          <span>
            <em className="pp-dir-up">↑</em> {formatRate(node.netTx)}
          </span>
          <span className="pp-sep">·</span>
          <span>
            <em className="pp-dir-down">↓</em> {formatRate(node.netRx)}
          </span>
        </div>

        <div className="pp-foot-right">
          <div className="pp-ping-box">
            <Sparkline points={node.pingHistory} color={sparkColor} width={38} height={14} />
            <span className="pp-ping-ms pp-mono">{node.pingMs}ms</span>
          </div>

          <span
            className={`pp-quota-pill pp-mono ${expiry?.urgent ? 'pp-quota-pill--urgent' : ''}`}
          >
            {formatBytesCompact(totalTraffic)}
            {node.trafficLimit ? `/${formatBytesCompact(node.trafficLimit)}` : ''}
            {expiry ? `·${expiry.text}` : ''}
          </span>
        </div>
      </footer>
    </PlasmaSurface>
  );
};
