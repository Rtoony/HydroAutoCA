import { useMemo, useState } from "react";

import { Panel } from "@/components/Panel";
import type { CreateSampleInput, CreateWellInput, Project } from "@/types/domain";

interface WellDataTableProps {
  project: Project;
  onCreateWell: (payload: CreateWellInput) => Promise<void>;
  onUpdateWell: (wellId: string, payload: Partial<CreateWellInput>) => Promise<void>;
  onAddSample: (wellId: string, payload: CreateSampleInput) => Promise<void>;
  isSaving: boolean;
}

const emptyWell: CreateWellInput = {
  name: "",
  lat: 0,
  lon: 0,
  toc: 0,
  dtw: 0,
  lastSampleDate: new Date().toISOString().slice(0, 10),
  nitrate: 0,
  benzene: 0,
  mtbe: 0,
  toluene: 0,
  xylene: 0,
};

export function WellDataTable({ project, onCreateWell, onUpdateWell, onAddSample, isSaving }: WellDataTableProps) {
  const [draftWell, setDraftWell] = useState<CreateWellInput>(emptyWell);
  const [sampleInputs, setSampleInputs] = useState<Record<string, CreateSampleInput>>({});

  const wells = useMemo(() => project.wells.slice().sort((a, b) => a.name.localeCompare(b.name)), [project.wells]);

  return (
    <div className="space-y-6">
      <Panel title="Add Well" subtitle="Enter well ID, coordinates, and casing elevation to register a new monitoring point.">
        <div className="grid gap-3 md:grid-cols-3 xl:grid-cols-5">
          {(
            [
              ["name", "Well ID"],
              ["lat", "Latitude"],
              ["lon", "Longitude"],
              ["toc", "TOC"],
              ["dtw", "DTW"],
            ] as const
          ).map(([field, label]) => (
            <label key={field} className="block">
              <span className="mb-1 block text-xs font-semibold uppercase tracking-[0.24em] text-slate-500">{label}</span>
              <input
                value={draftWell[field]}
                onChange={(event) =>
                  setDraftWell((current) => ({
                    ...current,
                    [field]: field === "name" ? event.target.value : Number(event.target.value),
                  }))
                }
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2.5 text-white outline-none transition focus:border-hydro-500"
              />
            </label>
          ))}
        </div>
        <div className="mt-4 flex gap-3">
          <button
            type="button"
            onClick={() => void onCreateWell(draftWell).then(() => setDraftWell(emptyWell))}
            className="rounded-xl bg-hydro-500 px-4 py-2.5 font-semibold text-white transition hover:bg-hydro-600"
          >
            {isSaving ? "Saving..." : "Add well"}
          </button>
        </div>
      </Panel>

      <Panel title="Well Data" subtitle="Latest sample values are used for map exhibits. Add historical samples for hydrograph trends.">
        <div className="overflow-x-auto">
          <table className="min-w-full text-left text-sm">
            <thead className="border-b border-slate-800 text-xs uppercase tracking-[0.24em] text-slate-500">
              <tr>
                <th className="pb-3 pr-4">Well</th>
                <th className="pb-3 pr-4">Lat</th>
                <th className="pb-3 pr-4">Lon</th>
                <th className="pb-3 pr-4">TOC</th>
                <th className="pb-3 pr-4">DTW</th>
                <th className="pb-3 pr-4">Elev</th>
                <th className="pb-3 pr-4">Latest Sample</th>
              </tr>
            </thead>
            <tbody>
              {wells.map((well) => {
                const sampleDraft = sampleInputs[well.id] ?? {
                  date: new Date().toISOString().slice(0, 10),
                  elev: well.elevation,
                  nitrate: well.nitrate,
                  benzene: well.benzene,
                  mtbe: well.mtbe,
                  toluene: well.toluene,
                  xylene: well.xylene,
                };

                return (
                  <tr key={well.id} className="border-b border-slate-900 align-top">
                    <td className="py-4 pr-4">
                      <input
                        value={well.name}
                        onChange={(event) => void onUpdateWell(well.id, { name: event.target.value })}
                        className="w-28 rounded-lg border border-slate-800 bg-slate-950 px-2 py-1.5 text-white"
                      />
                    </td>
                    <td className="py-4 pr-4 text-slate-300">{well.lat.toFixed(6)}</td>
                    <td className="py-4 pr-4 text-slate-300">{well.lon.toFixed(6)}</td>
                    <td className="py-4 pr-4 text-slate-300">{well.toc.toFixed(2)}</td>
                    <td className="py-4 pr-4 text-slate-300">{well.dtw.toFixed(2)}</td>
                    <td className="py-4 pr-4 text-slate-300">{well.elevation.toFixed(2)}</td>
                    <td className="py-4 pr-4">
                      <div className="grid gap-2 md:grid-cols-4 xl:grid-cols-8">
                        {(
                          [
                            ["date", "Date"],
                            ["elev", "Elev"],
                            ["nitrate", "Nit"],
                            ["benzene", "Ben"],
                            ["mtbe", "MTBE"],
                            ["toluene", "Tol"],
                            ["xylene", "Xyl"],
                          ] as const
                        ).map(([field, label]) => (
                          <label key={field} className="block">
                            <span className="mb-1 block text-[10px] font-semibold uppercase tracking-[0.18em] text-slate-600">{label}</span>
                            <input
                              value={sampleDraft[field] ?? ""}
                              onChange={(event) =>
                                setSampleInputs((current) => ({
                                  ...current,
                                  [well.id]: {
                                    ...sampleDraft,
                                    [field]: field === "date" ? event.target.value : Number(event.target.value),
                                  },
                                }))
                              }
                              className="w-full rounded-lg border border-slate-800 bg-slate-950 px-2 py-1.5 text-white"
                            />
                          </label>
                        ))}
                        <button
                          type="button"
                          onClick={() => void onAddSample(well.id, sampleDraft)}
                          className="self-end rounded-lg bg-hydro-500 px-3 py-2 text-xs font-semibold text-white transition hover:bg-hydro-600"
                        >
                          Add sample
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Panel>
    </div>
  );
}
