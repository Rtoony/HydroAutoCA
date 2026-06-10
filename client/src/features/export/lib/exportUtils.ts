
import { CHEMICALS } from "@/lib/constants";
import type { ProjectInfo, Well } from "@/types/domain";

// --- GeoTracker GEO_XY Export (Location Data) ---
export const generateGeoXY = (wells: Well[], project: ProjectInfo): string => {
    // Standard GeoTracker Headers
    const header = "GLOBAL_ID,FIELD_PT_NAME,FIELD_PT_CLASS,LATITUDE,LONGITUDE,XY_METHOD,XY_DATUM,ELEVATION,ELEV_DATUM\n";
    
    const rows = wells.map(w => {
        // Mocking Global ID logic (T06...) for prototype
        // In production, this would come from a database field
        const globalId = `T06097${w.id.padStart(7, '0')}`; 
        
        return [
            globalId,
            w.name,
            "MW", // Monitoring Well class
            w.lat.toFixed(7),
            w.lon.toFixed(7),
            "GPS", // Survey Method
            "NAD83", // Required Datum for CA
            w.toc.toFixed(2),
            "NAVD88" // Vertical Datum
        ].join(",");
    });

    return header + rows.join("\n");
};

// --- GeoTracker EDF Export (Sample Data - Simplified) ---
export const generateEDF = (wells: Well[]): string => {
    // Simplified 'Flat' EDF for demonstration (merging SAMP and RES files)
    const header = "GLOBAL_ID,FIELD_PT_NAME,LOGDATE,MATRIX,PARLABEL,PARVAL,PARUNITS,PARVQ\n";
    const rows: string[] = [];
    const targetChems = Object.keys(CHEMICALS);

    wells.forEach(w => {
        const globalId = `T06097${w.id.padStart(7, '0')}`;
        
        // 1. Current Data (from the 'lastSampleDate')
        const dateStr = w.lastSampleDate.replace(/[\/\-]/g, ''); // YYYYMMDD format required
        
        targetChems.forEach(chemKey => {
            const val = (w as any)[chemKey];
            const config = CHEMICALS[chemKey];
            
            if (val !== undefined && val !== null) {
                rows.push([
                    globalId,
                    w.name,
                    dateStr || "20251120",
                    "W", // Matrix: Water
                    config.label.toUpperCase().replace(/ /g, '_'), // Parameter Label
                    val,
                    config.unit,
                    "=" // Qualifier (Detected)
                ].join(","));
            }
        });

        // 2. Historical Data (for trend analysis completeness)
        w.historical.forEach(h => {
             // Format Date: "2023-Q1" -> Mocking to specific dates for export validity
             // In real app, historical.date would be ISO string
             let histDate = "20230101";
             if (h.date.includes("Q1")) histDate = "20230115";
             if (h.date.includes("Q2")) histDate = "20230415";
             if (h.date.includes("Q3")) histDate = "20230715";
             if (h.date.includes("Q4")) histDate = "20231015";

             targetChems.forEach(chemKey => {
                 const val = (h as any)[chemKey];
                 if(val !== undefined) {
                     const config = CHEMICALS[chemKey];
                     rows.push([
                        globalId,
                        w.name,
                        histDate,
                        "W",
                        config.label.toUpperCase().replace(/ /g, '_'),
                        val,
                        config.unit,
                        "="
                     ].join(","));
                 }
             });
        });
    });

    return header + rows.join("\n");
};
