
import { CENTER_LAT, CENTER_LON, TILE_SIZE, ZOOM } from "@/lib/constants";
import type { ExportLayers, InterpolationMethod, Point, Point3D, ProjectInfo, ScaleOption, SurfaceParameter, Triangle3D, Well } from "@/types/domain";

export function lonToTileX(lon: number, zoom: number) {
  return (lon + 180) / 360 * Math.pow(2, zoom);
}

export function latToTileY(lat: number, zoom: number) {
  return (1 - Math.log(Math.tan(lat * Math.PI / 180) + 1 / Math.cos(lat * Math.PI / 180)) / Math.PI) / 2 * Math.pow(2, zoom);
}

export function getTileUrl(x: number, y: number, z: number, source?: string) {
  switch (source) {
    case "esri_hybrid":
      // Esri Reference (transparent labels) — rendered on top of aerial in ExhibitPreview
      return `https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Transportation/MapServer/tile/${z}/${y}/${x}`;
    default:
      return `https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/${z}/${y}/${x}`;
  }
}

// Convert Lat/Lon to Pixel coordinates
export function project(lat: number, lon: number, centerLat: number, centerLon: number, zoom: number, viewWidth: number, viewHeight: number): Point {
  const centerTileX = lonToTileX(centerLon, zoom);
  const centerTileY = latToTileY(centerLat, zoom);
  const pointTileX = lonToTileX(lon, zoom);
  const pointTileY = latToTileY(lat, zoom);
  
  const pixelX = (pointTileX - centerTileX) * TILE_SIZE + (viewWidth / 2);
  const pixelY = (pointTileY - centerTileY) * TILE_SIZE + (viewHeight / 2);
  
  return { x: pixelX, y: pixelY };
}

// --- Delaunay Triangulation (Bowyer-Watson Algorithm) ---
// Guarantees non-overlapping triangles for the TIN surface.
function computeDelaunayIndices(points: Point[]): number[][] {
    if (points.length < 3) return [];

    // 1. Setup Super Triangle encompassing all points
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    points.forEach(p => {
        if (p.x < minX) minX = p.x;
        if (p.x > maxX) maxX = p.x;
        if (p.y < minY) minY = p.y;
        if (p.y > maxY) maxY = p.y;
    });

    const dx = (maxX - minX) || 1;
    const dy = (maxY - minY) || 1;
    const deltaMax = Math.max(dx, dy);
    const midX = (minX + maxX) / 2;
    const midY = (minY + maxY) / 2;

    // Super triangle vertices (far outside the bounding box)
    // We treat these as virtual points at indices n, n+1, n+2
    const pSuper1 = { x: midX - 20 * deltaMax, y: midY - deltaMax };
    const pSuper2 = { x: midX, y: midY + 20 * deltaMax };
    const pSuper3 = { x: midX + 20 * deltaMax, y: midY - deltaMax };
    
    const n = points.length;
    const superPoints = [pSuper1, pSuper2, pSuper3];
    const getPoint = (i: number) => i < n ? points[i] : superPoints[i - n];

    // Initial triangle list contains just the super triangle
    let triangles: number[][] = [[n, n + 1, n + 2]];

    // 2. Insert each point one by one
    for (let i = 0; i < n; i++) {
        const p = points[i];
        let badTriangles: number[] = [];

        // Identify triangles whose circumcircle contains the new point
        for (let j = 0; j < triangles.length; j++) {
            const t = triangles[j];
            const p1 = getPoint(t[0]);
            const p2 = getPoint(t[1]);
            const p3 = getPoint(t[2]);

            if (isPointInCircumcircle(p, p1, p2, p3)) {
                badTriangles.push(j);
            }
        }

        // Find the boundary of the "hole" created by removing bad triangles
        const polygon: {a: number, b: number}[] = [];
        for (let j = 0; j < badTriangles.length; j++) {
            const tIdx = badTriangles[j];
            const t = triangles[tIdx];
            const edges = [
                {a: t[0], b: t[1]},
                {a: t[1], b: t[2]},
                {a: t[2], b: t[0]}
            ];

            for (const edge of edges) {
                // Check if this edge is shared with any other bad triangle
                let isShared = false;
                for (let k = 0; k < badTriangles.length; k++) {
                    if (j === k) continue;
                    const otherT = triangles[badTriangles[k]];
                    // Check edge existence (order agnostic)
                    const hasA = otherT.includes(edge.a);
                    const hasB = otherT.includes(edge.b);
                    if (hasA && hasB) {
                        isShared = true;
                        break;
                    }
                }
                // If not shared, it's part of the polygon boundary
                if (!isShared) {
                    polygon.push(edge);
                }
            }
        }

        // Remove bad triangles
        triangles = triangles.filter((_, idx) => !badTriangles.includes(idx));

        // Re-triangulate the hole connecting the new point to boundary edges
        for (const edge of polygon) {
            triangles.push([edge.a, edge.b, i]);
        }
    }

    // 3. Remove any triangles connected to the super triangle vertices
    const finalTriangles = triangles.filter(t => {
        return t[0] < n && t[1] < n && t[2] < n;
    });

    return finalTriangles;
}

