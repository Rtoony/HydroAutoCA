import { useEffect, useMemo, useState } from "react";

import type { CsvPreviewResult } from "@/types/domain";

export function useCsvPreview(file: File | null) {
  const [preview, setPreview] = useState<CsvPreviewResult>({ headers: [], previewRows: [] });
  const worker = useMemo(
    () => (typeof Worker !== "undefined" ? new Worker(new URL("../workers/csvPreview.worker.ts", import.meta.url), { type: "module" }) : null),
    [],
  );

  useEffect(() => {
    if (!worker || !file) {
      setPreview({ headers: [], previewRows: [] });
      return;
    }

    worker.onmessage = (event: MessageEvent<CsvPreviewResult>) => setPreview(event.data);
    worker.postMessage(file);

    return () => {
      worker.onmessage = null;
    };
  }, [file, worker]);

  useEffect(() => () => worker?.terminate(), [worker]);

  return preview;
}
