import { Building2, CalendarDays, FileSpreadsheet, MapPin, Pencil } from "lucide-react";
import { useEffect, useState } from "react";

import { Panel } from "@/components/Panel";
import { api } from "@/lib/api";
import type { Project, ProjectInfo } from "@/types/domain";

interface ProjectOverviewProps {
  project: Project;
  draftInfo: ProjectInfo;
  onInfoChange: (field: keyof ProjectInfo, value: string) => void;
  onSave: () => Promise<void>;
  isSaving: boolean;
}

interface OrgBranding {
  logoUrl?: string | null;
  address?: string | null;
  cityStateZip?: string | null;
  phone?: string | null;
  website?: string | null;
}

function getDateRange(project: Project): string {
  const allDates = project.wells.flatMap((w) => w.historical.map((h) => h.date)).sort();
  if (allDates.length === 0) return "No sampling data";
  return `${allDates[0]} to ${allDates[allDates.length - 1]}`;
}

function getTotalSamples(project: Project): number {
  return project.wells.reduce((sum, w) => sum + w.historical.length, 0);
}

export function ProjectOverview({ project, draftInfo, onInfoChange, onSave, isSaving }: ProjectOverviewProps) {
  const [branding, setBranding] = useState<OrgBranding>({});
  const [brandingLoaded, setBrandingLoaded] = useState(false);
  const [brandingSaving, setBrandingSaving] = useState(false);

  const [orgId, setOrgId] = useState<string | null>(null);

  useEffect(() => {
    api.get("/session").then((res) => {
      const id = res.data?.user?.organizationId;
      if (id) {
        setOrgId(id);
        return api.get(`/organizations/${id}`);
      }
    }).then((res) => {
      if (res) {
        setBranding(res.data.branding ?? {});
      }
      setBrandingLoaded(true);
    }).catch(() => setBrandingLoaded(true));
  }, []);

  async function saveBranding() {
    if (!orgId) return;
    setBrandingSaving(true);
    try {
      await api.patch(`/organizations/${orgId}/branding`, branding);
    } finally {
      setBrandingSaving(false);
    }
  }

  return (
    <div className="grid gap-6 xl:grid-cols-[1.2fr_0.8fr]">
      <div className="space-y-6">
        <Panel title="Project Metadata" subtitle="Core project details used in title blocks and exhibit headers.">
          <div className="grid gap-4 md:grid-cols-2">
            {(
              [
                ["projectName", "Project Name"],
                ["projectAddress", "Site Address"],
                ["clientName", "Client Name"],
                ["siteName", "Site Name"],
                ["jobNumber", "Job Number"],
                ["date", "Exhibit Date"],
                ["sheet1Title", "Sheet 1 Title"],
                ["sheet2Title", "Sheet 2 Title"],
                ["sheet3Title", "Sheet 3 Title"],
                ["drawnBy", "Drawn By"],
                ["checkedBy", "Checked By"],
              ] as Array<[keyof ProjectInfo, string]>
            ).map(([field, label]) => (
              <label key={field} className="block">
                <span className="mb-1 block text-xs font-semibold uppercase tracking-[0.24em] text-slate-500">{label}</span>
                <input
                  value={draftInfo[field] ?? ""}
                  onChange={(event) => onInfoChange(field, event.target.value)}
                  className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2.5 text-white outline-none transition focus:border-hydro-500"
                />
              </label>
            ))}
          </div>
          <div className="mt-5">
            <button
              type="button"
              onClick={() => void onSave()}
              disabled={isSaving}
              className="inline-flex items-center gap-2 rounded-xl bg-hydro-500 px-4 py-2.5 font-semibold text-white transition hover:bg-hydro-600 disabled:opacity-50"
            >
              <Pencil className="h-4 w-4" />
              {isSaving ? "Saving..." : "Save metadata"}
            </button>
          </div>
        </Panel>

        {brandingLoaded ? (
          <Panel title="Organization Branding" subtitle="Consultant identity shown in title blocks on all exhibits.">
            <div className="grid gap-4 md:grid-cols-2">
              {(
                [
                  ["address", "Street Address"],
                  ["cityStateZip", "City, State ZIP"],
                  ["phone", "Phone"],
                  ["website", "Website"],
                ] as Array<[keyof OrgBranding, string]>
              ).map(([field, label]) => (
                <label key={field} className="block">
                  <span className="mb-1 block text-xs font-semibold uppercase tracking-[0.24em] text-slate-500">{label}</span>
                  <input
                    value={branding[field] ?? ""}
                    onChange={(event) => setBranding((current) => ({ ...current, [field]: event.target.value }))}
                    className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2.5 text-white outline-none transition focus:border-hydro-500"
                  />
                </label>
              ))}
            </div>
            <div className="mt-5">
              <button
                type="button"
                onClick={() => void saveBranding()}
                disabled={brandingSaving}
                className="inline-flex items-center gap-2 rounded-xl border border-slate-700 px-4 py-2.5 font-semibold text-white transition hover:border-hydro-500 disabled:opacity-50"
              >
                {brandingSaving ? "Saving..." : "Update branding"}
              </button>
            </div>
          </Panel>
        ) : null}
      </div>

      <div className="space-y-6">
        <Panel title="Project Summary" subtitle="Current state of the project and its data.">
          <div className="space-y-4 text-sm text-slate-300">
            <div className="flex items-center gap-3">
              <Building2 className="h-4 w-4 shrink-0 text-hydro-500" />
              <span className="font-medium text-white">{project.info.projectName}</span>
            </div>
            <div className="flex items-center gap-3">
              <MapPin className="h-4 w-4 shrink-0 text-hydro-500" />
              <span>{project.info.projectAddress || "No address set"}</span>
            </div>
            <div className="flex items-center gap-3">
              <FileSpreadsheet className="h-4 w-4 shrink-0 text-hydro-500" />
              <span>{project.wells.length} wells, {getTotalSamples(project)} total samples</span>
            </div>
            <div className="flex items-center gap-3">
              <CalendarDays className="h-4 w-4 shrink-0 text-hydro-500" />
              <span>{getDateRange(project)}</span>
            </div>
          </div>
        </Panel>

        <Panel title="Quick Reference" subtitle="Key identifiers for this project.">
          <dl className="space-y-3 text-sm">
            <div className="flex items-center justify-between gap-4">
              <dt className="text-slate-400">Job number</dt>
              <dd className="font-mono font-medium text-white">{project.info.jobNumber}</dd>
            </div>
            <div className="flex items-center justify-between gap-4">
              <dt className="text-slate-400">Exhibit date</dt>
              <dd className="font-medium text-white">{project.info.date || "Not set"}</dd>
            </div>
            <div className="flex items-center justify-between gap-4">
              <dt className="text-slate-400">Drawn / Checked</dt>
              <dd className="font-medium text-white">{project.info.drawnBy || "—"} / {project.info.checkedBy || "—"}</dd>
            </div>
            <div className="flex items-center justify-between gap-4">
              <dt className="text-slate-400">Last modified</dt>
              <dd className="font-medium text-white">{new Date(project.lastModified).toLocaleString()}</dd>
            </div>
          </dl>
        </Panel>
      </div>
    </div>
  );
}