function isPointInCircumcircle(p: Point, a: Point, b: Point, c: Point): boolean {
    const D = 2 * (a.x * (b.y - c.y) + b.x * (c.y - a.y) + c.x * (a.y - b.y));
    // If points are collinear (D is close to 0), circumcircle is infinite. 
    // In Bowyer-Watson, we generally ignore degenerate initial triangles, 
    // but here we return false to act as "not inside".
    if (Math.abs(D) < 1e-9) return false;

    const Ux = ((a.x**2 + a.y**2) * (b.y - c.y) + (b.x**2 + b.y**2) * (c.y - a.y) + (c.x**2 + c.y**2) * (a.y - b.y)) / D;
    const Uy = ((a.x**2 + a.y**2) * (c.x - b.x) + (b.x**2 + b.y**2) * (a.x - c.x) + (c.x**2 + c.y**2) * (b.x - a.x)) / D;
    
    const rSq = (a.x - Ux)**2 + (a.y - Uy)**2;
    const distSq = (p.x - Ux)**2 + (p.y - Uy)**2;
    
    // Check with epsilon for robustness
    return distSq < (rSq - 1e-6); 
}

// Helper: Get shared topology for Wells
// Calculates triangulation based on standard projection to ensure consistency
function getWellTopology(wells: Well[], centerLat = CENTER_LAT, centerLon = CENTER_LON) {
    // Project all wells to a common coordinate space (Zoom 18) to determine relative geometry
    const projectedPoints = wells.map(w =>
        project(w.lat, w.lon, centerLat, centerLon, ZOOM, 0, 0)
    );
    return computeDelaunayIndices(projectedPoints);
}


