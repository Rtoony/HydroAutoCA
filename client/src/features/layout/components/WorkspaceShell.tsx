import { ArrowLeft, BarChart3, Database, FileOutput, Layers, Settings2 } from "lucide-react";
import { useEffect, useState } from "react";

import { UserMenu } from "@/components/UserMenu";
import { useUiStore, type WorkspaceTab } from "@/state/uiStore";
import type { CreateSampleInput, CreateWellInput, Project, ProjectInfo } from "@/types/domain";
import { CsvImportPanel } from "@/features/data/components/CsvImportPanel";
import { ExportPanel } from "@/features/export/components/ExportPanel";
import { HydrographExhibit } from "@/features/hydrographs/components/HydrographExhibit";
import { MapExhibit } from "@/features/map/components/MapExhibit";
import { WellDataTable } from "@/features/data/components/WellDataTable";
import { ProjectOverview } from "@/features/projects/components/ProjectOverview";

interface WorkspaceShellProps {
  project: Project;
  onBack: () => void;
  onSaveProjectInfo: (payload: Partial<ProjectInfo>) => Promise<void>;
  onCreateWell: (payload: CreateWellInput) => Promise<void>;
  onUpdateWell: (wellId: string, payload: Partial<CreateWellInput>) => Promise<void>;
  onAddSample: (wellId: string, payload: CreateSampleInput) => Promise<void>;
  isSaving: boolean;
}

const tabs: Array<{ id: WorkspaceTab; label: string; icon: typeof Settings2 }> = [
  { id: "overview", label: "Overview", icon: Settings2 },
  { id: "data", label: "Data", icon: Database },
  { id: "map", label: "Map", icon: Layers },
  { id: "hydrographs", label: "Hydrographs", icon: BarChart3 },
  { id: "export", label: "Export", icon: FileOutput },
];

export function WorkspaceShell({ project, onBack, onSaveProjectInfo, onCreateWell, onUpdateWell, onAddSample, isSaving }: WorkspaceShellProps) {
  const activeTab = useUiStore((state) => state.activeTab);
  const setActiveTab = useUiStore((state) => state.setActiveTab);
  const [draftInfo, setDraftInfo] = useState<ProjectInfo>(project.info);

  useEffect(() => {
    setDraftInfo(project.info);
  }, [project.info]);

  return (
    <div className="min-h-screen">
      <div className="grid min-h-screen lg:grid-cols-[260px_1fr]">
        <aside className="flex flex-col border-r border-slate-800 bg-slate-950/95 px-4 py-5 backdrop-blur">
          <button type="button" onClick={onBack} className="mb-6 inline-flex items-center gap-2 text-sm text-slate-400 transition hover:text-white">
            <ArrowLeft className="h-4 w-4" />
            Projects
          </button>
          <div className="mb-8">
            <div className="text-xs uppercase tracking-[0.24em] text-slate-500">Current project</div>
            <div className="mt-2 text-lg font-semibold text-white">{project.info.projectName}</div>
            <div className="mt-1 font-mono text-xs text-slate-500">{project.info.jobNumber}</div>
            <div className="mt-1 text-xs text-slate-500">{project.wells.length} wells</div>
          </div>
          <nav className="space-y-2">
            {tabs.map((tab) => {
              const Icon = tab.icon;
              const active = tab.id === activeTab;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition ${
                    active ? "bg-hydro-600 text-white" : "text-slate-400 hover:bg-slate-900 hover:text-white"
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  {tab.label}
                </button>
              );
            })}
          </nav>
          <div className="mt-auto border-t border-slate-800 pt-4">
            <UserMenu />
          </div>
        </aside>

        <main className="px-6 py-6">
          {activeTab === "overview" ? (
            <ProjectOverview
              project={project}
              draftInfo={draftInfo}
              onInfoChange={(field, value) => setDraftInfo((current) => ({ ...current, [field]: value }))}
              onSave={() => onSaveProjectInfo(draftInfo)}
              isSaving={isSaving}
            />
          ) : null}
          {activeTab === "data" ? (
            <div className="space-y-6">
              <WellDataTable project={project} onCreateWell={onCreateWell} onUpdateWell={onUpdateWell} onAddSample={onAddSample} isSaving={isSaving} />
              <CsvImportPanel />
            </div>
          ) : null}
          {activeTab === "map" ? <MapExhibit projectData={project} /> : null}
          {activeTab === "hydrographs" ? <HydrographExhibit projectData={project} /> : null}
          {activeTab === "export" ? <ExportPanel projectData={project} /> : null}
        </main>
      </div>
    </div>
  );
}
