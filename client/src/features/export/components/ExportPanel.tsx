import { CalendarDays, FileDown, FileSpreadsheet, Info } from "lucide-react";

import { Panel } from "@/components/Panel";
import type { Project } from "@/types/domain";
import { generateEDF, generateGeoXY } from "../lib/exportUtils";

interface ExportPanelProps {
  projectData: Project;
}

function downloadText(filename: string, content: string, mime = "text/plain") {
  const blob = new Blob([content], { type: mime });
  const anchor = document.createElement("a");
  anchor.href = URL.createObjectURL(blob);
  anchor.download = filename;
  anchor.click();
}

export function ExportPanel({ projectData }: ExportPanelProps) {
  const wellCount = projectData.wells.length;
  const sampleCount = projectData.wells.reduce((sum, w) => sum + w.historical.length, 0);
  const allDates = projectData.wells.flatMap((w) => w.historical.map((h) => h.date)).sort();
  const latestDate = allDates.length > 0 ? allDates[allDates.length - 1] : null;

  return (
    <div className="grid gap-6 xl:grid-cols-2">
      <Panel title="GeoTracker Export" subtitle="Download well coordinates and analytical data in regulatory formats.">
        <div className="space-y-3">
          <button
            type="button"
            onClick={() => downloadText("GEO_XY.csv", generateGeoXY(projectData.wells, projectData.info), "text/csv")}
            disabled={wellCount === 0}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-hydro-500 px-4 py-3 font-semibold text-white transition hover:bg-hydro-600 disabled:opacity-50"
          >
            <FileSpreadsheet className="h-4 w-4" />
            Download GEO_XY
          </button>
          <button
            type="button"
            onClick={() => downloadText("EDF.csv", generateEDF(projectData.wells), "text/csv")}
            disabled={wellCount === 0}
            className="flex w-full items-center justify-center gap-2 rounded-xl border border-slate-700 px-4 py-3 font-semibold text-slate-100 transition hover:border-hydro-500 disabled:opacity-50"
          >
            <FileDown className="h-4 w-4" />
            Download EDF
          </button>
          {wellCount === 0 ? (
            <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-sm text-amber-200">
              No wells in this project. Add wells and sample data before exporting.
            </div>
          ) : null}
        </div>
      </Panel>

      <Panel title="Export Summary" subtitle="Data coverage included in the export files.">
        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-4">
              <div className="text-xs uppercase tracking-[0.22em] text-slate-500">Wells</div>
              <div className="mt-2 text-2xl font-semibold text-white">{wellCount}</div>
            </div>
            <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-4">
              <div className="text-xs uppercase tracking-[0.22em] text-slate-500">Total samples</div>
              <div className="mt-2 text-2xl font-semibold text-white">{sampleCount}</div>
            </div>
          </div>

          {latestDate ? (
            <div className="flex items-center gap-3 rounded-xl border border-slate-800 bg-slate-950/70 px-4 py-3 text-sm text-slate-300">
              <CalendarDays className="h-4 w-4 shrink-0 text-hydro-500" />
              <span>Latest sample: <span className="font-medium text-white">{latestDate}</span></span>
            </div>
          ) : null}

          <div className="flex items-start gap-3 rounded-xl border border-slate-800 bg-slate-950/70 px-4 py-3 text-sm text-slate-400">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-slate-500" />
            <span>GEO_XY includes well coordinates and identifiers. EDF includes all historical analytical results. Map exhibits (PDF/DXF) are generated from the Map tab.</span>
          </div>
        </div>
      </Panel>
    </div>
  );
}
