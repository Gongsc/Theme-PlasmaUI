import React, { useEffect, useId, useRef, useState } from 'react';
import {
  ArrowCounterClockwise,
  BoundingBox,
  Check,
  CirclesFour,
  Copy,
  FloppyDisk,
  GearSix,
  Lightning,
  Minus,
  Plus,
  Rows,
  Sliders,
  SquaresFour,
  X,
} from '@phosphor-icons/react';
import type { MoodName } from '@cruxgarden/plasma-ui';
import type {
  LayoutMode,
  PlasmaShaderParams,
  PresetKey,
  RenderEngineMode,
} from '../types';
import { PRESET_ORDER, PRESETS } from '../presets';

interface SettingsMenuProps {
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
}

const LAYOUT_OPTIONS: Array<{ mode: LayoutMode; label: string; Icon: React.ElementType }> = [
  { mode: 'cluster', label: '聚落', Icon: CirclesFour },
  { mode: 'grid', label: '栅格', Icon: SquaresFour },
  { mode: 'compact', label: '紧凑', Icon: Rows },
  { mode: 'stage', label: '画布', Icon: BoundingBox },
];

const ENGINE_OPTIONS: Array<{ value: RenderEngineMode; label: string }> = [
  { value: 'auto', label: 'Auto 自适应' },
  { value: 'webgl', label: 'WebGL2' },
  { value: 'lite', label: '60fps Lite' },
];

const PING_COUNT_PRESETS: Array<{ value: number; label: string }> = [
  { value: 0, label: '隐藏' },
  { value: 1, label: '1' },
  { value: 2, label: '2' },
  { value: 3, label: '3' },
  { value: 4, label: '4' },
  { value: 20, label: '全部' },
];

const MOODS: Array<{ value: MoodName; label: string }> = [
  { value: 'tidal', label: 'Tidal' },
  { value: 'aurora', label: 'Aurora' },
  { value: 'ember', label: 'Ember' },
];

const PRESET_SWATCHES: Record<PresetKey, string> = {
  lumen: 'linear-gradient(135deg, #7ee8fa, #c084fc)',
  studio: 'linear-gradient(135deg, #8ecae6, #334155)',
  slate: 'linear-gradient(135deg, #64748b, #1c2733)',
  aqua: 'linear-gradient(135deg, #67e8f9, #0ea5e9)',
  neon: 'linear-gradient(135deg, #ff2d95, #fb923c)',
  entropy: 'linear-gradient(135deg, #34d399, #a855f7)',
};

