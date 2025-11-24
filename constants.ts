
import { ScaleOption, Well, ProjectInfo, ChemicalConfig } from './types';

// --- REAL Coordinates (Santa Rosa JC Campus) ---
// Center approx: 38.4533, -122.7229
export const CENTER_LAT = 38.4533;
export const CENTER_LON = -122.7229;
export const ZOOM = 18;
export const TILE_SIZE = 256;

export const CHEMICALS: Record<string, ChemicalConfig> = {
  nitrate: { id: 'nitrate', label: 'Nitrate (as N)', unit: 'mg/L', mcl: 10.0, color: '#f59e0b', description: 'Agricultural' },
  benzene: { id: 'benzene', label: 'Benzene', unit: 'µg/L', mcl: 1.0, color: '#dc2626', description: 'Gasoline (Carcinogen)' },
  mtbe: { id: 'mtbe', label: 'MTBE', unit: 'µg/L', mcl: 13.0, color: '#9333ea', description: 'Fuel Additive' },
  toluene: { id: 'toluene', label: 'Toluene', unit: 'µg/L', mcl: 150.0, color: '#16a34a', description: 'Solvent/Gasoline' },
  xylene: { id: 'xylene', label: 'Total Xylenes', unit: 'µg/L', mcl: 1750.0, color: '#0891b2', description: 'Solvent/Gasoline' },
};

export const INITIAL_WELLS: Well[] = [
  { 
    id: '1', name: 'MW-01', lat: 38.4538, lon: -122.7235, toc: 165.50, dtw: 12.50, elevation: 153.00, lastSampleDate: '11/20/25',
    nitrate: 4.2, benzene: 1200, mtbe: 450, toluene: 50, xylene: 120,
    historical: [
      { date: '2023-Q1', elev: 154.1, nitrate: 3.8, benzene: 1450, mtbe: 600, toluene: 60, xylene: 140 }, 
      { date: '2023-Q2', elev: 153.8, nitrate: 4.0, benzene: 1380, mtbe: 550, toluene: 55, xylene: 130 },
      { date: '2023-Q3', elev: 153.2, nitrate: 4.1, benzene: 1250, mtbe: 480, toluene: 52, xylene: 125 }, 
      { date: '2023-Q4', elev: 153.0, nitrate: 4.2, benzene: 1200, mtbe: 450, toluene: 50, xylene: 120 }
    ]
  },
  { 
    id: '2', name: 'MW-02', lat: 38.4528, lon: -122.7225, toc: 168.20, dtw: 14.10, elevation: 154.10, lastSampleDate: '11/20/25',
    nitrate: 8.5, benzene: 0.5, mtbe: 1.2, toluene: 0, xylene: 0,
    historical: [
      { date: '2023-Q1', elev: 155.0, nitrate: 7.2, benzene: 0.8, mtbe: 2.1, toluene: 0, xylene: 0 }, 
      { date: '2023-Q2', elev: 154.8, nitrate: 7.8, benzene: 0.6, mtbe: 1.8, toluene: 0, xylene: 0 },
      { date: '2023-Q3', elev: 154.4, nitrate: 8.1, benzene: 0.5, mtbe: 1.5, toluene: 0, xylene: 0 }, 
      { date: '2023-Q4', elev: 154.1, nitrate: 8.5, benzene: 0.5, mtbe: 1.2, toluene: 0, xylene: 0 }
    ]
  },
  { 
    id: '3', name: 'MW-03', lat: 38.4542, lon: -122.7218, toc: 164.00, dtw: 10.50, elevation: 153.50, lastSampleDate: '11/20/25',
    nitrate: 12.1, benzene: 5.2, mtbe: 18.0, toluene: 1.2, xylene: 4.5,
    historical: [
      { date: '2023-Q1', elev: 154.5, nitrate: 10.5, benzene: 8.5, mtbe: 25.0, toluene: 2.0, xylene: 6.0 }, 
      { date: '2023-Q2', elev: 154.2, nitrate: 11.2, benzene: 7.2, mtbe: 22.0, toluene: 1.8, xylene: 5.5 },
      { date: '2023-Q3', elev: 153.8, nitrate: 11.8, benzene: 6.0, mtbe: 20.0, toluene: 1.5, xylene: 5.0 }, 
      { date: '2023-Q4', elev: 153.5, nitrate: 12.1, benzene: 5.2, mtbe: 18.0, toluene: 1.2, xylene: 4.5 }
    ]
  },
  { 
    id: '4', name: 'MW-04', lat: 38.4522, lon: -122.7240, toc: 166.80, dtw: 13.80, elevation: 153.00, lastSampleDate: '11/20/25',
    nitrate: 2.1, benzene: 0, mtbe: 0, toluene: 0, xylene: 0,
    historical: [
      { date: '2023-Q1', elev: 154.0, nitrate: 1.9, benzene: 0, mtbe: 0, toluene: 0, xylene: 0 }, 
      { date: '2023-Q2', elev: 153.7, nitrate: 2.0, benzene: 0, mtbe: 0, toluene: 0, xylene: 0 },
      { date: '2023-Q3', elev: 153.3, nitrate: 2.0, benzene: 0, mtbe: 0, toluene: 0, xylene: 0 }, 
      { date: '2023-Q4', elev: 153.0, nitrate: 2.1, benzene: 0, mtbe: 0, toluene: 0, xylene: 0 }
    ]
  },
  { 
    id: '5', name: 'MW-05', lat: 38.4531, lon: -122.7231, toc: 167.50, dtw: 13.20, elevation: 154.30, lastSampleDate: '11/20/25',
    nitrate: 9.8, benzene: 250, mtbe: 120, toluene: 15, xylene: 30,
    historical: [
      { date: '2023-Q1', elev: 155.2, nitrate: 8.5, benzene: 300, mtbe: 150, toluene: 20, xylene: 40 }, 
      { date: '2023-Q2', elev: 154.9, nitrate: 9.0, benzene: 280, mtbe: 140, toluene: 18, xylene: 35 },
      { date: '2023-Q3', elev: 154.5, nitrate: 9.4, benzene: 260, mtbe: 130, toluene: 16, xylene: 32 }, 
      { date: '2023-Q4', elev: 154.3, nitrate: 9.8, benzene: 250, mtbe: 120, toluene: 15, xylene: 30 }
    ]
  },
];

export const SCALES: ScaleOption[] = [
    { label: '1" = 20\'', ftPerInch: 20 },
    { label: '1" = 30\'', ftPerInch: 30 },
    { label: '1" = 40\'', ftPerInch: 40 },
    { label: '1" = 50\'', ftPerInch: 50 },
    { label: '1" = 60\'', ftPerInch: 60 },
    { label: '1" = 80\'', ftPerInch: 80 },
    { label: '1" = 100\'', ftPerInch: 100 },
    { label: '1" = 200\'', ftPerInch: 200 },
];

export const INITIAL_PROJECT_INFO: ProjectInfo = {
  projectName: "SRJC GROUNDWATER MONITORING",
  projectAddress: "1501 MENDOCINO AVE, SANTA ROSA, CA",
  jobNumber: "23-045",
  date: "NOV 2025",
  sheet1Title: "POTENTIOMETRIC SURFACE MAP",
  sheet2Title: "ISO-CONCENTRATION MAP",
  sheet3Title: "HYDROGRAPH - HISTORICAL TRENDS",
  drawnBy: "AI",
  checkedBy: "RG"
};
