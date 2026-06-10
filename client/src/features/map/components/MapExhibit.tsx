import { useEffect, useMemo, useState } from "react";
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Crosshair,
  FileDown,
  Layers,
  Map,
  RefreshCcw,
  Save,
} from "lucide-react";

import { Panel } from "@/components/Panel";
import { ExhibitPreview } from "./ExhibitPreview";
import { CHEMICALS, SCALES } from "@/lib/constants";
import type {
  CreateExhibitSpecInput,
  ExhibitLayerConfig,
  ExhibitSpec,
  InterpretationConfig,
  Project,
  SurfaceParameter,
  UpdateExhibitSpecInput,
  Well,
} from "@/types/domain";
import { getArtifactDownloadUrl } from "@/features/export/api/exhibitsApi";
import {
  useCreateExhibitSpecMutation,
  useCreateExportJobMutation,
  useExhibitSpecsQuery,
  useExportJobQuery,
  useUpdateExhibitSpecMutation,
} from "@/features/export/hooks/useExhibits";

interface MapExhibitProps {
  projectData: Project;
}

type ProjectedPoint = {
  well: Well;
  x: number;
  y: number;
};

const PREVIEW_WIDTH = 900;
const PREVIEW_HEIGHT = 700;
const DEFAULT_LAYER_CONFIG: ExhibitLayerConfig = {
  wells: true,
  contours: true,
  tin: false,
  basemap: true,
  gradient_arrow: true,
  well_labels: true,
};

const DEFAULT_INTERPRETATION_CONFIG: InterpretationConfig = {
  clipBufferFeet: 0,
  simplifyToleranceFeet: 0,
  contourLabels: {
    mode: "auto",
    suppressedLevels: [],
  },
};

function getDefaultContourInterval(parameter: SurfaceParameter) {
  switch (parameter) {
    case "elevation":
      return 0.5;
    case "benzene":
      return 50;
    case "mtbe":
      return 20;
    case "toluene":
      return 10;
    case "xylene":
      return 20;
    case "nitrate":
      return 2;
    case "pce":
      return 5;
    case "tph_g":
      return 100;
  }
}

function getDefaultExhibitType(parameter: SurfaceParameter) {
  return parameter === "elevation" ? "potentiometric" : "isoconcentration";
}

function getSheetTitle(project: Project, parameter: SurfaceParameter) {
  return parameter === "elevation" ? project.info.sheet1Title : project.info.sheet2Title;
}

function getSheetNumber(parameter: SurfaceParameter) {
  return parameter === "elevation" ? "1" : "2";
}

function getWellValue(well: Well, parameter: SurfaceParameter) {
  switch (parameter) {
    case "elevation":
      return well.elevation;
    case "benzene":
      return well.benzene;
    case "mtbe":
      return well.mtbe;
    case "toluene":
      return well.toluene;
    case "xylene":
      return well.xylene;
    case "nitrate":
      return well.nitrate;
    case "pce":
      return well.pce;
    case "tph_g":
      return well.tphG;
  }
}

function formatValue(value: number, parameter: SurfaceParameter) {
  if (parameter === "elevation") {
    return `${value.toFixed(2)} ft`;
  }
  const key = parameter === "tph_g" ? "tphG" : parameter;
  const config = CHEMICALS[key];
  return config ? `${value.toLocaleString()} ${config.unit}` : value.toLocaleString();
}

function formatScale(scale: number) {
  return `1" = ${scale.toFixed(0)}'`;
}

function getGeometry(well: Well, allWells: Well[]) {
  if (typeof well.surveyedEasting === "number" && typeof well.surveyedNorthing === "number") {
    return { x: well.surveyedEasting, y: well.surveyedNorthing };
  }

  const anchor = allWells.find((candidate) => typeof candidate.surveyedEasting === "number" && typeof candidate.surveyedNorthing === "number");
  if (anchor) {
    const feetPerDegreeLat = 364000;
    const feetPerDegreeLon = Math.cos((well.lat * Math.PI) / 180) * 364000;
    return {
      x: (anchor.surveyedEasting as number) + (well.lon - anchor.lon) * feetPerDegreeLon,
      y: (anchor.surveyedNorthing as number) + (well.lat - anchor.lat) * feetPerDegreeLat,
    };
  }

  const feetPerDegreeLat = 364000;
  const feetPerDegreeLon = Math.cos((well.lat * Math.PI) / 180) * 364000;
  return {
    x: well.lon * feetPerDegreeLon,
    y: well.lat * feetPerDegreeLat,
  };
}

function getAutoViewport(wells: Well[]) {
  const points = wells.map((well) => getGeometry(well, wells));
  const eastings = points.map((point) => point.x);
  const northings = points.map((point) => point.y);
  const minX = Math.min(...eastings);
  const maxX = Math.max(...eastings);
  const minY = Math.min(...northings);
  const maxY = Math.max(...northings);
  const centerX = (minX + maxX) / 2;
  const centerY = (minY + maxY) / 2;
  const extentX = maxX - minX;
  const extentY = maxY - minY;
  const bestScale = SCALES.find((option) => option.ftPerInch >= Math.max(extentX / 7.3, extentY / 8.1)) ?? SCALES[SCALES.length - 1];

  return {
    centerX,
    centerY,
    scale: bestScale.ftPerInch,
  };
}

