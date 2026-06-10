export interface HistoricalData {
  id?: string;
  date: string;
  elev: number;
  nitrate: number;
  benzene: number;
  mtbe: number;
  toluene: number;
  xylene: number;
  pce: number;
  tphG: number;
}

export interface Well {
  id: string;
  name: string;
  lat: number;
  lon: number;
  surveyedEasting?: number;
  surveyedNorthing?: number;
  geometrySrid?: number;
  geometrySource?: string;
  toc: number;
  dtw: number;
  elevation: number;
  lastSampleDate: string;
  nitrate: number;
  benzene: number;
  mtbe: number;
  toluene: number;
  xylene: number;
  pce: number;
  tphG: number;
  historical: HistoricalData[];
}

export interface ProjectInfo {
  projectName: string;
  projectAddress: string;
  clientName?: string;
  siteName?: string;
  jobNumber: string;
  date: string;
  coordinateSystem?: string;
  targetSrid?: number;
  defaultSheetSize?: string;
  sheet1Title: string;
  sheet2Title: string;
  sheet3Title: string;
  drawnBy: string;
  checkedBy: string;
}

export interface Project {
  id: string;
  lastModified: number;
  info: ProjectInfo;
  wells: Well[];
}

export type SurfaceParameter =
  | "elevation"
  | "nitrate"
  | "benzene"
  | "mtbe"
  | "toluene"
  | "xylene"
  | "pce"
  | "tph_g";

export type InterpolationMethod = "tin" | "idw";

export interface ChemicalConfig {
  id: keyof Omit<HistoricalData, "date" | "elev" | "id">;
  label: string;
  unit: string;
  mcl: number;
  color: string;
  description: string;
}

export interface ScaleOption {
  label: string;
  ftPerInch: number;
}

export interface Point {
  x: number;
  y: number;
}

export interface Point3D {
  x: number;
  y: number;
  z: number;
}

export interface Triangle3D {
  a: Point3D;
  b: Point3D;
  c: Point3D;
}

export interface ExportLayers {
  wells: boolean;
  tin: boolean;
  contours: boolean;
  mapLayout: boolean;
  hydrograph: boolean;
}

export interface CsvMapping {
  wellId: string;
  lat: string;
  lon: string;
  toc: string;
  dtw: string;
  date?: string;
  nitrate?: string;
  benzene?: string;
  mtbe?: string;
  toluene?: string;
  xylene?: string;
}

export interface ProjectSummary {
  id: string;
  projectName: string;
  jobNumber: string;
  lastModified: number;
  wellCount: number;
}

export interface CreateProjectInput {
  projectName: string;
  jobNumber: string;
  projectAddress?: string;
  clientName?: string;
  siteName?: string;
  coordinateSystem?: string;
  targetSrid?: number;
}

export interface CreateWellInput {
  name: string;
  lat: number;
  lon: number;
  surveyedEasting?: number;
  surveyedNorthing?: number;
  geometrySrid?: number;
  geometrySource?: string;
  toc: number;
  dtw: number;
  lastSampleDate?: string;
  nitrate?: number;
  benzene?: number;
  mtbe?: number;
  toluene?: number;
  xylene?: number;
  pce?: number;
  tphG?: number;
}

export interface CreateSampleInput {
  date: string;
  elev: number;
  nitrate?: number;
  benzene?: number;
  mtbe?: number;
  toluene?: number;
  xylene?: number;
  pce?: number;
  tphG?: number;
}

export interface ExhibitLayerConfig {
  wells: boolean;
  contours: boolean;
  tin: boolean;
  basemap: boolean;
  gradient_arrow: boolean;
  well_labels: boolean;
}

export interface TitleBlockConfig {
  template?: string;
  consultant_name?: string;
  consultant_address?: string;
  consultant_city?: string;
}

export interface ViewportConfig {
  center_x?: number;
  center_y?: number;
  scale?: number;
}

export interface MapFrameConfig {
  margin_in?: number;
  tb_height_in?: number;
  axis_pad_in?: number;
}

