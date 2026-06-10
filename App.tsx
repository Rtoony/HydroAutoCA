import React, { useState, useRef, useEffect, useMemo } from 'react';
import html2canvas from 'html2canvas';
import { jsPDF } from 'jspdf';
import { Database, Map as MapIcon, Play, Activity, Download, RefreshCw, Terminal, TrendingUp, AlertTriangle, ChevronRight, Maximize, X, CheckSquare, Square, Crosshair, Lock, Unlock, FileText, Save, Beaker, MoveUpRight, LineChart, Info, Layers, GripHorizontal, FolderOpen, Plus, Trash2, Upload, ArrowRight, Settings, Spline, ShieldAlert, FileDown, History, PlusCircle, Printer } from 'lucide-react';

import { Well, ExportLayers, ProjectInfo, SurfaceParameter, Project, CsvMapping, InterpolationMethod, HistoricalData } from './types';
import { SCALES, CENTER_LAT, CENTER_LON, ZOOM, TILE_SIZE, CHEMICALS } from './constants';
import { lonToTileX, latToTileY, getTileUrl, project, getTriangles, generateDXFString, interpolateValue, calculateGradient, generateContours } from './services/gisUtils';
import { generateGeoXY, generateEDF } from './services/exportUtils';
import { getProjects, saveProject, createNewProject, deleteProject } from './services/storage';
import TitleBlock from './components/TitleBlock';

// Helper Component for Contextual Info
const InfoCard = ({ title, children, onClose }: { title: string, children?: React.ReactNode, onClose: () => void }) => (
    <div className="bg-blue-900/40 border border-blue-700/50 p-4 rounded-lg mb-4 text-sm relative">
        <button onClick={onClose} className="absolute top-2 right-2 text-blue-300 hover:text-white"><X className="w-4 h-4" /></button>
        <h4 className="font-bold text-blue-300 flex items-center gap-2 mb-2">
            <Info className="w-4 h-4" /> {title}
        </h4>
        <div className="text-slate-300 space-y-1">{children}</div>
    </div>
);

// Helper: Determine logical contour interval based on parameter
const getSmartInterval = (mode: SurfaceParameter): number => {
    switch(mode) {
        case 'elevation': return 0.5;
        case 'benzene': return 50;
        case 'mtbe': return 20;
        case 'toluene': return 10;
        case 'xylene': return 20;
        case 'nitrate': return 2;
        default: return 10;
    }
};

type ActiveTab = 'info' | 'data' | 'exhibitA' | 'exhibitB' | 'exhibitC' | 'automation';
type ViewState = 'projectHub' | 'workspace';

