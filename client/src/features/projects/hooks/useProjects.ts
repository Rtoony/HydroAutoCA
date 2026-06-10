import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { createProject, createSample, createWell, getProject, listProjects, updateProject, updateWell } from "../api/projectsApi";

export const projectKeys = {
  all: ["projects"] as const,
  detail: (projectId: string) => ["projects", projectId] as const,
};

export function useProjectsQuery(options?: { enabled?: boolean }) {
  return useQuery({
    queryKey: projectKeys.all,
    queryFn: listProjects,
    ...options,
  });
}

export function useProjectQuery(projectId: string | null, options?: { enabled?: boolean }) {
  return useQuery({
    queryKey: projectId ? projectKeys.detail(projectId) : ["projects", "idle"],
    queryFn: () => getProject(projectId as string),
    ...options,
    enabled: Boolean(projectId) && (options?.enabled !== false),
  });
}

export function useCreateProjectMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: createProject,
    onSuccess: (project) => {
      void queryClient.invalidateQueries({ queryKey: projectKeys.all });
      queryClient.setQueryData(projectKeys.detail(project.id), project);
    },
  });
}

export function useUpdateProjectMutation(projectId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: Parameters<typeof updateProject>[1]) => updateProject(projectId, payload),
    onSuccess: (project) => {
      queryClient.setQueryData(projectKeys.detail(project.id), project);
      void queryClient.invalidateQueries({ queryKey: projectKeys.all });
    },
  });
}

export function useCreateWellMutation(projectId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: Parameters<typeof createWell>[1]) => createWell(projectId, payload),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: projectKeys.detail(projectId) });
      await queryClient.invalidateQueries({ queryKey: projectKeys.all });
    },
  });
}

export function useUpdateWellMutation(projectId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ wellId, payload }: { wellId: string; payload: Parameters<typeof updateWell>[1] }) => updateWell(wellId, payload),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: projectKeys.detail(projectId) });
    },
  });
}

export function useCreateSampleMutation(projectId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ wellId, payload }: { wellId: string; payload: Parameters<typeof createSample>[1] }) => createSample(wellId, payload),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: projectKeys.detail(projectId) });
      await queryClient.invalidateQueries({ queryKey: projectKeys.all });
    },
  });
}