function normalizeInterpretationConfig(config?: InterpretationConfig | null): InterpretationConfig {
  return {
    ...DEFAULT_INTERPRETATION_CONFIG,
    ...(config ?? {}),
    contourLabels: {
      ...DEFAULT_INTERPRETATION_CONFIG.contourLabels,
      ...(config?.contourLabels ?? {}),
    },
  };
}

function parseSuppressedLevels(value: string) {
  return value
    .split(",")
    .map((entry) => Number(entry.trim()))
    .filter((entry) => Number.isFinite(entry));
}

function getInterpretationPolygonCount(draft: CreateExhibitSpecInput) {
  if (!draft.interpretationBoundary) {
    return 0;
  }

  return draft.interpretationBoundary.type === "Polygon"
    ? 1
    : draft.interpretationBoundary.coordinates.length;
}

function buildDraftFromSpec(project: Project, spec: ExhibitSpec): CreateExhibitSpecInput {
  const availableEventDates = getAvailableEventDates(project.wells);
  return {
    name: spec.name,
    exhibitType: spec.exhibitType,
    surfaceParameter: spec.surfaceParameter,
    selectedEventDate: spec.selectedEventDate ?? availableEventDates[0] ?? "",
    interpretationBoundary: spec.interpretationBoundary ?? undefined,
    interpretationConfig: normalizeInterpretationConfig(spec.interpretationConfig),
    sheetSize: spec.sheetSize,
    targetSrid: spec.targetSrid,
    contourInterval: spec.contourInterval,
    basemapSource: spec.basemapSource,
    layerConfig: spec.layerConfig,
    titleBlockConfig: spec.titleBlockConfig ?? undefined,
    viewportConfig: spec.viewportConfig ?? undefined,
    mapFrameConfig: spec.mapFrameConfig ?? undefined,
  };
}

function buildDefaultDraft(project: Project): CreateExhibitSpecInput {
  const availableEventDates = getAvailableEventDates(project.wells);
  const selectedEventDate = availableEventDates[0] ?? "";
  const eventWells = getWellsForEvent(project.wells, selectedEventDate);
  const viewportWells = eventWells.length > 0 ? eventWells : project.wells;
  const auto = getAutoViewport(viewportWells);
  return {
    name: `${project.info.projectName} Potentiometric`,
    exhibitType: "potentiometric",
    surfaceParameter: "elevation",
    selectedEventDate,
    sheetSize: "LETTER_PORTRAIT",
    targetSrid: project.info.targetSrid ?? 2226,
    contourInterval: 0.5,
    basemapSource: "esri_worldimagery",
    layerConfig: DEFAULT_LAYER_CONFIG,
    interpretationConfig: DEFAULT_INTERPRETATION_CONFIG,
    viewportConfig: {
      center_x: auto.centerX,
      center_y: auto.centerY,
      scale: auto.scale,
    },
  };
}

function getGradient(points: ProjectedPoint[]) {
  if (points.length < 2) {
    return { dx: 0, dy: 0 };
  }
  const sorted = [...points].sort((left, right) => right.well.elevation - left.well.elevation);
  const high = sorted[0];
  const low = sorted[sorted.length - 1];
  const dx = low.x - high.x;
  const dy = low.y - high.y;
  const length = Math.hypot(dx, dy) || 1;
  return { dx: dx / length, dy: dy / length };
}

function getAvailableEventDates(wells: Well[]) {
  return Array.from(
    new Set(
      wells.flatMap((well) => well.historical.map((entry) => entry.date)),
    ),
  ).sort((left, right) => right.localeCompare(left));
}

function getWellsForEvent(wells: Well[], selectedEventDate: string) {
  if (!selectedEventDate) {
    return [];
  }

  return wells.flatMap((well) => {
    const sample = well.historical.find((entry) => entry.date === selectedEventDate);
    if (!sample) {
      return [];
    }
    return [{
      ...well,
      elevation: sample.elev,
      lastSampleDate: sample.date,
      nitrate: sample.nitrate,
      benzene: sample.benzene,
      mtbe: sample.mtbe,
      toluene: sample.toluene,
      xylene: sample.xylene,
      pce: sample.pce,
      tphG: sample.tphG,
    }];
  });
}

