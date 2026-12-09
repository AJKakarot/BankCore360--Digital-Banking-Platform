"use client";

import React, { useMemo, useState } from "react";
import { Sparkles, Layers } from "lucide-react";
import { VectorPoint } from "@/lib/api";

interface VectorConstellationProps {
  points: VectorPoint[];
  matchedChunkIds?: number[];
  queryPoint?: { x: number; y: number } | null;
  queryLabel?: string;
  highlightDocId?: number | null;
  heightClass?: string;
}

const CATEGORY_COLORS: Record<string, string> = {
  "Personal Loan Policy": "#60A5FA",
  "Home Loan Policy": "#34D399",
  "Education Loan Policy": "#A78BFA",
  "Business Loan Policy": "#FBBF24",
  "KYC and Document Policy": "#F472B6",
  "Interest Rate Policy": "#38BDF8",
  "Repayment and EMI Policy": "#FB923C",
  "Loan Eligibility Policy": "#2DD4BF",
  "General Banking Policy": "#94A3B8",
};

function getColorForCategory(category: string): string {
  return CATEGORY_COLORS[category] || "#94A3B8";
}

function toSvgCoord(v: number, size: number, pad = 28): number {
  const clamped = Math.max(0, Math.min(100, Number.isFinite(v) ? v : 50));
  return pad + (clamped / 100) * (size - pad * 2);
}

