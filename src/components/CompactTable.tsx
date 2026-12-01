import React, { useMemo, useState } from 'react';
import { ArrowDown, ArrowUp } from '@phosphor-icons/react';
import type { ProbeNode } from '../types';
import {
  formatBytes,
  formatNodeStatusBadge,
  formatRate,
  osName,
  splitRemarkTags,
} from '../utils/format';
import { PlasmaSurface } from './PlasmaSurface';

interface CompactTableProps {
  nodes: ProbeNode[];
  liteMode: boolean;
  loggedIn?: boolean;
  onSelect: (node: ProbeNode) => void;
}

type SortKey = 'order' | 'name' | 'cpu' | 'mem' | 'netRx' | 'pingMs' | 'uptime';

export const CompactTable: React.FC<CompactTableProps> = ({
  nodes,
  liteMode,
  loggedIn = false,
  onSelect,
}) => {
  const [sortKey, setSortKey] = useState<SortKey>('order');
  const [asc, setAsc] = useState(true);

  const sorted = useMemo(() => {
    const copy = [...nodes];
    copy.sort((a, b) => {
      let diff = 0;
      if (sortKey === 'order') diff = a.sort - b.sort || a.numId - b.numId;
      else if (sortKey === 'name') diff = a.name.localeCompare(b.name);
      else if (sortKey === 'cpu') diff = a.cpu - b.cpu;
      else if (sortKey === 'mem')
        diff = a.memUsed / Math.max(1, a.memTotal) - b.memUsed / Math.max(1, b.memTotal);
      else if (sortKey === 'netRx') diff = a.netRx + a.netTx - (b.netRx + b.netTx);
      else if (sortKey === 'pingMs') diff = (a.pingMs ?? 99999) - (b.pingMs ?? 99999);
      else if (sortKey === 'uptime') diff = a.uptime - b.uptime;
      return asc ? diff : -diff;
    });
    return copy;
  }, [nodes, sortKey, asc]);

  const toggleSort = (key: SortKey) => {
    if (sortKey === key) setAsc((v) => !v);
    else {
      setSortKey(key);
      setAsc(key === 'order' || key === 'name' || key === 'pingMs');
    }
  };

  const renderSortIcon = (key: SortKey) => {
    if (sortKey !== key) return null;
    return asc ? (
      <ArrowUp size={12} aria-hidden="true" />
    ) : (
      <ArrowDown size={12} aria-hidden="true" />
    );
  };

  return (
    <PlasmaSurface
      as="section"
      liteMode={liteMode}
      fuse={false}
      lean={false}
      radius={26}
      className="pp-table-shell"
      plateClassName="pp-table-plate"
    >
      <div
        tabIndex={0}
        role="region"
        aria-labelledby="pp-probe-table-caption"
        className="pp-table-wrapper"
      >
        <table className="pp-table">
          <caption id="pp-probe-table-caption" className="pp-sr-only">
            服务器探针实时监控紧凑数据表
          </caption>
          <thead>
            <tr>
              <th scope="col">
                <button type="button" className="pp-th-btn" onClick={() => toggleSort('name')}>
                  <span>节点名称</span>
                  {renderSortIcon('name')}
                </button>
              </th>
              <th scope="col">系统架构</th>
              <th scope="col">
                <button type="button" className="pp-th-btn" onClick={() => toggleSort('cpu')}>
                  <span>CPU</span>
                  {renderSortIcon('cpu')}
                </button>
              </th>
              <th scope="col">
                <button type="button" className="pp-th-btn" onClick={() => toggleSort('mem')}>
                  <span>内存</span>
                  {renderSortIcon('mem')}
                </button>
              </th>
              <th scope="col">
                <button type="button" className="pp-th-btn" onClick={() => toggleSort('netRx')}>
                  <span>实时上下行</span>
                  {renderSortIcon('netRx')}
                </button>
              </th>
              <th scope="col">周期流量</th>
              <th scope="col">
                <button type="button" className="pp-th-btn" onClick={() => toggleSort('pingMs')}>
                  <span>延迟 / 丢包</span>
                  {renderSortIcon('pingMs')}
                </button>
              </th>
              <th scope="col">
                <button type="button" className="pp-th-btn" onClick={() => toggleSort('uptime')}>
                  <span>状态</span>
                  {renderSortIcon('uptime')}
                </button>
              </th>
            </tr>
          </thead>
          <tbody>
            {sorted.map((node) => {
              const memPct = node.memTotal > 0 ? (node.memUsed / node.memTotal) * 100 : 0;
              const statusInfo = formatNodeStatusBadge(node);
              const { severity: sev } = statusInfo;
              const publicTags = splitRemarkTags(node.publicRemark);
              const adminTags = loggedIn ? splitRemarkTags(node.privateRemark) : [];
              return (
                <tr
                  key={node.id}
                  className={`pp-tr pp-tr--${sev}`}
                  onClick={() => onSelect(node)}
                >
                  <th scope="row">
                    <div className="pp-row-node">
                      <span className={`pp-status-dot pp-status-dot--${sev}`} aria-hidden="true" />
                      {node.country && (
                        <span className="pp-region-tag pp-mono">{node.country}</span>
                      )}
                      <span className="pp-row-name">{node.name}</span>
                      {(publicTags.length > 0 || adminTags.length > 0) && (
                        <span className="pp-remark-tags pp-remark-tags--inline">
                          {publicTags.map((tag, idx) => (
                            <span key={`pub-${idx}-${tag}`} className="pp-remark-tag">
                              {tag}
                            </span>
                          ))}
                          {adminTags.map((tag, idx) => (
                            <span
                              key={`adm-${idx}-${tag}`}
                              className="pp-remark-tag pp-remark-tag--admin"
                            >
                              {tag}
                            </span>
                          ))}
                        </span>
                      )}
                    </div>
                  </th>
                  <td className="pp-mono pp-td-muted">
                    {node.deployed ? `${osName(node.os)} · ${node.arch}` : '未接入'}
                  </td>
                  <td className="pp-mono">
                    {node.hasMetrics ? `${node.cpu.toFixed(1)}%` : '—'}
                  </td>
                  <td className="pp-mono">
                    {node.hasMetrics
                      ? `${memPct.toFixed(0)}% (${formatBytes(node.memUsed, 1)})`
                      : '—'}
                  </td>
                  <td className="pp-mono">
                    {node.online && node.hasMetrics ? (
                      <>
                        <em className="pp-dir-up">↑</em> {formatRate(node.netTx)}{' '}
                        <em className="pp-dir-down">↓</em> {formatRate(node.netRx)}
                      </>
                    ) : (
                      '—'
                    )}
                  </td>
                  <td className="pp-mono">
                    {node.deployed
                      ? `${formatBytes(node.monthUsed, 1, node.trafficBase)}${
                          node.trafficLimit > 0
                            ? ` / ${formatBytes(node.trafficLimit, 0, node.trafficBase)}`
                            : ''
                        }`
                      : '—'}
                  </td>
                  <td className="pp-mono">
                    {node.pingMs != null ? `${node.pingMs} ms` : '—'}
                    {node.packetLoss != null && node.packetLoss > 0
                      ? ` · ${node.packetLoss.toFixed(1)}%`
                      : ''}
                  </td>
                  <td className="pp-mono">{statusInfo.label}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </PlasmaSurface>
  );
};
