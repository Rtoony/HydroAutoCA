import type { ChemicalConfig, ProjectInfo, ScaleOption, Well } from "@/types/domain";

export const CENTER_LAT = 38.4533;
export const CENTER_LON = -122.7229;
export const ZOOM = 20;
export const TILE_SIZE = 256;

export const CHEMICALS: Record<string, ChemicalConfig> = {
  nitrate: {
    id: "nitrate",
    label: "Nitrate (as N)",
    unit: "mg/L",
    mcl: 10,
    color: "#f59e0b",
    description: "Agricultural indicator",
  },
  benzene: {
    id: "benzene",
    label: "Benzene",
    unit: "ug/L",
    mcl: 1,
    color: "#dc2626",
    description: "Fuel constituent",
  },
  mtbe: {
    id: "mtbe",
    label: "MTBE",
    unit: "ug/L",
    mcl: 13,
    color: "#9333ea",
    description: "Fuel oxygenate",
  },
  toluene: {
    id: "toluene",
    label: "Toluene",
    unit: "ug/L",
    mcl: 150,
    color: "#16a34a",
    description: "Petroleum solvent",
  },
  xylene: {
    id: "xylene",
    label: "Total Xylenes",
    unit: "ug/L",
    mcl: 1750,
    color: "#0891b2",
    description: "Petroleum solvent",
  },
  pce: {
    id: "pce",
    label: "PCE",
    unit: "ug/L",
    mcl: 5,
    color: "#f97316",
    description: "Chlorinated solvent",
  },
  tphG: {
    id: "tphG",
    label: "TPH-G",
    unit: "ug/L",
    mcl: 0,
    color: "#eab308",
    description: "Gasoline-range hydrocarbons",
  },
};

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

export const DEFAULT_PROJECT_INFO: ProjectInfo = {
  projectName: "SRJC Groundwater Monitoring",
  projectAddress: "1501 Mendocino Ave, Santa Rosa, CA",
  jobNumber: "23-045",
  date: "MAR 2026",
  sheet1Title: "Potentiometric Surface Map",
  sheet2Title: "Iso-Concentration Map",
  sheet3Title: "Hydrograph - Historical Trends",
  drawnBy: "AI",
  checkedBy: "RG",
};

export const DEMO_WELLS: Well[] = [
  {
    id: "1",
    name: "MW-01",
    lat: 38.4538,
    lon: -122.7235,
    toc: 165.5,
    dtw: 12.5,
    elevation: 153,
    lastSampleDate: "2025-11-20",
    nitrate: 4.2,
    benzene: 1200,
    mtbe: 450,
    toluene: 50,
    xylene: 120,
    pce: 0,
    tphG: 0,
    historical: [
      { date: "2023-Q1", elev: 154.1, nitrate: 3.8, benzene: 1450, mtbe: 600, toluene: 60, xylene: 140, pce: 0, tphG: 0 },
      { date: "2023-Q2", elev: 153.8, nitrate: 4, benzene: 1380, mtbe: 550, toluene: 55, xylene: 130, pce: 0, tphG: 0 },
      { date: "2023-Q3", elev: 153.2, nitrate: 4.1, benzene: 1250, mtbe: 480, toluene: 52, xylene: 125, pce: 0, tphG: 0 },
      { date: "2023-Q4", elev: 153, nitrate: 4.2, benzene: 1200, mtbe: 450, toluene: 50, xylene: 120, pce: 0, tphG: 0 },
    ],
  },
];