export default function VectorConstellation({
  points,
  matchedChunkIds = [],
  queryPoint = null,
  queryLabel,
  highlightDocId = null,
  heightClass = "h-[300px]",
}: VectorConstellationProps) {
  const [selectedPoint, setSelectedPoint] = useState<VectorPoint | null>(null);

  const matchedSet = useMemo(() => new Set(matchedChunkIds), [matchedChunkIds]);
  const width = 360;
  const height = 270;

  const matchedPoints = useMemo(
    () => points.filter((p) => matchedSet.has(p.chunkId)),
    [points, matchedSet]
  );

  const qx = queryPoint ? toSvgCoord(queryPoint.x, width) : null;
  const qy = queryPoint ? toSvgCoord(queryPoint.y, height) : null;

  const activePoint =
    selectedPoint ||
    points.find((p) => p.isNew || (highlightDocId !== null && p.documentId === highlightDocId)) ||
    matchedPoints[0] ||
    null;

  return (
    <div className="space-y-2.5">
      <div className={`relative w-full ${heightClass} rounded-2xl bg-[#111111] border border-[#262626] overflow-hidden`}>
        <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-full select-none">
          <defs>
            <radialGradient id="queryGlow" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#CAFF33" stopOpacity="0.6" />
              <stop offset="100%" stopColor="#CAFF33" stopOpacity="0" />
            </radialGradient>
            <radialGradient id="newGlow" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#34D399" stopOpacity="0.55" />
              <stop offset="100%" stopColor="#34D399" stopOpacity="0" />
            </radialGradient>
          </defs>

          {/* Subtle Constellation Grid */}
          {[20, 40, 60, 80].map((pct) => {
            const gx = toSvgCoord(pct, width);
            const gy = toSvgCoord(pct, height);
            return (
              <g key={pct} opacity={0.18}>
                <line x1={gx} y1={14} x2={gx} y2={height - 14} stroke="#525252" strokeDasharray="3 4" />
                <line x1={14} y1={gy} x2={width - 14} y2={gy} stroke="#525252" strokeDasharray="3 4" />
              </g>
            );
          })}

          {/* Constellation Lines from Query Star to Matched Chunk Stars */}
          {qx !== null &&
            qy !== null &&
            matchedPoints.map((mp) => {
              const mx = toSvgCoord(mp.x, width);
              const my = toSvgCoord(mp.y, height);
              return (
                <line
                  key={`link-${mp.chunkId}`}
                  x1={qx}
                  y1={qy}
                  x2={mx}
                  y2={my}
                  stroke="#CAFF33"
                  strokeWidth={1.6}
                  strokeOpacity={0.75}
                  strokeDasharray="4 3"
                />
              );
            })}

          {/* Policy Chunk Stars */}
          {points.map((pt) => {
            const cx = toSvgCoord(pt.x, width);
            const cy = toSvgCoord(pt.y, height);
            const isMatched = matchedSet.has(pt.chunkId);
            const isNew = pt.isNew || (highlightDocId !== null && pt.documentId === highlightDocId);
            const isSelected = activePoint?.chunkId === pt.chunkId;
            const fill = isMatched ? "#CAFF33" : isNew ? "#34D399" : getColorForCategory(pt.category);

            return (
              <g
                key={pt.chunkId}
                onClick={() => setSelectedPoint(pt)}
                className="cursor-pointer"
              >
                {isNew && <circle cx={cx} cy={cy} r={14} fill="url(#newGlow)" />}
                {isMatched && <circle cx={cx} cy={cy} r={12} fill="url(#queryGlow)" />}
                {isSelected && (
                  <circle
                    cx={cx}
                    cy={cy}
                    r={9}
                    fill="none"
                    stroke="#FFFFFF"
                    strokeWidth={1.2}
                    strokeOpacity={0.75}
                  />
                )}
                <circle
                  cx={cx}
                  cy={cy}
                  r={isMatched || isNew ? 5.2 : 3.4}
                  fill={fill}
                  fillOpacity={isMatched || isNew ? 1 : 0.78}
                  stroke="#0D0D0D"
                  strokeWidth={1}
                />
              </g>
            );
          })}

          {/* Query Star */}
          {qx !== null && qy !== null && (
            <g>
              <circle cx={qx} cy={qy} r={18} fill="url(#queryGlow)" />
              <circle
                cx={qx}
                cy={qy}
                r={10}
                fill="none"
                stroke="#CAFF33"
                strokeWidth={1.2}
                strokeOpacity={0.65}
              />
              {/* 4-point star polygon */}
              <polygon
                points={`${qx},${qy - 7} ${qx + 2.2},${qy - 2.2} ${qx + 7},${qy} ${qx + 2.2},${qy + 2.2} ${qx},${qy + 7} ${qx - 2.2},${qy + 2.2} ${qx - 7},${qy} ${qx - 2.2},${qy - 2.2}`}
                fill="#CAFF33"
                stroke="#0D0D0D"
                strokeWidth={0.8}
              />
            </g>
          )}
        </svg>

        {/* Corner Legend */}
        <div className="absolute top-2.5 left-2.5 flex items-center gap-2 bg-[#161616]/90 backdrop-blur border border-[#262626] px-2.5 py-1 rounded-full text-[10px] text-neutral-300">
          <Sparkles className="w-3 h-3 text-[#CAFF33]" />
          <span>{points.length} Vectors</span>
          {matchedPoints.length > 0 && (
            <span className="text-[#CAFF33] font-bold">· {matchedPoints.length} Matched</span>
          )}
        </div>

        <div className="absolute bottom-2 right-2.5 flex items-center gap-3 bg-[#161616]/90 backdrop-blur border border-[#262626] px-2.5 py-1 rounded-full text-[10px] text-neutral-400">
          {queryPoint && (
            <span className="flex items-center gap-1 text-[#CAFF33]">
              <span className="w-2 h-2 rounded-full bg-[#CAFF33]" />
              <span>Query</span>
            </span>
          )}
          <span className="flex items-center gap-1">
            <span className="w-2 h-2 rounded-full bg-emerald-400" />
            <span>New / Active</span>
          </span>
        </div>
      </div>

      {/* Selected or Matched Star Inspector */}
      {activePoint ? (
        <div className="p-3 rounded-xl bg-[#161616] border border-[#262626] space-y-1 text-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="font-bold text-white truncate">{activePoint.title}</span>
            <span className="shrink-0 font-mono text-[10px] px-2 py-0.5 rounded-full bg-[#222222] text-[#CAFF33] border border-[#333333]">
              Chunk #{activePoint.chunkIndex}
            </span>
          </div>
          <div className="text-[10px] text-neutral-400 flex items-center gap-1.5">
            <Layers className="w-3 h-3 text-[#CAFF33]" />
            <span>{activePoint.category}</span>
            {matchedSet.has(activePoint.chunkId) && (
              <span className="text-[#CAFF33] font-semibold">· Retrieved for query</span>
            )}
            {(activePoint.isNew || (highlightDocId !== null && activePoint.documentId === highlightDocId)) && (
              <span className="text-emerald-400 font-semibold">· Newly Indexed</span>
            )}
          </div>
          <p className="text-[11px] text-neutral-300 leading-relaxed line-clamp-3">
            {activePoint.preview}
          </p>
        </div>
      ) : (
        <div className="p-3 rounded-xl bg-[#161616] border border-[#262626] text-[11px] text-neutral-400">
          {queryLabel
            ? `Vector constellation updated for "${queryLabel}". Click any star to inspect its policy chunk.`
            : "Click any star to inspect its policy chunk or ask a question to watch the query star connect."}
        </div>
      )}
    </div>
  );
}
