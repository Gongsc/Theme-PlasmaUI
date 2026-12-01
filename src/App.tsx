import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { PlasmaProvider, usePlasmaRuntime, type Offset } from '@cruxgarden/plasma-ui';
import {
  ArrowClockwise,
  ArrowsInCardinal,
  ArrowsOutCardinal,
  GridFour,
  MagnifyingGlass,
  WarningCircle,
} from '@phosphor-icons/react';
import type {
  LayoutMode,
  PlasmaShaderParams,
  PresetKey,
  ProbeNode,
  RenderEngineMode,
  SiteInfo,
  ThemeCustomConfig,
  WsConnectionState,
} from './types';
import { PRESET_ORDER, PRESETS } from './presets';
import {
  bootstrapMonitorApp,
  DEFAULT_THEME_CONFIG,
  extractNodeGroups,
  hydrateNodesPingSummary,
  saveSiteThemeConfig,
  subscribeLiveSnapshots,
} from './services/monitorApi';
import { Navbar } from './components/Navbar';
import { KpiStrip } from './components/KpiStrip';
import { NodeCard } from './components/NodeCard';
import { CompactTable } from './components/CompactTable';
import { NodeDetailDialog } from './components/NodeDetailDialog';

const STORAGE_PRESET_KEY = 'plasmaprobe:preset';
const STORAGE_LAYOUT_KEY = 'plasmaprobe:layout';
const STORAGE_SUMMARY_KEY = 'plasmaprobe:show-summary';
const STORAGE_MAX_PING_KEY = 'plasmaprobe:max-ping-tasks';
const STORAGE_OFFSETS_KEY = 'plasmaprobe:stage-offsets';

function readInitialPreset(fallback: PresetKey): PresetKey {
  const params = new URLSearchParams(window.location.search);
  const fromQuery = params.get('preset')?.toLowerCase() as PresetKey | undefined;
  if (fromQuery && PRESET_ORDER.includes(fromQuery)) return fromQuery;

  const fromHash = window.location.hash.replace('#', '').toLowerCase() as PresetKey;
  if (fromHash && PRESET_ORDER.includes(fromHash)) return fromHash;

  try {
    const saved = localStorage.getItem(STORAGE_PRESET_KEY) as PresetKey | null;
    if (saved && PRESET_ORDER.includes(saved)) return saved;
  } catch {
    // Ignore storage error
  }
  return fallback;
}

