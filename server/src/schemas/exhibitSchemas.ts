import { z } from "zod";

export const exhibitSpecIdParamSchema = z.object({
  exhibitSpecId: z.string().cuid(),
});

export const exportJobIdParamSchema = z.object({
  jobId: z.string().cuid(),
});

const layerConfigSchema = z.object({
  wells: z.boolean().default(true),
  contours: z.boolean().default(true),
  tin: z.boolean().default(false),
  basemap: z.boolean().default(true),
  gradient_arrow: z.boolean().default(true),
  well_labels: z.boolean().default(true),
});

const titleBlockConfigSchema = z.object({
  template: z.string().default("standard_letter_portrait"),
  consultant_name: z.string().optional(),
  consultant_address: z.string().optional(),
  consultant_city: z.string().optional(),
}).optional();

const viewportConfigSchema = z.object({
  center_x: z.number().optional(),
  center_y: z.number().optional(),
  scale: z.number().positive().optional(),
}).optional();

const mapFrameConfigSchema = z.object({
  margin_in: z.number().positive().default(0.6),
  tb_height_in: z.number().positive().default(1.1),
  axis_pad_in: z.number().nonnegative().default(0.55),
}).optional();

const selectedEventDateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Expected YYYY-MM-DD event date");
const boundaryPointSchema = z.tuple([z.number(), z.number()]);
const polygonRingSchema = z.array(boundaryPointSchema).min(4);
const polygonCoordinatesSchema = z.array(polygonRingSchema).min(1);

function validateClosedRings(
  rings: Array<Array<[number, number]>>,
  ctx: z.RefinementCtx,
  label: string,
) {
  rings.forEach((ring, index) => {
    const first = ring[0];
    const last = ring[ring.length - 1];
    if (first[0] !== last[0] || first[1] !== last[1]) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: `${label} ring ${index + 1} must be closed.`,
      });
    }
  });
}

const interpretationBoundarySchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("Polygon"),
    coordinates: polygonCoordinatesSchema,
  }),
  z.object({
    type: z.literal("MultiPolygon"),
    coordinates: z.array(polygonCoordinatesSchema).min(1),
  }),
]).superRefine((value, ctx) => {
  if (value.type === "Polygon") {
    validateClosedRings(value.coordinates, ctx, "Polygon");
    return;
  }

  value.coordinates.forEach((polygon, polygonIndex) => {
    validateClosedRings(polygon, ctx, `MultiPolygon polygon ${polygonIndex + 1}`);
  });
}).optional();

const interpretationConfigSchema = z.object({
  clipBufferFeet: z.number().min(-500).max(500).default(0),
  simplifyToleranceFeet: z.number().min(0).max(500).default(0),
  contourLabels: z.object({
    mode: z.enum(["auto", "all", "none"]).default("auto"),
    suppressedLevels: z.array(z.number()).default([]),
  }).default({
    mode: "auto",
    suppressedLevels: [],
  }),
}).optional();

export const createExhibitSpecSchema = z.object({
  name: z.string().min(1).max(200),
  exhibitType: z.enum(["potentiometric", "isoconcentration"]),
  surfaceParameter: z.enum(["elevation", "benzene", "mtbe", "toluene", "xylene", "nitrate", "pce", "tph_g"]),
  selectedEventDate: selectedEventDateSchema,
  interpretationBoundary: interpretationBoundarySchema,
  interpretationConfig: interpretationConfigSchema,
  sheetSize: z.enum(["LETTER_PORTRAIT", "LETTER_LANDSCAPE", "TABLOID_LANDSCAPE"]).default("LETTER_PORTRAIT"),
  targetSrid: z.number().int().positive().default(2226),
  contourInterval: z.number().positive().optional(),
  basemapSource: z.enum(["esri_worldimagery", "osm", "esri_topo"]).default("esri_worldimagery"),
  layerConfig: layerConfigSchema.optional(),
  titleBlockConfig: titleBlockConfigSchema,
  viewportConfig: viewportConfigSchema,
  mapFrameConfig: mapFrameConfigSchema,
});

export const updateExhibitSpecSchema = z.object({
  name: z.string().min(1).max(200).optional(),
  contourInterval: z.number().positive().optional(),
  selectedEventDate: selectedEventDateSchema.optional(),
  interpretationBoundary: interpretationBoundarySchema,
  interpretationConfig: interpretationConfigSchema,
  basemapSource: z.enum(["esri_worldimagery", "osm", "esri_topo"]).optional(),
  layerConfig: layerConfigSchema.optional(),
  titleBlockConfig: titleBlockConfigSchema,
  viewportConfig: viewportConfigSchema,
  mapFrameConfig: mapFrameConfigSchema,
});

export const createExportJobSchema = z.object({
  format: z.enum(["PDF", "DXF"]),
});
