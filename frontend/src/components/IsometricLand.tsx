import { memo, useState } from 'react';
import type { ForestBiome } from '../data/forests';
import { getSpeciesById, PLOTS_PER_FOREST } from '../data/forests';
import type { FocusSession } from '../types';
import { formatDDMMYYYY } from '../utils/dates';
import { PlantIllustration } from './PlantIllustration';

interface IsometricLandProps {
  biome: ForestBiome;
  trees: FocusSession[]; // up to 16 trees for this forest
  /** If currently viewing the active (latest) forest while timer is running */
  growingSpeciesId?: string;
  growingMinutes?: number;
  growingProgress?: number; // 0..1 when running
  isGrowing?: boolean;
}

/**
 * 4x4 Isometric Monochrome Land Plot inspired by Forest: Stay Focused.
 * Renders an elevated 3D diamond land slab with biome-specific monochrome terrain lines
 * and places each planted tree onto its isometric tile in back-to-front painter's order.
 */
export const IsometricLand = memo(function IsometricLand({
  biome,
  trees,
  growingSpeciesId,
  growingMinutes = 25,
  growingProgress = 0,
  isGrowing = false,
}: IsometricLandProps) {
  const [selectedSlot, setSelectedSlot] = useState<number | null>(null);

  // Isometric projection math for a 4x4 grid centered in a 520x340 viewBox
  const originX = 260;
  const originY = 98;
  const tileW = 54; // half-width of one isometric tile
  const tileH = 27; // half-height of one isometric tile

  const project = (col: number, row: number) => ({
    x: originX + (col - row) * tileW,
    y: originY + (col + row) * tileH,
  });

  // Outer slab corners (4x4 grid spans col 0..4, row 0..4)
  const topCorner = project(0, 0);
  const rightCorner = project(4, 0);
  const bottomCorner = project(4, 4);
  const leftCorner = project(0, 4);
  const slabDepth = 22;

  // Build 16 slots in painter's order (back-to-front: ascending row + col)
  const slots: { index: number; row: number; col: number; cx: number; cy: number }[] = [];
  for (let row = 0; row < 4; row++) {
    for (let col = 0; col < 4; col++) {
      const center = project(col + 0.5, row + 0.5);
      slots.push({
        index: row * 4 + col,
        row,
        col,
        cx: center.x,
        cy: center.y,
      });
    }
  }
  // Sort back-to-front for natural depth overlap
  const orderedSlots = [...slots].sort((a, b) => a.row + a.col - (b.row + b.col));

  const inspectedTree =
    selectedSlot != null && trees[selectedSlot] ? trees[selectedSlot] : null;
  const nextOpenSlotIndex = trees.length < PLOTS_PER_FOREST ? trees.length : -1;

  return (
    <div className="space-y-3">
      <div className="relative w-full border border-[var(--border)] bg-[var(--surface)] overflow-hidden">
        {/* Biome header overlay */}
        <div className="flex items-center justify-between px-4 pt-3 pb-1">
          <div>
            <div className="flex items-center gap-2">
              <span className="font-mono-num text-[10px] uppercase tracking-widest border border-[var(--border-strong)] px-1.5 py-0.5 font-semibold">
                Forest #{biome.number}
              </span>
              {biome.isRandomized && (
                <span className="font-mono-num text-[10px] uppercase text-[var(--fg-muted)]">
                  Endless · Random
                </span>
              )}
            </div>
            <h3 className="text-base font-semibold tracking-tight mt-1">
              {biome.name}
            </h3>
            <p className="text-[11px] text-[var(--fg-muted)]">{biome.subtitle}</p>
          </div>
          <div className="text-right font-mono-num">
            <div className="text-sm font-bold">
              {trees.length}/{PLOTS_PER_FOREST}
            </div>
            <div className="text-[10px] text-[var(--fg-muted)] uppercase">
              {trees.length >= PLOTS_PER_FOREST ? 'Land Full' : 'Plots Filled'}
            </div>
          </div>
        </div>

        {/* Isometric Land SVG */}
        <div className="w-full flex justify-center px-2 pb-4">
          <svg
            viewBox="0 0 520 340"
            className="w-full max-w-[540px] h-auto select-none"
            role="img"
            aria-label={`${biome.name} isometric forest land with ${trees.length} trees`}
          >
            {/* Subtle drop shadow under floating island */}
            <polygon
              points={`${topCorner.x},${topCorner.y + slabDepth + 14} ${rightCorner.x},${rightCorner.y + slabDepth + 14} ${bottomCorner.x},${bottomCorner.y + slabDepth + 14} ${leftCorner.x},${leftCorner.y + slabDepth + 14}`}
              fill="currentColor"
              fillOpacity="0.06"
            />

            {/* Left 3D Slab Side */}
            <polygon
              points={`${leftCorner.x},${leftCorner.y} ${bottomCorner.x},${bottomCorner.y} ${bottomCorner.x},${bottomCorner.y + slabDepth} ${leftCorner.x},${leftCorner.y + slabDepth}`}
              fill="currentColor"
              fillOpacity="0.16"
              stroke="currentColor"
              strokeWidth="1.2"
            />

            {/* Right 3D Slab Side (darker monochrome shade) */}
            <polygon
              points={`${bottomCorner.x},${bottomCorner.y} ${rightCorner.x},${rightCorner.y} ${rightCorner.x},${rightCorner.y + slabDepth} ${bottomCorner.x},${bottomCorner.y + slabDepth}`}
              fill="currentColor"
              fillOpacity="0.82"
              stroke="currentColor"
              strokeWidth="1.2"
            />

            {/* Top Surface Diamond */}
            <polygon
              points={`${topCorner.x},${topCorner.y} ${rightCorner.x},${rightCorner.y} ${bottomCorner.x},${bottomCorner.y} ${leftCorner.x},${leftCorner.y}`}
              fill="var(--bg)"
              stroke="currentColor"
              strokeWidth="1.6"
            />

            {/* Biome-specific monochrome ground texture */}
            {biome.terrain === 'zen' && (
              <g stroke="currentColor" strokeOpacity="0.14" strokeWidth="1" fill="none">
                {[0.6, 1.4, 2.2, 3.0, 3.6].map((r) => {
                  const p1 = project(0.2, r);
                  const p2 = project(3.8, r);
                  return <line key={r} x1={p1.x} y1={p1.y} x2={p2.x} y2={p2.y} />;
                })}
              </g>
            )}

            {biome.terrain === 'contour' && (
              <g stroke="currentColor" strokeOpacity="0.16" strokeWidth="1" fill="none">
                {[0.5, 1.1, 1.7].map((inset) => {
                  const a = project(inset, inset);
                  const b = project(4 - inset, inset);
                  const c = project(4 - inset, 4 - inset);
                  const d = project(inset, 4 - inset);
                  return (
                    <polygon
                      key={inset}
                      points={`${a.x},${a.y} ${b.x},${b.y} ${c.x},${c.y} ${d.x},${d.y}`}
                    />
                  );
                })}
              </g>
            )}

            {biome.terrain === 'hatch' && (
              <g stroke="currentColor" strokeOpacity="0.12" strokeWidth="1">
                {[0.5, 1.5, 2.5, 3.5].map((k) => {
                  const p1 = project(k, 0);
                  const p2 = project(k, 4);
                  return (
                    <line
                      key={k}
                      x1={p1.x}
                      y1={p1.y}
                      x2={p2.x}
                      y2={p2.y}
                      strokeDasharray="4 4"
                    />
                  );
                })}
              </g>
            )}

            {/* 4x4 Isometric Grid Lines */}
            <g stroke="currentColor" strokeOpacity="0.18" strokeWidth="0.9">
              {[1, 2, 3].map((i) => {
                const a = project(i, 0);
                const b = project(i, 4);
                const c = project(0, i);
                const d = project(4, i);
                return (
                  <g key={i}>
                    <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} />
                    <line x1={c.x} y1={c.y} x2={d.x} y2={d.y} />
                  </g>
                );
              })}
            </g>

            {/* Planted Trees + Active Growing Plot in back-to-front depth order */}
            {orderedSlots.map((slot) => {
              const tree = trees[slot.index];
              const isNextGrowing =
                !tree && isGrowing && slot.index === nextOpenSlotIndex && growingSpeciesId;
              const isSelected = selectedSlot === slot.index;

              if (!tree && !isNextGrowing) {
                // Empty subtle plot marker
                return (
                  <circle
                    key={slot.index}
                    cx={slot.cx}
                    cy={slot.cy}
                    r="2"
                    fill="currentColor"
                    fillOpacity="0.16"
                  />
                );
              }

              const treeSize = 74;
              return (
                <g
                  key={slot.index}
                  transform={`translate(${slot.cx - treeSize / 2}, ${slot.cy - treeSize + 10})`}
                  onClick={() => tree && setSelectedSlot(isSelected ? null : slot.index)}
                  className={tree ? 'cursor-pointer' : ''}
                >
                  {isSelected && (
                    <ellipse
                      cx={treeSize / 2}
                      cy={treeSize - 10}
                      rx="20"
                      ry="9"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.8"
                      strokeDasharray="3 2"
                    />
                  )}
                  <PlantIllustration
                    type={tree ? tree.plant_type : growingSpeciesId!}
                    size={treeSize}
                    durationMinutes={tree ? tree.duration_minutes : growingMinutes}
                    growth={tree ? 1 : growingProgress}
                    showGround={true}
                  />
                </g>
              );
            })}
          </svg>
        </div>

        {/* Selected Tree Inspector Bar */}
        {inspectedTree && (
          <div className="border-t border-[var(--border)] bg-[var(--bg)] px-4 py-2.5 flex items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-2.5 min-w-0">
              <PlantIllustration
                type={inspectedTree.plant_type}
                size={28}
                showGround={false}
              />
              <div className="min-w-0">
                <span className="font-semibold">
                  {getSpeciesById(inspectedTree.plant_type).name}
                </span>
                <span className="font-mono-num text-[11px] text-[var(--fg-muted)] ml-2">
                  {inspectedTree.duration_minutes}m · {formatDDMMYYYY(inspectedTree.date)}
                </span>
                {inspectedTree.label && (
                  <span className="text-[11px] text-[var(--fg-muted)] ml-2">
                    — {inspectedTree.label}
                  </span>
                )}
              </div>
            </div>
            <button
              type="button"
              onClick={() => setSelectedSlot(null)}
              className="font-mono-num text-[10px] uppercase text-[var(--fg-muted)] hover:text-[var(--fg)] cursor-pointer"
            >
              Close
            </button>
          </div>
        )}
      </div>
    </div>
  );
});