// --- Helper: TIN Generation for Map View ---
export const getTriangles = (
    wells: Well[],
    width: number,
    height: number,
    offsetX: number,
    offsetY: number,
    scaleFactor: number,
    dataField: SurfaceParameter = 'elevation',
    method: InterpolationMethod = 'tin',
    centerLat = CENTER_LAT,
    centerLon = CENTER_LON,
) => {

  // Branch A: Delaunay TIN (Linear Interpolation between wells)
  if (method === 'tin') {
      // 1. Calculate Screen Positions
      const projectedWells = wells.map(w => {
        const p = project(w.lat, w.lon, centerLat, centerLon, ZOOM, width, height);
        return { ...w, px: (p.x * scaleFactor) + offsetX, py: (p.y * scaleFactor) + offsetY };
      });

      // 2. Get Delaunay Indices (calculated dynamically)
      const indices = getWellTopology(wells);
      
      // 3. Map indices to SVG points AND 3D Triangle objects
      return indices.map(tri => {
        const p1 = projectedWells[tri[0]];
        const p2 = projectedWells[tri[1]];
        const p3 = projectedWells[tri[2]];
        
        // Dynamically select the Z value based on dataField (elevation, benzene, etc.)
        const fieldKey = dataField === 'tph_g' ? 'tphG' : dataField;
        const z1 = (p1 as any)[fieldKey] ?? 0;
        const z2 = (p2 as any)[fieldKey] ?? 0;
        const z3 = (p3 as any)[fieldKey] ?? 0;

        const tObj: Triangle3D = {
            a: { x: p1.px, y: p1.py, z: z1 },
            b: { x: p2.px, y: p2.py, z: z2 },
            c: { x: p3.px, y: p3.py, z: z3 }
        };

        return { 
          points: `${p1.px},${p1.py} ${p2.px},${p2.py} ${p3.px},${p3.py}`, 
          avgZ: (z1 + z2 + z3) / 3,
          geometry: tObj
        };
      });
  } 
  
  // Branch B: Inverse Distance Weighting (IDW) on a Regular Grid
  else if (method === 'idw') {
      const gridSize = 40; // Pixel size of grid cells (approx 20-40ft depending on scale)
      const cols = Math.ceil(width / gridSize);
      const rows = Math.ceil(height / gridSize);
      const triangles = [];

      // Pre-calculate well positions on screen
      const idwFieldKey = dataField === 'tph_g' ? 'tphG' : dataField;
      const projWells = wells.map(w => {
         const p = project(w.lat, w.lon, centerLat, centerLon, ZOOM, width, height);
         return {
             x: (p.x * scaleFactor) + offsetX,
             y: (p.y * scaleFactor) + offsetY,
             val: (w as any)[idwFieldKey] ?? 0
         };
      });

      // IDW Function
      const getZ = (sx: number, sy: number) => {
          let num = 0, den = 0;
          const power = 2; // Inverse square distance
          for(const w of projWells) {
              const distSq = (sx - w.x)**2 + (sy - w.y)**2;
              if (distSq < 1) return w.val; // Exact hit
              const weight = 1 / Math.pow(distSq, 0.5 * power);
              num += weight * w.val;
              den += weight;
          }
          return den === 0 ? 0 : num / den;
      };

      // Generate Grid Nodes
      const grid: Point3D[][] = [];
      for(let r = 0; r <= rows; r++) {
          const row: Point3D[] = [];
          for(let c = 0; c <= cols; c++) {
               const gx = c * gridSize; 
               const gy = r * gridSize;
               // Optimization: Only calculate if within reasonable distance of hull? 
               // For now, calculate full viewport for smooth effect.
               const z = getZ(gx, gy);
               row.push({ x: gx, y: gy, z });
          }
          grid.push(row);
      }

      // Triangulate Grid
      for(let r = 0; r < rows; r++) {
          for(let c = 0; c < cols; c++) {
               const p1 = grid[r][c];
               const p2 = grid[r][c+1];
               const p3 = grid[r+1][c];
               const p4 = grid[r+1][c+1];

               // Two triangles per square cell
               // Tri 1: Top-Left, Top-Right, Bottom-Left
               triangles.push({
                   points: `${p1.x},${p1.y} ${p2.x},${p2.y} ${p3.x},${p3.y}`,
                   avgZ: (p1.z + p2.z + p3.z)/3,
                   geometry: { a: p1, b: p2, c: p3 }
               });
               // Tri 2: Top-Right, Bottom-Right, Bottom-Left
               triangles.push({
                   points: `${p2.x},${p2.y} ${p4.x},${p4.y} ${p3.x},${p3.y}`,
                   avgZ: (p2.z + p4.z + p3.z)/3,
                   geometry: { a: p2, b: p4, c: p3 }
               });
          }
      }
      return triangles;
  }
  return [];
};

// --- Helper: Interpolate Value (Barycentric Coordinates) ---
// Generic interpolation for Elevation OR Concentration
export const interpolateValue = (x: number, y: number, triangles: { geometry: Triangle3D }[]): number | null => {
    for (const tri of triangles) {
        const { a, b, c } = tri.geometry;
        
        const detT = (b.y - c.y) * (a.x - c.x) + (c.x - b.x) * (a.y - c.y);
        if (Math.abs(detT) < 1e-9) continue;

        const lambda1 = ((b.y - c.y) * (x - c.x) + (c.x - b.x) * (y - c.y)) / detT;
        const lambda2 = ((c.y - a.y) * (x - c.x) + (a.x - c.x) * (y - c.y)) / detT;
        const lambda3 = 1 - lambda1 - lambda2;

        // Check if point is inside triangle (with small tolerance)
        if (lambda1 >= -0.001 && lambda2 >= -0.001 && lambda3 >= -0.001) {
            return lambda1 * a.z + lambda2 * b.z + lambda3 * c.z;
        }
    }
    return null;
};

