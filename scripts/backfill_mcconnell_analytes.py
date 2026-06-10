#!/home/rtoony/ai-env/bin/python
from __future__ import annotations

import importlib.util
import json
import subprocess
import sys
from pathlib import Path
from typing import Any


PROJECT_ID = "cmmpqvqak002yo001whiemx0i"
API_BASE = "http://127.0.0.1:3001/api"
CONTAINER = "hydroautoca-backend"
IMPORTER_PATH = Path("/home/rtoony/projects/HydroAutoCA/scripts/import_mcconnell_from_safeshare.py")

HEADERS = {
    "Content-Type": "application/json",
    "x-user-email": "engineer@hydroautoca.local",
    "x-user-name": "HydroAuto Engineer",
    "x-organization-name": "HydroAutoCA",
}


def load_importer():
    spec = importlib.util.spec_from_file_location("mcconnell_importer", IMPORTER_PATH)
    if spec is None or spec.loader is None:
        raise RuntimeError(f"Unable to load importer from {IMPORTER_PATH}")
    module = importlib.util.module_from_spec(spec)
    sys.modules[spec.name] = module
    spec.loader.exec_module(module)
    return module


def api_request(method: str, path: str, payload: dict[str, Any] | None = None) -> Any:
    url = f"{API_BASE.rstrip('/')}/{path.lstrip('/')}"
    node_script = """
const url = process.argv[1];
const method = process.argv[2];
const headers = JSON.parse(process.argv[3]);
const payload = process.argv[4] === "__NONE__" ? undefined : process.argv[4];
fetch(url, {
  method,
  headers,
  body: payload,
}).then(async (response) => {
  const text = await response.text();
  if (!response.ok) {
    console.error(text);
    process.exit(1);
  }
  process.stdout.write(text);
}).catch((error) => {
  console.error(String(error));
  process.exit(1);
});
""".strip()

    result = subprocess.run(
        [
            "docker", "exec", CONTAINER, "node", "-e", node_script,
            url,
            method,
            json.dumps(HEADERS),
            json.dumps(payload) if payload is not None else "__NONE__",
        ],
        check=True,
        capture_output=True,
        text=True,
    )
    return json.loads(result.stdout)


def main() -> int:
    importer = load_importer()
    records = importer.parse_elevation_records()
    records = importer.parse_analytical_records(records)
    project = api_request("GET", f"/projects/{PROJECT_ID}")

    sample_ids: dict[tuple[str, str], str] = {}
    for well in project["wells"]:
        for sample in well["historical"]:
            sample_ids[(well["name"], sample["date"])] = sample["id"]

    updated = 0
    missing_matches: list[dict[str, str]] = []
    untouched = 0

    for (well_name, sample_date), record in sorted(records.items()):
        sample_id = sample_ids.get((well_name, sample_date))
        if sample_id is None:
            missing_matches.append({"well": well_name, "sampleDate": sample_date})
            continue

        payload = {
            "pce": record.pce if record.pce is not None else 0,
            "tphG": record.tph_g if record.tph_g is not None else 0,
        }
        if payload["pce"] == 0 and payload["tphG"] == 0:
            untouched += 1
        api_request("PATCH", f"/wells/samples/{sample_id}", payload)
        updated += 1

    print(json.dumps({
        "projectId": PROJECT_ID,
        "updatedSamples": updated,
        "zeroValuedSamplesPatched": untouched,
        "missingMatches": missing_matches,
    }, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
