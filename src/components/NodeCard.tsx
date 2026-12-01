import React, { useRef, useState } from 'react';
import type { Offset } from '@cruxgarden/plasma-ui';
import type { ProbeNode } from '../types';
import {
  formatBytesCompact,
  formatExpiryBadge,
  formatNodeStatusBadge,
  formatPair,
  formatRate,
  osName,
  splitRemarkTags,
} from '../utils/format';
import { PlasmaSurface } from './PlasmaSurface';
import { LatencyLossBar } from './LatencyLossBar';

interface NodeCardProps {
  node: ProbeNode;
  liteMode: boolean;
  fuse: boolean;
  loggedIn?: boolean;
  maxPingTasks?: number;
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
  loggedIn = false,
  maxPingTasks = 3,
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
  const statusInfo = formatNodeStatusBadge(node);
  const { severity } = statusInfo;
  const expiry = formatExpiryBadge(node.expiresIn);

  const quotaOverWarn =
    node.trafficLimit > 0 && node.monthUsed / node.trafficLimit >= 0.85;

  const surfaceTint =
    severity === 'critical'
      ? '#c26a1b'
      : severity === 'offline'
        ? '#7f1d1d'
        : undefined;
  const surfaceOpacity =
    severity === 'critical' ? 0.34 : severity === 'offline' ? 0.42 : undefined;

  const barToneClass = (pct: number) => {
    if (!node.online || !node.hasMetrics) return 'pp-meter-fill pp-meter-fill--offline';
    if (pct >= 85) return 'pp-meter-fill pp-meter-fill--crit';
    if (pct >= 72) return 'pp-meter-fill pp-meter-fill--warn';
    return 'pp-meter-fill';
  };

  const specParts = node.deployed
    ? [
        osName(node.os),
        node.virt ? node.virt.toUpperCase() : '',
        node.arch,
        node.cores > 0 ? `${node.cores}C` : '',
      ].filter(Boolean)
    : [];

  const publicTags = splitRemarkTags(node.publicRemark);
  const adminTags = loggedIn ? splitRemarkTags(node.privateRemark) : [];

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
      ariaLabel={`${node.name} 节点详情`}
    >
      <header className="pp-node-head">
        <div className="pp-node-head-top">
          <div className="pp-node-ident">
            <span
              className={`pp-status-dot pp-status-dot--${severity}`}
              title={statusInfo.detail}
              aria-hidden="true"
            />
            {node.country && <span className="pp-region-tag pp-mono">{node.country}</span>}
            <h3 className="pp-node-title" title={node.name}>
              {node.name}
            </h3>
          </div>

          <div className="pp-node-meta">
            {showJoinStatus && (
              <span className={`pp-join-chip ${joined ? 'pp-join-chip--joined' : ''}`}>
                {joined ? 'Joined' : 'Standalone'}
              </span>
            )}
            <span
              className={`pp-uptime pp-mono pp-uptime--${severity}`}
              title={statusInfo.detail}
            >
              {statusInfo.label}
            </span>
          </div>
        </div>

        <div className="pp-node-subline">
          <span className="pp-spec-text" title={node.os ? `${node.os} (${node.arch})` : undefined}>
            {specParts.length > 0 ? specParts.join(' · ') : '尚未上报硬件规格'}
          </span>

          {expiry && (
            <span
              className={`pp-expiry-chip pp-mono ${
                expiry.expired
                  ? 'pp-expiry-chip--expired'
                  : expiry.urgent
                    ? 'pp-expiry-chip--urgent'
                    : ''
              }`}
              title={node.expiresAt ? `到期日期 ${node.expiresAt}（${expiry.text}）` : expiry.text}
            >
              {expiry.shortText}
            </span>
          )}
        </div>

        {(publicTags.length > 0 || adminTags.length > 0) && (
          <div className="pp-remark-tags">
            {publicTags.map((tag, idx) => (
              <span key={`pub-${idx}-${tag}`} className="pp-remark-tag" title={tag}>
                {tag}
              </span>
            ))}
            {adminTags.map((tag, idx) => (
              <span
                key={`adm-${idx}-${tag}`}
                className="pp-remark-tag pp-remark-tag--admin"
                title={tag}
              >
                {tag}
              </span>
            ))}
          </div>
        )}
      </header>