export const SettingsMenu: React.FC<SettingsMenuProps> = ({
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
}) => {
  const popoverId = useId();
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const [isOpen, setIsOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveNotice, setSaveNotice] = useState<{ ok: boolean; text: string } | null>(null);

  const supportsPopover =
    typeof HTMLElement !== 'undefined' && Object.hasOwn(HTMLElement.prototype, 'popover');

  const syncAnchorCoords = () => {
    const btn = triggerRef.current;
    const panel = panelRef.current;
    if (!btn || !panel) return;
    const rect = btn.getBoundingClientRect();
    const rightOffset = Math.max(12, window.innerWidth - rect.right);
    const topOffset = Math.max(12, rect.bottom + 10);
    panel.style.setProperty('--pp-settings-top', `${topOffset}px`);
    panel.style.setProperty('--pp-settings-right', `${rightOffset}px`);
  };

  useEffect(() => {
    const panel = panelRef.current;
    if (!panel || !supportsPopover) return;

    const onBeforeToggle = (e: Event) => {
      const te = e as ToggleEvent;
      if (te.newState === 'open') {
        syncAnchorCoords();
      }
    };

    const onToggle = (e: Event) => {
      const te = e as ToggleEvent;
      setIsOpen(te.newState === 'open');
    };

    panel.addEventListener('beforetoggle', onBeforeToggle);
    panel.addEventListener('toggle', onToggle);
    return () => {
      panel.removeEventListener('beforetoggle', onBeforeToggle);
      panel.removeEventListener('toggle', onToggle);
    };
  }, [supportsPopover]);

  useEffect(() => {
    if (!isOpen) return;
    syncAnchorCoords();
    const onRelayout = () => syncAnchorCoords();
    window.addEventListener('resize', onRelayout, { passive: true });
    window.addEventListener('scroll', onRelayout, { passive: true });
    return () => {
      window.removeEventListener('resize', onRelayout);
      window.removeEventListener('scroll', onRelayout);
    };
  }, [isOpen]);

  useEffect(() => {
    if (supportsPopover || !isOpen) return;
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as Node | null;
      if (
        target &&
        !panelRef.current?.contains(target) &&
        !triggerRef.current?.contains(target)
      ) {
        setIsOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsOpen(false);
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [supportsPopover, isOpen]);

  const closeMenu = () => {
    if (supportsPopover && panelRef.current) {
      panelRef.current.hidePopover();
    } else {
      setIsOpen(false);
    }
  };

  const jsxSnippet = `<PlasmaProvider mood="${shaderParams.mood}" blend={${shaderParams.blend}} refraction={${shaderParams.refraction}} dispersion={${shaderParams.dispersion}} rim={${shaderParams.rim}} tint="${shaderParams.tint}" opacity={${shaderParams.opacity}} frost={${shaderParams.frost}} viscosity={${shaderParams.viscosity}} stretch={${shaderParams.stretch}} flow={${shaderParams.flow}}${
    shaderParams.rimColor !== 'iridescent' ? ` rimColor="${shaderParams.rimColor}"` : ''
  }${shaderParams.ambientDrops ? ' ambientDrops' : ''} theme="dark" />`;

  const copyJsx = async () => {
    try {
      await navigator.clipboard.writeText(jsxSnippet);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      // Ignore clipboard error
    }
  };

  const handleAdminSave = async () => {
    setSaving(true);
    setSaveNotice(null);
    try {
      await onSaveSiteDefaults();
      setSaveNotice({ ok: true, text: '已保存为全站默认外观' });
      window.setTimeout(() => setSaveNotice(null), 2600);
    } catch (err) {
      setSaveNotice({
        ok: false,
        text: err instanceof Error ? err.message : '保存失败',
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        className="pp-pill-btn pp-settings-trigger"
        aria-expanded={isOpen}
        aria-label="外观与视图设置"
        title="外观与视图设置"
        {...(supportsPopover
          ? ({ popoverTarget: popoverId } as React.ButtonHTMLAttributes<HTMLButtonElement>)
          : {
              onClick: () => {
                syncAnchorCoords();
                setIsOpen((v) => !v);
              },
            })}
      >
        <GearSix size={16} weight={isOpen ? 'fill' : 'regular'} aria-hidden="true" />
      </button>

      <div
        ref={panelRef}
        id={popoverId}
        role="dialog"
        aria-label="主题外观与视图设置"
        className={`pp-settings-popover ${!supportsPopover && isOpen ? 'pp-settings-popover--fallback-open' : ''}`}
        {...(supportsPopover ? ({ popover: 'auto' } as Record<string, string>) : {})}
      >
        <div className="pp-settings-head">
          <div>
            <h2 className="pp-settings-title">外观与视图设置</h2>
            <p className="pp-settings-sub">
              当前生效：{PRESETS[presetKey].label} · {liteMode ? '60fps Lite' : 'WebGL2 液态光学'}
            </p>
          </div>
          <button
            type="button"
            className="pp-close-btn"
            onClick={closeMenu}
            aria-label="关闭设置面板"
          >
            <X size={15} aria-hidden="true" />
          </button>
        </div>

        {(allowPresetSwitch || loggedIn) && (
          <section className="pp-settings-sec" aria-label="六种主题风格预设">
            <div className="pp-settings-sec-title">主题风格预设</div>
            <div className="pp-preset-grid" role="group" aria-label="选择主题预设">
              {PRESET_ORDER.map((key) => {
                const p = PRESETS[key];
                const active = key === presetKey;
                return (
                  <button
                    key={key}
                    type="button"
                    className="pp-preset-tile"
                    aria-pressed={active}
                    onClick={() => onPresetChange(key)}
                  >
                    <span
                      className="pp-preset-swatch"
                      style={{ background: PRESET_SWATCHES[key] }}
                      aria-hidden="true"
                    />
                    <span className="pp-preset-tile-text">
                      <strong>{p.label}</strong>
                      <small>{p.cnTitle}</small>
                    </span>
                    {active && (
                      <Check
                        size={13}
                        weight="bold"
                        className="pp-preset-check"
                        aria-hidden="true"
                      />
                    )}
                  </button>
                );
              })}
            </div>
          </section>
        )}

        <section className="pp-settings-sec" aria-label="节点排布视图">
          <div className="pp-settings-sec-title">节点布局视图</div>
          <div className="pp-seg pp-seg--full" role="group" aria-label="切换节点布局">
            {LAYOUT_OPTIONS.map(({ mode, label, Icon }) => {
              const active = layoutMode === mode;
              return (
                <button
                  key={mode}
                  type="button"
                  className="pp-seg-btn"
                  aria-pressed={active}
                  onClick={() => onLayoutChange(mode)}
                >
                  <Icon size={14} weight={active ? 'fill' : 'regular'} aria-hidden="true" />
                  <span>{label}</span>
                </button>
              );
            })}
          </div>

          <label className="pp-switch-row">
            <span>显示顶部四格汇总栏</span>
            <input
              type="checkbox"
              checked={showSummary}
              onChange={(e) => onShowSummaryChange(e.target.checked)}
            />
          </label>
        </section>

        <section className="pp-settings-sec" aria-label="探测线路显示数量">
          <div className="pp-settings-sec-head">
            <span className="pp-settings-sec-title">探测线路显示条数</span>
            <div className="pp-stepper pp-mono">
              <button
                type="button"
                className="pp-stepper-btn"
                disabled={maxPingTasks <= 0}
                aria-label="减少显示线路数"
                onClick={() => onMaxPingTasksChange(Math.max(0, maxPingTasks - 1))}
              >
                <Minus size={11} weight="bold" aria-hidden="true" />
              </button>
              <span className="pp-stepper-val">
                {maxPingTasks <= 0 ? '隐藏' : maxPingTasks >= 20 ? '全部' : `${maxPingTasks} 条`}
              </span>
              <button
                type="button"
                className="pp-stepper-btn"
                disabled={maxPingTasks >= 20}
                aria-label="增加显示线路数"
                onClick={() => onMaxPingTasksChange(Math.min(20, maxPingTasks + 1))}
              >
                <Plus size={11} weight="bold" aria-hidden="true" />
              </button>
            </div>
          </div>

          <div className="pp-seg pp-seg--full" role="group" aria-label="快速选择显示线路数">
            {PING_COUNT_PRESETS.map((opt) => (
              <button
                key={opt.value}
                type="button"
                className="pp-seg-btn pp-seg-btn--compact"
                aria-pressed={
                  opt.value === 20 ? maxPingTasks >= 20 : maxPingTasks === opt.value
                }
                onClick={() => onMaxPingTasksChange(opt.value)}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </section>

        <section className="pp-settings-sec" aria-label="光学渲染引擎">
          <div className="pp-settings-sec-head">
            <span className="pp-settings-sec-title">光学渲染引擎</span>
            <span className="pp-engine-status pp-mono">
              <Lightning size={12} weight={liteMode ? 'regular' : 'fill'} aria-hidden="true" />
              {liteMode ? 'Lite 激活' : 'WebGL2 激活'}
            </span>
          </div>
          <div className="pp-seg pp-seg--full" role="group" aria-label="切换渲染策略">
            {ENGINE_OPTIONS.map((opt) => (
              <button
                key={opt.value}
                type="button"
                className="pp-seg-btn"
                aria-pressed={renderEngine === opt.value}
                onClick={() => onEngineChange(opt.value)}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </section>

        {loggedIn && !isLiveDemo && (
          <section className="pp-settings-sec" aria-label="站点管理员默认配置">
            <div className="pp-admin-save-bar">
              <button
                type="button"
                className="pp-pill-btn pp-admin-save-btn"
                disabled={saving}
                onClick={handleAdminSave}
              >
                <FloppyDisk size={14} aria-hidden="true" />
                <span>{saving ? '正在保存…' : '设为全站默认外观'}</span>
              </button>
              {saveNotice && (
                <span
                  className={`pp-save-notice ${
                    saveNotice.ok ? 'pp-save-notice--ok' : 'pp-save-notice--err'
                  }`}
                >
                  {saveNotice.text}
                </span>
              )}
            </div>
          </section>
        )}

        {enableInspector && (
          <details className="pp-optics-details">
            <summary className="pp-optics-summary">
              <span className="pp-optics-summary-left">
                <Sliders size={14} aria-hidden="true" />
                <span>高级光学材质微调（Playground）</span>
              </span>
              <span className="pp-optics-chevron" aria-hidden="true">
                ▾
              </span>
            </summary>

            <div className="pp-optics-body">
              <div className="pp-inspector-sec-label">Mood · 背景流场</div>
              <div className="pp-seg pp-seg--full" role="group" aria-label="背景流场选择">
                {MOODS.map((m) => (
                  <button
                    key={m.value}
                    type="button"
                    className="pp-seg-btn"
                    aria-pressed={shaderParams.mood === m.value}
                    onClick={() => onShaderChange({ mood: m.value })}
                  >
                    {m.label}
                  </button>
                ))}
              </div>

              <SliderRow
                label="Viscosity · 粘滞"
                value={shaderParams.viscosity}
                min={0}
                max={1}
                step={0.05}
                onChange={(v) => onShaderChange({ viscosity: v })}
              />
              <SliderRow
                label="Stretch · 拖拽拉伸"
                value={shaderParams.stretch}
                min={0}
                max={2.5}
                step={0.1}
                onChange={(v) => onShaderChange({ stretch: v })}
              />
              <SliderRow
                label="Flow · 边缘波动"
                value={shaderParams.flow}
                min={0}
                max={2.5}
                step={0.1}
                onChange={(v) => onShaderChange({ flow: v })}
              />
              <SliderRow
                label="Blend · 融合距离"
                value={shaderParams.blend}
                min={16}
                max={72}
                step={2}
                unit="px"
                onChange={(v) => onShaderChange({ blend: v })}
              />
              <SliderRow
                label="Opacity · 不透明度"
                value={shaderParams.opacity}
                min={0}
                max={1}
                step={0.05}
                onChange={(v) => onShaderChange({ opacity: v })}
              />
              <SliderRow
                label="Frost · 磨砂雾度"
                value={shaderParams.frost}
                min={0}
                max={1}
                step={0.05}
                onChange={(v) => onShaderChange({ frost: v })}
              />
              <SliderRow
                label="Refraction · 折射率"
                value={shaderParams.refraction}
                min={0}
                max={2}
                step={0.1}
                onChange={(v) => onShaderChange({ refraction: v })}
              />
              <SliderRow
                label="Dispersion · 色散"
                value={shaderParams.dispersion}
                min={0}
                max={2.5}
                step={0.1}
                onChange={(v) => onShaderChange({ dispersion: v })}
              />
              <SliderRow
                label="Rim · 边缘光强"
                value={shaderParams.rim}
                min={0}
                max={2}
                step={0.05}
                onChange={(v) => onShaderChange({ rim: v })}
              />
              <SliderRow
                label="Glow · 环境辉光"
                value={shaderParams.glow}
                min={0}
                max={2}
                step={0.1}
                onChange={(v) => onShaderChange({ glow: v })}
              />

              <label className="pp-switch-row">
                <span>Ambient Drops · 游离液滴</span>
                <input
                  type="checkbox"
                  checked={shaderParams.ambientDrops}
                  onChange={(e) => onShaderChange({ ambientDrops: e.target.checked })}
                />
              </label>

              <div className="pp-inspector-foot">
                <button type="button" className="pp-pill-btn" onClick={onShaderReset}>
                  <ArrowCounterClockwise size={13} aria-hidden="true" />
                  <span>重置当前风格</span>
                </button>

                <button type="button" className="pp-pill-btn" onClick={copyJsx}>
                  {copied ? (
                    <Check size={13} aria-hidden="true" />
                  ) : (
                    <Copy size={13} aria-hidden="true" />
                  )}
                  <span>{copied ? '已复制 JSX' : '复制 Provider'}</span>
                </button>
              </div>
            </div>
          </details>
        )}
      </div>
    </>
  );
};

interface SliderRowProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  unit?: string;
  onChange: (val: number) => void;
}

const SliderRow: React.FC<SliderRowProps> = ({
  label,
  value,
  min,
  max,
  step,
  unit = '',
  onChange,
}) => (
  <label className="pp-slider-row">
    <div className="pp-slider-top">
      <span>{label}</span>
      <span className="pp-mono">
        {Number.isInteger(step) ? value.toFixed(0) : value.toFixed(2).replace(/\.?0+$/, '')}
        {unit}
      </span>
    </div>
    <input
      type="range"
      min={min}
      max={max}
      step={step}
      value={value}
      onChange={(e) => onChange(Number(e.target.value))}
    />
  </label>
);
