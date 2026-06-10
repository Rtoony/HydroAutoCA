import { useCallback, useMemo, useRef, useState } from "react";
import { Lock, Unlock } from "lucide-react";

import TitleBlock from "@/features/export/components/TitleBlock";
import { ZOOM, TILE_SIZE, CHEMICALS } from "@/lib/constants";
import type { ExhibitLayerConfig, Project, SurfaceParameter, Well } from "@/types/domain";
import {
  lonToTileX,
  latToTileY,
  getTileUrl,
  project as gisProject,
  getTriangles,
  generateContours,
  calculateGradient,
  type ContourSegment,
} from "../lib/gisUtils";

// 8.5" x 11" at 96 DPI
const SHEET_W = 816;
const SHEET_H = 1056;
const MARGIN = 40;
const VIEW_W = SHEET_W - MARGIN * 2; // 736
const VIEW_H = SHEET_H - MARGIN * 2; // 976

interface ExhibitPreviewProps {
  project: Project;
  wells: Well[];
  parameter: SurfaceParameter;
  contourInterval: number;
  layerConfig: ExhibitLayerConfig;
  sheetTitle: string;
  sheetNumber: string;
  basemapSource: string;
}

function getWellValue(well: Well, parameter: SurfaceParameter): number {
  switch (parameter) {
    case "elevation": return well.elevation;
    case "benzene": return well.benzene;
    case "mtbe": return well.mtbe;
    case "toluene": return well.toluene;
    case "xylene": return well.xylene;
    case "nitrate": return well.nitrate;
    case "pce": return well.pce;
    case "tph_g": return well.tphG;
  }
}

