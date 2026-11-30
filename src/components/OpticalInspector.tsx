import React, { useState } from 'react';
import { ArrowCounterClockwise, Check, Copy, X } from '@phosphor-icons/react';
import type { MoodName } from '@cruxgarden/plasma-ui';
import type { PlasmaShaderParams, PresetKey } from '../types';
import { PRESETS } from '../presets';
import { PlasmaSurface } from './PlasmaSurface';

interface OpticalInspectorProps {
  presetKey: PresetKey;
  params: PlasmaShaderParams;
  liteMode: boolean;
  onChange: (patch: Partial<PlasmaShaderParams>) => void;
  onReset: () => void;
  onClose: () => void;
}

const MOODS: Array<{ value: MoodName; label: string }> = [
  { value: 'tidal', label: 'Tidal' },
  { value: 'aurora', label: 'Aurora' },
  { value: 'ember', label: 'Ember' },
];

export const OpticalInspector: React.FC<OpticalInspectorProps> = ({
  presetKey,
  params,
  liteMode,
  onChange,
  onReset,
  onClose,
}) => {
  const [copied, setCopied] = useState(false);
  const presetMeta = PRESETS[presetKey];

  const jsxSnippet = `<PlasmaProvider mood="${params.mood}" blend={${params.blend}} refraction={${params.refraction}} dispersion={${params.dispersion}} rim={${params.rim}} tint="${params.tint}" opacity={${params.opacity}} frost={${params.frost}} viscosity={${params.viscosity}} stretch={${params.stretch}} flow={${params.flow}}${
    params.rimColor !== 'iridescent' ? ` rimColor="${params.rimColor}"` : ''
  }${params.ambientDrops ? ' ambientDrops' : ''} theme="dark" />`;

  const copyJsx = async () => {
    try {
      await navigator.clipboard.writeText(jsxSnippet);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      // Ignore clipboard failure
    }
  };

  return (
    <PlasmaSurface
      as="aside"
      liteMode={liteMode}
      fuse={false}
      lean={false}
      radius={26}
      className="pp-inspector"
      plateClassName="pp-inspector-plate"
      ariaLabel="Playground 光学材质参数微调面板"
    >
      <div className="pp-inspector-head">
        <div>
          <div className="pp-inspector-kicker pp-mono">
            {presetMeta.index} · {presetMeta.label.toUpperCase()}
          </div>
          <h3 className="pp-inspector-title">{presetMeta.cnTitle} · 光学调校</h3>
        </div>
        <button
          type="button"
          className="pp-close-btn"
          onClick={onClose}
          aria-label="收起光学调校面板"
        >
          <X size={15} aria-hidden="true" />
        </button>
      </div>

      <p className="pp-inspector-desc">{presetMeta.subtitle}</p>

      <div className="pp-inspector-section">
        <div className="pp-inspector-sec-label">Mood · 背景流场</div>
        <div className="pp-seg pp-seg--full" role="group" aria-label="背景流场选择">
          {MOODS.map((m) => (
            <button
              key={m.value}
              type="button"
              className="pp-seg-btn"
              aria-pressed={params.mood === m.value}
              onClick={() => onChange({ mood: m.value })}
            >
              {m.label}
            </button>
          ))}
        </div>
      </div>

      <div className="pp-inspector-section">
        <div className="pp-inspector-sec-label">Motion · 流体物理</div>
        <SliderRow
          label="Viscosity · 粘滞"
          value={params.viscosity}
          min={0}
          max={1}
          step={0.05}
          onChange={(v) => onChange({ viscosity: v })}
        />
        <SliderRow
          label="Stretch · 拖拽拉伸"
          value={params.stretch}
          min={0}
          max={2.5}
          step={0.1}
          onChange={(v) => onChange({ stretch: v })}
        />
        <SliderRow
          label="Flow · 边缘波动"
          value={params.flow}
          min={0}
          max={2.5}
          step={0.1}
          onChange={(v) => onChange({ flow: v })}
        />
        <SliderRow
          label="Blend · 融合距离"
          value={params.blend}
          min={16}
          max={72}
          step={2}
          unit="px"
          onChange={(v) => onChange({ blend: v })}
        />
      </div>

      <div className="pp-inspector-section">
        <div className="pp-inspector-sec-label">Material &amp; Rim · 材质与折射</div>
        <SliderRow
          label="Opacity · 不透明度"
          value={params.opacity}
          min={0}
          max={1}
          step={0.05}
          onChange={(v) => onChange({ opacity: v })}
        />
        <SliderRow
          label="Frost · 磨砂雾度"
          value={params.frost}
          min={0}
          max={1}
          step={0.05}
          onChange={(v) => onChange({ frost: v })}
        />
        <SliderRow
          label="Refraction · 折射率"
          value={params.refraction}
          min={0}
          max={2}
          step={0.1}
          onChange={(v) => onChange({ refraction: v })}
        />
        <SliderRow
          label="Dispersion · 色散"
          value={params.dispersion}
          min={0}
          max={2.5}
          step={0.1}
          onChange={(v) => onChange({ dispersion: v })}
        />
        <SliderRow
          label="Rim · 边缘光强"
          value={params.rim}
          min={0}
          max={2}
          step={0.05}
          onChange={(v) => onChange({ rim: v })}
        />
        <SliderRow
          label="Glow · 环境辉光"
          value={params.glow}
          min={0}
          max={2}
          step={0.1}
          onChange={(v) => onChange({ glow: v })}
        />

        <label className="pp-switch-row">
          <span>Ambient Drops · 游离液滴</span>
          <input
            type="checkbox"
            checked={params.ambientDrops}
            onChange={(e) => onChange({ ambientDrops: e.target.checked })}
          />
        </label>
      </div>

      <div className="pp-inspector-foot">
        <button type="button" className="pp-pill-btn" onClick={onReset}>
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
    </PlasmaSurface>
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
