import React from 'react';
import { UserGear } from '@phosphor-icons/react';
import type {
  LayoutMode,
  PlasmaShaderParams,
  PresetKey,
  RenderEngineMode,
  WsConnectionState,
} from '../types';
import { PlasmaSurface } from './PlasmaSurface';
import { SettingsMenu } from './SettingsMenu';

interface NavbarProps {
  siteName: string;
  wsState: WsConnectionState;
  presetKey: PresetKey;
  allowPresetSwitch: boolean;
  onPresetChange: (preset: PresetKey) => void;
  layoutMode: LayoutMode;
  onLayoutChange: (mode: LayoutMode) => void;
  showSummary: boolean;
  onShowSummaryChange: (show: boolean) => void;
  maxPingTasks: number;
  onMaxPingTasksChange: (count: number) => void;
  liteMode: boolean;
  renderEngine: RenderEngineMode;
  onEngineChange: (engine: RenderEngineMode) => void;
  enableInspector: boolean;
  shaderParams: PlasmaShaderParams;
  onShaderChange: (patch: Partial<PlasmaShaderParams>) => void;
  onShaderReset: () => void;
  loggedIn: boolean;
  isLiveDemo: boolean;
  onSaveSiteDefaults: () => Promise<void>;
  onHomeClick: () => void;
}

export const Navbar: React.FC<NavbarProps> = ({
  siteName,
  wsState,
  presetKey,
  allowPresetSwitch,
  onPresetChange,
  layoutMode,
  onLayoutChange,
  showSummary,
  onShowSummaryChange,
  maxPingTasks,
  onMaxPingTasksChange,
  liteMode,
  renderEngine,
  onEngineChange,
  enableInspector,
  shaderParams,
  onShaderChange,
  onShaderReset,
  loggedIn,
  isLiveDemo,
  onSaveSiteDefaults,
  onHomeClick,
}) => {
  const wsText =
    wsState === 'connected'
      ? 'WS 2s'
      : wsState === 'polling'
        ? 'HTTP 5s'
        : wsState === 'demo'
          ? 'DEMO 2s'
          : '重连中';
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
          <a
            href="/"
            className="pp-brand-link"
            onClick={(e) => {
              if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
              e.preventDefault();
              onHomeClick();
            }}
          >
            <img
              src="/favicon.svg"
              alt=""
              width={22}
              height={22}
              className="pp-brand-logo"
              aria-hidden="true"
            />
            <span className="pp-brand-title">{siteName}</span>
          </a>
          <span className="pp-ws-pill" title="实时节点状态流状态">
            <span className={wsDotClass} aria-hidden="true" />
            <span className="pp-mono">{wsText}</span>
          </span>
        </div>

        <div className="pp-nav-actions">
          <SettingsMenu
            presetKey={presetKey}
            allowPresetSwitch={allowPresetSwitch}
            onPresetChange={onPresetChange}
            layoutMode={layoutMode}
            onLayoutChange={onLayoutChange}
            showSummary={showSummary}
            onShowSummaryChange={onShowSummaryChange}
            maxPingTasks={maxPingTasks}
            onMaxPingTasksChange={onMaxPingTasksChange}
            liteMode={liteMode}
            renderEngine={renderEngine}
            onEngineChange={onEngineChange}
            enableInspector={enableInspector}
            shaderParams={shaderParams}
            onShaderChange={onShaderChange}
            onShaderReset={onShaderReset}
            loggedIn={loggedIn}
            isLiveDemo={isLiveDemo}
            onSaveSiteDefaults={onSaveSiteDefaults}
          />

          <a
            href="/admin/"
            className="pp-pill-btn pp-admin-btn"
            aria-label={loggedIn ? '进入探针管理后台（已登录）' : '前往探针管理后台'}
            title={loggedIn ? '进入探针管理后台（已登录）' : '前往探针管理后台'}
          >
            <UserGear size={16} weight={loggedIn ? 'fill' : 'regular'} aria-hidden="true" />
          </a>
        </div>
      </PlasmaSurface>
    </div>
  );
};
