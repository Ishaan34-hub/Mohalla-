import React from 'react';
import { GameHudState } from '../game/types';
import { DHAYARI_EW_ROADS, DHAYARI_NS_ROADS, EW_ROADS, NS_ROADS } from '../game/world';

interface MinimapProps {
  hud: GameHudState;
  mapId?: 'pune_dhayari' | 'mohalla';
  compact?: boolean;
}

export const Minimap: React.FC<MinimapProps> = ({ hud, mapId = 'pune_dhayari', compact }) => {
  const isDhayari = mapId === 'pune_dhayari';
  const size = compact ? 116 : 148;
  const half = size / 2;
  const worldSpan = isDhayari ? 185 : 135; // meters visible across radar
  const scale = size / worldSpan;

  const ewRoads = isDhayari ? DHAYARI_EW_ROADS : EW_ROADS;
  const nsRoads = isDhayari ? DHAYARI_NS_ROADS : NS_ROADS;
  const roadLen = isDhayari ? 280 : 170;
  const roadHalf = isDhayari ? 140 : 85;

  // Convert world (x, z) to radar SVG coordinates centered on player, rotated by cameraHeading
  const cosA = Math.cos(hud.cameraHeading);
  const sinA = Math.sin(hud.cameraHeading);

  const project = (wx: number, wz: number) => {
    const dx = wx - hud.playerX;
    const dz = wz - hud.playerZ;
    const rx = dx * cosA - dz * sinA;
    const rz = dx * sinA + dz * cosA;
    return {
      x: half + rx * scale,
      y: half + rz * scale,
    };
  };

  // Player relative arrow rotation
  const playerRelAngleDeg = ((hud.cameraHeading - hud.playerHeading) * 180) / Math.PI;
  const camDeg = (hud.cameraHeading * 180) / Math.PI;

  return (
    <div
      className="relative rounded-full border-2 border-amber-400/70 bg-stone-950/90 shadow-lg overflow-hidden shrink-0"
      style={{ width: size, height: size }}
      aria-label="Neighborhood Mini-map"
    >
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
        {/* Ground & Road Grid rotated around player */}
        <g transform={`translate(${half}, ${half}) rotate(${camDeg}) translate(${-hud.playerX * scale}, ${-hud.playerZ * scale})`}>
          <rect x={-190 * scale} y={-190 * scale} width={380 * scale} height={380 * scale} fill="#262925" />

          {/* Mutha Canal on Pune Dhayari map */}
          {isDhayari && (
            <rect x={-190 * scale} y={63.2 * scale} width={380 * scale} height={7.6 * scale} fill="#0e7490" />
          )}

          {/* Central Neighborhood Building Blocks */}
          <rect x={-59 * scale} y={-49 * scale} width={53 * scale} height={43 * scale} rx={2} fill="#3c3730" />
          <rect x={6 * scale} y={-49 * scale} width={53 * scale} height={43 * scale} rx={2} fill="#3c3730" />
          <rect x={-59 * scale} y={6 * scale} width={53 * scale} height={43 * scale} rx={2} fill="#3c3730" />
          <rect x={6 * scale} y={6 * scale} width={53 * scale} height={43 * scale} rx={2} fill="#3c3730" />

          {/* Outer Dhayari Sector Blocks */}
          {isDhayari && (
            <>
              <rect x={-59 * scale} y={-104 * scale} width={53 * scale} height={43 * scale} rx={2} fill="#35312b" />
              <rect x={6 * scale} y={-104 * scale} width={53 * scale} height={43 * scale} rx={2} fill="#35312b" />
              <rect x={-114 * scale} y={-49 * scale} width={43 * scale} height={43 * scale} rx={2} fill="#35312b" />
              <rect x={71 * scale} y={-49 * scale} width={43 * scale} height={43 * scale} rx={2} fill="#35312b" />
              <rect x={-114 * scale} y={6 * scale} width={43 * scale} height={43 * scale} rx={2} fill="#35312b" />
              <rect x={71 * scale} y={6 * scale} width={43 * scale} height={43 * scale} rx={2} fill="#35312b" />
              <rect x={-59 * scale} y={76 * scale} width={53 * scale} height={33 * scale} rx={2} fill="#35312b" />
              <rect x={6 * scale} y={76 * scale} width={53 * scale} height={33 * scale} rx={2} fill="#35312b" />
            </>
          )}

          {/* East-West Roads */}
          {ewRoads.map((rz) => (
            <rect
              key={`ew-${rz}`}
              x={-roadHalf * scale}
              y={(rz - 5) * scale}
              width={roadLen * scale}
              height={10 * scale}
              fill="#57534e"
            />
          ))}

          {/* North-South Roads */}
          {nsRoads.map((rx) => (
            <rect
              key={`ns-${rx}`}
              x={(rx - 5) * scale}
              y={-roadHalf * scale}
              width={10 * scale}
              height={roadLen * scale}
              fill="#57534e"
            />
          ))}
        </g>

        {/* Entities (vehicles, buildings, traffic, active mission) */}
        {hud.minimapEntities.map((ent, idx) => {
          const p = project(ent.x, ent.z);
          const dx = p.x - half;
          const dy = p.y - half;
          const dist = Math.hypot(dx, dy);
          const maxR = half - 8;

          if (ent.type === 'mission') {
            const clampedX = dist > maxR ? half + (dx / dist) * maxR : p.x;
            const clampedY = dist > maxR ? half + (dy / dist) * maxR : p.y;
            return (
              <g key={`m-${idx}`}>
                <circle cx={clampedX} cy={clampedY} r={5.5} fill="#22c55e" stroke="#052e16" strokeWidth={1.5} />
              </g>
            );
          }

          if (dist > half - 4) return null;

          if (ent.type === 'building') {
            return (
              <rect
                key={`b-${idx}`}
                x={p.x - 3.5}
                y={p.y - 3.5}
                width={7}
                height={7}
                rx={1.5}
                fill={ent.color}
                stroke="#1c1917"
                strokeWidth={1}
              />
            );
          }

          return (
            <circle
              key={`e-${idx}`}
              cx={p.x}
              cy={p.y}
              r={ent.type === 'vehicle' ? 3.2 : 2.1}
              fill={ent.color}
              stroke="#09090b"
              strokeWidth={0.8}
            />
          );
        })}

        {/* Player Arrow at Center */}
        <g transform={`translate(${half}, ${half}) rotate(${playerRelAngleDeg})`}>
          <polygon points="0,-7 5,6 0,3 -5,6" fill="#facc15" stroke="#1c1917" strokeWidth={1.2} />
        </g>

        {/* North Marker on Radar Rim */}
        <g transform={`translate(${half + Math.sin(hud.cameraHeading) * (half - 9)}, ${half - Math.cos(hud.cameraHeading) * (half - 9)})`}>
          <circle r={7} fill="#0c0a09" stroke="#f59e0b" strokeWidth={1} />
          <text
            textAnchor="middle"
            dominantBaseline="central"
            fill="#fbbf24"
            fontSize="8"
            fontWeight="bold"
          >
            N
          </text>
        </g>
      </svg>
    </div>
  );
};