// --- Helper: Calculate Groundwater Gradient (Least Squares Plane) ---
export const calculateGradient = (wells: Well[]) => {
    if (wells.length < 3) return { gradient: 0, direction: 0 };

    // 1. Convert Lat/Lon to approximate relative feet (Zoom 18 scale)
    // We treat CENTER_LON/LAT as (0,0)
    // 1 pixel at Zoom 18 ~ 0.597 meters ~ 1.96 feet (at 38 deg lat)
    const METERS_PER_PIXEL = 156543.03392 * Math.cos(CENTER_LAT * Math.PI / 180) / Math.pow(2, ZOOM);
    const FEET_PER_PIXEL = METERS_PER_PIXEL * 3.28084;

    const data = wells.map(w => {
        const p = project(w.lat, w.lon, CENTER_LAT, CENTER_LON, ZOOM, 0, 0);
        return {
            x: p.x * FEET_PER_PIXEL,
            y: -p.y * FEET_PER_PIXEL, // Flip Y so +Y is North
            z: w.elevation
        };
    });

    // 2. Least Squares Fit: z = Ax + By + C
    let sumX = 0, sumY = 0, sumZ = 0;
    let sumXX = 0, sumYY = 0, sumXY = 0;
    let sumXZ = 0, sumYZ = 0;
    const n = data.length;

    data.forEach(d => {
        sumX += d.x;
        sumY += d.y;
        sumZ += d.z;
        sumXX += d.x * d.x;
        sumYY += d.y * d.y;
        sumXY += d.x * d.y;
        sumXZ += d.x * d.z;
        sumYZ += d.y * d.z;
    });

    // Cramer's Rule / Matrix determinant for 3x3 system
    const D = n * (sumXX * sumYY - sumXY * sumXY) 
              + sumX * (sumXY * sumY - sumX * sumYY) 
              + sumY * (sumX * sumXY - sumY * sumXX);
    
    // We only need coefficients A and B to get gradient
    // Gradient Magnitude = sqrt(A^2 + B^2)
    // Direction = atan2(-A, -B) (Flow is 'down' the slope)
    
    // Simplified Solver (assuming non-collinear)
    // Using simple centroid subtraction method for numerical stability
    const meanX = sumX / n;
    const meanY = sumY / n;
    const meanZ = sumZ / n;

    let xx = 0, xy = 0, xz = 0, yy = 0, yz = 0;
    data.forEach(d => {
        const dx = d.x - meanX;
        const dy = d.y - meanY;
        const dz = d.z - meanZ;
        xx += dx * dx;
        xy += dx * dy;
        xz += dx * dz;
        yy += dy * dy;
        yz += dy * dz;
    });

    const det = xx * yy - xy * xy;
    const A = (yy * xz - xy * yz) / det;
    const B = (xx * yz - xy * xz) / det;

    const magnitude = Math.sqrt(A*A + B*B);
    
    // Direction in radians (Math.atan2(y, x))
    // Flow is DOWNHILL, so direction vector is (-A, -B)
    let angleRad = Math.atan2(-B, -A); // -B is 'North' component, -A is 'East'
    // Convert to Compass Bearing (0 = North, 90 = East)
    let bearing = 90 - (angleRad * 180 / Math.PI);
    if (bearing < 0) bearing += 360;

    return {
        gradient: magnitude,
        direction: bearing
    };
};

// --- Helper: Contour Generation (Meandering Triangles) ---
export interface ContourSegment {
    x1: number;
    y1: number;
    x2: number;
    y2: number;
    value: number;
}

