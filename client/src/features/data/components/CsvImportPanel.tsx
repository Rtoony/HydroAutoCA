import { AlertTriangle, Upload } from "lucide-react";
import { useMemo, useState } from "react";

import { Panel } from "@/components/Panel";
import { useCsvPreview } from "../hooks/useCsvPreview";
import type { CsvMapping, ImportValidationIssue } from "@/types/domain";

const numericFields = ["lat", "lon", "toc", "dtw", "nitrate", "benzene", "mtbe", "toluene", "xylene"] as const;

const defaultMapping: CsvMapping = {
  wellId: "",
  lat: "",
  lon: "",
  toc: "",
  dtw: "",
  date: "",
  nitrate: "",
  benzene: "",
  mtbe: "",
  toluene: "",
  xylene: "",
};

export function CsvImportPanel() {
  const [file, setFile] = useState<File | null>(null);
  const [mapping, setMapping] = useState<CsvMapping>(defaultMapping);
  const preview = useCsvPreview(file);

  const issues = useMemo<ImportValidationIssue[]>(() => {
    if (!preview.headers.length || !preview.previewRows.length) {
      return [];
    }

    return numericFields.flatMap((field) => {
      const column = mapping[field];
      if (!column) {
        return [];
      }
      const index = preview.headers.indexOf(column);
      if (index < 0) {
        return [];
      }

      const invalid = preview.previewRows.find((row) => {
        const value = row[index];
        return value && Number.isNaN(Number(value));
      });

      return invalid
        ? [
            {
              field,
              message: `Mapped column "${column}" contains non-numeric sample "${invalid[index]}".`,
            },
          ]
        : [];
    });
  }, [mapping, preview.headers, preview.previewRows]);

  return (
    <Panel title="CSV Preview" subtitle="Upload a CSV to preview columns and validate data before importing.">
      <div className="space-y-5">
        <label className="flex cursor-pointer items-center justify-center rounded-2xl border border-dashed border-slate-700 bg-slate-950/70 px-4 py-10 text-center transition hover:border-hydro-500">
          <input type="file" accept=".csv" className="hidden" onChange={(event) => setFile(event.target.files?.[0] ?? null)} />
          <div>
            <Upload className="mx-auto h-10 w-10 text-hydro-500" />
            <div className="mt-3 font-medium text-white">{file ? file.name : "Choose CSV to preview"}</div>
            <div className="mt-1 text-sm text-slate-500">Map ID, coordinates, and chemistry columns before server-side import.</div>
          </div>
        </label>

        {preview.headers.length > 0 ? (
          <div className="grid gap-4 xl:grid-cols-[1.2fr_0.8fr]">
            <div className="overflow-x-auto rounded-xl border border-slate-800 bg-slate-950/60 p-4">
              <div className="mb-3 font-mono text-xs uppercase tracking-[0.24em] text-slate-500">Preview</div>
              <table className="min-w-full text-left text-xs text-slate-300">
                <thead>
                  <tr className="border-b border-slate-800 text-slate-500">
                    {preview.headers.map((header) => (
                      <th key={header} className="pb-2 pr-4">{header}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {preview.previewRows.map((row, index) => (
                    <tr key={index} className="border-b border-slate-900/60">
                      {row.map((cell, cellIndex) => (
                        <td key={`${index}-${cellIndex}`} className="py-2 pr-4">{cell}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="space-y-4 rounded-xl border border-slate-800 bg-slate-950/60 p-4">
              <div className="font-mono text-xs uppercase tracking-[0.24em] text-slate-500">Column Mapping</div>
              {Object.keys(defaultMapping).map((key) => (
                <label key={key} className="block">
                  <span className="mb-1 block text-xs font-semibold uppercase tracking-[0.18em] text-slate-500">{key}</span>
                  <select
                    value={mapping[key as keyof CsvMapping] ?? ""}
                    onChange={(event) => setMapping((current) => ({ ...current, [key]: event.target.value }))}
                    className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-white"
                  >
                    <option value="">Unmapped</option>
                    {preview.headers.map((header) => (
                      <option key={header} value={header}>
                        {header}
                      </option>
                    ))}
                  </select>
                </label>
              ))}
            </div>
          </div>
        ) : null}

        {issues.length > 0 ? (
          <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 text-sm text-amber-100">
            <div className="mb-2 flex items-center gap-2 font-semibold">
              <AlertTriangle className="h-4 w-4" />
              Mapping warnings
            </div>
            <ul className="space-y-1">
              {issues.map((issue) => (
                <li key={`${issue.field}-${issue.message}`}>{issue.message}</li>
              ))}
            </ul>
          </div>
        ) : null}
      </div>
    </Panel>
  );
}
