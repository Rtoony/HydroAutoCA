import { Activity, ChevronRight, FolderOpen, Plus } from "lucide-react";
import { useState } from "react";

import { Panel } from "@/components/Panel";
import { UserMenu } from "@/components/UserMenu";
import type { ProjectSummary } from "@/types/domain";

interface ProjectHubProps {
  projects: ProjectSummary[];
  isLoading: boolean;
  onOpenProject: (projectId: string) => void;
  onCreateProject: (input: { projectName: string; jobNumber: string; projectAddress?: string }) => Promise<void>;
}

export function ProjectHub({ projects, isLoading, onOpenProject, onCreateProject }: ProjectHubProps) {
  const [projectName, setProjectName] = useState("");
  const [jobNumber, setJobNumber] = useState("");
  const [projectAddress, setProjectAddress] = useState("");

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!projectName || !jobNumber) {
      return;
    }

    await onCreateProject({ projectName, jobNumber, projectAddress });
    setProjectName("");
    setJobNumber("");
    setProjectAddress("");
  }

  return (
    <div className="min-h-screen px-6 py-8">
      <div className="mx-auto max-w-7xl">
        <header className="mb-10 flex items-center gap-4 border-b border-slate-800 pb-6">
          <div className="rounded-2xl bg-hydro-600 p-3 shadow-lg shadow-hydro-900/30">
            <Activity className="h-8 w-8 text-white" />
          </div>
          <div className="flex-1">
            <h1 className="text-3xl font-bold text-white">HydroAutoCA</h1>
            <p className="mt-1 text-slate-400">Production workspace for groundwater monitoring, plume mapping, and reporting.</p>
          </div>
          <UserMenu />
        </header>

        <div className="grid gap-6 lg:grid-cols-[1.6fr_1fr]">
          <Panel title="Projects" subtitle="Select a project to open the workspace, or create a new one.">
            <div className="space-y-3">
              {isLoading ? <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-6 text-sm text-slate-400">Loading projects...</div> : null}
              {!isLoading && projects.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-700 bg-slate-950/60 p-8 text-center text-slate-500">
                  No projects yet. Create one to initialize the workspace.
                </div>
              ) : null}
              {projects.map((project) => (
                <button
                  key={project.id}
                  type="button"
                  onClick={() => onOpenProject(project.id)}
                  className="flex w-full items-center justify-between rounded-xl border border-slate-800 bg-slate-950/70 px-4 py-4 text-left transition hover:border-hydro-500/60 hover:bg-slate-900"
                >
                  <div className="flex items-start gap-3">
                    <FolderOpen className="mt-1 h-5 w-5 text-hydro-500" />
                    <div>
                      <div className="font-semibold text-white">{project.projectName}</div>
                      <div className="mt-1 font-mono text-xs text-slate-500">
                        {project.jobNumber} · {project.wellCount} wells · {new Date(project.lastModified).toLocaleDateString()}
                      </div>
                    </div>
                  </div>
                  <ChevronRight className="h-5 w-5 text-slate-600" />
                </button>
              ))}
            </div>
          </Panel>

          <Panel title="New Project" subtitle="Set up a new site with default exhibit settings.">
            <form className="space-y-4" onSubmit={handleSubmit}>
              <label className="block">
                <span className="mb-1 block text-xs font-semibold uppercase tracking-[0.24em] text-slate-500">Project name</span>
                <input
                  value={projectName}
                  onChange={(event) => setProjectName(event.target.value)}
                  className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2.5 text-white outline-none ring-0 transition focus:border-hydro-500"
                  placeholder="Shell Station 123"
                />
              </label>
              <label className="block">
                <span className="mb-1 block text-xs font-semibold uppercase tracking-[0.24em] text-slate-500">Job number</span>
                <input
                  value={jobNumber}
                  onChange={(event) => setJobNumber(event.target.value)}
                  className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2.5 text-white outline-none transition focus:border-hydro-500"
                  placeholder="24-001"
                />
              </label>
              <label className="block">
                <span className="mb-1 block text-xs font-semibold uppercase tracking-[0.24em] text-slate-500">Address</span>
                <input
                  value={projectAddress}
                  onChange={(event) => setProjectAddress(event.target.value)}
                  className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2.5 text-white outline-none transition focus:border-hydro-500"
                  placeholder="1501 Mendocino Ave, Santa Rosa, CA"
                />
              </label>
              <button
                type="submit"
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-hydro-500 px-4 py-2.5 font-semibold text-white transition hover:bg-hydro-600"
              >
                <Plus className="h-4 w-4" />
                Create project
              </button>
            </form>
          </Panel>
        </div>
      </div>
    </div>
  );
}
