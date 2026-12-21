/**
 * Minimal react-native-svg surface for the web preview. The app imports the real
 * native SVG renderer; this shim lets the same components render in a browser.
 */
import React from 'react';

type Common = Record<string, unknown>;

export default function Svg({ width, height, viewBox, fill, children, style }: any) {
  return (
    <svg width={width} height={height} viewBox={viewBox} fill={fill ?? 'none'} style={{ display: 'block', ...(style as object) }}>
      {children}
    </svg>
  );
}

export const Path = ({ d, stroke, strokeWidth, strokeLinecap, strokeLinejoin, fill, ...rest }: any) => (
  <path
    d={d}
    stroke={stroke}
    strokeWidth={strokeWidth}
    strokeLinecap={strokeLinecap}
    strokeLinejoin={strokeLinejoin}
    fill={fill}
    {...(rest as Common)}
  />
);

export const Circle = ({ cx, cy, r, fill, stroke, strokeWidth }: any) => (
  <circle cx={cx} cy={cy} r={r} fill={fill} stroke={stroke} strokeWidth={strokeWidth} />
);

export const Rect = ({ x, y, width, height, rx, fill, stroke, strokeWidth }: any) => (
  <rect x={x} y={y} width={width} height={height} rx={rx} fill={fill} stroke={stroke} strokeWidth={strokeWidth} />
);

export const Line = ({ x1, y1, x2, y2, stroke, strokeWidth }: any) => (
  <line x1={x1} y1={y1} x2={x2} y2={y2} stroke={stroke} strokeWidth={strokeWidth} />
);

export const G = ({ children, ...rest }: any) => <g {...(rest as Common)}>{children}</g>;
export const Defs = ({ children }: any) => <defs>{children}</defs>;
export const LinearGradient = ({ id, x1, y1, x2, y2, children }: any) => (
  <linearGradient id={id} x1={x1} y1={y1} x2={x2} y2={y2}>
    {children}
  </linearGradient>
);
export const Stop = ({ offset, stopColor, stopOpacity }: any) => (
  <stop offset={offset} stopColor={stopColor} stopOpacity={stopOpacity} />
);
export const Polyline = ({ points, stroke, strokeWidth, fill }: any) => (
  <polyline points={points} stroke={stroke} strokeWidth={strokeWidth} fill={fill ?? 'none'} />
);
