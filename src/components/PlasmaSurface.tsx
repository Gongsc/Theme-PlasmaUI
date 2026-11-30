import React from 'react';
import { Plasma, type Offset } from '@cruxgarden/plasma-ui';

export interface PlasmaSurfaceProps {
  as?: 'div' | 'header' | 'section' | 'article' | 'aside';
  liteMode: boolean;
  className?: string;
  plateClassName?: string;
  noPlate?: boolean;
  radius?: number;
  fuse?: boolean;
  lean?: number | false;
  tint?: string;
  opacity?: number;
  frost?: number;
  elevation?: number;
  draggable?: boolean;
  snap?: boolean;
  group?: string;
  bounds?: React.RefObject<HTMLElement | null>;
  offset?: Offset;
  defaultOffset?: Offset;
  onDragEnd?: (offset: Offset) => void;
  onJoinChange?: (joined: boolean) => void;
  onClick?: React.MouseEventHandler<HTMLElement>;
  style?: React.CSSProperties;
  ariaLabel?: string;
  children: React.ReactNode;
}

export const PlasmaSurface: React.FC<PlasmaSurfaceProps> = ({
  as = 'div',
  liteMode,
  className = '',
  plateClassName = '',
  noPlate = false,
  radius = 26,
  fuse = true,
  lean = 6,
  tint,
  opacity,
  frost,
  elevation,
  draggable = false,
  snap = true,
  group,
  bounds,
  offset,
  defaultOffset,
  onDragEnd,
  onJoinChange,
  onClick,
  style,
  ariaLabel,
  children,
}) => {
  const inner = noPlate ? (
    children
  ) : (
    <div className={`pp-plate ${plateClassName}`.trim()}>{children}</div>
  );

  if (liteMode) {
    const Tag = as;
    return (
      <Tag
        className={`pp-lite-shell ${className}`.trim()}
        style={{ borderRadius: `${radius}px`, ...style }}
        onClick={onClick}
        aria-label={ariaLabel}
      >
        {inner}
      </Tag>
    );
  }

  return (
    <Plasma
      as={as}
      className={`pp-plasma-shell ${className}`.trim()}
      style={style}
      radius={radius}
      fuse={fuse}
      lean={lean}
      tint={tint}
      opacity={opacity}
      frost={frost}
      elevation={elevation}
      draggable={draggable}
      snap={snap}
      group={group}
      bounds={bounds}
      offset={offset}
      defaultOffset={defaultOffset}
      onDragEnd={onDragEnd}
      onJoinChange={onJoinChange}
      onClick={onClick}
      aria-label={ariaLabel}
    >
      {inner}
    </Plasma>
  );
};
