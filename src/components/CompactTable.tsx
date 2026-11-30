import React, { useMemo, useState } from 'react';
import { ArrowDown, ArrowUp } from '@phosphor-icons/react';
import type { ProbeNode } from '../types';
import {
  formatBytes,
  formatRate,
  formatUptimeCompact,
  getNodeSeverity,
} from '../utils/format';
import { PlasmaSurface } from './PlasmaSurface';

interface CompactTableProps {
  nodes: ProbeNode[];
  liteMode: boolean;
  onSelect: (node: ProbeNode) => void;
}

type SortKey = 'name' | 'cpu' | 'mem' | 'netRx' | 'pingMs' | 'uptime';

export const CompactTable: React.FC<CompactTableProps> = ({ nodes, liteMode, onSelect }) => {
  const [sortKey, setSortKey] = useState<SortKey>('name');
  const [asc, setAsc] = useState(true);

  const sorted = useMemo(() => {
    const copy = [...nodes];
    copy.sort((a, b) => {
      let diff = 0;
      if (sortKey === 'name') diff = `${a.region}-${a.name}`.localeCompare(`${b.region}-${b.name}`);
      else if (sortKey === 'cpu') diff = a.cpu - b.cpu;
      else if (sortKey === 'mem')
        diff = a.memUsed / Math.max(1, a.memTotal) - b.memUsed / Math.max(1, b.memTotal);
      else if (sortKey === 'netRx') diff = a.netRx + a.netTx - (b.netRx + b.netTx);
      else if (sortKey === 'pingMs') diff = a.pingMs - b.pingMs;
      else if (sortKey === 'uptime') diff = a.uptime - b.uptime;
      return asc ? diff : -diff;
    });
    return copy;
  }, [nodes, sortKey, asc]);

  const toggleSort = (key: SortKey) => {
    if (sortKey === key) setAsc((v) => !v);
    else {
      setSortKey(key);
      setAsc(key === 'name' || key === 'pingMs');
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
                  <span>节点 / 地域</span>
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
              <th scope="col">累计流量</th>
              <th scope="col">
                <button type="button" className="pp-th-btn" onClick={() => toggleSort('pingMs')}>
                  <span>延迟</span>
                  {renderSortIcon('pingMs')}
                </button>
              </th>
              <th scope="col">
                <button type="button" className="pp-th-btn" onClick={() => toggleSort('uptime')}>
                  <span>在线</span>
                  {renderSortIcon('uptime')}
                </button>
              </th>
            </tr>
          </thead>
          <tbody>
            {sorted.map((node) => {
              const memPct = node.memTotal > 0 ? (node.memUsed / node.memTotal) * 100 : 0;
              const sev = getNodeSeverity(node.online, node.cpu, memPct);
              return (
                <tr
                  key={node.id}
                  className={`pp-tr pp-tr--${sev}`}
                  onClick={() => onSelect(node)}
                >
                  <th scope="row">
                    <div className="pp-row-node">
                      <span className={`pp-status-dot pp-status-dot--${sev}`} aria-hidden="true" />
                      <span className="pp-region-tag pp-mono">{node.region}</span>
                      <span className="pp-row-name">{node.name}</span>
                    </div>
                  </th>
                  <td className="pp-mono pp-td-muted">
                    {node.os} · {node.arch}
                  </td>
                  <td className="pp-mono">{node.cpu.toFixed(1)}%</td>
                  <td className="pp-mono">
                    {memPct.toFixed(0)}% ({formatBytes(node.memUsed, 1)})
                  </td>
                  <td className="pp-mono">
                    <em className="pp-dir-up">↑</em> {formatRate(node.netTx)}{' '}
                    <em className="pp-dir-down">↓</em> {formatRate(node.netRx)}
                  </td>
                  <td className="pp-mono">
                    {formatBytes(node.netRxTotal + node.netTxTotal, 1)}
                  </td>
                  <td className="pp-mono">{node.pingMs} ms</td>
                  <td className="pp-mono">{formatUptimeCompact(node.uptime)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </PlasmaSurface>
  );
};
