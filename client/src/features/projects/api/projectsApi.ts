import { api } from "@/lib/api";
import type { CreateProjectInput, CreateSampleInput, CreateWellInput, Project, ProjectSummary, ProjectInfo, Well } from "@/types/domain";

export async function listProjects() {
  const response = await api.get<ProjectSummary[]>("/projects");
  return response.data;
}

export async function getProject(projectId: string) {
  const response = await api.get<Project>(`/projects/${projectId}`);
  return response.data;
}

export async function createProject(payload: CreateProjectInput) {
  const response = await api.post<Project>("/projects", payload);
  return response.data;
}

export async function updateProject(projectId: string, payload: Partial<ProjectInfo>) {
  const response = await api.patch<Project>(`/projects/${projectId}`, payload);
  return response.data;
}

export async function createWell(projectId: string, payload: CreateWellInput) {
  const response = await api.post<Well>(`/projects/${projectId}/wells`, payload);
  return response.data;
}

export async function updateWell(wellId: string, payload: Partial<CreateWellInput>) {
  const response = await api.patch<Well>(`/wells/${wellId}`, payload);
  return response.data;
}

export async function createSample(wellId: string, payload: CreateSampleInput) {
  const response = await api.post(`/wells/${wellId}/samples`, payload);
  return response.data;
}