export default function GroundwaterApp() {
  // --- PROJECT MANAGEMENT STATE ---
  const [viewState, setViewState] = useState<ViewState>('projectHub');
  const [projects, setProjects] = useState<Project[]>([]);
  const [currentProject, setCurrentProject] = useState<Project | null>(null);
  const [newProjectForm, setNewProjectForm] = useState({ name: '', number: '' });
  
  // --- WORKSPACE STATE ---
  const [activeTab, setActiveTab] = useState<ActiveTab>('info');
  // We use local state for edits, then save to currentProject on specific actions
  const [wells, setWells] = useState<Well[]>([]);
  const [projectInfo, setProjectInfo] = useState<ProjectInfo | null>(null);

  // --- HISTORY EDITING STATE ---
  const [historyModalOpen, setHistoryModalOpen] = useState(false);
  const [activeHistoryWellId, setActiveHistoryWellId] = useState<string | null>(null);
  const [newHistoryRow, setNewHistoryRow] = useState<Partial<HistoricalData>>({});

  // --- IMPORT STATE ---
  const [showImportModal, setShowImportModal] = useState(false);
  const [csvFile, setCsvFile] = useState<File | null>(null);
  const [csvHeaders, setCsvHeaders] = useState<string[]>([]);
  const [csvPreview, setCsvPreview] = useState<string[][]>([]);
  const [csvMapping, setCsvMapping] = useState<CsvMapping>({
      wellId: '', lat: '', lon: '', toc: '', dtw: '', date: '', nitrate: '', benzene: '', mtbe: '', toluene: '', xylene: ''
  });

  // --- GIS VISUAL STATE ---
  const [isRunning, setIsRunning] = useState(false);
  const [logs, setLogs] = useState<string[]>([]);
  const [showTIN, setShowTIN] = useState(true);
  const [showContours, setShowContours] = useState(true);
  const [showWells, setShowWells] = useState(true);
  const [showLabels, setShowLabels] = useState(true);
  const [surfaceMode, setSurfaceMode] = useState<SurfaceParameter>('elevation');
  const [interpolationMethod, setInterpolationMethod] = useState<InterpolationMethod>('tin');
  const [showFlowArrow, setShowFlowArrow] = useState(true);
  const [isViewLocked, setIsViewLocked] = useState(false);
  const [contourInterval, setContourInterval] = useState(0.5);
  
  // Draggable Table - Updated default position to offset from corner
  const [tablePos, setTablePos] = useState({ x: 460, y: 40 });
  const [isDraggingTable, setIsDraggingTable] = useState(false);

  // Info Cards
  const [showGradientInfo, setShowGradientInfo] = useState(true);
  const [showPlumeInfo, setShowPlumeInfo] = useState(true);

  // Probe Tool
  const [isProbeActive, setIsProbeActive] = useState(false);
  const [probeValue, setProbeValue] = useState<number | null>(null);
  const [probePos, setProbePos] = useState({ x: 0, y: 0 });

  // Hydrograph
  const [selectedHydrographWellId, setSelectedHydrographWellId] = useState<string>('');
  const [selectedChemical, setSelectedChemical] = useState<string>('benzene');
  const [showTrendLine, setShowTrendLine] = useState(false);
  const [showMCL, setShowMCL] = useState(true);

  // Export
  const [exportModalOpen, setExportModalOpen] = useState(false);
  const [exportLayers, setExportLayers] = useState<ExportLayers>({
      wells: true, tin: true, contours: true, mapLayout: true, hydrograph: true
  });
  const [isExportingPDF, setIsExportingPDF] = useState(false);

  // Map Viewport
  const [selectedScale, setSelectedScale] = useState(SCALES[2]); 
  const [mapPan, setMapPan] = useState({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const [dragStart, setDragStart] = useState({ x: 0, y: 0 });
  const mapRef = useRef<HTMLDivElement>(null);
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const [viewSize, setViewSize] = useState({ w: 800, h: 600 });
  
  // --- INITIALIZATION ---
  useEffect(() => {
    const loadedProjects = getProjects();
    setProjects(loadedProjects);
  }, []);

  useEffect(() => {
      if (currentProject && projectInfo && wells) {
          const updated = {
              ...currentProject,
              info: projectInfo,
              wells: wells
          };
          saveProject(updated);
      }
  }, [projectInfo, wells]);

  useEffect(() => {
    if (mapRef.current) {
        setViewSize({ w: mapRef.current.clientWidth, h: mapRef.current.clientHeight });
    }
  }, [activeTab]);

  // --- SYNCHRONOUS TAB HANDLER ---
  const handleTabChange = (tab: ActiveTab) => {
    setActiveTab(tab);
    if (tab === 'exhibitA') {
        setSurfaceMode('elevation');
        setContourInterval(0.5);
        setInterpolationMethod('tin');
    } else if (tab === 'exhibitB') {
        if (surfaceMode === 'elevation') {
            setSurfaceMode('benzene');
            setContourInterval(getSmartInterval('benzene'));
        } else {
            setContourInterval(getSmartInterval(surfaceMode));
        }
        setInterpolationMethod('idw');
    }
  };
  
  const handleChemicalChange = (chem: SurfaceParameter) => {
      setSurfaceMode(chem);
      setContourInterval(getSmartInterval(chem));
  };
  
  const BASE_SCALE = 1.5; 
  const currentVisualScale = (40 / (selectedScale?.ftPerInch || 40)) * BASE_SCALE;
  
  // EXTENDED VIEWPORT HEIGHT: 876 -> 976 to fill whitespace above title block
  const VIEW_WIDTH = 736;
  const VIEW_HEIGHT = 976;

  const triangles = useMemo(() => {
      return getTriangles(wells, VIEW_WIDTH, VIEW_HEIGHT, mapPan.x, mapPan.y, currentVisualScale, surfaceMode, interpolationMethod);
  }, [wells, mapPan, currentVisualScale, surfaceMode, interpolationMethod]);

  const contours = useMemo(() => {
      return generateContours(triangles, contourInterval);
  }, [triangles, contourInterval]);

  const gradientInfo = useMemo(() => calculateGradient(wells), [wells]);

  // --- PROJECT MANAGEMENT HANDLERS ---
  const handleLoadProject = (p: Project) => {
      setCurrentProject(p);
      setWells(p.wells);
      setProjectInfo(p.info);
      setSelectedHydrographWellId(p.wells[0]?.id || '');
      setViewState('workspace');
  };

  const handleCreateProject = () => {
      if (!newProjectForm.name || !newProjectForm.number) return;
      const newP = createNewProject(newProjectForm.name, newProjectForm.number);
      setProjects(getProjects()); // Refresh list
      handleLoadProject(newP);
      setNewProjectForm({ name: '', number: '' });
  };

  const handleDeleteProject = (e: React.MouseEvent, id: string) => {
      e.stopPropagation();
      if(confirm("Are you sure you want to delete this project? This cannot be undone.")) {
          setProjects(deleteProject(id));
      }
  };

  const handleExitProject = () => {
      setViewState('projectHub');
      setCurrentProject(null);
  };

  // --- IMPORT/EXPORT HANDLERS ---
  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (!file) return;
      setCsvFile(file);
      const reader = new FileReader();
      reader.onload = (evt) => {
          const text = evt.target?.result as string;
          const rows = text.split('\n').map(r => r.trim()).filter(r => r);
          if (rows.length > 0) {
              const headers = rows[0].split(',').map(h => h.trim());
              setCsvHeaders(headers);
              setCsvPreview(rows.slice(1, 4).map(r => r.split(',')));
          }
      };
      reader.readAsText(file);
  };

  const executeImport = () => {
      if (!csvFile || !csvMapping.wellId || !csvMapping.lat || !csvMapping.lon) return;
      const reader = new FileReader();
      reader.onload = (evt) => {
          const text = evt.target?.result as string;
          const rows = text.split('\n').map(r => r.trim()).filter(r => r);
          const headers = rows[0].split(',').map(h => h.trim());
          const getIdx = (field: string | undefined) => field ? headers.indexOf(field) : -1;
          const newWells: Well[] = [];
          for (let i = 1; i < rows.length; i++) {
             const row = rows[i].split(',');
             const wId = row[getIdx(csvMapping.wellId)];
             if (wId) {
                 const lat = parseFloat(row[getIdx(csvMapping.lat)] || '0');
                 const lon = parseFloat(row[getIdx(csvMapping.lon)] || '0');
                 const toc = parseFloat(row[getIdx(csvMapping.toc)] || '0');
                 const dtw = parseFloat(row[getIdx(csvMapping.dtw)] || '0');
                 const nitrate = parseFloat(row[getIdx(csvMapping.nitrate)] || '0');
                 const benzene = parseFloat(row[getIdx(csvMapping.benzene)] || '0');
                 const mtbe = parseFloat(row[getIdx(csvMapping.mtbe)] || '0');
                 const toluene = parseFloat(row[getIdx(csvMapping.toluene)] || '0');
                 const xylene = parseFloat(row[getIdx(csvMapping.xylene)] || '0');
                 
                 const date = row[getIdx(csvMapping.date)] || 'Unknown';
                 const elev = toc - dtw;
                 newWells.push({
                     id: wId, name: wId, lat, lon, toc, dtw, elevation: elev,
                     lastSampleDate: date, nitrate, benzene, mtbe, toluene, xylene,
                     historical: [] 
                 });
             }
          }
          setWells(prev => [...prev, ...newWells]);
          setShowImportModal(false);
          setCsvFile(null);
          alert(`Successfully imported ${newWells.length} wells.`);
      };
      reader.readAsText(csvFile);
  };

  const downloadGeoXY = () => {
      if (!projectInfo) return;
      const content = generateGeoXY(wells, projectInfo);
      const file = new Blob([content], {type: 'text/csv'});
      const element = document.createElement("a");
      element.href = URL.createObjectURL(file);
      element.download = "GEO_XY.csv";
      document.body.appendChild(element);
      element.click();
      addToLog("Downloaded GEO_XY.csv for GeoTracker upload.");
  };

  const downloadEDF = () => {
      const content = generateEDF(wells);
      const file = new Blob([content], {type: 'text/csv'});
      const element = document.createElement("a");
      element.href = URL.createObjectURL(file);
      element.download = "EDF.csv";
      document.body.appendChild(element);
      element.click();
      addToLog("Downloaded EDF.csv for GeoTracker upload.");
  };

  // --- PDF EXPORT ---
  const handleExportPDF = async () => {
    setIsExportingPDF(true);
    const element = activeTab === 'exhibitC' 
        ? document.getElementById('hydrograph-container') 
        : mapRef.current;
        
    if (!element) {
        setIsExportingPDF(false);
        return;
    }

    try {
        // Use html2canvas to capture the visual representation
        const canvas = await html2canvas(element as HTMLElement, {
            scale: 2, // Higher scale for better resolution
            useCORS: true,
            logging: false,
            backgroundColor: '#ffffff'
        });

        // Setup PDF
        // Map is typically Portrait 8.5x11
        // Hydrograph is typically Landscape 11x17 or 8.5x11
        const isHydro = activeTab === 'exhibitC';
        const orientation = isHydro ? 'landscape' : 'portrait';
        
        const pdf = new jsPDF({
            orientation: orientation,
            unit: 'px',
            format: [canvas.width / 2, canvas.height / 2] // Match the visible size (canvas is 2x)
        });

        pdf.addImage(canvas.toDataURL('image/jpeg', 0.95), 'JPEG', 0, 0, canvas.width / 2, canvas.height / 2);
        pdf.save(`${projectInfo?.jobNumber}_${activeTab}.pdf`);
        
    } catch (err) {
        console.error("PDF Generation Failed:", err);
        alert("Failed to generate PDF. Check console for details.");
    } finally {
        setIsExportingPDF(false);
    }
  };


  // --- HISTORY EDITING HANDLERS ---
  const handleOpenHistory = (id: string) => {
      setActiveHistoryWellId(id);
      setNewHistoryRow({ date: new Date().toISOString().split('T')[0], elev: 0, nitrate: 0, benzene: 0, mtbe: 0, toluene: 0, xylene: 0 });
      setHistoryModalOpen(true);
  };

  const handleAddHistory = () => {
      if (!activeHistoryWellId) return;
      
      const newItem: HistoricalData = {
          date: newHistoryRow.date || new Date().toISOString().split('T')[0],
          elev: Number(newHistoryRow.elev) || 0,
          nitrate: Number(newHistoryRow.nitrate) || 0,
          benzene: Number(newHistoryRow.benzene) || 0,
          mtbe: Number(newHistoryRow.mtbe) || 0,
          toluene: Number(newHistoryRow.toluene) || 0,
          xylene: Number(newHistoryRow.xylene) || 0,
      };

      setWells(prev => prev.map(w => {
          if (w.id === activeHistoryWellId) {
              const newHist = [...w.historical, newItem].sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());
              return { ...w, historical: newHist };
          }
          return w;
      }));
      
      // Reset form but keep date? No reset all
      setNewHistoryRow({ date: '', elev: 0, nitrate: 0, benzene: 0, mtbe: 0, toluene: 0, xylene: 0 });
  };

  const handleDeleteHistory = (index: number) => {
      if (!activeHistoryWellId) return;
      if (!confirm("Delete this historical record?")) return;
      setWells(prev => prev.map(w => {
          if (w.id === activeHistoryWellId) {
              const newHist = [...w.historical];
              newHist.splice(index, 1);
              return { ...w, historical: newHist };
          }
          return w;
      }));
  };

  // --- GIS HANDLERS ---
  const handleAutoFit = () => {
    if (wells.length === 0) return;
    const projected = wells.map(w => project(w.lat, w.lon, CENTER_LAT, CENTER_LON, ZOOM, VIEW_WIDTH, VIEW_HEIGHT));
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    projected.forEach(p => {
        const rawX = p.x - (VIEW_WIDTH/2);
        const rawY = p.y - (VIEW_HEIGHT/2);
        if (rawX < minX) minX = rawX;
        if (rawX > maxX) maxX = rawX;
        if (rawY < minY) minY = rawY;
        if (rawY > maxY) maxY = rawY;
    });
    const buffer = 50;
    const widthPx = (maxX - minX) + (buffer * 2);
    const heightPx = (maxY - minY) + (buffer * 2);
    const fitX = VIEW_WIDTH / widthPx;
    const fitY = VIEW_HEIGHT / heightPx;
    const requiredRatio = Math.min(fitX, fitY);
    const idealFtPerInch = 60 / requiredRatio;
    const bestScale = SCALES.find(s => s.ftPerInch >= idealFtPerInch) || SCALES[SCALES.length - 1];
    setSelectedScale(bestScale);
    const bboxCenterX = (minX + maxX) / 2;
    const bboxCenterY = (minY + maxY) / 2;
    const newVisualScale = (40 / bestScale.ftPerInch) * BASE_SCALE;
    setMapPan({x: -(bboxCenterX * newVisualScale), y: -(bboxCenterY * newVisualScale)});
  };

  const updateWellData = (id: string, field: keyof Well, value: number | string) => {
    setWells(prev => prev.map(w => {
      if (w.id !== id) return w;
      // @ts-ignore 
      const updated = { ...w, [field]: value };
      if (field === 'dtw' || field === 'toc') {
        updated.elevation = updated.toc - updated.dtw;
      }
      return updated;
    }));
  };
  
  const updateProjectInfo = (field: keyof ProjectInfo, value: string) => {
      if (projectInfo) {
        setProjectInfo({ ...projectInfo, [field]: value });
      }
  };

  const addToLog = (msg: string) => {
    setLogs(prev => [...prev, `> ${msg}`]);
  };

  const runAutomation = async () => {
    setIsRunning(true);
    setLogs([]);
    setActiveTab('automation');
    addToLog("Initializing Pipeline (CA Central Coast Region)...");
    await new Promise(r => setTimeout(r, 600));
    
    let exceedances = 0;
    wells.forEach(w => {
        if (w.benzene > CHEMICALS.benzene.mcl) exceedances++;
        if (w.mtbe > CHEMICALS.mtbe.mcl) exceedances++;
    });
    
    const grad = calculateGradient(wells);
    addToLog(`Calculated Gradient: ${grad.gradient.toFixed(4)} ft/ft @ ${grad.direction.toFixed(0)}°`);
    addToLog(`Detected ${exceedances} MCL Exceedances.`);
    addToLog("Generating TIN & Vectors...");
    await new Promise(r => setTimeout(r, 600));
    addToLog("Ready for Reporting.");
    setIsRunning(false);
  };

  const executeDownload = () => {
    if (!projectInfo) return;
    const element = document.createElement("a");
    const dxfContent = generateDXFString(wells, selectedScale, mapPan, exportLayers, projectInfo, contourInterval, surfaceMode);
    const file = new Blob([dxfContent], {type: 'text/plain'});
    element.href = URL.createObjectURL(file);
    element.download = `${projectInfo.jobNumber}_groundwater_exhibits.dxf`;
    document.body.appendChild(element);
    element.click();
    setExportModalOpen(false);
  };

  const toggleLayer = (key: keyof ExportLayers) => {
      setExportLayers(prev => ({ ...prev, [key]: !prev[key] }));
  };

  // --- MOUSE HANDLERS ---
  const handleMouseDown = (e: React.MouseEvent) => {
    if (isProbeActive || isViewLocked) return;
    setIsDragging(true);
    setDragStart({ x: e.clientX - mapPan.x, y: e.clientY - mapPan.y });
  };
  
  const handleTableMouseDown = (e: React.MouseEvent) => {
      e.stopPropagation();
      // Allow moving table even if map is locked
      setIsDraggingTable(true);
      setDragStart({ x: e.clientX - tablePos.x, y: e.clientY - tablePos.y });
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (isDraggingTable) {
        setTablePos({x: e.clientX - dragStart.x, y: e.clientY - dragStart.y});
        return;
    }
    if (isDragging) {
        setMapPan({ x: e.clientX - dragStart.x, y: e.clientY - dragStart.y });
        return;
    }
    if (isProbeActive && mapRef.current) {
        const rect = mapRef.current.getBoundingClientRect();
        const mouseX = e.clientX - rect.left; 
        const mouseY = e.clientY - rect.top;
        const contentX = mouseX - 40;
        const contentY = mouseY - 40;
        setProbePos({ x: mouseX, y: mouseY });
        const val = interpolateValue(contentX, contentY, triangles);
        setProbeValue(val);
    }
  };
  
  const handleMouseUp = () => {
      setIsDragging(false);
      setIsDraggingTable(false);
  };

  const renderMapTiles = (width: number, height: number) => {
      const centerTileX = lonToTileX(CENTER_LON, ZOOM);
      const centerTileY = latToTileY(CENTER_LAT, ZOOM);
      const tiles = [];
      const rangeX = 4; const rangeY = 4;
      for (let x = -rangeX; x <= rangeX; x++) {
          for (let y = -rangeY; y <= rangeY; y++) {
              const tileX = Math.floor(centerTileX + x);
              const tileY = Math.floor(centerTileY + y);
              const offsetX = ((tileX - centerTileX) * TILE_SIZE + (width / 2)) * currentVisualScale + mapPan.x;
              const offsetY = ((tileY - centerTileY) * TILE_SIZE + (height / 2)) * currentVisualScale + mapPan.y;
              const scaledSize = TILE_SIZE * currentVisualScale;
              tiles.push(<img key={`${tileX}-${tileY}`} src={getTileUrl(tileX, tileY, ZOOM)} alt="" style={{ position: 'absolute', left: offsetX, top: offsetY, width: scaledSize, height: scaledSize, pointerEvents: 'none', userSelect: 'none', opacity: 0.6 }} />);
          }
      }
      return tiles;
  };

  const getHydrographData = () => {
    const well = wells.find(w => w.id === selectedHydrographWellId) || wells[0];
    if (!well) return null;
    const chemConfig = CHEMICALS[selectedChemical];
    if (!chemConfig) return null;
    
    const chartH = 700;
    const xStep = 358;
    const getElevY = (val: number) => chartH - ((val - 150) / 8) * chartH;
    const maxVal = Math.max(...well.historical.map(h => (h as any)[selectedChemical] || 0), chemConfig.mcl);
    const scaleCeiling = maxVal * 1.2 || 10; 
    const getChemY = (val: number) => chartH - (val / scaleCeiling) * chartH;
    const mclY = getChemY(chemConfig.mcl);

    const elevPoints = well.historical.map((h, i) => ({ x: i * xStep, y: getElevY(h.elev), val: h.elev, label: h.date }));
    const chemPoints = well.historical.map((h, i) => ({ x: i * xStep, y: getChemY((h as any)[selectedChemical] || 0), val: (h as any)[selectedChemical] || 0 }));
    const elevPath = "M " + elevPoints.map(p => `${p.x} ${p.y}`).join(" L ");
    const chemPath = "M " + chemPoints.map(p => `${p.x} ${p.y}`).join(" L ");
    
    let trendPath = "";
    let trendStatus = "Stable";
    let slope = 0;

    if (showTrendLine) {
        const n = chemPoints.length;
        const sumX = chemPoints.reduce((acc, p) => acc + p.x, 0);
        const sumY = chemPoints.reduce((acc, p) => acc + p.y, 0);
        const sumXY = chemPoints.reduce((acc, p) => acc + (p.x * p.y), 0);
        const sumXX = chemPoints.reduce((acc, p) => acc + (p.x * p.x), 0);
        slope = (n * sumXY - sumX * sumY) / (n * sumXX - sumX * sumX);
        const intercept = (sumY - slope * sumX) / n;
        trendPath = `M 0 ${slope * 0 + intercept} L ${4 * xStep} ${slope * (4 * xStep) + intercept}`;
        
        if (slope < -0.05) trendStatus = "Increasing";
        else if (slope > 0.05) trendStatus = "Decreasing";
        else trendStatus = "Stable";
    }
    
    const elevs = well.historical.map(h => h.elev);
    const minElev = Math.min(...elevs);
    const maxElev = Math.max(...elevs);
    const elevRange = maxElev - minElev || 1;
    const elevMin = Math.floor(minElev - elevRange * 0.2);
    const elevMax = Math.ceil(maxElev + elevRange * 0.2);

    return { well, chemConfig, elevPoints, chemPoints, elevPath, chemPath, scaleCeiling, trendPath, elevMin, elevMax, mclY, trendStatus };
  };

  const hydroData = activeTab === 'exhibitC' ? getHydrographData() : null;

  if (viewState === 'projectHub') {
      return (
          <div className="min-h-screen bg-slate-950 text-slate-100 font-sans p-8 flex flex-col items-center">
              <div className="w-full max-w-5xl">
                  <header className="flex items-center gap-4 mb-12 border-b border-slate-800 pb-6">
                      <div className="bg-blue-600 p-2 rounded-lg"><Activity className="w-8 h-8 text-white" /></div>
                      <div><h1 className="text-3xl font-bold text-white">HydroAuto<span className="text-blue-500">CA</span></h1><p className="text-slate-400">Groundwater Modeling & Compliance Workbench</p></div>
                  </header>
                  <div className="grid grid-cols-3 gap-8">
                      <div className="col-span-2 space-y-4">
                          <h2 className="text-xl font-bold flex items-center gap-2 mb-4"><FolderOpen className="w-5 h-5 text-blue-400" /> Recent Projects</h2>
                          <div className="bg-slate-900 rounded-xl border border-slate-800 overflow-hidden">
                              {projects.map(p => (
                                  <div key={p.id} onClick={() => handleLoadProject(p)} className="p-4 border-b border-slate-800 hover:bg-slate-800 cursor-pointer transition-colors group flex justify-between items-center">
                                      <div><div className="font-bold text-lg text-white group-hover:text-blue-400 transition-colors">{p.info.projectName}</div><div className="text-sm text-slate-500 font-mono">Job #: {p.info.jobNumber} · Last: {new Date(p.lastModified).toLocaleDateString()}</div></div>
                                      <div className="flex items-center gap-4"><div className="text-right text-xs text-slate-600">{p.wells.length} Wells</div><button onClick={(e) => handleDeleteProject(e, p.id)} className="p-2 text-slate-600 hover:text-red-500 hover:bg-red-950 rounded"><Trash2 className="w-4 h-4" /></button><ChevronRight className="w-5 h-5 text-slate-600 group-hover:text-blue-500" /></div>
                                  </div>
                              ))}
                              {projects.length === 0 && <div className="p-8 text-center text-slate-500">No projects found. Create one to get started.</div>}
                          </div>
                      </div>
                      <div className="col-span-1">
                          <div className="bg-slate-900 p-6 rounded-xl border border-slate-800 sticky top-8">
                              <h2 className="text-lg font-bold flex items-center gap-2 mb-6"><Plus className="w-5 h-5 text-green-500" /> New Project</h2>
                              <div className="space-y-4">
                                  <div><label className="block text-xs font-bold text-slate-500 uppercase mb-1">Project Name</label><input type="text" value={newProjectForm.name} onChange={e => setNewProjectForm({...newProjectForm, name: e.target.value})} className="w-full bg-slate-950 border border-slate-700 rounded px-3 py-2 focus:border-blue-500 focus:outline-none" placeholder="e.g. Shell Station 123"/></div>
                                  <div><label className="block text-xs font-bold text-slate-500 uppercase mb-1">Job Number</label><input type="text" value={newProjectForm.number} onChange={e => setNewProjectForm({...newProjectForm, number: e.target.value})} className="w-full bg-slate-950 border border-slate-700 rounded px-3 py-2 focus:border-blue-500 focus:outline-none" placeholder="e.g. 23-001"/></div>
                                  <button onClick={handleCreateProject} disabled={!newProjectForm.name || !newProjectForm.number} className="w-full py-2 bg-blue-600 hover:bg-blue-500 disabled:opacity-50 disabled:cursor-not-allowed text-white rounded font-bold transition-all shadow-lg shadow-blue-900/20">Create Project</button>
                              </div>
                          </div>
                      </div>
                  </div>
              </div>
          </div>
      );
  }

  if (!projectInfo) return null; 

  return (
    <div className="flex h-screen bg-slate-900 text-slate-100 font-sans overflow-hidden">
      {/* Sidebar - SAME AS BEFORE */}
      <div className="w-64 bg-slate-950 border-r border-slate-800 flex flex-col z-20 transition-all duration-300 ml-0">
        <div className="p-4 border-b border-slate-800 cursor-pointer hover:bg-slate-900" onClick={handleExitProject}>
          <div className="flex items-center gap-2 text-slate-500 text-xs mb-1 hover:text-white transition-colors"><ArrowRight className="w-3 h-3 rotate-180" /> Back to Projects</div>
          <h1 className="text-xl font-bold text-blue-400 flex items-center gap-2"><Activity className="w-6 h-6" />HydroAuto<span className="text-xs bg-blue-900 text-blue-200 px-1 rounded">CA</span></h1>
          <p className="text-xs text-slate-500 mt-1 truncate" title={projectInfo.projectName}>{projectInfo.jobNumber}</p>
        </div>
        <nav className="flex-1 p-2 space-y-1">
          <button onClick={() => handleTabChange('info')} className={`w-full flex items-center gap-3 px-3 py-2 rounded-md transition-colors ${activeTab === 'info' ? 'bg-blue-600' : 'text-slate-400 hover:bg-slate-800'}`}><FileText className="w-4 h-4" /> Project Info</button>
          <button onClick={() => handleTabChange('data')} className={`w-full flex items-center gap-3 px-3 py-2 rounded-md transition-colors ${activeTab === 'data' ? 'bg-blue-600' : 'text-slate-400 hover:bg-slate-800'}`}><Database className="w-4 h-4" /> Data Input</button>
          <div className="pt-4 pb-2 px-3 text-xs font-bold text-slate-600 uppercase">Exhibits</div>
          <button onClick={() => handleTabChange('exhibitA')} className={`w-full flex items-center gap-3 px-3 py-2 rounded-md transition-colors ${activeTab === 'exhibitA' ? 'bg-blue-600' : 'text-slate-400 hover:bg-slate-800'}`}><MapIcon className="w-4 h-4" /> Exhibit A: Elev</button>
          <button onClick={() => handleTabChange('exhibitB')} className={`w-full flex items-center gap-3 px-3 py-2 rounded-md transition-colors ${activeTab === 'exhibitB' ? 'bg-blue-600' : 'text-slate-400 hover:bg-slate-800'}`}><Layers className="w-4 h-4" /> Exhibit B: Iso-Conc</button>
          <button onClick={() => handleTabChange('exhibitC')} className={`w-full flex items-center gap-3 px-3 py-2 rounded-md transition-colors ${activeTab === 'exhibitC' ? 'bg-blue-600' : 'text-slate-400 hover:bg-slate-800'}`}><TrendingUp className="w-4 h-4" /> Exhibit C: Hydrograph</button>
          <div className="pt-4 pb-2 px-3 text-xs font-bold text-slate-600 uppercase">Tools</div>
          <button onClick={() => handleTabChange('automation')} className={`w-full flex items-center gap-3 px-3 py-2 rounded-md transition-colors ${activeTab === 'automation' ? 'bg-blue-600' : 'text-slate-400 hover:bg-slate-800'}`}><Terminal className="w-4 h-4" /> Automation</button>
        </nav>
        {activeTab === 'exhibitA' && (
            <div className="p-4 border-t border-slate-800 bg-slate-900/50">
                <h3 className="text-xs font-bold text-slate-500 uppercase mb-2 flex items-center gap-2"><MoveUpRight className="w-3 h-3"/> Hydro Calc</h3>
                <div className="space-y-2 mb-3">
                    <div className="flex justify-between text-sm"><span className="text-slate-400">Gradient:</span><span className="font-mono text-blue-300">{gradientInfo.gradient.toFixed(4)} ft/ft</span></div>
                    <div className="flex justify-between text-sm"><span className="text-slate-400">Direction:</span><span className="font-mono text-blue-300">{gradientInfo.direction.toFixed(0)}° (Azimuth)</span></div>
                </div>
            </div>
        )}
      </div>

      <div className="flex-1 flex flex-col z-10 bg-slate-800 transition-all duration-300">
        <header className="h-14 bg-slate-900 border-b border-slate-800 flex items-center justify-between px-6 z-20 shadow-md">
          <div className="flex items-center gap-2 text-sm text-slate-400">
            <span>Project: {projectInfo.jobNumber}</span><ChevronRight className="w-4 h-4" /><span className="text-white capitalize">{activeTab === 'exhibitA' ? 'Potentiometric Surface' : activeTab === 'exhibitB' ? 'Iso-Concentration' : activeTab}</span>
          </div>
          <div className="flex items-center gap-3">
             <button onClick={runAutomation} disabled={isRunning} className={`flex items-center gap-2 px-4 py-1.5 rounded text-sm font-medium transition-all ${isRunning ? 'bg-slate-700 text-slate-400 cursor-not-allowed' : 'bg-green-600 hover:bg-green-500 text-white'}`}>{isRunning ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4" />} Run Compliance Check</button>
             
             {/* EXPORT PDF BUTTON */}
             {(activeTab === 'exhibitA' || activeTab === 'exhibitB' || activeTab === 'exhibitC') && (
                 <button onClick={handleExportPDF} disabled={isExportingPDF} className={`flex items-center gap-2 px-4 py-1.5 rounded text-sm font-medium transition-all ${isExportingPDF ? 'bg-slate-700 text-slate-400' : 'bg-red-600 hover:bg-red-500 text-white'}`}>
                     {isExportingPDF ? <RefreshCw className="w-4 h-4 animate-spin"/> : <Printer className="w-4 h-4" />} Export PDF
                 </button>
             )}

             <button onClick={() => setExportModalOpen(true)} className="flex items-center gap-2 px-4 py-1.5 rounded text-sm font-medium bg-blue-600 hover:bg-blue-500 text-white"><Download className="w-4 h-4" /> Export DWF/DXF</button>
          </div>
        </header>

        <main className="flex-1 overflow-auto p-6 relative flex justify-center items-start">
          {activeTab === 'info' && (
             // ... Info Tab Code ...
             <div className="w-full max-w-3xl bg-slate-900 rounded-lg border border-slate-800 overflow-hidden shadow-xl">
                 <div className="p-6 border-b border-slate-800"><h2 className="text-xl font-semibold text-white mb-1">Project Information</h2></div>
                 <div className="p-6 grid grid-cols-2 gap-6">
                    <div className="space-y-4">
                        <div><label className="block text-xs font-bold text-slate-500 uppercase mb-1">Project Name</label><input type="text" value={projectInfo.projectName} onChange={(e) => updateProjectInfo('projectName', e.target.value)} className="w-full bg-slate-800 border border-slate-700 rounded px-3 py-2 text-white focus:border-blue-500 focus:outline-none"/></div>
                        <div><label className="block text-xs font-bold text-slate-500 uppercase mb-1">Project Address</label><input type="text" value={projectInfo.projectAddress} onChange={(e) => updateProjectInfo('projectAddress', e.target.value)} className="w-full bg-slate-800 border border-slate-700 rounded px-3 py-2 text-white focus:border-blue-500 focus:outline-none"/></div>
                        <div className="grid grid-cols-2 gap-4">
                            <div><label className="block text-xs font-bold text-slate-500 uppercase mb-1">Job Number</label><input type="text" value={projectInfo.jobNumber} onChange={(e) => updateProjectInfo('jobNumber', e.target.value)} className="w-full bg-slate-800 border border-slate-700 rounded px-3 py-2 text-white focus:border-blue-500 focus:outline-none"/></div>
                            <div><label className="block text-xs font-bold text-slate-500 uppercase mb-1">Date</label><input type="text" value={projectInfo.date} onChange={(e) => updateProjectInfo('date', e.target.value)} className="w-full bg-slate-800 border border-slate-700 rounded px-3 py-2 text-white focus:border-blue-500 focus:outline-none"/></div>
                        </div>
                    </div>
                    <div className="space-y-4">
                         <div><label className="block text-xs font-bold text-slate-500 uppercase mb-1">Sheet 1 Title</label><input type="text" value={projectInfo.sheet1Title} onChange={(e) => updateProjectInfo('sheet1Title', e.target.value)} className="w-full bg-slate-800 border border-slate-700 rounded px-3 py-2 text-white focus:border-blue-500 focus:outline-none"/></div>
                         <div><label className="block text-xs font-bold text-slate-500 uppercase mb-1">Sheet 2 Title</label><input type="text" value={projectInfo.sheet2Title} onChange={(e) => updateProjectInfo('sheet2Title', e.target.value)} className="w-full bg-slate-800 border border-slate-700 rounded px-3 py-2 text-white focus:border-blue-500 focus:outline-none"/></div>
                         <div><label className="block text-xs font-bold text-slate-500 uppercase mb-1">Sheet 3 Title</label><input type="text" value={projectInfo.sheet3Title} onChange={(e) => updateProjectInfo('sheet3Title', e.target.value)} className="w-full bg-slate-800 border border-slate-700 rounded px-3 py-2 text-white focus:border-blue-500 focus:outline-none"/></div>
                    </div>
                 </div>
             </div>
          )}

          {activeTab === 'data' && (
            <div className="w-full max-w-6xl bg-slate-900 rounded-lg border border-slate-800 flex flex-col h-[80vh]">
               <div className="p-4 border-b border-slate-800 bg-slate-900/50 flex justify-between items-center shrink-0">
                <div className="flex items-center gap-4"><h2 className="font-semibold text-slate-200">Field Data</h2><button onClick={() => setShowImportModal(true)} className="flex items-center gap-2 px-3 py-1 bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs rounded border border-slate-700"><Upload className="w-3 h-3" /> Import CSV</button></div>
                <span className="text-xs bg-slate-800 px-2 py-1 rounded text-slate-400">California Title 22 MCLs</span>
              </div>
              <div className="flex-1 overflow-auto">
                <table className="w-full text-sm text-left whitespace-nowrap">
                    <thead className="bg-slate-950 text-slate-400 uppercase text-xs sticky top-0 z-10 shadow-sm">
                    <tr>
                        <th className="px-4 py-3 bg-slate-950 w-12"></th>
                        <th className="px-6 py-3 bg-slate-950">Well ID</th>
                        <th className="px-4 py-3 bg-slate-950">Sample Date</th>
                        <th className="px-4 py-3 bg-slate-950">TOC <span className="normal-case text-slate-500">(ft)</span></th>
                        <th className="px-4 py-3 bg-slate-950 text-blue-400">DTW <span className="normal-case text-blue-500/50">(ft)</span></th>
                        <th className="px-4 py-3 bg-slate-950 text-green-400 border-r border-slate-800">GW Elev <span className="normal-case text-green-500/50">(ft)</span></th>
                        
                        <th className="px-4 py-3 bg-slate-950 text-yellow-400">
                            Nitrate <div className="text-[10px] normal-case text-slate-500">{CHEMICALS.nitrate.unit} (MCL: {CHEMICALS.nitrate.mcl})</div>
                        </th>
                        <th className="px-4 py-3 bg-slate-950 text-red-400">
                            Benzene <div className="text-[10px] normal-case text-slate-500">{CHEMICALS.benzene.unit} (MCL: {CHEMICALS.benzene.mcl})</div>
                        </th>
                        <th className="px-4 py-3 bg-slate-950 text-purple-400">
                            MTBE <div className="text-[10px] normal-case text-slate-500">{CHEMICALS.mtbe.unit} (MCL: {CHEMICALS.mtbe.mcl})</div>
                        </th>
                        <th className="px-4 py-3 bg-slate-950 text-teal-400">
                            Toluene <div className="text-[10px] normal-case text-slate-500">{CHEMICALS.toluene.unit} (MCL: {CHEMICALS.toluene.mcl})</div>
                        </th>
                        <th className="px-4 py-3 bg-slate-950 text-cyan-400">
                            Xylenes <div className="text-[10px] normal-case text-slate-500">{CHEMICALS.xylene.unit} (MCL: {CHEMICALS.xylene.mcl})</div>
                        </th>
                    </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800">
                    {wells.map(well => (
                        <tr key={well.id} className="hover:bg-slate-800/50 group">
                        <td className="px-4 py-4">
                            <button onClick={() => handleOpenHistory(well.id)} className="p-1.5 rounded hover:bg-slate-700 text-slate-500 hover:text-blue-400 transition-colors" title="Manage Well History">
                                <History className="w-4 h-4" />
                            </button>
                        </td>
                        <td className="px-6 py-4 font-medium text-white">{well.name}</td>
                        <td className="px-4 py-4"><input type="text" value={well.lastSampleDate} onChange={(e) => updateWellData(well.id, 'lastSampleDate', e.target.value)} className="bg-slate-800 border border-slate-700 text-slate-300 rounded px-2 py-1 w-24"/></td>
                        <td className="px-4 py-4 text-slate-300">{well.toc.toFixed(2)}</td>
                        <td className="px-4 py-4"><input type="number" step="0.01" value={well.dtw} onChange={(e) => updateWellData(well.id, 'dtw', parseFloat(e.target.value))} className="bg-slate-800 border border-slate-700 text-blue-300 rounded px-2 py-1 w-20"/></td>
                        <td className="px-4 py-4 font-mono font-bold text-green-400 border-r border-slate-800">{well.elevation.toFixed(2)}</td>
                        <td className="px-4 py-4"><input type="number" value={well.nitrate} onChange={(e) => updateWellData(well.id, 'nitrate', parseFloat(e.target.value))} className="bg-slate-800 border border-slate-700 text-yellow-300 rounded px-2 py-1 w-20"/></td>
                        <td className="px-4 py-4"><input type="number" value={well.benzene} onChange={(e) => updateWellData(well.id, 'benzene', parseFloat(e.target.value))} className="bg-slate-800 border border-slate-700 text-red-300 rounded px-2 py-1 w-20"/></td>
                        <td className="px-4 py-4"><input type="number" value={well.mtbe} onChange={(e) => updateWellData(well.id, 'mtbe', parseFloat(e.target.value))} className="bg-slate-800 border border-slate-700 text-purple-300 rounded px-2 py-1 w-20"/></td>
                        <td className="px-4 py-4"><input type="number" value={well.toluene} onChange={(e) => updateWellData(well.id, 'toluene', parseFloat(e.target.value))} className="bg-slate-800 border border-slate-700 text-teal-300 rounded px-2 py-1 w-20"/></td>
                        <td className="px-4 py-4"><input type="number" value={well.xylene} onChange={(e) => updateWellData(well.id, 'xylene', parseFloat(e.target.value))} className="bg-slate-800 border border-slate-700 text-cyan-300 rounded px-2 py-1 w-20"/></td>
                        </tr>
                    ))}
                    </tbody>
                </table>
              </div>
            </div>
          )}

          {(activeTab === 'exhibitA' || activeTab === 'exhibitB') && (
             <div className="flex flex-col gap-4 items-center">
                 <div className="bg-slate-900 p-2 rounded-lg border border-slate-700 flex flex-wrap gap-4 items-center shadow-xl z-50 justify-center">
                  <div className="text-xs font-bold text-slate-400 uppercase tracking-wider">Scale:</div>
                  <select disabled={isViewLocked} value={SCALES.indexOf(selectedScale)} onChange={(e) => setSelectedScale(SCALES[parseInt(e.target.value)])} className={`bg-slate-800 border border-slate-600 text-white text-sm rounded px-2 py-1 ${isViewLocked ? 'opacity-50 cursor-not-allowed' : ''}`}>
                    {SCALES.map((s, i) => <option key={i} value={i}>{s.label}</option>)}
                  </select>
                  <button onClick={handleAutoFit} disabled={isViewLocked} className={`flex items-center gap-1 bg-slate-700 hover:bg-slate-600 text-white text-xs px-2 py-1 rounded border border-slate-600 ${isViewLocked ? 'opacity-50 cursor-not-allowed' : ''}`}><Maximize className="w-3 h-3" /> Zoom</button>
                  <div className="h-4 w-px bg-slate-700 mx-1"></div>
                  <button onClick={() => setIsViewLocked(!isViewLocked)} className={`flex items-center gap-1 text-xs px-2 py-1 rounded border transition-colors ${isViewLocked ? 'bg-red-900/50 border-red-700 text-red-200' : 'bg-slate-700 border-slate-600 text-slate-300 hover:bg-slate-600'}`}>{isViewLocked ? <Lock className="w-3 h-3" /> : <Unlock className="w-3 h-3" />} {isViewLocked ? "Locked" : "Unlocked"}</button>
                  {activeTab === 'exhibitB' && (
                      <>
                        <select value={surfaceMode} onChange={(e) => handleChemicalChange(e.target.value as SurfaceParameter)} className="bg-slate-800 border border-slate-600 text-white text-sm rounded px-2 py-1 capitalize">
                            <option value="benzene">Benzene</option><option value="mtbe">MTBE</option><option value="nitrate">Nitrate</option><option value="toluene">Toluene</option><option value="xylene">Xylenes</option>
                        </select>
                      </>
                  )}
                  <div className="h-4 w-px bg-slate-700 mx-1"></div>
                  <div className="flex items-center gap-2">
                      <div className="text-xs font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1"><Spline className="w-3 h-3" /> Method:</div>
                      <select value={interpolationMethod} onChange={(e) => setInterpolationMethod(e.target.value as InterpolationMethod)} className="bg-slate-800 border border-slate-600 text-white text-sm rounded px-2 py-1 capitalize"><option value="tin">Linear (TIN)</option><option value="idw">Smooth (IDW)</option></select>
                  </div>
                  <div className="h-4 w-px bg-slate-700 mx-1"></div>
                  <button onClick={() => setIsProbeActive(!isProbeActive)} className={`flex items-center gap-1 text-xs px-2 py-1 rounded border ${isProbeActive ? 'bg-blue-600 border-blue-500 text-white' : 'bg-slate-700 border-slate-600 text-slate-300 hover:bg-slate-600'}`}><Crosshair className="w-3 h-3" /> Probe</button>
                  <div className="h-4 w-px bg-slate-700 mx-1"></div>
                  <label className="flex items-center gap-1 text-xs text-slate-300 cursor-pointer select-none"><input type="checkbox" checked={showWells} onChange={e => setShowWells(e.target.checked)}/> Wells</label>
                  <label className="flex items-center gap-1 text-xs text-slate-300 cursor-pointer select-none"><input type="checkbox" checked={showLabels} onChange={e => setShowLabels(e.target.checked)}/> Labels</label>
                  <div className="flex items-center gap-2 pl-2 border-l border-slate-700">
                    <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer"><input type="checkbox" checked={showContours} onChange={e => setShowContours(e.target.checked)}/> Contours</label>
                    {showContours && (<div className="flex items-center gap-1 bg-slate-800 rounded px-1 py-0.5 border border-slate-600"><span className="text-[10px] text-slate-400">Int:</span><input type="number" min={surfaceMode === 'elevation' ? 0.1 : 1} step={surfaceMode === 'elevation' ? 0.1 : 10} value={contourInterval} onChange={(e) => setContourInterval(Number(e.target.value))} className="w-12 bg-transparent text-white text-xs text-center focus:outline-none"/><span className="text-[10px] text-slate-400">{surfaceMode === 'elevation' ? 'ft' : 'ug'}</span></div>)}
                  </div>
               </div>
               <div className="flex gap-4 items-start">
                   <div ref={mapRef} className="relative bg-white shadow-2xl overflow-hidden" style={{ width: '816px', height: '1056px', flexShrink: 0, cursor: isProbeActive ? 'crosshair' : (isViewLocked ? 'default' : (isDragging ? 'grabbing' : 'grab')) }} onMouseDown={handleMouseDown} onMouseMove={handleMouseMove} onMouseUp={handleMouseUp} onMouseLeave={handleMouseUp}>
                      {isProbeActive && probeValue !== null && (<div style={{ left: probePos.x + 15, top: probePos.y + 15 }} className="absolute z-50 bg-slate-900/90 text-white text-xs px-2 py-1 rounded shadow-xl border border-slate-700 pointer-events-none whitespace-nowrap"><div className="font-bold text-blue-300">{surfaceMode === 'elevation' ? 'Elevation' : 'Concentration'}: {probeValue.toFixed(2)}</div></div>)}
                      <svg width="100%" height="100%" viewBox="0 0 816 1056">
                        {/* EXTENDED VIEWPORT HEIGHT */}
                        <defs><clipPath id="viewportClip"><rect x="40" y="40" width={VIEW_WIDTH} height={VIEW_HEIGHT} /></clipPath></defs>
                        <g clipPath="url(#viewportClip)">
                             <foreignObject x="40" y="40" width={VIEW_WIDTH} height={VIEW_HEIGHT} className="pointer-events-none">
                                 <div className="w-full h-full relative overflow-hidden">
                                     <div className="absolute inset-0 bg-slate-100"></div>
                                     {renderMapTiles(VIEW_WIDTH, VIEW_HEIGHT)}
                                 </div>
                             </foreignObject>
                            <g transform={`translate(${40}, ${40})`}>
                                 {showTIN && triangles.map((tri, i) => {
                                     const fill = surfaceMode === 'elevation' ? "rgba(59, 130, 246, 0.3)" : "rgba(220, 38, 38, 0.3)";
                                     const stroke = interpolationMethod === 'idw' ? "none" : "rgba(255, 255, 255, 0.4)";
                                     return <polygon key={i} points={tri.points} fill={fill} stroke={stroke} strokeWidth="0.5"/>
                                 })}
                                 {showContours && contours.map((seg, i) => {
                                     const isLabel = i % 8 === 0; 
                                     const strokeColor = surfaceMode === 'elevation' ? "#047857" : "#b91c1c";
                                     return (
                                        <g key={i}>
                                            <line x1={seg.x1} y1={seg.y1} x2={seg.x2} y2={seg.y2} stroke={strokeColor} strokeWidth="2" strokeDasharray="5,2" />
                                            {isLabel && (
                                                <g transform={`translate(${(seg.x1 + seg.x2)/2}, ${(seg.y1 + seg.y2)/2})`}>
                                                     <text textAnchor="middle" stroke="white" strokeWidth="4" fontSize="10" fontWeight="bold" paintOrder="stroke" fill={strokeColor}>{seg.value}</text>
                                                     <text textAnchor="middle" fontSize="10" fontWeight="bold" fill={strokeColor}>{seg.value}</text>
                                                </g>
                                            )}
                                        </g>
                                     );
                                 })}
                                 {wells.map(well => {
                                    const p = project(well.lat, well.lon, CENTER_LAT, CENTER_LON, ZOOM, VIEW_WIDTH, VIEW_HEIGHT);
                                    const px = (p.x * currentVisualScale) + mapPan.x;
                                    const py = (p.y * currentVisualScale) + mapPan.y;
                                    if(px < -50 || px > 900 || py < -50 || py > 1000) return null;
                                    if (!showWells && !showLabels) return null;
                                    let isExceedance = false;
                                    if (surfaceMode !== 'elevation' && (well as any)[surfaceMode] > (CHEMICALS[surfaceMode]?.mcl || 0)) isExceedance = true;
                                    return (
                                        <g key={well.id} transform={`translate(${px}, ${py})`}>
                                            {showWells && (
                                                <>
                                                    <circle r="6" fill={isExceedance ? "#ef4444" : "#1e40af"} stroke="white" strokeWidth="2" />
                                                    {isExceedance && <circle r="9" fill="none" stroke="#ef4444" strokeWidth="2" strokeDasharray="2,2" className="animate-pulse" />}
                                                </>
                                            )}
                                            {showLabels && (
                                                <><text x="10" y="4" fill="black" fontSize="12" fontWeight="bold" stroke="white" strokeWidth="3" paintOrder="stroke">{well.name}</text><text x="10" y="4" fill="black" fontSize="12" fontWeight="bold">{well.name}</text></>
                                            )}
                                        </g>
                                    );
                                 })}
                                 {showFlowArrow && surfaceMode === 'elevation' && (
                                     <g transform={`translate(${mapPan.x}, ${mapPan.y})`}>
                                         <g transform={`translate(400, 450) rotate(${gradientInfo.direction}) scale(${currentVisualScale * 2})`}>
                                             <line x1="0" y1="20" x2="0" y2="-20" stroke="blue" strokeWidth="2" />
                                             <path d="M -5 -15 L 0 -25 L 5 -15" fill="none" stroke="blue" strokeWidth="2" />
                                         </g>
                                     </g>
                                 )}
                            </g>
                             <g transform="translate(40, 40)">
                                 <g transform="translate(30, 40)"><circle r="15" fill="white" stroke="black" strokeWidth="1" opacity="0.8"/><path d="M 0 -10 L -6 4 L 0 2 L 6 4 Z" fill="black" /><text y="-14" textAnchor="middle" fontSize="10" fontWeight="bold">N</text></g>
                                 {/* Adjusted Scale Bar Position */}
                                 <g transform="translate(30, 840)"><rect width={(selectedScale?.ftPerInch || 40) * 2} height="4" fill="black" /><rect width={(selectedScale?.ftPerInch || 40) * 2} height="4" fill="white" stroke="black" x="0" y="4"/><text x="0" y="-5" fontSize="10">0'</text><text x={(selectedScale?.ftPerInch || 40) * 2} y="-5" fontSize="10" textAnchor="end">{(selectedScale?.ftPerInch || 40) * 2}'</text><text x="0" y="20" fontSize="10">Scale: {selectedScale?.label || '1" = 40\''}</text></g>
                                 <g transform={`translate(${tablePos.x}, ${tablePos.y})`} onMouseDown={handleTableMouseDown} style={{ cursor: 'move' }}>
                                     <rect x="0" y="0" width="220" height="15" fill="#e2e8f0" stroke="black" strokeWidth="1" />
                                     <text x="110" y="10" textAnchor="middle" fontSize="9" fontWeight="bold" fill="black" className="uppercase tracking-widest">{surfaceMode === 'elevation' ? 'Groundwater Data' : 'Analytical Results'}</text>
                                     <GripHorizontal x="5" y="4" className="w-3 h-3 text-slate-500" />
                                     <rect x="0" y="15" width="220" height={15 + (wells.length * 15)} fill="white" stroke="black" strokeWidth="1" />
                                     <line x1="0" y1="30" x2="220" y2="30" stroke="black" strokeWidth="1" />
                                     <text x="10" y="25" fontSize="8" fontWeight="bold">ID</text><text x="50" y="25" fontSize="8" fontWeight="bold">DATE</text>
                                     {/* Fixed ELEV header alignment */}
                                     {surfaceMode === 'elevation' ? (<><text x="110" y="25" fontSize="8" fontWeight="bold">DTW</text><text x="185" y="25" fontSize="8" fontWeight="bold">ELEV</text></>) : (<><text x="110" y="25" fontSize="8" fontWeight="bold">CONC ({CHEMICALS[surfaceMode]?.unit})</text><text x="180" y="25" fontSize="8" fontWeight="bold">MCL</text></>)}
                                     <line x1="45" y1="15" x2="45" y2={30 + (wells.length * 15)} stroke="black" strokeWidth="0.5" />
                                     <line x1="105" y1="15" x2="105" y2={30 + (wells.length * 15)} stroke="black" strokeWidth="0.5" />
                                     <line x1="175" y1="15" x2="175" y2={30 + (wells.length * 15)} stroke="black" strokeWidth="0.5" />
                                     {wells.map((w, i) => {
                                         let val1 = w.dtw.toFixed(2), val2 = w.elevation.toFixed(2), isWarning = false;
                                         if (surfaceMode !== 'elevation') { val1 = (w as any)[surfaceMode].toString(); val2 = CHEMICALS[surfaceMode]?.mcl.toString(); if ((w as any)[surfaceMode] > CHEMICALS[surfaceMode]?.mcl) isWarning = true; }
                                         const rY = 30 + (i * 15);
                                         return (
                                             <g key={w.id} transform={`translate(0, ${rY})`}>
                                                 <line x1="0" y1="15" x2="220" y2="15" stroke="black" strokeWidth="0.5" opacity="0.3" />
                                                 <text x="10" y="11" fontSize="9">{w.name}</text><text x="50" y="11" fontSize="9">{w.lastSampleDate}</text><text x="110" y="11" fontSize="9">{val1}</text><text x="180" y="11" fontSize="9" fill={isWarning ? "red" : "black"} fontWeight={isWarning ? "bold" : "normal"}>{val2}</text>
                                             </g>
                                         );
                                     })}
                                 </g>
                             </g>
                        </g>
                        <TitleBlock sheetTitle={activeTab === 'exhibitA' ? projectInfo.sheet1Title : projectInfo.sheet2Title} scale={selectedScale?.label} sheetNumber={activeTab === 'exhibitA' ? "1" : "2"} width={816} height={1056} projectName={projectInfo.projectName} projectAddress={projectInfo.projectAddress} jobNumber={projectInfo.jobNumber} date={projectInfo.date} drawnBy={projectInfo.drawnBy} checkedBy={projectInfo.checkedBy} />
                      </svg>
                   </div>
                   <div className="w-64 space-y-4">
                        {showPlumeInfo && activeTab === 'exhibitB' && (<InfoCard title="Iso-Concentration Maps" onClose={() => setShowPlumeInfo(false)}><p>Contours represent lines of equal concentration for <strong>{CHEMICALS[surfaceMode]?.label}</strong>.</p></InfoCard>)}
                        {showGradientInfo && activeTab === 'exhibitA' && (<InfoCard title="Potentiometric Surface" onClose={() => setShowGradientInfo(false)}><p>The "Water Table". Groundwater generally flows perpendicular to contours.</p></InfoCard>)}
                   </div>
               </div>
            </div>
          )}

          {activeTab === 'exhibitC' && hydroData && (
            <div className="flex flex-col gap-4 items-center">
               <div className="bg-slate-900 p-2 rounded-lg border border-slate-700 flex gap-4 items-center shadow-xl z-50">
                  <div className="flex items-center gap-2"><div className="text-xs font-bold text-slate-400 uppercase tracking-wider">Well:</div><select value={selectedHydrographWellId} onChange={(e) => setSelectedHydrographWellId(e.target.value)} className="bg-slate-800 border border-slate-600 text-white text-sm rounded px-2 py-1">{wells.map(w => <option key={w.id} value={w.id}>{w.name}</option>)}</select></div>
                  <div className="h-4 w-px bg-slate-700 mx-2"></div>
                  
                  <div className="flex items-center gap-2">
                      <div className="text-xs font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1">
                          <Beaker className="w-3 h-3" /> COC:
                      </div>
                      <select 
                          value={selectedChemical} 
                          onChange={(e) => setSelectedChemical(e.target.value)} 
                          className="bg-slate-800 border border-slate-600 text-white text-sm rounded px-2 py-1 capitalize"
                      >
                          {Object.entries(CHEMICALS).map(([key, config]) => (
                              <option key={key} value={key}>
                                  {config.label} [{config.unit}] (MCL: {config.mcl})
                              </option>
                          ))}
                      </select>
                  </div>
                  
                  <div className="h-4 w-px bg-slate-700 mx-2"></div>
                  <button onClick={() => setShowMCL(!showMCL)} className={`flex items-center gap-1 text-xs px-2 py-1 rounded border ${showMCL ? 'bg-red-900/50 border-red-500 text-red-200' : 'bg-slate-700 border-slate-600 text-slate-300 hover:bg-slate-600'}`}><ShieldAlert className="w-3 h-3" /> Show MCL</button>
                  <button onClick={() => setShowTrendLine(!showTrendLine)} className={`flex items-center gap-1 text-xs px-2 py-1 rounded border ${showTrendLine ? 'bg-blue-600 border-blue-500 text-white' : 'bg-slate-700 border-slate-600 text-slate-300 hover:bg-slate-600'}`}><LineChart className="w-3 h-3" /> Trend Line</button>
               </div>
               
               {/* Added ID for HTML2Canvas */}
               <div id="hydrograph-container" className="relative bg-white shadow-2xl overflow-hidden" style={{ width: '1632px', height: '1056px', flexShrink: 0 }}>
                  <svg width="100%" height="100%" viewBox="0 0 1632 1056">
                     <TitleBlock sheetTitle={projectInfo.sheet3Title} scale="N.T.S." sheetNumber="3" width={1632} height={1056} projectName={projectInfo.projectName} projectAddress={projectInfo.projectAddress} jobNumber={projectInfo.jobNumber} date={projectInfo.date} drawnBy={projectInfo.drawnBy} checkedBy={projectInfo.checkedBy} />
                     <g transform="translate(100, 100)">
                        <text x="716" y="-40" textAnchor="middle" fontSize="24" fontWeight="bold" fontFamily="serif" textDecoration="underline">HISTORICAL {hydroData.chemConfig?.label.toUpperCase()} & ELEVATION: {hydroData.well.name}</text>
                        {Array.from({ length: 11 }).map((_, i) => (<line key={i} x1="0" y1={i * 70} x2="1432" y2={i * 70} stroke="#e2e8f0" strokeWidth="1" />))}
                        {Array.from({ length: 5 }).map((_, i) => (<line key={i} x1={i * 358} y1="0" x2={i * 358} y2="700" stroke="#e2e8f0" strokeWidth="1" />))}
                        <rect x="0" y="0" width="1432" height="700" fill="none" stroke="black" strokeWidth="2" />
                        <g>
                             <text x="-60" y="350" textAnchor="middle" transform="rotate(-90, -60, 350)" fontSize="18" fontWeight="bold" fill="#1e40af">Groundwater Elevation (ft AMSL)</text>
                             <text x="-15" y="705" textAnchor="end" fontSize="12">{hydroData.elevMin}</text><text x="-15" y="5" textAnchor="end" fontSize="12">{hydroData.elevMax}</text>
                        </g>
                        <g transform="translate(1432, 0)">
                             <text x="60" y="350" textAnchor="middle" transform="rotate(90, 60, 350)" fontSize="18" fontWeight="bold" fill={hydroData.chemConfig?.color}>{hydroData.chemConfig?.label} Concentration ({hydroData.chemConfig?.unit})</text>
                             <text x="15" y="705" fontSize="12">0</text><text x="15" y="5" fontSize="12">{Math.round(hydroData.scaleCeiling)}</text>
                        </g>
                        <g transform="translate(0, 700)">
                            <text x="716" y="50" textAnchor="middle" fontSize="18" fontWeight="bold">Monitoring Events (Quarterly)</text><text x="0" y="25" textAnchor="middle" fontSize="14">Q1-23</text><text x="1432" y="25" textAnchor="middle" fontSize="14">Q1-24</text>
                        </g>
                        <path d={hydroData.elevPath} fill="none" stroke="#1e40af" strokeWidth="4" />
                        {hydroData.elevPoints.map((p, i) => (<g key={i} transform={`translate(${p.x}, ${p.y})`}><circle r="6" fill="white" stroke="#1e40af" strokeWidth="3"/><text y="-10" textAnchor="middle" fontSize="10" fill="#1e40af" fontWeight="bold">{p.val.toFixed(1)}</text></g>))}
                        <path d={hydroData.chemPath} fill="none" stroke={hydroData.chemConfig?.color} strokeWidth="3" strokeDasharray="8,4" />
                        {showMCL && (
                            <>
                                <line x1="0" y1={hydroData.mclY} x2="1432" y2={hydroData.mclY} stroke={hydroData.chemConfig?.color} strokeWidth="2" strokeDasharray="15,10" opacity="0.7" />
                                <text x="1440" y={hydroData.mclY} fill={hydroData.chemConfig?.color} fontSize="14" fontWeight="bold" dominantBaseline="middle">MCL = {hydroData.chemConfig?.mcl}</text>
                            </>
                        )}
                        {showTrendLine && <path d={hydroData.trendPath} fill="none" stroke="black" strokeWidth="2" strokeDasharray="2,2" opacity="0.7" />}
                        {hydroData.chemPoints.map((p, i) => (<g key={i} transform={`translate(${p.x}, ${p.y})`}><rect x="-5" y="-5" width="10" height="10" fill={hydroData.chemConfig?.color} /><text y="20" textAnchor="middle" fontSize="10" fill={hydroData.chemConfig?.color} fontWeight="bold">{p.val.toFixed(1)}</text></g>))}
                        <g transform="translate(1100, 50)">
                            <rect width="300" height={showTrendLine ? 140 : 100} fill="white" stroke="black" strokeWidth="1" rx="5" />
                            <text x="150" y="25" textAnchor="middle" fontWeight="bold" textDecoration="underline">LEGEND</text>
                            <line x1="20" y1="50" x2="70" y2="50" stroke="#1e40af" strokeWidth="4" />
                            <circle cx="45" cy="50" r="4" fill="white" stroke="#1e40af" strokeWidth="2"/>
                            <text x="80" y="55" fontSize="14">GW Elevation (ft)</text>
                            <line x1="20" y1="80" x2="70" y2="80" stroke={hydroData.chemConfig?.color} strokeWidth="3" strokeDasharray="8,4" />
                            <rect x="40" y="75" width="10" height="10" fill={hydroData.chemConfig?.color} />
                            <text x="80" y="85" fontSize="14">{hydroData.chemConfig?.label} ({hydroData.chemConfig?.unit})</text>
                            {showTrendLine && (
                                <g transform="translate(0, 30)">
                                    <line x1="20" y1="80" x2="70" y2="80" stroke="black" strokeWidth="2" strokeDasharray="2,2" />
                                    <text x="80" y="85" fontSize="14" fontWeight="bold">Trend: {hydroData.trendStatus}</text>
                                </g>
                            )}
                        </g>
                     </g>
                  </svg>
               </div>
            </div>
          )}

          {activeTab === 'automation' && (
            <div className="w-full max-w-5xl mx-auto flex flex-col gap-6">
                <div className="bg-slate-900 rounded-lg border border-slate-700 p-6">
                    <h2 className="text-xl font-bold text-white mb-4 flex items-center gap-2"><ShieldAlert className="w-6 h-6 text-yellow-500" /> Compliance & Reporting</h2>
                    <div className="grid grid-cols-2 gap-6">
                        <div className="bg-slate-950 p-4 rounded border border-slate-800">
                            <h3 className="font-bold text-slate-300 mb-2">California GeoTracker Export</h3>
                            <p className="text-sm text-slate-500 mb-4">Generate compliant Electronic Deliverable Format (EDF) files for upload to the State Water Board.</p>
                            <div className="flex gap-2">
                                <button onClick={downloadGeoXY} className="flex-1 flex items-center justify-center gap-2 bg-blue-900/50 hover:bg-blue-800 border border-blue-700 text-blue-100 py-2 rounded text-sm font-medium transition-colors"><FileDown className="w-4 h-4" /> GEO_XY.csv</button>
                                <button onClick={downloadEDF} className="flex-1 flex items-center justify-center gap-2 bg-blue-900/50 hover:bg-blue-800 border border-blue-700 text-blue-100 py-2 rounded text-sm font-medium transition-colors"><FileDown className="w-4 h-4" /> EDF.csv</button>
                            </div>
                        </div>
                        <div className="bg-slate-950 p-4 rounded border border-slate-800">
                            <h3 className="font-bold text-slate-300 mb-2">Automated Workflow</h3>
                            <p className="text-sm text-slate-500 mb-4">Run the full reporting pipeline to check for MCL exceedances and generate all exhibits.</p>
                            <button onClick={runAutomation} disabled={isRunning} className="w-full flex items-center justify-center gap-2 bg-green-700 hover:bg-green-600 text-white py-2 rounded font-medium transition-colors disabled:opacity-50">{isRunning ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4" />} Execute Compliance Workflow</button>
                        </div>
                    </div>
                </div>

                <div className="bg-black rounded-lg border border-slate-700 font-mono text-sm p-4 h-64 overflow-y-auto scrollbar-hide">
                    <div className="text-slate-500 mb-2 border-b border-slate-800 pb-1">System Logs</div>
                    {logs.length === 0 && <span className="text-slate-600 animate-pulse">_ Ready...</span>}
                    {logs.map((log, i) => <div key={i} className="text-green-400 mb-1">{log}</div>)}
                    {isRunning && <div className="text-green-400 animate-pulse">_</div>}
                </div>
            </div>
          )}
        </main>

        {/* --- IMPORT MODAL --- */}
        {showImportModal && (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm">
                <div className="bg-slate-900 border border-slate-700 rounded-lg shadow-2xl w-full max-w-2xl p-6">
                    <div className="flex justify-between items-center mb-6">
                        <h3 className="text-xl font-bold text-white flex items-center gap-2"><Upload className="w-5 h-5" /> Import Well Data (CSV)</h3>
                        <button onClick={() => {setShowImportModal(false); setCsvFile(null);}}><X className="w-6 h-6 text-slate-400" /></button>
                    </div>

                    {!csvFile ? (
                        <div className="border-2 border-dashed border-slate-700 rounded-lg p-12 text-center hover:border-blue-500 transition-colors">
                            <input type="file" accept=".csv" onChange={handleFileUpload} className="hidden" id="csvInput" />
                            <label htmlFor="csvInput" className="cursor-pointer">
                                <Upload className="w-12 h-12 text-slate-500 mx-auto mb-4" />
                                <p className="text-slate-300 font-medium">Click to upload CSV</p>
                                <p className="text-sm text-slate-500 mt-2">Required: Well ID, Latitude, Longitude</p>
                            </label>
                        </div>
                    ) : (
                        <div className="space-y-6">
                             <div className="bg-slate-950 p-4 rounded border border-slate-800 text-xs font-mono overflow-x-auto">
                                 <div className="flex gap-4 border-b border-slate-800 pb-2 mb-2 font-bold text-slate-400">
                                     {csvHeaders.map((h, i) => <div key={i} className="min-w-[100px]">{h}</div>)}
                                 </div>
                                 {csvPreview.map((row, i) => (
                                     <div key={i} className="flex gap-4 mb-1 text-slate-500">
                                         {row.map((c, j) => <div key={j} className="min-w-[100px] truncate">{c}</div>)}
                                     </div>
                                 ))}
                             </div>

                             <div className="grid grid-cols-2 gap-4">
                                 <div>
                                     <label className="text-xs font-bold text-slate-500">Map "Well ID" to:</label>
                                     <select className="w-full bg-slate-800 border border-slate-700 rounded px-2 py-1 text-sm mt-1" onChange={e => setCsvMapping({...csvMapping, wellId: e.target.value})}>
                                         <option value="">-- Select Column --</option>
                                         {csvHeaders.map(h => <option key={h} value={h}>{h}</option>)}
                                     </select>
                                 </div>
                                 <div>
                                     <label className="text-xs font-bold text-slate-500">Map "Latitude" to:</label>
                                     <select className="w-full bg-slate-800 border border-slate-700 rounded px-2 py-1 text-sm mt-1" onChange={e => setCsvMapping({...csvMapping, lat: e.target.value})}>
                                         <option value="">-- Select Column --</option>
                                         {csvHeaders.map(h => <option key={h} value={h}>{h}</option>)}
                                     </select>
                                 </div>
                                 <div>
                                     <label className="text-xs font-bold text-slate-500">Map "Longitude" to:</label>
                                     <select className="w-full bg-slate-800 border border-slate-700 rounded px-2 py-1 text-sm mt-1" onChange={e => setCsvMapping({...csvMapping, lon: e.target.value})}>
                                         <option value="">-- Select Column --</option>
                                         {csvHeaders.map(h => <option key={h} value={h}>{h}</option>)}
                                     </select>
                                 </div>
                                  <div>
                                     <label className="text-xs font-bold text-slate-500">Map "TOC Elevation" to:</label>
                                     <select className="w-full bg-slate-800 border border-slate-700 rounded px-2 py-1 text-sm mt-1" onChange={e => setCsvMapping({...csvMapping, toc: e.target.value})}>
                                         <option value="">-- Select Column --</option>
                                         {csvHeaders.map(h => <option key={h} value={h}>{h}</option>)}
                                     </select>
                                 </div>
                                  <div>
                                     <label className="text-xs font-bold text-slate-500">Map "Depth to Water" to:</label>
                                     <select className="w-full bg-slate-800 border border-slate-700 rounded px-2 py-1 text-sm mt-1" onChange={e => setCsvMapping({...csvMapping, dtw: e.target.value})}>
                                         <option value="">-- Select Column --</option>
                                         {csvHeaders.map(h => <option key={h} value={h}>{h}</option>)}
                                     </select>
                                 </div>
                                  <div>
                                     <label className="text-xs font-bold text-slate-500">Map "Benzene" to:</label>
                                     <select className="w-full bg-slate-800 border border-slate-700 rounded px-2 py-1 text-sm mt-1" onChange={e => setCsvMapping({...csvMapping, benzene: e.target.value})}>
                                         <option value="">-- Select Column --</option>
                                         {csvHeaders.map(h => <option key={h} value={h}>{h}</option>)}
                                     </select>
                                 </div>
                                 <div>
                                     <label className="text-xs font-bold text-slate-500">Map "MTBE" to:</label>
                                     <select className="w-full bg-slate-800 border border-slate-700 rounded px-2 py-1 text-sm mt-1" onChange={e => setCsvMapping({...csvMapping, mtbe: e.target.value})}>
                                         <option value="">-- Select Column --</option>
                                         {csvHeaders.map(h => <option key={h} value={h}>{h}</option>)}
                                     </select>
                                 </div>
                                 <div>
                                     <label className="text-xs font-bold text-slate-500">Map "Toluene" to:</label>
                                     <select className="w-full bg-slate-800 border border-slate-700 rounded px-2 py-1 text-sm mt-1" onChange={e => setCsvMapping({...csvMapping, toluene: e.target.value})}>
                                         <option value="">-- Select Column --</option>
                                         {csvHeaders.map(h => <option key={h} value={h}>{h}</option>)}
                                     </select>
                                 </div>
                                 <div>
                                     <label className="text-xs font-bold text-slate-500">Map "Xylenes" to:</label>
                                     <select className="w-full bg-slate-800 border border-slate-700 rounded px-2 py-1 text-sm mt-1" onChange={e => setCsvMapping({...csvMapping, xylene: e.target.value})}>
                                         <option value="">-- Select Column --</option>
                                         {csvHeaders.map(h => <option key={h} value={h}>{h}</option>)}
                                     </select>
                                 </div>
                                 <div>
                                     <label className="text-xs font-bold text-slate-500">Map "Nitrate" to:</label>
                                     <select className="w-full bg-slate-800 border border-slate-700 rounded px-2 py-1 text-sm mt-1" onChange={e => setCsvMapping({...csvMapping, nitrate: e.target.value})}>
                                         <option value="">-- Select Column --</option>
                                         {csvHeaders.map(h => <option key={h} value={h}>{h}</option>)}
                                     </select>
                                 </div>
                             </div>

                             <button 
                                onClick={executeImport}
                                disabled={!csvMapping.wellId || !csvMapping.lat || !csvMapping.lon}
                                className="w-full py-2 bg-blue-600 hover:bg-blue-500 text-white rounded font-bold disabled:opacity-50"
                             >
                                 Process Import
                             </button>
                        </div>
                    )}
                </div>
            </div>
        )}

      </div>
    </div>
  );
}