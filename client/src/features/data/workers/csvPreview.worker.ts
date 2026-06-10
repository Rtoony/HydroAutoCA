/// <reference lib="webworker" />
import Papa from "papaparse";

self.onmessage = (event: MessageEvent<File>) => {
  Papa.parse<string[]>(event.data, {
    preview: 5,
    skipEmptyLines: true,
    complete: (results) => {
      const rows = results.data;
      const [headers = [], ...previewRows] = rows;
      self.postMessage({ headers, previewRows });
    },
  });
};

export {};
