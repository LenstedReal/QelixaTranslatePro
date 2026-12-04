import { memo } from 'react';
import Svg, { Circle, Ellipse, Line, Path, Polygon, Polyline, Rect } from 'react-native-svg';
import { ICONS, type IconName, type IconShape } from './iconData';

export type { IconName };

interface Props {
  name: IconName;
  size?: number;
  color: string;
  strokeWidth?: number;
  fill?: string;
}

/**
 * Lucide line icons drawn with react-native-svg (one consistent stroke family, as the UI kit asks).
 * Default stroke 1.7 on the 24-unit grid matches the line weight of the reference screens.
 */
export const Icon = memo(function Icon({ name, size = 20, color, strokeWidth = 1.7, fill = 'none' }: Props) {
  const shapes: readonly IconShape[] = ICONS[name];
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      {shapes.map(([tag, raw], i) => {
        const a: Record<string, string> = {};
        for (const [k, v] of Object.entries(raw)) a[k] = v === 'currentColor' ? color : v;
        const common = {
          stroke: color,
          strokeWidth,
          strokeLinecap: 'round' as const,
          strokeLinejoin: 'round' as const,
          fill: a.fill ?? fill,
        };
        switch (tag) {
          case 'path':
            return <Path key={i} {...common} d={a.d} />;
          case 'circle':
            return <Circle key={i} {...common} cx={a.cx} cy={a.cy} r={a.r} />;
          case 'ellipse':
            return <Ellipse key={i} {...common} cx={a.cx} cy={a.cy} rx={a.rx} ry={a.ry} />;
          case 'rect':
            return <Rect key={i} {...common} x={a.x} y={a.y} width={a.width} height={a.height} rx={a.rx} ry={a.ry} />;
          case 'line':
            return <Line key={i} {...common} x1={a.x1} y1={a.y1} x2={a.x2} y2={a.y2} />;
          case 'polyline':
            return <Polyline key={i} {...common} points={a.points} />;
          case 'polygon':
            return <Polygon key={i} {...common} points={a.points} />;
          default:
            return null;
        }
      })}
    </Svg>
  );
});
