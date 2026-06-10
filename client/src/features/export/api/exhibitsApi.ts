import { api } from "@/lib/api";
import type {
  CreateExhibitSpecInput,
  ExhibitSpec,
  ExportJob,
  UpdateExhibitSpecInput,
} from "@/types/domain";

export async function listExhibitSpecs(projectId: string) {
  const response = await api.get<ExhibitSpec[]>(`/projects/${projectId}/exhibits`);
  return response.data;
}

export async function createExhibitSpec(projectId: string, payload: CreateExhibitSpecInput) {
  const response = await api.post<ExhibitSpec>(`/projects/${projectId}/exhibits`, payload);
  return response.data;
}

export async function updateExhibitSpec(exhibitSpecId: string, payload: UpdateExhibitSpecInput) {
  const response = await api.patch<ExhibitSpec>(`/exhibits/${exhibitSpecId}`, payload);
  return response.data;
}

export async function createExportJob(exhibitSpecId: string, format: "PDF" | "DXF") {
  const response = await api.post<ExportJob>(`/exhibits/${exhibitSpecId}/jobs`, { format });
  return response.data;
}

export async function getExportJob(jobId: string) {
  const response = await api.get<ExportJob>(`/export-jobs/${jobId}`);
  return response.data;
}

export function getArtifactDownloadUrl(jobId: string, artifactId: string) {
  return `${api.defaults.baseURL}/export-jobs/${jobId}/artifacts/${artifactId}/download`;
}
