import React from 'react';
import {
  CirclesFour,
  Rows,
  Sliders,
  SquaresFour,
  BoundingBox,
  Lightning,
} from '@phosphor-icons/react';
import type { LayoutMode, PresetKey, RenderEngineMode } from '../types';
import { PRESET_ORDER, PRESETS } from '../presets';
import { PlasmaSurface } from './PlasmaSurface';

interface NavbarProps {
  siteName: string;
  wsState: 'connected' | 'reconnecting' | 'demo';
  presetKey: PresetKey;
  allowPresetSwitch: boolean;
  onPresetChange: (preset: PresetKey) => void;
  layoutMode: LayoutMode;
  onLayoutChange: (mode: LayoutMode) => void;
  liteMode: boolean;
  renderEngine: RenderEngineMode;
  onCycleEngine: () => void;
  enableInspector: boolean;
  inspectorOpen: boolean;
  onToggleInspector: () => void;
}

const LAYOUT_OPTIONS: Array<{ mode: LayoutMode; label: string; Icon: React.ElementType }> = [
  { mode: 'cluster', label: '聚落', Icon: CirclesFour },
  { mode: 'grid', label: '栅格', Icon: SquaresFour },
  { mode: 'compact', label: '紧凑', Icon: Rows },
  { mode: 'stage', label: '画布', Icon: BoundingBox },
];

export const Navbar: React.FC<NavbarProps> = ({
  siteName,
  wsState,
  presetKey,
  allowPresetSwitch,
  onPresetChange,
  layoutMode,
  onLayoutChange,
  liteMode,
  renderEngine,
  onCycleEngine,
  enableInspector,
  inspectorOpen,
  onToggleInspector,
}) => {
  const wsText =
    wsState === 'connected' ? 'WS 2s' : wsState === 'demo' ? 'LIVE 2s' : '重连中';
  const wsDotClass =
    wsState === 'reconnecting' ? 'pp-ws-dot pp-ws-dot--warn' : 'pp-ws-dot pp-ws-dot--ok';

  return (
    <div className="pp-nav-wrap">
      <PlasmaSurface
        as="header"
        liteMode={liteMode}
        fuse={false}
        lean={false}
        radius={30}
        className="pp-nav"
        plateClassName="pp-nav-plate"
      >
        <div className="pp-nav-brand">
          <span className="pp-brand-title">{siteName}</span>
          <span className="pp-ws-pill" title="每 2 秒实时节点遥测快照推送">
            <span className={wsDotClass} aria-hidden="true" />
            <span className="pp-mono">{wsText}</span>
          </span>
        </div>

        {allowPresetSwitch && (
          <div className="pp-seg pp-seg--presets" role="group" aria-label="视觉风格预设">
            {PRESET_ORDER.map((key) => {
              const p = PRESETS[key];
              const active = key === presetKey;
              return (
                <button
                  key={key}
                  type="button"
                  className="pp-seg-btn"
                  aria-pressed={active}
                  title={`${p.index} · ${p.label} — ${p.subtitle}`}
                  onClick={() => onPresetChange(key)}
                >
                  {p.label}
                </button>
              );
            })}
          </div>
        )}

        <div className="pp-nav-actions">
          <div className="pp-seg pp-seg--layout" role="group" aria-label="节点布局视图">
            {LAYOUT_OPTIONS.map(({ mode, label, Icon }) => {
              const active = layoutMode === mode;
              return (
                <button
                  key={mode}
                  type="button"
                  className="pp-seg-btn pp-seg-btn--icon"
                  aria-pressed={active}
                  onClick={() => onLayoutChange(mode)}
                  title={`切换至${label}视图`}
                >
                  <Icon size={14} weight={active ? 'fill' : 'regular'} aria-hidden="true" />
                  <span>{label}</span>
                </button>
              );
            })}
          </div>

          <button
            type="button"
            className="pp-pill-btn"
            onClick={onCycleEngine}
            title={`当前渲染策略: ${renderEngine.toUpperCase()}（点击切换 Auto / WebGL2 / 60fps Lite Glass）`}
            aria-label="切换光学渲染引擎模式"
          >
            <Lightning size={13} weight={liteMode ? 'regular' : 'fill'} aria-hidden="true" />
            <span className="pp-mono">{liteMode ? '60fps Lite' : 'WebGL2'}</span>
          </button>

          {enableInspector && (
            <button
              type="button"
              className="pp-pill-btn"
              aria-pressed={inspectorOpen}
              onClick={onToggleInspector}
              title="展开或收起 Playground 光学参数实时调校面板"
            >
              <Sliders size={14} aria-hidden="true" />
              <span>光学</span>
            </button>
          )}
        </div>
      </PlasmaSurface>
    </div>
  );
};
