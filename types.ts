
export interface HistoricalData {
  date: string;
  elev: number;
  nitrate: number;
  benzene: number; // ug/L
  mtbe: number;    // ug/L
  toluene: number; // ug/L
  xylene: number;  // ug/L
}

export interface Well {
  id: string;
  name: string;
  lat: number;
  lon: number;
  toc: number; // Top of Casing
  dtw: number; // Depth to Water
  elevation: number; // Calculated
  lastSampleDate: string; // New Field
  
  // Current Lab Data
  nitrate: number; 
  benzene: number;
  mtbe: number;
  toluene: number;
  xylene: number;

  historical: HistoricalData[];
}

export type SurfaceParameter = 'elevation' | 'nitrate' | 'benzene' | 'mtbe' | 'toluene' | 'xylene';
export type InterpolationMethod = 'tin' | 'idw';

export interface ChemicalConfig {
  id: keyof Omit<HistoricalData, 'date' | 'elev'>;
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
  mapLayout: boolean; // Frame, TitleBlock
  hydrograph: boolean;
}

export interface ProjectInfo {
  projectName: string;
  projectAddress: string;
  jobNumber: string;
  date: string;
  sheet1Title: string;
  sheet2Title: string;
  sheet3Title: string;
  drawnBy: string;
  checkedBy: string;
}

// --- NEW PROJECT MANAGEMENT TYPES ---

export interface Project {
  id: string;
  lastModified: number;
  info: ProjectInfo;
  wells: Well[];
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