export const generateContours = (triangles: { geometry: Triangle3D }[], interval: number): ContourSegment[] => {
    if (triangles.length === 0 || interval <= 0) return [];

    let minZ = Infinity;
    let maxZ = -Infinity;

    triangles.forEach(t => {
        const { a, b, c } = t.geometry;
        minZ = Math.min(minZ, a.z, b.z, c.z);
        maxZ = Math.max(maxZ, a.z, b.z, c.z);
    });

    // Determine levels to draw
    const startLevel = Math.ceil(minZ / interval) * interval;
    const levels: number[] = [];
    for (let l = startLevel; l <= maxZ; l += interval) {
        levels.push(l);
    }

    const segments: ContourSegment[] = [];

    // Helper: Linear Interpolation for intersection point
    const getIntersection = (p1: Point3D, p2: Point3D, z: number): Point => {
        if (Math.abs(p2.z - p1.z) < 1e-9) return { x: p1.x, y: p1.y }; // Should be handled, but safety
        const t = (z - p1.z) / (p2.z - p1.z);
        return {
            x: p1.x + t * (p2.x - p1.x),
            y: p1.y + t * (p2.y - p1.y)
        };
    };

    levels.forEach(level => {
        triangles.forEach(tri => {
            const { a, b, c } = tri.geometry;
            const pointsBelow = [a, b, c].filter(p => p.z < level).length;
            
            // If all points below or all above, no intersection
            if (pointsBelow === 0 || pointsBelow === 3) return;

            // Identify edges that cross the plane
            const edges = [
                { p1: a, p2: b },
                { p1: b, p2: c },
                { p1: c, p2: a }
            ];

            const intersectionPoints: Point[] = [];
            edges.forEach(edge => {
                const z1 = edge.p1.z;
                const z2 = edge.p2.z;
                // Check if interval is strictly between points (or touches)
                // Use small epsilon or strictly < / >= to avoid double counting shared edges
                if ((z1 < level && z2 >= level) || (z1 >= level && z2 < level)) {
                    intersectionPoints.push(getIntersection(edge.p1, edge.p2, level));
                }
            });

            if (intersectionPoints.length === 2) {
                segments.push({
                    x1: intersectionPoints[0].x,
                    y1: intersectionPoints[0].y,
                    x2: intersectionPoints[1].x,
                    y2: intersectionPoints[1].y,
                    value: level
                });
            }
        });
    });

    return segments;
};


// --- Helper: Get TIN Lines for DXF Model Space ---
const getDxfTinLines = (wells: Well[], layers: ExportLayers, contourInterval?: number, projectInfo?: ProjectInfo, surfaceMode: SurfaceParameter = 'elevation') => {
    // Replicate projection context (800x600 centered) for DXF model space
    const width = 800;
    const height = 600;
    
    // Recalculate triangles in "DXF Model Space" coordinates
    const triangles = getTriangles(wells, width, height, -400, 300, 1, surfaceMode); // Offset to center, Flip Y manually handled later? 
    // Wait, getTriangles adds offsets. 
    // In DXF generation below, we do: worldX = (p.x - 400), worldY = -(p.y - 300).
    // Let's keep consistency. The previous DXF logic projected points then subtracted.
    // getTriangles logic: px = (p.x * scale) + offX.
    // If we want "Model Space", we usually want relative feet.
    // But the previous implementation used pixels centered at 0,0. Let's stick to that for compatibility.
    
    // Correct approach: Generate contours based on the SAME pixel coordinate system used for export
    // The export loops through wells and does: project(... 800, 600) -> x - 400.
    // So valid range is -400 to +400.
    
    const trianglesForContours = getTriangles(wells, 800, 600, -400, -300, 1, surfaceMode); 
    // Note: Y is NOT flipped yet in getTriangles. In DXF export we flip Y.
    // We will generate contours in +Y (screen space) then flip them when drawing lines.

    let contourSegments: ContourSegment[] = [];
    if (layers.contours && contourInterval) {
        contourSegments = generateContours(trianglesForContours, contourInterval);
    }
    
    const tinLines: {x1: number, y1: number, x2: number, y2: number}[] = [];
    if (layers.tin) {
        trianglesForContours.forEach(t => {
            const {a, b, c} = t.geometry;
            tinLines.push({x1: a.x, y1: -a.y, x2: b.x, y2: -b.y}); // Flip Y here
            tinLines.push({x1: b.x, y1: -b.y, x2: c.x, y2: -c.y});
            tinLines.push({x1: c.x, y1: -c.y, x2: a.x, y2: -a.y});
        });
    }

    return { tinLines, contourSegments };
};