      {!node.deployed && !node.online ? (
        <div className="pp-meters-placeholder">
          <span>节点尚未接入 Agent，完成部署上报后自动展示实时负载</span>
        </div>
      ) : node.online && !node.hasMetrics ? (
        <div className="pp-meters-placeholder pp-meters-placeholder--pending">
          <span>Agent 已建立连接，正在等待首帧资源采样上报…</span>
        </div>
      ) : (
        <div className="pp-meters">
          <div className="pp-meter-row">
            <span className="pp-meter-label">CPU</span>
            <div className="pp-meter-track" aria-hidden="true">
              <div
                className={barToneClass(node.cpu)}
                style={{
                  width: node.hasMetrics ? `${Math.min(100, Math.max(2, node.cpu))}%` : '0%',
                }}
              />
            </div>
            <span className="pp-meter-val pp-mono">
              {node.hasMetrics ? `${node.cpu.toFixed(0)}%` : '—'}
            </span>
          </div>

          <div className="pp-meter-row">
            <span className="pp-meter-label">MEM</span>
            <div className="pp-meter-track" aria-hidden="true">
              <div
                className={barToneClass(memPct)}
                style={{
                  width: node.hasMetrics ? `${Math.min(100, Math.max(2, memPct))}%` : '0%',
                }}
              />
            </div>
            <span className="pp-meter-val pp-meter-val--wide pp-mono">
              {node.hasMetrics ? (
                <>
                  {memPct.toFixed(0)}%
                  <small> · {formatPair(node.memUsed, node.memTotal, 1024)}</small>
                </>
              ) : (
                <small>{formatBytesCompact(node.memTotal, 1024)}</small>
              )}
            </span>
          </div>

          <div className="pp-meter-row">
            <span className="pp-meter-label">DISK</span>
            <div className="pp-meter-track" aria-hidden="true">
              <div
                className={barToneClass(diskPct)}
                style={{
                  width: node.hasMetrics ? `${Math.min(100, Math.max(2, diskPct))}%` : '0%',
                }}
              />
            </div>
            <span className="pp-meter-val pp-meter-val--wide pp-mono">
              {node.hasMetrics ? (
                <>
                  {diskPct.toFixed(0)}%
                  <small> · {formatPair(node.diskUsed, node.diskTotal, 1024)}</small>
                </>
              ) : (
                <small>{formatBytesCompact(node.diskTotal, 1024)}</small>
              )}
            </span>
          </div>
        </div>
      )}

      <LatencyLossBar
        online={node.online}
        deployed={node.deployed}
        pingState={node.pingState}
        probeTasks={node.probeTasks}
        maxTasks={maxPingTasks}
      />

      <footer className="pp-node-foot">
        <div className="pp-rates pp-mono">
          <span>
            <em className="pp-dir-up">↑</em>{' '}
            {node.online && node.hasMetrics ? formatRate(node.netTx) : '—'}
          </span>
          <span className="pp-sep">·</span>
          <span>
            <em className="pp-dir-down">↓</em>{' '}
            {node.online && node.hasMetrics ? formatRate(node.netRx) : '—'}
          </span>
        </div>

        <div className="pp-foot-right">
          <span
            className={`pp-quota-pill pp-mono ${quotaOverWarn ? 'pp-quota-pill--urgent' : ''}`}
            title={
              node.trafficLimit > 0
                ? `计费周期已用 ${formatBytesCompact(node.monthUsed, node.trafficBase)} / 限额 ${formatBytesCompact(node.trafficLimit, node.trafficBase)}`
                : '累计统计流量'
            }
          >
            {node.deployed
              ? `${formatBytesCompact(node.monthUsed, node.trafficBase)}${
                  node.trafficLimit > 0
                    ? ` / ${formatBytesCompact(node.trafficLimit, node.trafficBase)}`
                    : ''
                }`
              : '—'}
          </span>
        </div>
      </footer>
    </PlasmaSurface>
  );
};