export function MapExhibit({ projectData }: MapExhibitProps) {
  const specsQuery = useExhibitSpecsQuery(projectData.id);
  const createSpecMutation = useCreateExhibitSpecMutation(projectData.id);
  const updateSpecMutation = useUpdateExhibitSpecMutation(projectData.id);
  const createExportJobMutation = useCreateExportJobMutation(projectData.id);
  const availableEventDates = useMemo(() => getAvailableEventDates(projectData.wells), [projectData.wells]);

  const [selectedSpecId, setSelectedSpecId] = useState<string | null>(null);
  const [draft, setDraft] = useState<CreateExhibitSpecInput>(() => buildDefaultDraft(projectData));
  const [selectedWellId, setSelectedWellId] = useState<string | null>(null);
  const [latestJobId, setLatestJobId] = useState<string | null>(null);
  const [nudgeFeet, setNudgeFeet] = useState(50);
  const latestJobQuery = useExportJobQuery(latestJobId);

  const selectedSpec = useMemo(
    () => specsQuery.data?.find((spec) => spec.id === selectedSpecId) ?? null,
    [selectedSpecId, specsQuery.data],
  );

  useEffect(() => {
    if (!specsQuery.data?.length) {
      setSelectedSpecId(null);
      setDraft(buildDefaultDraft(projectData));
      return;
    }

    const fallbackSpec = specsQuery.data[0];
    const nextSpec = specsQuery.data.find((spec) => spec.id === selectedSpecId) ?? fallbackSpec;
    setSelectedSpecId(nextSpec.id);
    setDraft(buildDraftFromSpec(projectData, nextSpec));
  }, [projectData, selectedSpecId, specsQuery.data]);

  const eventWells = useMemo(
    () => getWellsForEvent(projectData.wells, draft.selectedEventDate),
    [draft.selectedEventDate, projectData.wells],
  );

  useEffect(() => {
    const nextSelectedWell = eventWells.find((well) => well.id === selectedWellId) ?? eventWells[0] ?? null;
    setSelectedWellId(nextSelectedWell?.id ?? null);
  }, [eventWells, selectedWellId]);

  const selectedWell = useMemo(
    () => eventWells.find((well) => well.id === selectedWellId) ?? eventWells[0] ?? null,
    [eventWells, selectedWellId],
  );

  const viewportWells = eventWells.length > 0 ? eventWells : projectData.wells;
  const autoViewport = useMemo(() => getAutoViewport(viewportWells), [viewportWells]);
  const viewportScale = draft.viewportConfig?.scale ?? autoViewport.scale;
  const viewportCenterX = draft.viewportConfig?.center_x ?? autoViewport.centerX;
  const viewportCenterY = draft.viewportConfig?.center_y ?? autoViewport.centerY;
  const mapExtentWidth = 7.3 * viewportScale;
  const mapExtentHeight = 8.1 * viewportScale;
  const previewPoints = useMemo<ProjectedPoint[]>(() => {
    return eventWells.map((well) => {
      const geometry = getGeometry(well, projectData.wells);
      return { well, x: geometry.x, y: geometry.y };
    });
  }, [eventWells, projectData.wells]);

  const placedPoints = useMemo(() => {
    const left = viewportCenterX - mapExtentWidth / 2;
    const top = viewportCenterY + mapExtentHeight / 2;

    return previewPoints.map((point) => ({
      ...point,
      screenX: ((point.x - left) / mapExtentWidth) * PREVIEW_WIDTH,
      screenY: ((top - point.y) / mapExtentHeight) * PREVIEW_HEIGHT,
    }));
  }, [mapExtentHeight, mapExtentWidth, previewPoints, viewportCenterX, viewportCenterY]);

  const visiblePoints = placedPoints.filter((point) => (
    point.screenX >= -24
      && point.screenX <= PREVIEW_WIDTH + 24
      && point.screenY >= -24
      && point.screenY <= PREVIEW_HEIGHT + 24
  ));

  const gradient = useMemo(() => getGradient(previewPoints), [previewPoints]);
  const unsavedChanges = JSON.stringify(draft) !== JSON.stringify(selectedSpec ? buildDraftFromSpec(projectData, selectedSpec) : buildDefaultDraft(projectData));
  const currentParameter = draft.surfaceParameter;
  const interpretationConfig = normalizeInterpretationConfig(draft.interpretationConfig);
  const interpretationPolygonCount = getInterpretationPolygonCount(draft);
  const currentChemicalKey = currentParameter === "tph_g" ? "tphG" : currentParameter;
  const currentChemical = currentParameter === "elevation" ? null : CHEMICALS[currentChemicalKey];
  const exportArtifact = latestJobQuery.data?.artifacts[0] ?? null;

  function patchDraft(patch: Partial<CreateExhibitSpecInput>) {
    setDraft((current) => ({ ...current, ...patch }));
  }

  function patchViewport(patch: { center_x?: number; center_y?: number; scale?: number }) {
    setDraft((current) => ({
      ...current,
      viewportConfig: {
        ...(current.viewportConfig ?? {}),
        ...patch,
      },
    }));
  }

  function patchInterpretation(patch: Partial<InterpretationConfig>) {
    setDraft((current) => {
      const currentConfig = normalizeInterpretationConfig(current.interpretationConfig);
      return {
        ...current,
        interpretationConfig: {
          ...currentConfig,
          ...patch,
          contourLabels: {
            ...currentConfig.contourLabels,
            ...(patch.contourLabels ?? {}),
          },
        },
      };
    });
  }

  async function saveDraft(mode: "create" | "update" | "auto" = "auto") {
    const payload: CreateExhibitSpecInput = {
      ...draft,
      contourInterval: draft.contourInterval ?? getDefaultContourInterval(draft.surfaceParameter),
      interpretationConfig: normalizeInterpretationConfig(draft.interpretationConfig),
      exhibitType: getDefaultExhibitType(draft.surfaceParameter),
      layerConfig: {
        ...DEFAULT_LAYER_CONFIG,
        ...(draft.layerConfig ?? {}),
      },
    };

    if (mode === "create" || (mode === "auto" && !selectedSpecId)) {
      const created = await createSpecMutation.mutateAsync(payload);
      setSelectedSpecId(created.id);
      return created.id;
    }

    const updated = await updateSpecMutation.mutateAsync({
      exhibitSpecId: selectedSpecId as string,
      payload: payload as UpdateExhibitSpecInput,
    });
    setSelectedSpecId(updated.id);
    return updated.id;
  }

  async function exportSpec(format: "PDF" | "DXF") {
    const exhibitSpecId = await saveDraft("auto");
    const job = await createExportJobMutation.mutateAsync({ exhibitSpecId, format });
    setLatestJobId(job.id);
  }

  const busy = createSpecMutation.isPending || updateSpecMutation.isPending || createExportJobMutation.isPending;
  const canAuthorEvent = availableEventDates.length > 0;
  const hasEnoughEventWells = eventWells.length >= 3;

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-slate-800/80 bg-[linear-gradient(135deg,rgba(12,16,26,0.96),rgba(8,28,40,0.92))] px-5 py-4 shadow-panel">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-xl font-semibold text-white">Exhibit Studio</h1>
            <p className="mt-1 text-sm text-slate-400">
              Configure and preview map exhibits. Rendered PDF and DXF files are generated server-side.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <div className="rounded-xl border border-slate-700 bg-slate-950/60 px-3 py-2 text-xs">
              <span className="text-slate-500">CRS </span>
              <span className="font-medium text-white">{projectData.info.coordinateSystem || "Not set"}</span>
            </div>
            <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-200">
              Preview — contours rendered on export
            </div>
          </div>
        </div>
      </div>

      <div className="grid gap-6 xl:grid-cols-[320px_minmax(0,1fr)_320px]">
        <div className="space-y-6">
          <Panel title="Exhibit Spec" subtitle="Map type, parameter, event date, and rendering options.">
            <div className="space-y-4">
              <label className="block text-sm text-slate-300">
                <div className="mb-2 text-xs uppercase tracking-[0.22em] text-slate-500">Saved spec</div>
                <select
                  value={selectedSpecId ?? ""}
                  onChange={(event) => {
                    const nextId = event.target.value || null;
                    setSelectedSpecId(nextId);
                    const nextSpec = specsQuery.data?.find((spec) => spec.id === nextId);
                    if (nextSpec) {
                      setDraft(buildDraftFromSpec(projectData, nextSpec));
                    }
                  }}
                  className="w-full rounded-2xl border border-slate-700 bg-slate-950 px-3 py-2.5 text-white"
                >
                  <option value="">Unsaved draft</option>
                  {(specsQuery.data ?? []).map((spec) => (
                    <option key={spec.id} value={spec.id}>{spec.name}</option>
                  ))}
                </select>
              </label>

              <label className="block text-sm text-slate-300">
                <div className="mb-2 text-xs uppercase tracking-[0.22em] text-slate-500">Exhibit name</div>
                <input
                  value={draft.name}
                  onChange={(event) => patchDraft({ name: event.target.value })}
                  className="w-full rounded-2xl border border-slate-700 bg-slate-950 px-3 py-2.5 text-white"
                />
              </label>

              <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-1">
                <label className="block text-sm text-slate-300">
                  <div className="mb-2 text-xs uppercase tracking-[0.22em] text-slate-500">Surface parameter</div>
                  <select
                    value={draft.surfaceParameter}
                    onChange={(event) => {
                      const surfaceParameter = event.target.value as SurfaceParameter;
                      patchDraft({
                        surfaceParameter,
                        exhibitType: getDefaultExhibitType(surfaceParameter),
                        contourInterval: getDefaultContourInterval(surfaceParameter),
                        name: `${projectData.info.projectName} ${surfaceParameter === "elevation" ? "Potentiometric" : surfaceParameter.toUpperCase()}`,
                      });
                    }}
                    className="w-full rounded-2xl border border-slate-700 bg-slate-950 px-3 py-2.5 text-white"
                  >
                    <option value="elevation">Groundwater elevation</option>
                    <option value="benzene">Benzene</option>
                    <option value="mtbe">MTBE</option>
                    <option value="toluene">Toluene</option>
                    <option value="xylene">Xylene</option>
                    <option value="nitrate">Nitrate</option>
                    <option value="pce">PCE</option>
                    <option value="tph_g">TPH-G</option>
                  </select>
                </label>

                <label className="block text-sm text-slate-300">
                  <div className="mb-2 text-xs uppercase tracking-[0.22em] text-slate-500">Sampling event</div>
                  <select
                    value={draft.selectedEventDate}
                    onChange={(event) => patchDraft({ selectedEventDate: event.target.value })}
                    className="w-full rounded-2xl border border-slate-700 bg-slate-950 px-3 py-2.5 text-white"
                  >
                    {availableEventDates.length === 0 ? (
                      <option value="">No sampled events available</option>
                    ) : null}
                    {availableEventDates.map((eventDate) => (
                      <option key={eventDate} value={eventDate}>{eventDate}</option>
                    ))}
                  </select>
                </label>

                <label className="block text-sm text-slate-300">
                  <div className="mb-2 text-xs uppercase tracking-[0.22em] text-slate-500">Contour interval</div>
                  <input
                    type="number"
                    step="0.1"
                    value={draft.contourInterval ?? getDefaultContourInterval(draft.surfaceParameter)}
                    onChange={(event) => patchDraft({ contourInterval: Number(event.target.value) })}
                    className="w-full rounded-2xl border border-slate-700 bg-slate-950 px-3 py-2.5 text-white"
                  />
                </label>
              </div>

              <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-1">
                <label className="block text-sm text-slate-300">
                  <div className="mb-2 text-xs uppercase tracking-[0.22em] text-slate-500">Target SRID</div>
                  <input
                    type="number"
                    value={draft.targetSrid ?? 2226}
                    onChange={(event) => patchDraft({ targetSrid: Number(event.target.value) })}
                    className="w-full rounded-2xl border border-slate-700 bg-slate-950 px-3 py-2.5 text-white"
                  />
                </label>
                <label className="block text-sm text-slate-300">
                  <div className="mb-2 text-xs uppercase tracking-[0.22em] text-slate-500">Basemap source</div>
                  <select
                    value={draft.basemapSource ?? "esri_worldimagery"}
                    onChange={(event) => patchDraft({ basemapSource: event.target.value as CreateExhibitSpecInput["basemapSource"] })}
                    className="w-full rounded-2xl border border-slate-700 bg-slate-950 px-3 py-2.5 text-white"
                  >
                    <option value="esri_worldimagery">Aerial</option>
                    <option value="esri_hybrid">Aerial + Streets</option>
                  </select>
                </label>
                <label className="block text-sm text-slate-300">
                  <div className="mb-2 text-xs uppercase tracking-[0.22em] text-slate-500">Sheet size</div>
                  <select
                    value={draft.sheetSize ?? "LETTER_PORTRAIT"}
                    onChange={(event) => patchDraft({ sheetSize: event.target.value as CreateExhibitSpecInput["sheetSize"] })}
                    className="w-full rounded-2xl border border-slate-700 bg-slate-950 px-3 py-2.5 text-white"
                  >
                    <option value="LETTER_PORTRAIT">Letter Portrait (8.5 x 11)</option>
                    <option value="LETTER_LANDSCAPE">Letter Landscape (11 x 8.5)</option>
                    <option value="TABLOID_LANDSCAPE">Tabloid Landscape (17 x 11)</option>
                  </select>
                </label>
              </div>

              <div className="rounded-2xl border border-slate-800 bg-slate-950/70 p-4">
                <div className="mb-3 flex items-center justify-between">
                  <div>
                    <div className="text-xs uppercase tracking-[0.22em] text-slate-500">Layer package</div>
                    <div className="mt-1 text-sm font-medium text-white">Preview + export intent</div>
                  </div>
                  <Layers className="h-4 w-4 text-cyan-300" />
                </div>
                <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-1">
                  {Object.entries(draft.layerConfig ?? DEFAULT_LAYER_CONFIG).map(([key, value]) => (
                    <label key={key} className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-900/70 px-3 py-2 text-sm text-slate-300">
                      <span>{key.replace(/_/g, " ")}</span>
                      <input
                        type="checkbox"
                        checked={value}
                        onChange={(event) => patchDraft({
                          layerConfig: {
                            ...(draft.layerConfig ?? DEFAULT_LAYER_CONFIG),
                            [key]: event.target.checked,
                          } as ExhibitLayerConfig,
                        })}
                      />
                    </label>
                  ))}
                </div>
              </div>

              <div className="rounded-2xl border border-slate-800 bg-slate-950/70 p-4">
                <div className="mb-3 flex items-center justify-between">
                  <div>
                    <div className="text-xs uppercase tracking-[0.22em] text-slate-500">Interpretation controls</div>
                    <div className="mt-1 text-sm font-medium text-white">Authoritative contour clipping + labels</div>
                  </div>
                  <Map className="h-4 w-4 text-cyan-300" />
                </div>

                <div className="mb-3 rounded-xl border border-slate-800 bg-slate-900/70 px-3 py-2 text-sm text-slate-300">
                  {draft.interpretationBoundary
                    ? `${draft.interpretationBoundary.type} boundary saved with ${interpretationPolygonCount} polygon${interpretationPolygonCount === 1 ? "" : "s"}.`
                    : "No interpretation boundary is currently saved on this draft."}
                </div>

                <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-1">
                  <label className="block text-sm text-slate-300">
                    <div className="mb-2 text-xs uppercase tracking-[0.22em] text-slate-500">Clip buffer (ft)</div>
                    <input
                      type="number"
                      step="1"
                      value={interpretationConfig.clipBufferFeet ?? 0}
                      onChange={(event) => patchInterpretation({ clipBufferFeet: Number(event.target.value) })}
                      className="w-full rounded-2xl border border-slate-700 bg-slate-950 px-3 py-2.5 text-white"
                    />
                  </label>

                  <label className="block text-sm text-slate-300">
                    <div className="mb-2 text-xs uppercase tracking-[0.22em] text-slate-500">Simplify tolerance (ft)</div>
                    <input
                      type="number"
                      step="0.5"
                      min="0"
                      value={interpretationConfig.simplifyToleranceFeet ?? 0}
                      onChange={(event) => patchInterpretation({ simplifyToleranceFeet: Number(event.target.value) })}
                      className="w-full rounded-2xl border border-slate-700 bg-slate-950 px-3 py-2.5 text-white"
                    />
                  </label>

                  <label className="block text-sm text-slate-300">
                    <div className="mb-2 text-xs uppercase tracking-[0.22em] text-slate-500">Contour labels</div>
                    <select
                      value={interpretationConfig.contourLabels?.mode ?? "auto"}
                      onChange={(event) => patchInterpretation({
                        contourLabels: {
                          ...interpretationConfig.contourLabels,
                          mode: event.target.value as "auto" | "all" | "none",
                        },
                      })}
                      className="w-full rounded-2xl border border-slate-700 bg-slate-950 px-3 py-2.5 text-white"
                    >
                      <option value="auto">Auto density</option>
                      <option value="all">Label every contour</option>
                      <option value="none">Suppress all contour labels</option>
                    </select>
                  </label>

                  <label className="block text-sm text-slate-300">
                    <div className="mb-2 text-xs uppercase tracking-[0.22em] text-slate-500">Suppressed label levels</div>
                    <input
                      value={(interpretationConfig.contourLabels?.suppressedLevels ?? []).join(", ")}
                      onChange={(event) => patchInterpretation({
                        contourLabels: {
                          ...interpretationConfig.contourLabels,
                          suppressedLevels: parseSuppressedLevels(event.target.value),
                        },
                      })}
                      placeholder="e.g. 99.5, 100.0"
                      className="w-full rounded-2xl border border-slate-700 bg-slate-950 px-3 py-2.5 text-white"
                    />
                  </label>
                </div>
              </div>

              <div className="flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={() => void saveDraft("create")}
                  disabled={busy || !canAuthorEvent}
                  className="inline-flex items-center gap-2 rounded-2xl border border-cyan-500/40 bg-cyan-500/10 px-4 py-2.5 text-sm font-medium text-cyan-100 disabled:opacity-50"
                >
                  <Save className="h-4 w-4" />
                  Save as new spec
                </button>
                <button
                  type="button"
                  onClick={() => void saveDraft("update")}
                  disabled={busy || !selectedSpecId || !canAuthorEvent}
                  className="inline-flex items-center gap-2 rounded-2xl border border-slate-700 bg-slate-950 px-4 py-2.5 text-sm font-medium text-white disabled:opacity-50"
                >
                  Update current spec
                </button>
              </div>
              <div className="text-xs text-slate-500">
                {unsavedChanges ? "Draft differs from saved spec." : "Draft matches saved spec."}
              </div>
              {!canAuthorEvent ? (
                <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-sm text-amber-200">
                  No sampled events are available for this project, so authoritative map exports cannot be authored yet.
                </div>
              ) : null}
            </div>
          </Panel>

          <Panel title="Viewport" subtitle="Pan, zoom, and center the map within the sheet frame.">
            <div className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-1">
                <label className="block text-sm text-slate-300">
                  <div className="mb-2 text-xs uppercase tracking-[0.22em] text-slate-500">Center X</div>
                  <input
                    type="number"
                    value={Math.round(viewportCenterX)}
                    onChange={(event) => patchViewport({ center_x: Number(event.target.value) })}
                    className="w-full rounded-2xl border border-slate-700 bg-slate-950 px-3 py-2.5 text-white"
                  />
                </label>
                <label className="block text-sm text-slate-300">
                  <div className="mb-2 text-xs uppercase tracking-[0.22em] text-slate-500">Center Y</div>
                  <input
                    type="number"
                    value={Math.round(viewportCenterY)}
                    onChange={(event) => patchViewport({ center_y: Number(event.target.value) })}
                    className="w-full rounded-2xl border border-slate-700 bg-slate-950 px-3 py-2.5 text-white"
                  />
                </label>
              </div>

              <label className="block text-sm text-slate-300">
                <div className="mb-2 text-xs uppercase tracking-[0.22em] text-slate-500">Scale</div>
                <select
                  value={String(viewportScale)}
                  onChange={(event) => patchViewport({ scale: Number(event.target.value) })}
                  className="w-full rounded-2xl border border-slate-700 bg-slate-950 px-3 py-2.5 text-white"
                >
                  {SCALES.map((scale) => (
                    <option key={scale.ftPerInch} value={scale.ftPerInch}>{scale.label}</option>
                  ))}
                </select>
              </label>

              <label className="block text-sm text-slate-300">
                <div className="mb-2 text-xs uppercase tracking-[0.22em] text-slate-500">Nudge increment (ft)</div>
                <input
                  type="number"
                  value={nudgeFeet}
                  onChange={(event) => setNudgeFeet(Number(event.target.value))}
                  className="w-full rounded-2xl border border-slate-700 bg-slate-950 px-3 py-2.5 text-white"
                />
              </label>

              <div className="rounded-2xl border border-slate-800 bg-slate-950/70 p-4">
                <div className="grid grid-cols-3 gap-2">
                  <div />
                  <button type="button" onClick={() => patchViewport({ center_y: viewportCenterY + nudgeFeet })} className="rounded-xl border border-slate-700 px-3 py-2 text-slate-200">
                    <ArrowUp className="mx-auto h-4 w-4" />
                  </button>
                  <div />
                  <button type="button" onClick={() => patchViewport({ center_x: viewportCenterX - nudgeFeet })} className="rounded-xl border border-slate-700 px-3 py-2 text-slate-200">
                    <ArrowLeft className="mx-auto h-4 w-4" />
                  </button>
                  <button type="button" onClick={() => patchDraft({ viewportConfig: { center_x: autoViewport.centerX, center_y: autoViewport.centerY, scale: autoViewport.scale } })} className="rounded-xl border border-cyan-500/30 bg-cyan-500/10 px-3 py-2 text-xs font-medium text-cyan-100">
                    Auto-fit
                  </button>
                  <button type="button" onClick={() => patchViewport({ center_x: viewportCenterX + nudgeFeet })} className="rounded-xl border border-slate-700 px-3 py-2 text-slate-200">
                    <ArrowRight className="mx-auto h-4 w-4" />
                  </button>
                  <div />
                  <button type="button" onClick={() => patchViewport({ center_y: viewportCenterY - nudgeFeet })} className="rounded-xl border border-slate-700 px-3 py-2 text-slate-200">
                    <ArrowDown className="mx-auto h-4 w-4" />
                  </button>
                  <div />
                </div>
              </div>
            </div>
          </Panel>
        </div>

        <div className="space-y-6">
          <Panel
            title="Exhibit Preview"
            subtitle="Live 8.5x11 sheet with basemap, contours, well data, and title block."
            actions={(
              <div className="rounded-full border border-slate-700 bg-slate-950/80 px-3 py-1.5 text-xs font-medium text-slate-300">
                {formatScale(viewportScale)} · Event {draft.selectedEventDate || "—"}
              </div>
            )}
          >
            <ExhibitPreview
              project={projectData}
              wells={eventWells}
              parameter={currentParameter}
              contourInterval={draft.contourInterval ?? getDefaultContourInterval(currentParameter)}
              layerConfig={{ ...DEFAULT_LAYER_CONFIG, ...(draft.layerConfig ?? {}) }}
              sheetTitle={getSheetTitle(projectData, currentParameter)}
              sheetNumber={getSheetNumber(currentParameter)}
              basemapSource={draft.basemapSource ?? "esri_worldimagery"}
            />
          </Panel>

          <Panel title="Export Actions" subtitle="Generate PDF or DXF files from the current exhibit settings.">
            <div className="flex flex-wrap gap-3">
              <button
                type="button"
                onClick={() => void exportSpec("PDF")}
                disabled={busy || !canAuthorEvent || !hasEnoughEventWells}
                className="inline-flex items-center gap-2 rounded-2xl bg-cyan-500 px-4 py-2.5 text-sm font-semibold text-slate-950 disabled:opacity-50"
              >
                <FileDown className="h-4 w-4" />
                Render PDF
              </button>
              <button
                type="button"
                onClick={() => void exportSpec("DXF")}
                disabled={busy || !canAuthorEvent || !hasEnoughEventWells}
                className="inline-flex items-center gap-2 rounded-2xl border border-slate-700 bg-slate-950 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50"
              >
                <FileDown className="h-4 w-4" />
                Render DXF
              </button>
              <button
                type="button"
                onClick={() => {
                  setLatestJobId(null);
                  specsQuery.refetch().catch(() => undefined);
                }}
                className="inline-flex items-center gap-2 rounded-2xl border border-slate-700 px-4 py-2.5 text-sm text-slate-300"
              >
                <RefreshCcw className="h-4 w-4" />
                Refresh specs
              </button>
            </div>

            <div className="mt-5 rounded-2xl border border-slate-800 bg-slate-950/70 p-4">
              <div className="flex items-center justify-between gap-4">
                <div>
                  <div className="text-xs uppercase tracking-[0.22em] text-slate-500">Latest export job</div>
                  <div className="mt-1 text-sm font-medium text-white">{latestJobQuery.data?.id ?? "No export run in this session"}</div>
                </div>
                <div className={`rounded-full px-3 py-1 text-xs font-semibold ${
                  latestJobQuery.data?.status === "COMPLETE"
                    ? "bg-emerald-500/15 text-emerald-200"
                    : latestJobQuery.data?.status === "FAILED"
                      ? "bg-rose-500/15 text-rose-200"
                      : "bg-amber-500/15 text-amber-200"
                }`}>
                  {latestJobQuery.data?.status ?? "IDLE"}
                </div>
              </div>
              {latestJobQuery.data?.errorMessage ? (
                <div className="mt-3 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-sm text-rose-200">
                  {latestJobQuery.data.errorMessage}
                </div>
              ) : null}
              {canAuthorEvent && !hasEnoughEventWells ? (
                <div className="mt-3 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-sm text-amber-200">
                  Event {draft.selectedEventDate} has {eventWells.length} wells with data. Authoritative map exports require at least 3 wells.
                </div>
              ) : null}
              {exportArtifact ? (
                <div className="mt-4 flex flex-wrap items-center gap-3">
                  <a
                    href={getArtifactDownloadUrl(latestJobQuery.data!.id, exportArtifact.id)}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-2 rounded-2xl border border-cyan-500/40 bg-cyan-500/10 px-4 py-2 text-sm font-medium text-cyan-100"
                  >
                    <FileDown className="h-4 w-4" />
                    {exportArtifact.filename}
                  </a>
                  <div className="text-xs text-slate-500">{Math.round(exportArtifact.byteSize / 1024)} KB</div>
                </div>
              ) : null}
            </div>
          </Panel>
        </div>

        <div className="space-y-6">
          <Panel title="Exhibit QA" subtitle="Data verification for the wells visible in this exhibit.">
            <div className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-1">
                <div className="rounded-2xl border border-slate-800 bg-slate-950/70 p-4">
                  <div className="text-xs uppercase tracking-[0.22em] text-slate-500">Visible wells</div>
                  <div className="mt-2 text-2xl font-semibold text-white">{visiblePoints.length}</div>
                </div>
                <div className="rounded-2xl border border-slate-800 bg-slate-950/70 p-4">
                  <div className="text-xs uppercase tracking-[0.22em] text-slate-500">Preview scale</div>
                  <div className="mt-2 text-2xl font-semibold text-white">{formatScale(viewportScale)}</div>
                </div>
              </div>

              <div className="rounded-2xl border border-slate-800 bg-slate-950/70 p-4">
                <div className="mb-2 text-xs uppercase tracking-[0.22em] text-slate-500">Surface context</div>
                <div className="text-sm text-slate-300">
                  {currentParameter === "elevation"
                    ? `Potentiometric preview using stored well geometry and event ${draft.selectedEventDate || "unselected"} groundwater elevations.`
                    : `${currentChemical?.label ?? currentParameter} preview for event ${draft.selectedEventDate || "unselected"}. Authoritative contours remain Python-rendered.`}
                </div>
                <div className="mt-3 rounded-xl border border-slate-800 bg-slate-900/70 px-3 py-2 text-sm text-slate-300">
                  {draft.interpretationBoundary
                    ? `${draft.interpretationBoundary.type} clip, ${interpretationPolygonCount} polygon${interpretationPolygonCount === 1 ? "" : "s"}, labels ${interpretationConfig.contourLabels?.mode ?? "auto"}, buffer ${interpretationConfig.clipBufferFeet ?? 0} ft, simplify ${interpretationConfig.simplifyToleranceFeet ?? 0} ft.`
                    : "No interpretation boundary is saved, so contour exports will be blocked until one is supplied."}
                </div>
                {currentChemical ? (
                  <div className="mt-3 flex items-center justify-between rounded-xl border border-slate-800 bg-slate-900/70 px-3 py-2 text-sm">
                    <span className="text-slate-400">Reference threshold</span>
                    <span className="font-medium text-white">{currentChemical.mcl} {currentChemical.unit}</span>
                  </div>
                ) : null}
              </div>
            </div>
          </Panel>

          <Panel title="Selected Well" subtitle="Values and geometry for the selected monitoring point.">
            {selectedWell ? (
              <div className="space-y-4">
                <div>
                  <div className="text-xs uppercase tracking-[0.22em] text-slate-500">Well</div>
                  <div className="mt-1 text-xl font-semibold text-white">{selectedWell.name}</div>
                  <div className="mt-1 text-sm text-slate-400">{selectedWell.lastSampleDate || "No sample date"}</div>
                </div>

                <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-1">
                  <div className="rounded-2xl border border-slate-800 bg-slate-950/70 p-4">
                    <div className="text-xs uppercase tracking-[0.22em] text-slate-500">Current value</div>
                    <div className="mt-2 text-lg font-semibold text-white">{formatValue(getWellValue(selectedWell, currentParameter), currentParameter)}</div>
                  </div>
                  <div className="rounded-2xl border border-slate-800 bg-slate-950/70 p-4">
                    <div className="text-xs uppercase tracking-[0.22em] text-slate-500">Surveyed geometry</div>
                    <div className="mt-2 text-sm text-slate-300">
                      {typeof selectedWell.surveyedEasting === "number" && typeof selectedWell.surveyedNorthing === "number"
                        ? `${selectedWell.surveyedEasting.toFixed(2)}, ${selectedWell.surveyedNorthing.toFixed(2)}`
                        : "Fallback geometry only"}
                    </div>
                    <div className="mt-1 text-xs text-slate-500">{selectedWell.geometrySource ?? "No structured geometry source"}</div>
                  </div>
                </div>

                <div className="rounded-2xl border border-slate-800 bg-slate-950/70 p-4">
                  <div className="mb-3 flex items-center gap-2 text-xs uppercase tracking-[0.22em] text-slate-500">
                    <Crosshair className="h-4 w-4 text-cyan-300" />
                    Monitoring wells in current project
                  </div>
                  <div className="space-y-2">
                    {eventWells.map((well) => (
                      <button
                        key={well.id}
                        type="button"
                        onClick={() => setSelectedWellId(well.id)}
                        className={`flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-sm transition ${
                          well.id === selectedWell.id
                            ? "bg-cyan-500/12 text-white"
                            : "bg-slate-900/70 text-slate-300 hover:bg-slate-900"
                        }`}
                      >
                        <span>{well.name}</span>
                        <span className="font-mono text-xs text-slate-400">{getWellValue(well, currentParameter).toFixed(currentParameter === "elevation" ? 2 : 1)}</span>
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            ) : (
              <div className="text-sm text-slate-400">No wells available.</div>
            )}
          </Panel>

          <Panel title="Viewport Extents" subtitle="Coordinate bounds of the current sheet window.">
            <dl className="space-y-3 text-sm">
              <div className="flex items-center justify-between gap-4">
                <dt className="text-slate-400">West / East</dt>
                <dd className="font-mono text-white">
                  {Math.round(viewportCenterX - mapExtentWidth / 2)} / {Math.round(viewportCenterX + mapExtentWidth / 2)}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-4">
                <dt className="text-slate-400">South / North</dt>
                <dd className="font-mono text-white">
                  {Math.round(viewportCenterY - mapExtentHeight / 2)} / {Math.round(viewportCenterY + mapExtentHeight / 2)}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-4">
                <dt className="text-slate-400">Sheet title</dt>
                <dd className="font-medium text-slate-200">{getSheetTitle(projectData, currentParameter)}</dd>
              </div>
              <div className="flex items-center justify-between gap-4">
                <dt className="text-slate-400">Sheet number</dt>
                <dd className="font-medium text-slate-200">{getSheetNumber(currentParameter)}</dd>
              </div>
              <div className="flex items-center justify-between gap-4">
                <dt className="text-slate-400">Geometry source</dt>
                <dd className="inline-flex items-center gap-2 font-medium text-slate-200">
                  <Map className="h-4 w-4 text-cyan-300" />
                  Surveyed CA Zone 2 where available
                </dd>
              </div>
            </dl>
          </Panel>
        </div>
      </div>
    </div>
  );
}
