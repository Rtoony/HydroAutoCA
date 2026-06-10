import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import {
  createExhibitSpec,
  createExportJob,
  getExportJob,
  listExhibitSpecs,
  updateExhibitSpec,
} from "../api/exhibitsApi";

export const exhibitKeys = {
  all: ["exhibits"] as const,
  list: (projectId: string) => ["exhibits", projectId] as const,
  job: (jobId: string) => ["export-jobs", jobId] as const,
};

export function useExhibitSpecsQuery(projectId: string) {
  return useQuery({
    queryKey: exhibitKeys.list(projectId),
    queryFn: () => listExhibitSpecs(projectId),
  });
}

export function useCreateExhibitSpecMutation(projectId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: Parameters<typeof createExhibitSpec>[1]) => createExhibitSpec(projectId, payload),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: exhibitKeys.list(projectId) });
    },
  });
}

export function useUpdateExhibitSpecMutation(projectId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ exhibitSpecId, payload }: { exhibitSpecId: string; payload: Parameters<typeof updateExhibitSpec>[1] }) =>
      updateExhibitSpec(exhibitSpecId, payload),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: exhibitKeys.list(projectId) });
    },
  });
}

export function useCreateExportJobMutation(projectId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ exhibitSpecId, format }: { exhibitSpecId: string; format: "PDF" | "DXF" }) =>
      createExportJob(exhibitSpecId, format),
    onSuccess: async (job) => {
      queryClient.setQueryData(exhibitKeys.job(job.id), job);
      await queryClient.invalidateQueries({ queryKey: exhibitKeys.list(projectId) });
    },
  });
}

export function useExportJobQuery(jobId: string | null) {
  return useQuery({
    queryKey: jobId ? exhibitKeys.job(jobId) : ["export-jobs", "idle"],
    queryFn: () => getExportJob(jobId as string),
    enabled: Boolean(jobId),
    refetchInterval: (query) => {
      const status = query.state.data?.status;
      return status === "PENDING" || status === "RUNNING" ? 1500 : false;
    },
  });
}
