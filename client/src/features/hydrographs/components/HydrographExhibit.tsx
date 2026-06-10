import { useMemo, useState } from "react";

import { Panel } from "@/components/Panel";
import { CHEMICALS } from "@/lib/constants";
import type { Project } from "@/types/domain";
import TitleBlock from "@/features/export/components/TitleBlock";

interface HydrographExhibitProps {
  projectData: Project;
}

export function HydrographExhibit({ projectData }: HydrographExhibitProps) {
  const [wellId, setWellId] = useState(projectData.wells[0]?.id ?? "");
  const [chemical, setChemical] = useState("benzene");
  const [showTrend, setShowTrend] = useState(true);
  const [showMcl, setShowMcl] = useState(true);

  const hydroData = useMemo(() => {
    const well = projectData.wells.find((entry) => entry.id === wellId) ?? projectData.wells[0];
    if (!well) {
      return null;
    }

    const config = CHEMICALS[chemical];
    const chartH = 700;
    const xStep = Math.max(1, well.historical.length - 1) > 0 ? 1432 / (well.historical.length - 1) : 0;
    const elevs = well.historical.map((sample) => sample.elev);
    const minElev = Math.min(...elevs);
    const maxElev = Math.max(...elevs);
    const elevRange = maxElev - minElev || 1;
    const elevMin = Math.floor(minElev - elevRange * 0.2);
    const elevMax = Math.ceil(maxElev + elevRange * 0.2);
    const getElevY = (value: number) => chartH - ((value - elevMin) / Math.max(elevMax - elevMin, 1)) * chartH;
    const maxChem = Math.max(...well.historical.map((sample) => Number(sample[chemical as keyof typeof sample] ?? 0)), config.mcl);
    const chemCeiling = maxChem * 1.2 || 10;
    const getChemY = (value: number) => chartH - (value / chemCeiling) * chartH;

    const elevPoints = well.historical.map((sample, index) => ({ x: index * xStep, y: getElevY(sample.elev), label: sample.date, value: sample.elev }));
    const chemPoints = well.historical.map((sample, index) => ({
      x: index * xStep,
      y: getChemY(Number(sample[chemical as keyof typeof sample] ?? 0)),
      label: sample.date,
      value: Number(sample[chemical as keyof typeof sample] ?? 0),
    }));

    let trendPath = "";
    let trendStatus = "Stable";
    if (showTrend && chemPoints.length > 1) {
      const n = chemPoints.length;
      const sumX = chemPoints.reduce((sum, point) => sum + point.x, 0);
      const sumY = chemPoints.reduce((sum, point) => sum + point.y, 0);
      const sumXY = chemPoints.reduce((sum, point) => sum + point.x * point.y, 0);
      const sumXX = chemPoints.reduce((sum, point) => sum + point.x * point.x, 0);
      const slope = (n * sumXY - sumX * sumY) / Math.max(n * sumXX - sumX * sumX, 1);
      const intercept = (sumY - slope * sumX) / n;
      trendPath = `M 0 ${intercept} L 1432 ${slope * 1432 + intercept}`;
      if (slope < -0.05) trendStatus = "Increasing";
      if (slope > 0.05) trendStatus = "Decreasing";
    }

    return {
      well,
      config,
      elevMin,
      elevMax,
      chemCeiling,
      mclY: getChemY(config.mcl),
      elevPoints,
      chemPoints,
      elevPath: `M ${elevPoints.map((point) => `${point.x} ${point.y}`).join(" L ")}`,
      chemPath: `M ${chemPoints.map((point) => `${point.x} ${point.y}`).join(" L ")}`,
      trendPath,
      trendStatus,
    };
  }, [chemical, projectData.wells, showTrend, wellId]);

  if (!hydroData) {
    return <Panel title="Hydrographs">No wells loaded.</Panel>;
  }

  return (
    <Panel title="Hydrograph Exhibit" subtitle="Historical chemistry and elevation trends sourced from sample events.">
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <select value={wellId} onChange={(event) => setWellId(event.target.value)} className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-white">
          {projectData.wells.map((well) => (
            <option key={well.id} value={well.id}>
              {well.name}
            </option>
          ))}
        </select>
        <select value={chemical} onChange={(event) => setChemical(event.target.value)} className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-white">
          {Object.entries(CHEMICALS).map(([key, config]) => (
            <option key={key} value={key}>
              {config.label}
            </option>
          ))}
        </select>
        <button type="button" onClick={() => setShowMcl((current) => !current)} className="rounded-xl border border-slate-700 px-3 py-2 text-sm text-slate-200">
          {showMcl ? "Hide MCL" : "Show MCL"}
        </button>
        <button type="button" onClick={() => setShowTrend((current) => !current)} className="rounded-xl border border-slate-700 px-3 py-2 text-sm text-slate-200">
          {showTrend ? "Hide trend" : "Show trend"}
        </button>
      </div>
      <div className="overflow-auto rounded-2xl border border-slate-800 bg-slate-950/60 p-4">
        <div className="bg-white shadow-2xl" style={{ width: 1632, height: 1056 }}>
          <svg width="100%" height="100%" viewBox="0 0 1632 1056">
            <TitleBlock
              width={1632}
              height={1056}
              sheetTitle={projectData.info.sheet3Title}
              scale="N.T.S."
              sheetNumber="3"
              projectName={projectData.info.projectName}
              projectAddress={projectData.info.projectAddress}
              jobNumber={projectData.info.jobNumber}
              date={projectData.info.date}
              drawnBy={projectData.info.drawnBy}
              checkedBy={projectData.info.checkedBy}
            />
            <g transform="translate(100, 100)">
              <text x="716" y="-40" textAnchor="middle" fontSize="24" fontWeight="bold" fontFamily="serif">
                Historical {hydroData.config.label.toUpperCase()} and Elevation: {hydroData.well.name}
              </text>
              {Array.from({ length: 11 }).map((_, index) => (
                <line key={index} x1="0" y1={index * 70} x2="1432" y2={index * 70} stroke="#e2e8f0" strokeWidth="1" />
              ))}
              <rect x="0" y="0" width="1432" height="700" fill="none" stroke="black" strokeWidth="2" />
              <path d={hydroData.elevPath} fill="none" stroke="#1e40af" strokeWidth="4" />
              <path d={hydroData.chemPath} fill="none" stroke={hydroData.config.color} strokeWidth="3" strokeDasharray="8,4" />
              {showMcl ? <line x1="0" y1={hydroData.mclY} x2="1432" y2={hydroData.mclY} stroke={hydroData.config.color} strokeWidth="2" strokeDasharray="15,10" opacity="0.7" /> : null}
              {showTrend && hydroData.trendPath ? <path d={hydroData.trendPath} fill="none" stroke="black" strokeWidth="2" strokeDasharray="2,2" /> : null}
              {hydroData.elevPoints.map((point, index) => (
                <g key={index} transform={`translate(${point.x}, ${point.y})`}>
                  <circle r="6" fill="white" stroke="#1e40af" strokeWidth="3" />
                  <text y="-10" textAnchor="middle" fontSize="10" fill="#1e40af" fontWeight="bold">
                    {point.value.toFixed(1)}
                  </text>
                </g>
              ))}
              {hydroData.chemPoints.map((point, index) => (
                <g key={index} transform={`translate(${point.x}, ${point.y})`}>
                  <rect x="-5" y="-5" width="10" height="10" fill={hydroData.config.color} />
                  <text y="20" textAnchor="middle" fontSize="10" fill={hydroData.config.color} fontWeight="bold">
                    {point.value.toFixed(1)}
                  </text>
                </g>
              ))}
              <g transform="translate(1100, 50)">
                <rect width="300" height="120" fill="white" stroke="black" strokeWidth="1" rx="5" />
                <text x="150" y="25" textAnchor="middle" fontWeight="bold">Legend</text>
                <line x1="20" y1="50" x2="70" y2="50" stroke="#1e40af" strokeWidth="4" />
                <text x="80" y="55" fontSize="14">Groundwater elevation</text>
                <line x1="20" y1="80" x2="70" y2="80" stroke={hydroData.config.color} strokeWidth="3" strokeDasharray="8,4" />
                <text x="80" y="85" fontSize="14">{hydroData.config.label}</text>
                {showTrend ? (
                  <text x="20" y="108" fontSize="12" fontWeight="bold">
                    Trend: {hydroData.trendStatus}
                  </text>
                ) : null}
              </g>
            </g>
          </svg>
        </div>
      </div>
    </Panel>
  );
}
