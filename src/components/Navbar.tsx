import React from 'react';
import { UserGear } from '@phosphor-icons/react';
import type {
  LayoutMode,
  PlasmaShaderParams,
  PresetKey,
  RenderEngineMode,
} from '../types';
import { PlasmaSurface } from './PlasmaSurface';
import { SettingsMenu } from './SettingsMenu';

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
  onEngineChange: (engine: RenderEngineMode) => void;
  enableInspector: boolean;
  shaderParams: PlasmaShaderParams;
  onShaderChange: (patch: Partial<PlasmaShaderParams>) => void;
  onShaderReset: () => void;
  adminPath: string;
  loggedIn: boolean;
}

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
  onEngineChange,
  enableInspector,
  shaderParams,
  onShaderChange,
  onShaderReset,
  adminPath,
  loggedIn,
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

        <div className="pp-nav-actions">
          <SettingsMenu
            presetKey={presetKey}
            allowPresetSwitch={allowPresetSwitch}
            onPresetChange={onPresetChange}
            layoutMode={layoutMode}
            onLayoutChange={onLayoutChange}
            liteMode={liteMode}
            renderEngine={renderEngine}
            onEngineChange={onEngineChange}
            enableInspector={enableInspector}
            shaderParams={shaderParams}
            onShaderChange={onShaderChange}
            onShaderReset={onShaderReset}
          />

          <a
            href={adminPath}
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