export interface InterpretationPolygonBoundary {
  type: "Polygon";
  coordinates: [Array<[number, number]>, ...Array<Array<[number, number]>>];
}

export interface InterpretationMultiPolygonBoundary {
  type: "MultiPolygon";
  coordinates: [Array<Array<[number, number]>>, ...Array<Array<Array<[number, number]>>>];
}

export type InterpretationBoundary = InterpretationPolygonBoundary | InterpretationMultiPolygonBoundary;

export interface InterpretationContourLabelsConfig {
  mode?: "auto" | "all" | "none";
  suppressedLevels?: number[];
}

export interface InterpretationConfig {
  clipBufferFeet?: number;
  simplifyToleranceFeet?: number;
  contourLabels?: InterpretationContourLabelsConfig;
}

export interface ExhibitSpec {
  id: string;
  projectId: string;
  organizationId: string;
  name: string;
  exhibitType: "potentiometric" | "isoconcentration";
  surfaceParameter: SurfaceParameter;
  selectedEventDate: string | null;
  interpretationBoundary: InterpretationBoundary | null;
  interpretationConfig: InterpretationConfig | null;
  sheetSize: "LETTER_PORTRAIT" | "LETTER_LANDSCAPE" | "TABLOID_LANDSCAPE";
  targetSrid: number;
  contourInterval: number;
  basemapSource: "esri_worldimagery" | "osm" | "esri_topo";
  layerConfig: ExhibitLayerConfig;
  titleBlockConfig: TitleBlockConfig | null;
  viewportConfig: ViewportConfig | null;
  mapFrameConfig: MapFrameConfig | null;
  createdAt: string;
  updatedAt: string;
  _count?: {
    exportJobs: number;
  };
}

export interface CreateExhibitSpecInput {
  name: string;
  exhibitType: "potentiometric" | "isoconcentration";
  surfaceParameter: SurfaceParameter;
  selectedEventDate: string;
  interpretationBoundary?: InterpretationBoundary;
  interpretationConfig?: InterpretationConfig;
  sheetSize?: "LETTER_PORTRAIT" | "LETTER_LANDSCAPE" | "TABLOID_LANDSCAPE";
  targetSrid?: number;
  contourInterval?: number;
  basemapSource?: "esri_worldimagery" | "osm" | "esri_topo";
  layerConfig?: Partial<ExhibitLayerConfig>;
  titleBlockConfig?: TitleBlockConfig;
  viewportConfig?: ViewportConfig;
  mapFrameConfig?: MapFrameConfig;
}

export interface UpdateExhibitSpecInput {
  name?: string;
  contourInterval?: number;
  selectedEventDate?: string;
  interpretationBoundary?: InterpretationBoundary;
  interpretationConfig?: InterpretationConfig;
  basemapSource?: "esri_worldimagery" | "osm" | "esri_topo";
  layerConfig?: Partial<ExhibitLayerConfig>;
  titleBlockConfig?: TitleBlockConfig;
  viewportConfig?: ViewportConfig;
  mapFrameConfig?: MapFrameConfig;
}

export interface ExportArtifact {
  id: string;
  exportJobId: string;
  filename: string;
  mimeType: string;
  byteSize: number;
  storageKey: string;
  sha256: string;
  createdAt: string;
}

export interface ExportJob {
  id: string;
  exhibitSpecId: string;
  organizationId: string;
  format: "PDF" | "DXF";
  status: "PENDING" | "RUNNING" | "COMPLETE" | "FAILED";
  specSnapshot: CreateExhibitSpecInput & { exhibitSpecId?: string; projectId: string };
  workerVersion: string | null;
  dataSnapshotAt: string | null;
  basemapMetadata: Record<string, unknown> | null;
  errorMessage: string | null;
  startedAt: string | null;
  completedAt: string | null;
  createdAt: string;
  updatedAt: string;
  artifacts: ExportArtifact[];
}

export interface CsvPreviewResult {
  headers: string[];
  previewRows: string[][];
}

export interface ImportValidationIssue {
  field: string;
  message: string;
}
