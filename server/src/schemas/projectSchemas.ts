import { z } from "zod";

const numericField = z.preprocess((value) => {
  if (typeof value === "string" && value.trim() === "") {
    return undefined;
  }
  if (typeof value === "string") {
    return Number(value);
  }
  return value;
}, z.number().finite());

const optionalNumericField = numericField.optional().default(0);
const positiveIntegerField = z.coerce.number().int().positive();

export const projectIdParamSchema = z.object({
  projectId: z.string().cuid(),
});

export const wellIdParamSchema = z.object({
  wellId: z.string().cuid(),
});

export const sampleIdParamSchema = z.object({
  sampleId: z.string().cuid(),
});

export const createProjectSchema = z.object({
  projectName: z.string().min(2).max(200),
  jobNumber: z.string().min(1).max(50),
  projectAddress: z.string().max(255).optional(),
  clientName: z.string().max(120).optional(),
  siteName: z.string().max(120).optional(),
  coordinateSystem: z.string().max(120).optional(),
  targetSrid: positiveIntegerField.optional(),
});

export const updateProjectSchema = z.object({
  projectName: z.string().min(2).max(200).optional(),
  projectAddress: z.string().max(255).optional(),
  clientName: z.string().max(120).optional(),
  siteName: z.string().max(120).optional(),
  jobNumber: z.string().min(1).max(50).optional(),
  date: z.string().min(1).max(40).optional(),
  coordinateSystem: z.string().max(120).optional(),
  targetSrid: positiveIntegerField.optional(),
  defaultSheetSize: z.string().max(40).optional(),
  sheet1Title: z.string().min(1).max(120).optional(),
  sheet2Title: z.string().min(1).max(120).optional(),
  sheet3Title: z.string().min(1).max(120).optional(),
  drawnBy: z.string().max(40).optional(),
  checkedBy: z.string().max(40).optional(),
});

export const createWellSchema = z.object({
  name: z.string().min(1).max(80),
  lat: numericField,
  lon: numericField,
  surveyedEasting: numericField.optional(),
  surveyedNorthing: numericField.optional(),
  geometrySrid: positiveIntegerField.optional(),
  geometrySource: z.string().max(80).optional(),
  toc: numericField,
  dtw: numericField,
  lastSampleDate: z.string().datetime().or(z.string().date()).optional(),
  nitrate: optionalNumericField,
  benzene: optionalNumericField,
  mtbe: optionalNumericField,
  toluene: optionalNumericField,
  xylene: optionalNumericField,
  pce: optionalNumericField,
  tphG: optionalNumericField,
});

export const updateWellSchema = createWellSchema.partial();

export const createSampleSchema = z.object({
  date: z.string().datetime().or(z.string().date()),
  elev: numericField,
  nitrate: optionalNumericField,
  benzene: optionalNumericField,
  mtbe: optionalNumericField,
  toluene: optionalNumericField,
  xylene: optionalNumericField,
  pce: optionalNumericField,
  tphG: optionalNumericField,
});

export const updateSampleSchema = createSampleSchema.partial();