// --- ADVANCED DXF GENERATOR (Includes Paper Space Layouts) ---
export const generateDXFString = (wells: Well[], scaleConfig: ScaleOption, panOffset: {x: number, y: number}, layers: ExportLayers, projectInfo: ProjectInfo, contourInterval: number = 0.5, surfaceMode: SurfaceParameter = 'elevation') => {
    let dxf = "0\nSECTION\n2\nENTITIES\n";
    
    // --- Helper: Draw Line ---
    const addLine = (x1: number, y1: number, x2: number, y2: number, layer: string, color: number = 7) => {
        dxf += `0\nLINE\n8\n${layer}\n62\n${color}\n10\n${x1}\n20\n${y1}\n11\n${x2}\n21\n${y2}\n`;
    };
    
    // --- Helper: Draw Rect ---
    const addRect = (x: number, y: number, w: number, h: number, layer: string, color: number = 7) => {
        addLine(x, y, x+w, y, layer, color);
        addLine(x+w, y, x+w, y+h, layer, color);
        addLine(x+w, y+h, x, y+h, layer, color);
        addLine(x, y+h, x, y, layer, color);
    };

    // --- Helper: Draw Text ---
    const addText = (x: number, y: number, text: string, layer: string, height: number, color: number = 7) => {
        dxf += `0\nTEXT\n8\n${layer}\n62\n${color}\n10\n${x}\n20\n${y}\n40\n${height}\n1\n${text}\n`;
    };

    // 1. SITE DATA (Wells)
    if (layers.wells) {
        wells.forEach(w => {
            const p = project(w.lat, w.lon, CENTER_LAT, CENTER_LON, ZOOM, 800, 600);
            const worldX = (p.x - 400); // Centered relative
            const worldY = -(p.y - 300); // Flip Y for CAD
            
            // Well Point
            dxf += `0\nPOINT\n8\nWELL_LOCATIONS\n10\n${worldX}\n20\n${worldY}\n30\n${w.elevation}\n`;
            // Well Text
            addText(worldX + 5, worldY + 5, w.name, "WELL_LABELS", 5.0);
        });
    }

    // 2. TIN & CONTOURS (Calculated)
    const { tinLines, contourSegments } = getDxfTinLines(wells, layers, contourInterval, projectInfo, surfaceMode);

    if (layers.tin) {
        tinLines.forEach(l => {
            addLine(l.x1, l.y1, l.x2, l.y2, "TIN_SURFACE", 253); // Color 253 (Grey)
        });
    }

    if (layers.contours) {
        const cLayer = "GW_CONTOURS";
        const cColor = surfaceMode === 'elevation' ? 3 : 1; // Green or Red
        
        contourSegments.forEach(seg => {
            // Flip Y for CAD
            addLine(seg.x1, -seg.y1, seg.x2, -seg.y2, cLayer, cColor);
        });
        
        // Add minimal labels (just placing text at midpoint of segments for now)
        // Optimally we would filter for long segments
        contourSegments.forEach((seg, i) => {
            if (i % 5 === 0) { // Sparsely label
                 const midX = (seg.x1 + seg.x2) / 2;
                 const midY = -(seg.y1 + seg.y2) / 2;
                 addText(midX, midY, seg.value.toString(), "GW_CONTOURS_TEXT", 3.0, cColor);
            }
        });
    }

    // 4. MAP EXHIBIT (8.5x11)
    if (layers.mapLayout) {
        const scaleFactor = scaleConfig.ftPerInch; 
        const paperW = 8.5 * scaleFactor;
        const paperH = 11.0 * scaleFactor;
        
        const sheetX = -paperW/2 - (panOffset.x * 0.5); 
        const sheetY = -paperH/2 + (panOffset.y * 0.5);

        // Frame
        addRect(sheetX, sheetY, paperW, paperH, "SHEET_MAP_FRAME");
        addText(sheetX + 10, sheetY - 20, `MAP EXHIBIT - SCALE 1"=${scaleFactor}'`, "SHEET_TEXT", scaleFactor * 0.2);
        
        // Title Block
        addRect(sheetX + (0.5*scaleFactor), sheetY + (0.5*scaleFactor), paperW - (1.0*scaleFactor), 2.0*scaleFactor, "SHEET_TITLE_BLOCK");
        
        // Use Dynamic Project Info
        const info = `PROJECT: ${projectInfo.projectName} | SHEET: ${projectInfo.sheet1Title}`;
        addText(sheetX + (1.0*scaleFactor), sheetY + (1.5*scaleFactor), info, "SHEET_TEXT", scaleFactor * 0.15);

        // --- DRAW GROUNDWATER DATA TABLE (Scaled to Paper Space) ---
        const tableX = sheetX + (5.5 * scaleFactor);
        const tableY = sheetY + (9.5 * scaleFactor); // Top of table
        const rowHeight = 0.15 * scaleFactor;
        const tableWidth = 2.5 * scaleFactor;
        
        // Header Box
        addRect(tableX, tableY, tableWidth, rowHeight * 2, "SHEET_TABLE", 7);
        addText(tableX + (tableWidth/2) - (0.5*scaleFactor), tableY + rowHeight*1.2, "GROUNDWATER DATA", "SHEET_TABLE_TEXT", rowHeight * 0.5);
        
        // Headers
        const hY = tableY + (rowHeight * 0.4);
        addText(tableX + (0.1*scaleFactor), hY, "ID", "SHEET_TABLE_TEXT", rowHeight * 0.4);
        addText(tableX + (0.5*scaleFactor), hY, "DATE", "SHEET_TABLE_TEXT", rowHeight * 0.4);
        addText(tableX + (1.2*scaleFactor), hY, "ELEV", "SHEET_TABLE_TEXT", rowHeight * 0.4);
        addText(tableX + (1.8*scaleFactor), hY, "BENZ", "SHEET_TABLE_TEXT", rowHeight * 0.4);

        // Rows
        wells.forEach((w, i) => {
            const rY = tableY - ((i + 1) * rowHeight);
            addRect(tableX, rY, tableWidth, rowHeight, "SHEET_TABLE", 7);
            
            const tY = rY + (rowHeight * 0.3);
            addText(tableX + (0.1*scaleFactor), tY, w.name, "SHEET_TABLE_TEXT", rowHeight * 0.4);
            addText(tableX + (0.5*scaleFactor), tY, w.lastSampleDate, "SHEET_TABLE_TEXT", rowHeight * 0.35);
            addText(tableX + (1.2*scaleFactor), tY, w.elevation.toFixed(2), "SHEET_TABLE_TEXT", rowHeight * 0.4);
            addText(tableX + (1.8*scaleFactor), tY, w.benzene.toString(), "SHEET_TABLE_TEXT", rowHeight * 0.4);
        });
    }

    // 5. HYDROGRAPH EXHIBIT (11x17)
    if (layers.hydrograph) {
        // Place to the right of the map
        const hydroX = (8.5 * scaleConfig.ftPerInch) + 200; 
        const hydroW = 17.0 * 20; // Defaulting to 20 scale for hydrograph size layout
        const hydroH = 11.0 * 20;
        
        addRect(hydroX, 0, hydroW, hydroH, "SHEET_HYDRO_FRAME");
        addText(hydroX + 10, -20, "HYDROGRAPH EXHIBIT", "SHEET_TEXT", 5.0);
        
        // Axis Box
        addRect(hydroX + 50, 50, hydroW - 100, hydroH - 250, "HYDRO_GRAPH_AXIS");
        
        // Simulated Data Line
        addLine(hydroX + 50, 300, hydroX + hydroW - 50, 400, "HYDRO_GRAPH_LINES", 5); // Blue
    }

    dxf += "0\nENDSEC\n0\nEOF";
    return dxf;
};
