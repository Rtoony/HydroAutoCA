import { create } from "zustand";

export type WorkspaceTab = "overview" | "data" | "map" | "hydrographs" | "export";

interface UiState {
  activeTab: WorkspaceTab;
  selectedProjectId: string | null;
  setActiveTab: (tab: WorkspaceTab) => void;
  setSelectedProjectId: (projectId: string | null) => void;
}

export const useUiStore = create<UiState>((set) => ({
  activeTab: "overview",
  selectedProjectId: null,
  setActiveTab: (activeTab) => set({ activeTab }),
  setSelectedProjectId: (selectedProjectId) => set({ selectedProjectId }),
}));