function parseRouteNodeId(pathname: string): string | null {
  const m = /^\/node\/([^/?#]+)\/?$/.exec(pathname);
  return m ? decodeURIComponent(m[1]) : null;
}

const CanvasPulseListener: React.FC = () => {
  const runtime = usePlasmaRuntime();

  useEffect(() => {
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as HTMLElement | null;
      if (!target) return;
      if (
        target.closest(
          'button, a, input, dialog, article, header, aside, table, .pp-node-card, .pp-kpi-card'
        )
      ) {
        return;
      }
      runtime.pulse(e.clientX, e.clientY, 0.42);
    };
    window.addEventListener('pointerdown', onPointerDown, { passive: true });
    return () => window.removeEventListener('pointerdown', onPointerDown);
  }, [runtime]);

  return null;
};

export const App: React.FC = () => {
  const [site, setSite] = useState<SiteInfo>({
    siteName: 'PlasmaProbe',
    version: '',
    loggedIn: false,
    publicEnabled: true,
    retentionDays: 7,
    isLiveDemo: true,
  });
  const [themeCfg, setThemeCfg] = useState<ThemeCustomConfig>(DEFAULT_THEME_CONFIG);
  const [bootLoading, setBootLoading] = useState<boolean>(true);
  const [bootError, setBootError] = useState<string | null>(null);
  const [bootSeq, setBootSeq] = useState<number>(0);

  const [presetKey, setPresetKey] = useState<PresetKey>(() => readInitialPreset('lumen'));
  const [shaderParams, setShaderParams] = useState<PlasmaShaderParams>(
    () => ({ ...PRESETS[readInitialPreset('lumen')].shader })
  );
  const [layoutMode, setLayoutMode] = useState<LayoutMode>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_LAYOUT_KEY) as LayoutMode | null;
      if (saved && ['cluster', 'grid', 'compact', 'stage'].includes(saved)) return saved;
    } catch {
      // Ignore
    }
    return 'cluster';
  });
  const [showSummary, setShowSummary] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_SUMMARY_KEY);
      if (saved === 'true') return true;
      if (saved === 'false') return false;
    } catch {
      // Ignore
    }
    return true;
  });
  const [maxPingTasks, setMaxPingTasks] = useState<number>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_MAX_PING_KEY);
      if (raw !== null) {
        const parsed = Number(raw);
        if (Number.isFinite(parsed) && parsed >= 0 && parsed <= 20) {
          return Math.trunc(parsed);
        }
      }
    } catch {
      // Ignore
    }
    return DEFAULT_THEME_CONFIG.max_ping_tasks;
  });
  const [renderEngine, setRenderEngine] = useState<RenderEngineMode>('auto');
  const [isNarrowScreen, setIsNarrowScreen] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth < 768 : false
  );

  const [nodes, setNodes] = useState<ProbeNode[]>([]);
  const nodesRef = useRef<ProbeNode[]>(nodes);
  nodesRef.current = nodes;

  const [wsState, setWsState] = useState<WsConnectionState>('demo');
  // `null` = 全部, `""` = 未分组, non-empty string = operator `node.group`
  const [groupFilter, setGroupFilter] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(() =>
    typeof window !== 'undefined' ? parseRouteNodeId(window.location.pathname) : null
  );

  const stageRef = useRef<HTMLDivElement>(null);
  const [stageOffsets, setStageOffsets] = useState<Record<string, Offset>>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_OFFSETS_KEY);
      return raw ? (JSON.parse(raw) as Record<string, Offset>) : {};
    } catch {
      return {};
    }
  });

  // Track viewport width for automatic 60fps Lite Glass mobile fallback
  useEffect(() => {
    const mq = window.matchMedia('(max-width: 767px)');
    const update = () => setIsNarrowScreen(mq.matches);
    update();
    mq.addEventListener('change', update);
    return () => mq.removeEventListener('change', update);
  }, []);

  // Sync browser back/forward navigation with `/node/{id}` client route
  useEffect(() => {
    const onPopState = () => {
      setSelectedNodeId(parseRouteNodeId(window.location.pathname));
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const navigateToNode = useCallback((nodeId: string | null) => {
    setSelectedNodeId(nodeId);
    const search = window.location.search;
    const targetPath = nodeId ? `/node/${encodeURIComponent(nodeId)}` : '/';
    if (window.location.pathname !== targetPath) {
      window.history.pushState(null, '', `${targetPath}${search}`);
    }
  }, []);

  // Bootstrap `/api/me`, `/api/themes/plasma-probe/config`, `/api/nodes`, and `/api/ws?gzip`
  useEffect(() => {
    let cleanupWs: (() => void) | undefined;
    let cancelled = false;

    setBootLoading(true);
    setBootError(null);

    (async () => {
      const res = await bootstrapMonitorApp();
      if (cancelled) return;

      if (res.redirectToAdmin) {
        window.location.replace('/admin/');
        return;
      }

      setSite(res.site);
      setThemeCfg(res.config);
      setRenderEngine(res.config.render_engine);

      const hasUrlOrSavedPreset =
        new URLSearchParams(window.location.search).has('preset') ||
        Boolean(window.location.hash) ||
        Boolean(localStorage.getItem(STORAGE_PRESET_KEY));
      if (!hasUrlOrSavedPreset || !res.config.allow_visitor_switch) {
        setPresetKey(res.config.default_preset);
        setShaderParams({ ...PRESETS[res.config.default_preset].shader });
      }

      if (!localStorage.getItem(STORAGE_LAYOUT_KEY)) {
        setLayoutMode(res.config.default_layout);
      }
      if (localStorage.getItem(STORAGE_SUMMARY_KEY) === null) {
        setShowSummary(res.config.show_summary);
      }
      if (localStorage.getItem(STORAGE_MAX_PING_KEY) === null) {
        setMaxPingTasks(res.config.max_ping_tasks);
      }

      setBootLoading(false);

      if (res.error) {
        setBootError(res.error);
        return;
      }

      setNodes(res.nodes);
      cleanupWs = subscribeLiveSnapshots(res.site.isLiveDemo, setNodes, setWsState);
    })();

    return () => {
      cancelled = true;
      cleanupWs?.();
    };
  }, [bootSeq]);

  // Hydrate 18-block latency & packet-loss bars on real Monitor Hub deployments:
  // 1) Immediately hydrate any deployed node still in `pingState === 'loading'`
  // 2) Refresh all deployed nodes every 60s while page is visible
  const pendingPingKey = useMemo(() => {
    if (site.isLiveDemo) return '';
    return nodes
      .filter((n) => n.deployed && n.pingState === 'loading')
      .map((n) => n.id)
      .join(',');
  }, [site.isLiveDemo, nodes]);

  const applyPingPatch = useCallback(
    (
      nodeId: string,
      patch: Pick<ProbeNode, 'pingState' | 'pingMs' | 'packetLoss' | 'pingHistory' | 'probeTasks'>
    ) => {
      setNodes((prev) => prev.map((n) => (n.id === nodeId ? { ...n, ...patch } : n)));
    },
    []
  );

  useEffect(() => {
    if (site.isLiveDemo || !pendingPingKey) return;
    const signal = { cancelled: false };
    const targets = pendingPingKey.split(',').map((id) => ({
      id,
      retentionDays: site.retentionDays,
    }));
    void hydrateNodesPingSummary(targets, signal, applyPingPatch);
    return () => {
      signal.cancelled = true;
    };
  }, [site.isLiveDemo, site.retentionDays, pendingPingKey, applyPingPatch]);

  useEffect(() => {
    if (site.isLiveDemo) return;
    const signal = { cancelled: false };

    const refreshAll = () => {
      if (document.hidden) return;
      const targets = nodesRef.current
        .filter((n) => n.deployed)
        .map((n) => ({ id: n.id, retentionDays: site.retentionDays }));
      if (targets.length > 0) {
        void hydrateNodesPingSummary(targets, signal, applyPingPatch);
      }
    };

    const timer = window.setInterval(refreshAll, 60000);
    return () => {
      signal.cancelled = true;
      window.clearInterval(timer);
    };
  }, [site.isLiveDemo, site.retentionDays, applyPingPatch]);

  // Sync CSS variables on document root whenever preset changes
  useEffect(() => {
    const tokens = PRESETS[presetKey].tokens;
    const root = document.documentElement;
    root.style.setProperty('--pp-bg', tokens.bg);
    root.style.setProperty('--pp-bg-secondary', tokens.bgSecondary);
    root.style.setProperty('--pp-contour-stroke', tokens.contourStroke);
    root.style.setProperty('--pp-plate', tokens.plate);
    root.style.setProperty('--pp-plate-hover', tokens.plateHover);
    root.style.setProperty('--pp-plate-border', tokens.plateBorder);
    root.style.setProperty('--pp-accent', tokens.accent);
    root.style.setProperty('--pp-accent-soft', tokens.accentSoft);
    root.style.setProperty('--pp-lite-bg', tokens.liteGlassBg);
    root.style.setProperty('--pp-lite-shadow', tokens.liteRimShadow);
  }, [presetKey]);

  const selectedNode = useMemo(
    () => nodes.find((n) => n.id === selectedNodeId) ?? null,
    [nodes, selectedNodeId]
  );

  // Sync `document.title` with `site_name` and currently opened node detail
  useEffect(() => {
    document.title = [selectedNode?.name, site.siteName].filter(Boolean).join(' · ');
  }, [selectedNode?.name, site.siteName]);

  const handlePresetChange = useCallback((next: PresetKey) => {
    setPresetKey(next);
    setShaderParams({ ...PRESETS[next].shader });
    try {
      localStorage.setItem(STORAGE_PRESET_KEY, next);
    } catch {
      // Ignore
    }
  }, []);

  const handleLayoutChange = useCallback((next: LayoutMode) => {
    setLayoutMode(next);
    try {
      localStorage.setItem(STORAGE_LAYOUT_KEY, next);
    } catch {
      // Ignore
    }
  }, []);

  const handleShowSummaryChange = useCallback((show: boolean) => {
    setShowSummary(show);
    try {
      localStorage.setItem(STORAGE_SUMMARY_KEY, String(show));
    } catch {
      // Ignore
    }
  }, []);

  const handleMaxPingTasksChange = useCallback((count: number) => {
    const clamped = Math.min(20, Math.max(0, Math.trunc(count)));
    setMaxPingTasks(clamped);
    try {
      localStorage.setItem(STORAGE_MAX_PING_KEY, String(clamped));
    } catch {
      // Ignore
    }
  }, []);

  const handleEngineChange = useCallback((next: RenderEngineMode) => {
    setRenderEngine(next);
  }, []);

  const handleSaveSiteDefaults = useCallback(async () => {
    const saved = await saveSiteThemeConfig({
      default_preset: presetKey,
      default_layout: layoutMode,
      show_summary: showSummary,
      max_ping_tasks: maxPingTasks,
      render_engine: renderEngine,
    });
    setThemeCfg(saved);
  }, [presetKey, layoutMode, showSummary, maxPingTasks, renderEngine]);

  const liteMode = useMemo(() => {
    if (renderEngine === 'lite') return true;
    if (renderEngine === 'webgl') return false;
    return isNarrowScreen;
  }, [renderEngine, isNarrowScreen]);

  // Official Monitor group model: groups in `sort` order; `null` = 全部, `""` = 未分组
  const { groups, hasUngrouped } = useMemo(() => extractNodeGroups(nodes), [nodes]);

  // Reset groupFilter if that group no longer exists
  useEffect(() => {
    if (groupFilter === null) return;
    if (groupFilter === '' && !hasUngrouped) {
      setGroupFilter(null);
    } else if (groupFilter !== '' && !groups.includes(groupFilter)) {
      setGroupFilter(null);
    }
  }, [groupFilter, groups, hasUngrouped]);

  // Summary strip follows the active group tab per Monitor theme docs
  const groupScopedNodes = useMemo(() => {
    if (groupFilter === null) return nodes;
    return nodes.filter((n) => n.group === groupFilter);
  }, [nodes, groupFilter]);

  const filteredNodes = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return groupScopedNodes;
    return groupScopedNodes.filter(
      (n) =>
        n.name.toLowerCase().includes(q) ||
        n.group.toLowerCase().includes(q) ||
        n.country.toLowerCase().includes(q) ||
        n.os.toLowerCase().includes(q) ||
        n.publicRemark.toLowerCase().includes(q) ||
        Boolean(site.loggedIn && n.privateRemark?.toLowerCase().includes(q))
    );
  }, [groupScopedNodes, searchQuery, site.loggedIn]);

  const clusteredGroups = useMemo(() => {
    const useOperatorGroups = groups.length > 0;
    const map = new Map<string, { code: string; label: string; list: ProbeNode[] }>();
    for (const n of filteredNodes) {
      const key = useOperatorGroups ? n.group || '__ungrouped__' : n.country || 'NODE';
      const label = useOperatorGroups ? n.group || '未分组' : n.regionLabel;
      const entry = map.get(key) ?? {
        code: key,
        label,
        list: [],
      };
      entry.list.push(n);
      map.set(key, entry);
    }
    return Array.from(map.values());
  }, [filteredNodes, groups.length]);

  const saveOffsets = (next: Record<string, Offset>) => {
    setStageOffsets(next);
    try {
      localStorage.setItem(STORAGE_OFFSETS_KEY, JSON.stringify(next));
    } catch {
      // Ignore
    }
  };

  const handleStageDragEnd = useCallback((id: string, offset: Offset) => {
    setStageOffsets((prev) => {
      const next = { ...prev, [id]: offset };
      try {
        localStorage.setItem(STORAGE_OFFSETS_KEY, JSON.stringify(next));
      } catch {
        // Ignore
      }
      return next;
    });
  }, []);

  const arrangeStageClean = () => saveOffsets({});

  const fuseStageNeighbors = () => {
    const next: Record<string, Offset> = {};
    filteredNodes.forEach((n, idx) => {
      const col = idx % 2;
      next[n.id] = {
        x: col === 0 ? 10 : -10,
        y: idx >= 2 ? -Math.floor(idx / 2) * 10 : 0,
      };
    });
    saveOffsets(next);
  };

  const scatterStage = () => {
    const next: Record<string, Offset> = {};
    filteredNodes.forEach((n, idx) => {
      const signX = idx % 2 === 0 ? -1 : 1;
      const signY = idx % 3 === 0 ? -1 : 1;
      next[n.id] = {
        x: signX * (24 + ((idx * 19) % 36)),
        y: signY * (16 + ((idx * 23) % 28)),
      };
    });
    saveOffsets(next);
  };

  const activePresetMeta = PRESETS[presetKey];

  const workspaceContent = (
    <div className={`pp-app ${liteMode ? 'pp-app--lite' : 'pp-app--webgl'}`}>
      {liteMode && <LiteContourBackdrop />}

      <Navbar
        siteName={site.siteName}
        wsState={wsState}
        presetKey={presetKey}
        allowPresetSwitch={themeCfg.allow_visitor_switch}
        onPresetChange={handlePresetChange}
        layoutMode={layoutMode}
        onLayoutChange={handleLayoutChange}
        showSummary={showSummary}
        onShowSummaryChange={handleShowSummaryChange}
        maxPingTasks={maxPingTasks}
        onMaxPingTasksChange={handleMaxPingTasksChange}
        liteMode={liteMode}
        renderEngine={renderEngine}
        onEngineChange={handleEngineChange}
        enableInspector={themeCfg.enable_inspector}
        shaderParams={shaderParams}
        onShaderChange={(patch) => setShaderParams((prev) => ({ ...prev, ...patch }))}
        onShaderReset={() => setShaderParams({ ...PRESETS[presetKey].shader })}
        loggedIn={site.loggedIn}
        isLiveDemo={site.isLiveDemo}
        onSaveSiteDefaults={handleSaveSiteDefaults}
        onHomeClick={() => navigateToNode(null)}
      />

      <main className="pp-container">
        {bootError ? (
          <section className="pp-error-banner" role="alert">
            <div className="pp-error-banner-left">
              <WarningCircle size={20} weight="fill" aria-hidden="true" />
              <div>
                <strong>无法加载节点监控数据</strong>
                <p>{bootError}</p>
              </div>
            </div>
            <button
              type="button"
              className="pp-pill-btn"
              onClick={() => setBootSeq((s) => s + 1)}
            >
              <ArrowClockwise size={14} aria-hidden="true" />
              <span>重试连接</span>
            </button>
          </section>
        ) : (
          <>
            {showSummary && <KpiStrip nodes={groupScopedNodes} liteMode={liteMode} />}

            {/* Filter & Search Bar */}
            {(groups.length > 0 || nodes.length > 1) && (
              <div className="pp-toolbar">
                {groups.length > 0 ? (
                  <div className="pp-region-pills" role="group" aria-label="按节点分组筛选">
                    <button
                      type="button"
                      className="pp-filter-pill"
                      aria-pressed={groupFilter === null}
                      onClick={() => setGroupFilter(null)}
                    >
                      <span>全部</span>
                      <em className="pp-mono">{nodes.length}</em>
                    </button>
                    {groups.map((grpName) => {
                      const cnt = nodes.filter((n) => n.group === grpName).length;
                      return (
                        <button
                          key={`grp-${grpName}`}
                          type="button"
                          className="pp-filter-pill"
                          aria-pressed={groupFilter === grpName}
                          onClick={() => setGroupFilter(grpName)}
                        >
                          <span>{grpName}</span>
                          <em className="pp-mono">{cnt}</em>
                        </button>
                      );
                    })}
                    {hasUngrouped && (
                      <button
                        type="button"
                        className="pp-filter-pill"
                        aria-pressed={groupFilter === ''}
                        onClick={() => setGroupFilter('')}
                      >
                        <span>未分组</span>
                        <em className="pp-mono">
                          {nodes.filter((n) => n.group === '').length}
                        </em>
                      </button>
                    )}
                  </div>
                ) : (
                  <div />
                )}

                <div className="pp-toolbar-right">
                  <label className="pp-search-box" aria-label="搜索节点名称、系统或备注">
                    <MagnifyingGlass size={14} aria-hidden="true" />
                    <input
                      type="search"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="筛选节点 / 系统 / 备注…"
                    />
                  </label>
                </div>
              </div>
            )}

            {/* Main Workspace */}
            <div className="pp-workspace">
              <div className="pp-nodes-area">
                {!bootLoading && nodes.length === 0 ? (
                  <div className="pp-empty-state">
                    <p>当前暂无已添加的监控节点</p>
                    {site.loggedIn && (
                      <a href="/admin/" className="pp-pill-btn">
                        前往管理后台添加节点
                      </a>
                    )}
                  </div>
                ) : (
                  <>
                    {layoutMode === 'cluster' && (
                      <div className="pp-clusters">
                        {clusteredGroups.map((grp) => (
                          <section
                            key={grp.code}
                            className="pp-cluster-section"
                            aria-label={`${grp.label} 机群`}
                          >
                            <div className="pp-cluster-header">
                              <h2 className="pp-cluster-title">{grp.label}</h2>
                              <span className="pp-cluster-sub pp-mono">
                                {grp.list.length}{' '}
                                {grp.list.length > 1 ? 'nodes · 液态桥接' : 'node · 独立液滴'}
                              </span>
                            </div>
                            <div className="pp-cluster-grid">
                              {grp.list.map((node) => (
                                <NodeCard
                                  key={node.id}
                                  node={node}
                                  liteMode={liteMode}
                                  fuse={grp.list.length > 1}
                                  loggedIn={site.loggedIn}
                                  maxPingTasks={maxPingTasks}
                                  group={grp.code}
                                  onSelect={(n) => navigateToNode(n.id)}
                                />
                              ))}
                            </div>
                          </section>
                        ))}
                      </div>
                    )}

                    {layoutMode === 'grid' && (
                      <section className="pp-standard-grid" aria-label="规整独立节点栅格">
                        {filteredNodes.map((node) => (
                          <NodeCard
                            key={node.id}
                            node={node}
                            liteMode={liteMode}
                            fuse={false}
                            loggedIn={site.loggedIn}
                            maxPingTasks={maxPingTasks}
                            onSelect={(n) => navigateToNode(n.id)}
                          />
                        ))}
                      </section>
                    )}

                    {layoutMode === 'compact' && (
                      <CompactTable
                        nodes={filteredNodes}
                        liteMode={liteMode}
                        loggedIn={site.loggedIn}
                        onSelect={(n) => navigateToNode(n.id)}
                      />
                    )}

                    {layoutMode === 'stage' && (
                      <section
                        className="pp-stage"
                        ref={stageRef}
                        aria-label="可拖拽液态融合工作台"
                      >
                        <div className="pp-stage-bar">
                          <span className="pp-stage-hint">
                            拖拽节点卡片靠近即可实时发生液态桥接融合，松手自动吸附 24px 栅格；点击卡片查看详情。
                          </span>
                          <div className="pp-stage-btns">
                            <button
                              type="button"
                              className="pp-pill-btn"
                              onClick={arrangeStageClean}
                            >
                              <GridFour size={13} aria-hidden="true" />
                              <span>规整复位</span>
                            </button>
                            <button
                              type="button"
                              className="pp-pill-btn"
                              onClick={fuseStageNeighbors}
                            >
                              <ArrowsInCardinal size={13} aria-hidden="true" />
                              <span>聚拢桥接</span>
                            </button>
                            <button type="button" className="pp-pill-btn" onClick={scatterStage}>
                              <ArrowsOutCardinal size={13} aria-hidden="true" />
                              <span>微距散开</span>
                            </button>
                          </div>
                        </div>

                        <div className="pp-stage-grid">
                          {filteredNodes.map((node) => (
                            <NodeCard
                              key={node.id}
                              node={node}
                              liteMode={liteMode}
                              fuse={true}
                              loggedIn={site.loggedIn}
                              maxPingTasks={maxPingTasks}
                              draggable={!liteMode}
                              bounds={stageRef}
                              offset={stageOffsets[node.id] ?? { x: 0, y: 0 }}
                              onDragEnd={handleStageDragEnd}
                              onSelect={(n) => navigateToNode(n.id)}
                              showJoinStatus={!liteMode}
                            />
                          ))}
                        </div>

                        <div className="pp-stage-foot pp-mono">
                          <span>{filteredNodes.length} surfaces</span>
                          <span>blend {shaderParams.blend}px · 24px snap grid</span>
                        </div>
                      </section>
                    )}
                  </>
                )}
              </div>
            </div>
          </>
        )}

        <footer className="pp-footer">
          <span>
            Powered by{' '}
            <a
              href="https://github.com/monitor-probe/monitor"
              target="_blank"
              rel="noreferrer"
            >
              Monitor{site.version ? ` v${site.version}` : ''}
            </a>{' '}
            &amp;{' '}
            <a
              href="https://cruxgarden.github.io/plasma-ui/#playground"
              target="_blank"
              rel="noreferrer"
            >
              @cruxgarden/plasma-ui
            </a>
          </span>
          <span className="pp-mono">
            Preset: {activePresetMeta.label} ({shaderParams.mood}) ·{' '}
            {site.isLiveDemo ? 'Standalone Demo Stream' : 'Hub Connected'}
          </span>
        </footer>
      </main>

      <NodeDetailDialog
        node={selectedNode}
        retentionDays={site.retentionDays}
        isLiveDemo={site.isLiveDemo}
        loggedIn={site.loggedIn}
        onClose={() => navigateToNode(null)}
      />
    </div>
  );

  if (liteMode) {
    return workspaceContent;
  }

  return (
    <PlasmaProvider
      theme="dark"
      mood={shaderParams.mood}
      blend={shaderParams.blend}
      refraction={shaderParams.refraction}
      dispersion={shaderParams.dispersion}
      rim={shaderParams.rim}
      rimColor={shaderParams.rimColor}
      rimWidth={shaderParams.rimWidth}
      tint={shaderParams.tint}
      opacity={shaderParams.opacity}
      frost={shaderParams.frost}
      elevation={shaderParams.elevation}
      viscosity={shaderParams.viscosity}
      stretch={shaderParams.stretch}
      flow={shaderParams.flow}
      highlight={shaderParams.highlight}
      edgeLine={shaderParams.edgeLine}
      shimmer={shaderParams.shimmer}
      glow={shaderParams.glow}
      wash={shaderParams.wash}
      grain={shaderParams.grain}
      backgroundBlur={shaderParams.backgroundBlur}
      ambientDrops={shaderParams.ambientDrops}
      pointerDrop={shaderParams.pointerDrop}
      radius={26}
      grid={24}
      magnet={40}
      maxSurfaces={44}
      zIndex={0}
      freezeOnScroll={true}
    >
      <CanvasPulseListener />
      {workspaceContent}
    </PlasmaProvider>
  );
};

const LiteContourBackdrop: React.FC = () => (
  <div className="pp-lite-backdrop" aria-hidden="true">
    <svg viewBox="0 0 1440 900" preserveAspectRatio="xMidYMid slice">
      <g fill="none" stroke="var(--pp-contour-stroke)" strokeWidth="1.2">
        <path d="M-120,160 C220,60 480,290 860,170 C1140,80 1320,220 1560,140" />
        <path d="M-100,280 C260,190 540,410 920,270 C1180,175 1350,330 1580,250" />
        <path d="M-140,430 C190,340 510,560 890,410 C1190,295 1340,470 1560,390" />
        <path d="M-90,590 C280,500 610,700 980,560 C1230,465 1380,620 1580,540" />
        <path d="M-120,760 C240,660 590,850 960,720 C1240,620 1390,770 1570,700" />
      </g>
    </svg>
  </div>
);
