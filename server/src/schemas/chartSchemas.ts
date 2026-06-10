import { z } from "zod";

export const chartSpecIdParamSchema = z.object({
  chartSpecId: z.string().cuid(),
});

const chartLayerConfigSchema = z.object({
  showPoints: z.boolean().default(true),
  showLines: z.boolean().default(true),
  showGrid: z.boolean().default(true),
  showLegend: z.boolean().default(true),
  logScale: z.boolean().default(false),
}).optional();

export const createChartSpecSchema = z.object({
  name: z.string().min(1).max(200),
  monitoringEventId: z.string().cuid().optional(),
  wellIds: z.array(z.string().cuid()).min(1),
  analytes: z.array(z.string().min(1)).min(1),
  startDate: z.string().datetime().optional(),
  endDate: z.string().datetime().optional(),
  sheetSize: z.enum(["LETTER_PORTRAIT", "LETTER_LANDSCAPE", "TABLOID_LANDSCAPE"]).default("TABLOID_LANDSCAPE"),
  layerConfig: chartLayerConfigSchema,
});

export const updateChartSpecSchema = z.object({
  name: z.string().min(1).max(200).optional(),
  monitoringEventId: z.string().cuid().optional(),
  wellIds: z.array(z.string().cuid()).min(1).optional(),
  analytes: z.array(z.string().min(1)).min(1).optional(),
  startDate: z.string().datetime().optional(),
  endDate: z.string().datetime().optional(),
  sheetSize: z.enum(["LETTER_PORTRAIT", "LETTER_LANDSCAPE", "TABLOID_LANDSCAPE"]).optional(),
  layerConfig: chartLayerConfigSchema,
});