export function ExhibitPreview({
  project,
  wells,
  parameter,
  contourInterval,
  layerConfig,
  sheetTitle,
  sheetNumber,
  basemapSource,
}: ExhibitPreviewProps) {
  const [panOffset, setPanOffset] = useState({ x: 0, y: 0 });
  const [isLocked, setIsLocked] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const dragStart = useRef({ x: 0, y: 0, panX: 0, panY: 0 });
  const containerRef = useRef<HTMLDivElement>(null);

  // Compute center from actual wells
  const wellCenter = useMemo(() => {
    if (wells.length === 0) {
      return { lat: project.wells[0]?.lat ?? 38.45, lon: project.wells[0]?.lon ?? -122.72 };
    }
    const avgLat = wells.reduce((s, w) => s + w.lat, 0) / wells.length;
    const avgLon = wells.reduce((s, w) => s + w.lon, 0) / wells.length;
    return { lat: avgLat, lon: avgLon };
  }, [wells, project.wells]);

  // Compute scale to fit wells in viewport
  const visualScale = useMemo(() => {
    if (wells.length < 2) return 1.5;
    const points = wells.map((w) =>
      gisProject(w.lat, w.lon, wellCenter.lat, wellCenter.lon, ZOOM, VIEW_W, VIEW_H),
    );
    const xs = points.map((p) => p.x);
    const ys = points.map((p) => p.y);
    const extentX = Math.max(...xs) - Math.min(...xs);
    const extentY = Math.max(...ys) - Math.min(...ys);
    const maxExtent = Math.max(extentX, extentY);
    if (maxExtent < 1) return 1.5;
    // Fit with 30% padding
    return Math.min(VIEW_W, VIEW_H) * 0.7 / maxExtent;
  }, [wells, wellCenter]);

  // Auto-center offset (centers wells in the viewport)
  const autoCenter = useMemo(() => {
    if (wells.length === 0) return { x: 0, y: 0 };
    const points = wells.map((w) =>
      gisProject(w.lat, w.lon, wellCenter.lat, wellCenter.lon, ZOOM, VIEW_W, VIEW_H),
    );
    const xs = points.map((p) => p.x * visualScale);
    const ys = points.map((p) => p.y * visualScale);
    const cx = (Math.min(...xs) + Math.max(...xs)) / 2;
    const cy = (Math.min(...ys) + Math.max(...ys)) / 2;
    return { x: VIEW_W / 2 - cx, y: VIEW_H / 2 - cy };
  }, [wells, wellCenter, visualScale]);

  // Combined offset = auto-center + user pan
  const totalOffset = {
    x: autoCenter.x + panOffset.x,
    y: autoCenter.y + panOffset.y,
  };

  // TIN triangles
  const triangles = useMemo(() => {
    if (wells.length < 3) return [];
    return getTriangles(wells, VIEW_W, VIEW_H, totalOffset.x, totalOffset.y, visualScale, parameter, "tin", wellCenter.lat, wellCenter.lon);
  }, [wells, totalOffset.x, totalOffset.y, visualScale, parameter, wellCenter]);

  // Contours
  const contours = useMemo<ContourSegment[]>(() => {
    if (triangles.length === 0 || contourInterval <= 0) return [];
    return generateContours(triangles, contourInterval);
  }, [triangles, contourInterval]);

  // Contour labels — one per contour level, placed on the longest segment
  const contourLabels = useMemo(() => {
    if (contours.length === 0) return [];
    // Group by contour value
    const byLevel = new Map<number, ContourSegment[]>();
    for (const seg of contours) {
      const key = Math.round(seg.value * 1000); // avoid float key issues
      if (!byLevel.has(key)) byLevel.set(key, []);
      byLevel.get(key)!.push(seg);
    }
    // For each level, pick the longest segment for the label
    const labels: Array<{ value: number; x: number; y: number; angle: number }> = [];
    for (const [, segs] of byLevel) {
      let best = segs[0];
      let bestLen = 0;
      for (const seg of segs) {
        const len = Math.hypot(seg.x2 - seg.x1, seg.y2 - seg.y1);
        if (len > bestLen) { bestLen = len; best = seg; }
      }
      const mx = (best.x1 + best.x2) / 2;
      const my = (best.y1 + best.y2) / 2;
      // Angle aligned to the segment so text follows the contour
      let angle = Math.atan2(best.y2 - best.y1, best.x2 - best.x1) * (180 / Math.PI);
      // Keep text readable (not upside down)
      if (angle > 90) angle -= 180;
      if (angle < -90) angle += 180;
      labels.push({ value: best.value, x: mx, y: my, angle });
    }
    return labels;
  }, [contours]);

  // Gradient direction for flow arrow
  const gradientInfo = useMemo(() => calculateGradient(wells), [wells]);

  // Well screen positions
  const wellPositions = useMemo(() => {
    return wells.map((w) => {
      const p = gisProject(w.lat, w.lon, wellCenter.lat, wellCenter.lon, ZOOM, VIEW_W, VIEW_H);
      return {
        well: w,
        px: p.x * visualScale + totalOffset.x,
        py: p.y * visualScale + totalOffset.y,
      };
    });
  }, [wells, wellCenter, visualScale, totalOffset]);

  // Basemap tiles centered on actual wells
  const isHybrid = basemapSource === "esri_hybrid";
  const { aerialTiles, labelTiles } = useMemo(() => {
    const centerTileX = lonToTileX(wellCenter.lon, ZOOM);
    const centerTileY = latToTileY(wellCenter.lat, ZOOM);
    const aerial: Array<{ key: string; src: string; left: number; top: number; size: number }> = [];
    const labels: Array<{ key: string; src: string; left: number; top: number; size: number }> = [];
    const range = 12;
    for (let x = -range; x <= range; x++) {
      for (let y = -range; y <= range; y++) {
        const tileX = Math.floor(centerTileX + x);
        const tileY = Math.floor(centerTileY + y);
        const left = ((tileX - centerTileX) * TILE_SIZE + VIEW_W / 2) * visualScale + totalOffset.x;
        const top = ((tileY - centerTileY) * TILE_SIZE + VIEW_H / 2) * visualScale + totalOffset.y;
        const size = TILE_SIZE * visualScale;
        if (left + size > -size && left < VIEW_W + size && top + size > -size && top < VIEW_H + size) {
          // Always load the aerial base
          aerial.push({
            key: `a-${tileX}-${tileY}`,
            src: getTileUrl(tileX, tileY, ZOOM, "esri_worldimagery"),
            left, top, size,
          });
          // For hybrid, also load the transparent label overlay
          if (isHybrid) {
            labels.push({
              key: `l-${tileX}-${tileY}`,
              src: getTileUrl(tileX, tileY, ZOOM, "esri_hybrid"),
              left, top, size,
            });
          }
        }
      }
    }
    return { aerialTiles: aerial, labelTiles: labels };
  }, [wellCenter, visualScale, totalOffset, isHybrid]);

  // Drag handlers
  const handleMouseDown = useCallback((e: React.MouseEvent) => {
    if (isLocked) return;
    e.preventDefault();
    setIsDragging(true);
    dragStart.current = { x: e.clientX, y: e.clientY, panX: panOffset.x, panY: panOffset.y };
  }, [isLocked, panOffset]);

  const handleMouseMove = useCallback((e: React.MouseEvent) => {
    if (!isDragging || isLocked) return;
    const container = containerRef.current;
    if (!container) return;
    // Scale mouse delta by the ratio of SVG viewbox to rendered size
    const rect = container.getBoundingClientRect();
    const scaleRatio = SHEET_W / rect.width;
    const dx = (e.clientX - dragStart.current.x) * scaleRatio;
    const dy = (e.clientY - dragStart.current.y) * scaleRatio;
    setPanOffset({ x: dragStart.current.panX + dx, y: dragStart.current.panY + dy });
  }, [isDragging, isLocked]);

  const handleMouseUp = useCallback(() => {
    setIsDragging(false);
  }, []);

  const isElevation = parameter === "elevation";
  const contourColor = isElevation ? "#047857" : "#b91c1c";
  const tinFill = isElevation ? "rgba(59, 130, 246, 0.25)" : "rgba(220, 38, 38, 0.25)";
  const chemKey = parameter === "tph_g" ? "tphG" : parameter;
  const chemical = isElevation ? null : CHEMICALS[chemKey];

  return (
    <div className="space-y-3">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={() => setIsLocked(!isLocked)}
          className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-medium transition ${
            isLocked
              ? "border-rose-500/40 bg-rose-500/10 text-rose-200"
              : "border-slate-700 bg-slate-950 text-slate-300 hover:border-slate-600"
          }`}
        >
          {isLocked ? <Lock className="h-3 w-3" /> : <Unlock className="h-3 w-3" />}
          {isLocked ? "View locked" : "Drag to pan"}
        </button>
        {(panOffset.x !== 0 || panOffset.y !== 0) && (
          <button
            type="button"
            onClick={() => setPanOffset({ x: 0, y: 0 })}
            className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-1.5 text-xs text-slate-300 hover:border-slate-600"
          >
            Reset pan
          </button>
        )}
        <div className="text-xs text-slate-500">
          {wells.length} wells · {contours.length > 0 ? `${contours.length} contour segments` : "No contours"}
        </div>
      </div>

      {/* Sheet */}
      <div
        ref={containerRef}
        className="bg-white shadow-2xl"
        style={{
          maxWidth: "100%",
          cursor: isLocked ? "default" : isDragging ? "grabbing" : "grab",
          userSelect: "none",
        }}
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
        onMouseLeave={handleMouseUp}
      >
        <svg
          viewBox={`0 0 ${SHEET_W} ${SHEET_H}`}
          className="w-full"
          style={{ aspectRatio: `${SHEET_W} / ${SHEET_H}` }}
        >
          {/* Clip for content area */}
          <defs>
            <clipPath id="exhibitViewport">
              <rect x={MARGIN} y={MARGIN} width={VIEW_W} height={VIEW_H} />
            </clipPath>
          </defs>

          <rect width={SHEET_W} height={SHEET_H} fill="white" />

          <g clipPath="url(#exhibitViewport)">
            {/* Basemap tiles */}
            {layerConfig.basemap && (
              <foreignObject x={MARGIN} y={MARGIN} width={VIEW_W} height={VIEW_H} className="pointer-events-none">
                <div style={{ width: VIEW_W, height: VIEW_H, position: "relative", overflow: "hidden" }}>
                  <div style={{ position: "absolute", inset: 0, background: "#ddd8ce" }} />
                  {/* Aerial base layer */}
                  {aerialTiles.map((t) => (
                    <img
                      key={t.key}
                      src={t.src}
                      alt=""
                      loading="lazy"
                      crossOrigin="anonymous"
                      style={{
                        position: "absolute",
                        left: t.left,
                        top: t.top,
                        width: t.size,
                        height: t.size,
                        pointerEvents: "none",
                        userSelect: "none",
                        opacity: 0.6,
                      }}
                    />
                  ))}
                  {/* Street label overlay (hybrid mode) */}
                  {labelTiles.map((t) => (
                    <img
                      key={t.key}
                      src={t.src}
                      alt=""
                      loading="lazy"
                      crossOrigin="anonymous"
                      style={{
                        position: "absolute",
                        left: t.left,
                        top: t.top,
                        width: t.size,
                        height: t.size,
                        pointerEvents: "none",
                        userSelect: "none",
                        opacity: 0.85,
                      }}
                    />
                  ))}
                </div>
              </foreignObject>
            )}

            {/* GIS layers */}
            <g transform={`translate(${MARGIN}, ${MARGIN})`}>
              {/* TIN surface */}
              {layerConfig.tin && triangles.map((tri, i) => (
                <polygon
                  key={`tin-${i}`}
                  points={tri.points}
                  fill={tinFill}
                  stroke="rgba(255,255,255,0.3)"
                  strokeWidth="0.5"
                />
              ))}

              {/* Contour lines */}
              {layerConfig.contours && contours.map((seg, i) => (
                <line
                  key={`c-${i}`}
                  x1={seg.x1} y1={seg.y1}
                  x2={seg.x2} y2={seg.y2}
                  stroke={contourColor}
                  strokeWidth="1.5"
                  strokeDasharray="5,2"
                />
              ))}

              {/* Contour labels — one per contour level, placed on the longest segment */}
              {layerConfig.contours && contourLabels.map((label) => (
                <g key={`cl-${label.value}`} transform={`translate(${label.x}, ${label.y})`}>
                  <text
                    textAnchor="middle"
                    dominantBaseline="central"
                    fontSize="9"
                    fontWeight="bold"
                    fill={contourColor}
                    stroke="white"
                    strokeWidth="3"
                    paintOrder="stroke"
                    transform={`rotate(${label.angle})`}
                  >
                    {isElevation ? label.value.toFixed(1) : label.value.toFixed(0)}
                  </text>
                </g>
              ))}

              {/* Wells */}
              {layerConfig.wells && wellPositions.map(({ well, px, py }) => {
                if (px < -30 || px > VIEW_W + 30 || py < -30 || py > VIEW_H + 30) return null;
                const val = getWellValue(well, parameter);
                const isExceedance = chemical != null && chemical.mcl > 0 && val > chemical.mcl;
                return (
                  <g key={well.id} transform={`translate(${px}, ${py})`}>
                    <circle r="5" fill={isExceedance ? "#ef4444" : "#1e40af"} stroke="white" strokeWidth="1.5" />
                    {isExceedance && (
                      <circle r="8" fill="none" stroke="#ef4444" strokeWidth="1.5" strokeDasharray="2,2" opacity="0.7" />
                    )}
                    {layerConfig.well_labels && (
                      <>
                        <text x="8" y="-4" fontSize="9" fontWeight="bold" fill="black" stroke="white" strokeWidth="2.5" paintOrder="stroke">{well.name}</text>
                        <text x="8" y="8" fontSize="8" fill="#334155" stroke="white" strokeWidth="2" paintOrder="stroke">
                          {isElevation ? val.toFixed(2) : val.toFixed(1)}
                        </text>
                      </>
                    )}
                  </g>
                );
              })}

              {/* Gradient flow arrow */}
              {layerConfig.gradient_arrow && isElevation && wells.length >= 3 && (
                <g transform={`translate(${VIEW_W / 2 + totalOffset.x}, ${VIEW_H / 2 + totalOffset.y}) rotate(${gradientInfo.direction}) scale(${Math.min(visualScale * 2, 3)})`}>
                  <line x1="0" y1="20" x2="0" y2="-20" stroke="#1e40af" strokeWidth="2.5" />
                  <path d="M -5 -15 L 0 -25 L 5 -15" fill="none" stroke="#1e40af" strokeWidth="2.5" />
                </g>
              )}

              {/* North arrow */}
              <g transform="translate(30, 50)">
                <circle r="12" fill="white" stroke="black" strokeWidth="0.8" opacity="0.85" />
                <path d="M 0 -8 L -4 3 L 0 1 L 4 3 Z" fill="black" />
                <text y="-14" textAnchor="middle" fontSize="9" fontWeight="bold" fill="black">N</text>
              </g>

              {/* Scale bar */}
              <g transform={`translate(30, ${VIEW_H - 50})`}>
                <rect width="80" height="3" fill="black" />
                <rect y="3" width="80" height="3" fill="white" stroke="black" strokeWidth="0.5" />
                <text y="-4" fontSize="8" fill="black">0&apos;</text>
                <text x="80" y="-4" fontSize="8" fill="black" textAnchor="end">Scale varies</text>
              </g>

              {/* Data table */}
              <g transform={`translate(${VIEW_W - 230}, 20)`}>
                <rect width="210" height="14" fill="#e2e8f0" stroke="black" strokeWidth="0.8" />
                <text x="105" y="10" textAnchor="middle" fontSize="7" fontWeight="bold" fill="black" style={{ textTransform: "uppercase", letterSpacing: "1px" }}>
                  {isElevation ? "Groundwater Data" : "Analytical Results"}
                </text>
                <rect y="14" width="210" height="12" fill="#f1f5f9" stroke="black" strokeWidth="0.5" />
                <text x="8" y="23" fontSize="6" fontWeight="bold" fill="black">ID</text>
                <text x="45" y="23" fontSize="6" fontWeight="bold" fill="black">DATE</text>
                <text x="110" y="23" fontSize="6" fontWeight="bold" fill="black">{isElevation ? "DTW" : "CONC"}</text>
                <text x="170" y="23" fontSize="6" fontWeight="bold" fill="black">{isElevation ? "ELEV" : "MCL"}</text>
                <line x1="40" y1="14" x2="40" y2={26 + wells.length * 12} stroke="black" strokeWidth="0.3" />
                <line x1="105" y1="14" x2="105" y2={26 + wells.length * 12} stroke="black" strokeWidth="0.3" />
                <line x1="165" y1="14" x2="165" y2={26 + wells.length * 12} stroke="black" strokeWidth="0.3" />
                {wells.map((w, i) => {
                  const val = getWellValue(w, parameter);
                  const exceed = chemical != null && chemical.mcl > 0 && val > chemical.mcl;
                  const col1 = isElevation ? (w.dtw?.toFixed(2) ?? "—") : val.toFixed(1);
                  const col2 = isElevation ? w.elevation.toFixed(2) : String(chemical?.mcl ?? "—");
                  return (
                    <g key={w.id} transform={`translate(0, ${26 + i * 12})`}>
                      <rect width="210" height="12" fill="white" stroke="black" strokeWidth="0.3" />
                      <text x="8" y="9" fontSize="7" fill="black">{w.name}</text>
                      <text x="45" y="9" fontSize="7" fill="black">{w.lastSampleDate}</text>
                      <text x="110" y="9" fontSize="7" fill="black">{col1}</text>
                      <text x="170" y="9" fontSize="7" fill={exceed ? "red" : "black"} fontWeight={exceed ? "bold" : "normal"}>{col2}</text>
                    </g>
                  );
                })}
                <rect y="14" width="210" height={12 + wells.length * 12} fill="none" stroke="black" strokeWidth="0.8" />
              </g>
            </g>
          </g>

          {/* Frame borders */}
          <rect x={MARGIN} y={MARGIN} width={VIEW_W} height={VIEW_H} fill="none" stroke="black" strokeWidth="2" />
          <rect x={MARGIN + 3} y={MARGIN + 3} width={VIEW_W - 6} height={VIEW_H - 6} fill="none" stroke="black" strokeWidth="0.5" />

          {/* Title block */}
          <TitleBlock
            sheetTitle={sheetTitle}
            scale="N.T.S."
            sheetNumber={sheetNumber}
            width={SHEET_W}
            height={SHEET_H}
            projectName={project.info.projectName}
            projectAddress={project.info.projectAddress}
            jobNumber={project.info.jobNumber}
            date={project.info.date}
            drawnBy={project.info.drawnBy}
            checkedBy={project.info.checkedBy}
          />
        </svg>
      </div>
    </div>
  );
}
