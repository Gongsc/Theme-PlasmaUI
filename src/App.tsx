import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { PlasmaProvider, usePlasmaRuntime, type Offset } from '@cruxgarden/plasma-ui';
import { ArrowsInCardinal, ArrowsOutCardinal, GridFour, MagnifyingGlass } from '@phosphor-icons/react';
import type {
  LayoutMode,
  PlasmaShaderParams,
  PresetKey,
  ProbeNode,
  RenderEngineMode,
  SiteInfo,
  ThemeCustomConfig,
} from './types';
import { PRESET_ORDER, PRESETS } from './presets';
import {
  fetchInitialNodes,
  fetchSiteAndConfig,
  subscribeLiveSnapshots,
} from './services/monitorApi';
import { Navbar } from './components/Navbar';
import { KpiStrip } from './components/KpiStrip';
import { NodeCard } from './components/NodeCard';
import { CompactTable } from './components/CompactTable';
import { NodeDetailDialog } from './components/NodeDetailDialog';
import { OpticalInspector } from './components/OpticalInspector';

const STORAGE_PRESET_KEY = 'plasmaprobe:preset';
const STORAGE_LAYOUT_KEY = 'plasmaprobe:layout';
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

/**
 * Triggers a gentle canvas ripple when clicking empty space, matching
 * the tactile interaction of https://cruxgarden.github.io/plasma-ui/#playground
 */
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
    loggedIn: false,
    publicEnabled: true,
    retentionDays: 7,
    isLiveDemo: true,
  });
  const [themeCfg, setThemeCfg] = useState<ThemeCustomConfig>({
    default_preset: 'lumen',
    allow_visitor_switch: true,
    default_layout: 'cluster',
    enable_inspector: true,
    render_engine: 'auto',
  });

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
  const [renderEngine, setRenderEngine] = useState<RenderEngineMode>('auto');
  const [isNarrowScreen, setIsNarrowScreen] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth < 768 : false
  );

  const [nodes, setNodes] = useState<ProbeNode[]>([]);
  const [wsState, setWsState] = useState<'connected' | 'reconnecting' | 'demo'>('demo');
  const [regionFilter, setRegionFilter] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [inspectorOpen, setInspectorOpen] = useState<boolean>(false);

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

  // Load initial site metadata, theme config, and node telemetry
  useEffect(() => {
    let cleanupWs: (() => void) | undefined;
    let cancelled = false;

    (async () => {
      const [{ site: loadedSite, config }, { nodes: initialNodes, isLiveDemo }] =
        await Promise.all([fetchSiteAndConfig(), fetchInitialNodes()]);
      if (cancelled) return;

      setSite({ ...loadedSite, isLiveDemo });
      setThemeCfg(config);
      setRenderEngine(config.render_engine);

      // Only apply server default preset if visitor hasn't explicitly chosen one
      const hasUrlOrSaved =
        new URLSearchParams(window.location.search).has('preset') ||
        Boolean(window.location.hash) ||
        Boolean(localStorage.getItem(STORAGE_PRESET_KEY));
      if (!hasUrlOrSaved) {
        setPresetKey(config.default_preset);
        setShaderParams({ ...PRESETS[config.default_preset].shader });
      }

      if (!localStorage.getItem(STORAGE_LAYOUT_KEY)) {
        setLayoutMode(config.default_layout);
      }

      setNodes(initialNodes);
      cleanupWs = subscribeLiveSnapshots(isLiveDemo, setNodes, setWsState);
    })();

    return () => {
      cancelled = true;
      cleanupWs?.();
    };
  }, []);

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

  const handleCycleEngine = useCallback(() => {
    setRenderEngine((prev) =>
      prev === 'auto' ? 'lite' : prev === 'lite' ? 'webgl' : 'auto'
    );
  }, []);

  const liteMode = useMemo(() => {
    if (renderEngine === 'lite') return true;
    if (renderEngine === 'webgl') return false;
    return isNarrowScreen;
  }, [renderEngine, isNarrowScreen]);

  const regions = useMemo(() => {
    const counts = new Map<string, number>();
    for (const n of nodes) {
      counts.set(n.region, (counts.get(n.region) ?? 0) + 1);
    }
    return Array.from(counts.entries()).map(([code, count]) => ({ code, count }));
  }, [nodes]);

  const filteredNodes = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return nodes.filter((n) => {
      if (regionFilter !== 'ALL' && n.region !== regionFilter) return false;
      if (!q) return true;
      return (
        n.name.toLowerCase().includes(q) ||
        n.region.toLowerCase().includes(q) ||
        n.regionLabel.toLowerCase().includes(q) ||
        n.os.toLowerCase().includes(q)
      );
    });
  }, [nodes, regionFilter, searchQuery]);

  const clusteredGroups = useMemo(() => {
    const map = new Map<string, { code: string; label: string; list: ProbeNode[] }>();
    for (const n of filteredNodes) {
      const entry = map.get(n.region) ?? {
        code: n.region,
        label: n.regionLabel,
        list: [],
      };
      entry.list.push(n);
      map.set(n.region, entry);
    }
    return Array.from(map.values());
  }, [filteredNodes]);

  const selectedNode = useMemo(
    () => nodes.find((n) => n.id === selectedNodeId) ?? null,
    [nodes, selectedNodeId]
  );

  // Stage mode arrangement helpers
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
        liteMode={liteMode}
        renderEngine={renderEngine}
        onCycleEngine={handleCycleEngine}
        enableInspector={themeCfg.enable_inspector}
        inspectorOpen={inspectorOpen}
        onToggleInspector={() => setInspectorOpen((v) => !v)}
      />

      <main className="pp-container">
        <KpiStrip nodes={nodes} liteMode={liteMode} />

        {/* Filter & Preset Status Bar */}
        <div className="pp-toolbar">
          <div className="pp-region-pills" role="group" aria-label="按地域筛选节点">
            <button
              type="button"
              className="pp-filter-pill"
              aria-pressed={regionFilter === 'ALL'}
              onClick={() => setRegionFilter('ALL')}
            >
              <span>All</span>
              <em className="pp-mono">{nodes.length}</em>
            </button>
            {regions.map((r) => (
              <button
                key={r.code}
                type="button"
                className="pp-filter-pill"
                aria-pressed={regionFilter === r.code}
                onClick={() => setRegionFilter(r.code)}
              >
                <span>{r.code}</span>
                <em className="pp-mono">{r.count}</em>
              </button>
            ))}
          </div>

          <div className="pp-toolbar-right">
            <span className="pp-preset-caption">
              <strong>
                {activePresetMeta.index} · {activePresetMeta.label}
              </strong>
              <span>{activePresetMeta.cnTitle}</span>
            </span>

            <label className="pp-search-box" aria-label="搜索节点名称或系统">
              <MagnifyingGlass size={14} aria-hidden="true" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="筛选节点 / 系统…"
              />
            </label>
          </div>
        </div>

        {/* Main Workspace + Optional Optical Inspector Sidebar */}
        <div className={`pp-workspace ${inspectorOpen ? 'pp-workspace--with-inspector' : ''}`}>
          <div className="pp-nodes-area">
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
                        {grp.list.length} {grp.list.length > 1 ? 'nodes · 液态桥接' : 'node · 独立液滴'}
                      </span>
                    </div>
                    <div className="pp-cluster-grid">
                      {grp.list.map((node) => (
                        <NodeCard
                          key={node.id}
                          node={node}
                          liteMode={liteMode}
                          fuse={grp.list.length > 1}
                          group={grp.code}
                          onSelect={(n) => setSelectedNodeId(n.id)}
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
                    onSelect={(n) => setSelectedNodeId(n.id)}
                  />
                ))}
              </section>
            )}

            {layoutMode === 'compact' && (
              <CompactTable
                nodes={filteredNodes}
                liteMode={liteMode}
                onSelect={(n) => setSelectedNodeId(n.id)}
              />
            )}

            {layoutMode === 'stage' && (
              <section className="pp-stage" ref={stageRef} aria-label="可拖拽液态融合工作台">
                <div className="pp-stage-bar">
                  <span className="pp-stage-hint">
                    拖拽节点卡片靠近即可实时发生液态桥接融合，松手自动吸附 24px 栅格；点击卡片查看详情。
                  </span>
                  <div className="pp-stage-btns">
                    <button type="button" className="pp-pill-btn" onClick={arrangeStageClean}>
                      <GridFour size={13} aria-hidden="true" />
                      <span>规整复位</span>
                    </button>
                    <button type="button" className="pp-pill-btn" onClick={fuseStageNeighbors}>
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
                      draggable={!liteMode}
                      bounds={stageRef}
                      offset={stageOffsets[node.id] ?? { x: 0, y: 0 }}
                      onDragEnd={handleStageDragEnd}
                      onSelect={(n) => setSelectedNodeId(n.id)}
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
          </div>

          {inspectorOpen && (
            <OpticalInspector
              presetKey={presetKey}
              params={shaderParams}
              liteMode={liteMode}
              onChange={(patch) => setShaderParams((prev) => ({ ...prev, ...patch }))}
              onReset={() => setShaderParams({ ...PRESETS[presetKey].shader })}
              onClose={() => setInspectorOpen(false)}
            />
          )}
        </div>

        <footer className="pp-footer">
          <span>
            Powered by <strong>Monitor Probe</strong> &amp;{' '}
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
        onClose={() => setSelectedNodeId(null)}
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
      maxSurfaces={32}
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
