#!/home/rtoony/ai-env/bin/python
from __future__ import annotations

import json
import math
import subprocess
import sys
import xml.etree.ElementTree as ET
from collections import defaultdict
from dataclasses import dataclass, field
from datetime import date, datetime, timedelta
from pathlib import Path
from typing import Any
from zipfile import ZipFile


SITE_CENTER_LAT = 38.62757
SITE_CENTER_LON = -122.87347
PROJECT_ID = "cmmpqvqak002yo001whiemx0i"
API_BASE = "https://hydro.roonytoony.dev/api"
FOLDER = Path("/mnt/safeshare-share/McConnell")

ELEVATION_FILE = FOLDER / "2650.01 Q1 2026 Historical Groundwater Elevation and Flow Data.xlsx"
ANALYTICAL_FILE = FOLDER / "2650.01 Q1 2026 Historical Groundwater Analytical Results.xlsx"

NS = {
    "a": "http://schemas.openxmlformats.org/spreadsheetml/2006/main",
    "r": "http://schemas.openxmlformats.org/officeDocument/2006/relationships",
}

HEADERS = {
    "Content-Type": "application/json",
    "x-user-email": "engineer@hydroautoca.local",
    "x-user-name": "HydroAuto Engineer",
    "x-organization-name": "HydroAutoCA",
}


@dataclass
class SampleRecord:
    well_name: str
    sample_date: str
    toc: float | None = None
    dtw: float | None = None
    elevation: float | None = None
    benzene: float | None = None
    mtbe: float | None = None
    toluene: float | None = None
    xylene: float | None = None
    nitrate: float | None = None
    pce: float | None = None
    tph_g: float | None = None


@dataclass
class WellBundle:
    name: str
    lat: float
    lon: float
    samples: list[SampleRecord] = field(default_factory=list)


def excel_serial_to_iso(value: str) -> str:
    serial = int(float(value))
    base = date(1899, 12, 30)
    return (base + timedelta(days=serial)).isoformat()


def parse_float(value: str | None) -> float | None:
    if value is None:
        return None
    stripped = value.strip()
    if not stripped or stripped in {"-", "--"}:
        return None
    stripped = stripped.replace(",", "")
    if stripped.startswith("<"):
        stripped = stripped[1:].strip()
    stripped = stripped.replace("  2", "").replace(" 2", "")
    parts = stripped.split()
    if not parts:
        return None
    try:
        return float(parts[0])
    except ValueError:
        return None


def read_sheet_rows(path: Path, worksheet_target: str) -> list[list[tuple[str, str]]]:
    with ZipFile(path) as zf:
        shared_strings: list[str] = []
        if "xl/sharedStrings.xml" in zf.namelist():
            root = ET.fromstring(zf.read("xl/sharedStrings.xml"))
            for si in root.findall("a:si", NS):
                shared_strings.append("".join(node.text or "" for node in si.findall(".//a:t", NS)))

        root = ET.fromstring(zf.read(worksheet_target))
        rows: list[list[tuple[str, str]]] = []
        for row in root.findall(".//a:sheetData/a:row", NS):
            cells: list[tuple[str, str]] = []
            for cell in row.findall("a:c", NS):
                ref = cell.attrib.get("r", "")
                cell_type = cell.attrib.get("t")
                value_node = cell.find("a:v", NS)
                if cell_type == "s" and value_node is not None:
                    value = shared_strings[int(value_node.text)]
                elif cell_type == "inlineStr":
                    value = "".join(node.text or "" for node in cell.findall(".//a:t", NS))
                else:
                    value = value_node.text if value_node is not None else ""
                cells.append((ref, value))
            rows.append(cells)
        return rows


def workbook_sheet_target(path: Path, sheet_name: str) -> str:
    with ZipFile(path) as zf:
        workbook = ET.fromstring(zf.read("xl/workbook.xml"))
        rels = ET.fromstring(zf.read("xl/_rels/workbook.xml.rels"))
        rel_map = {rel.attrib["Id"]: rel.attrib["Target"] for rel in rels}
        sheets = workbook.find("a:sheets", NS)
        assert sheets is not None
        for sheet in sheets:
            if sheet.attrib["name"] == sheet_name:
                rel_id = sheet.attrib["{http://schemas.openxmlformats.org/officeDocument/2006/relationships}id"]
                return "xl/" + rel_map[rel_id]
    raise ValueError(f"Sheet {sheet_name!r} not found in {path}")


def parse_elevation_records() -> dict[tuple[str, str], SampleRecord]:
    target = workbook_sheet_target(ELEVATION_FILE, "Historic GWE Data")
    rows = read_sheet_rows(ELEVATION_FILE, target)
    records: dict[tuple[str, str], SampleRecord] = {}
    current_date: str | None = None

    for row in rows[2:]:
        data = {ref[:1]: value for ref, value in row}
        well_name = data.get("B", "").strip()
        if not well_name:
            continue
        if data.get("A", "").strip():
            current_date = excel_serial_to_iso(data["A"])
        if not current_date:
            continue
        key = (well_name, current_date)
        records[key] = SampleRecord(
            well_name=well_name,
            sample_date=current_date,
            toc=parse_float(data.get("C")),
            dtw=parse_float(data.get("E") or data.get("F")),
            elevation=parse_float(data.get("H") or data.get("M")),
        )
    return records


def parse_analytical_records(existing: dict[tuple[str, str], SampleRecord]) -> dict[tuple[str, str], SampleRecord]:
    target = workbook_sheet_target(ANALYTICAL_FILE, "Historical Groundwater")
    rows = read_sheet_rows(ANALYTICAL_FILE, target)
    current_well: str | None = None

    for row in rows[3:]:
        data = {ref[:1]: value for ref, value in row}
        if data.get("A", "").strip():
            current_well = data["A"].strip()
        if current_well and not current_well.startswith("MW-"):
            current_well = None
        if not current_well:
            continue
        raw_date = data.get("B", "").strip()
        if not raw_date:
            continue
        sample_date = excel_serial_to_iso(raw_date)
        key = (current_well, sample_date)
        record = existing.get(key)
        if record is None:
            record = SampleRecord(well_name=current_well, sample_date=sample_date)
            existing[key] = record

        record.toc = record.toc if record.toc is not None else parse_float(data.get("C"))
        record.dtw = record.dtw if record.dtw is not None else parse_float(data.get("E") or data.get("F"))
        record.elevation = record.elevation if record.elevation is not None else parse_float(data.get("H"))
        record.tph_g = parse_float(data.get("J"))
        record.benzene = parse_float(data.get("K"))
        record.toluene = parse_float(data.get("L"))
        record.xylene = parse_float(data.get("N"))
        record.mtbe = parse_float(data.get("O"))
        record.pce = parse_float(data.get("S"))

    return existing


def provisional_coordinates(names: list[str]) -> dict[str, tuple[float, float]]:
    ordered = sorted(names, key=lambda value: (len(value), value))
    radius_m = 35.0
    lat_scale = 1 / 111_320
    lon_scale = 1 / (111_320 * math.cos(math.radians(SITE_CENTER_LAT)))
    result: dict[str, tuple[float, float]] = {}
    for index, name in enumerate(ordered):
        angle = (2 * math.pi * index) / max(len(ordered), 1)
        north_m = math.cos(angle) * radius_m
        east_m = math.sin(angle) * radius_m
        result[name] = (
            SITE_CENTER_LAT + north_m * lat_scale,
            SITE_CENTER_LON + east_m * lon_scale,
        )
    return result


def api_request(method: str, path: str, payload: dict[str, Any] | None = None) -> Any:
    url = f"{API_BASE.rstrip('/')}/{path.lstrip('/')}"
    command = ["curl", "-sS", "-X", method]
    for key, value in HEADERS.items():
        command.extend(["-H", f"{key}: {value}"])
    if payload is not None:
        command.extend(["-d", json.dumps(payload)])
    command.append(url)
    result = subprocess.run(command, check=True, capture_output=True, text=True)
    return json.loads(result.stdout)


def update_project_metadata() -> None:
    api_request(
        "PATCH",
        f"/projects/{PROJECT_ID}",
        {
            "projectName": "McConnell Test Project",
            "projectAddress": "1395 Healdsburg Ave, Healdsburg, CA 95448",
            "jobNumber": "2650.01",
            "drawnBy": "AI",
            "checkedBy": "RG",
            "sheet1Title": "POTENTIOMETRIC SURFACE MAP",
            "sheet2Title": "ISO-CONCENTRATION MAP",
            "sheet3Title": "HYDROGRAPH - HISTORICAL TRENDS",
        },
    )


def import_project() -> None:
    records = parse_elevation_records()
    records = parse_analytical_records(records)
    grouped: dict[str, list[SampleRecord]] = defaultdict(list)
    for record in records.values():
        grouped[record.well_name].append(record)

    coords = provisional_coordinates(list(grouped.keys()))
    project = api_request("GET", f"/projects/{PROJECT_ID}")
    existing_names = {well["name"] for well in project.get("wells", [])}

    created = 0
    samples_created = 0

    for well_name, samples in sorted(grouped.items()):
        samples.sort(key=lambda row: row.sample_date)
        latest = samples[-1]
        lat, lon = coords[well_name]

        if well_name in existing_names:
            continue

        create_payload = {
            "name": well_name,
            "lat": round(lat, 8),
            "lon": round(lon, 8),
            "toc": latest.toc if latest.toc is not None else 0,
            "dtw": latest.dtw if latest.dtw is not None else 0,
            "lastSampleDate": latest.sample_date,
            "nitrate": latest.nitrate if latest.nitrate is not None else 0,
            "benzene": latest.benzene if latest.benzene is not None else 0,
            "mtbe": latest.mtbe if latest.mtbe is not None else 0,
            "toluene": latest.toluene if latest.toluene is not None else 0,
            "xylene": latest.xylene if latest.xylene is not None else 0,
            "pce": latest.pce if latest.pce is not None else 0,
            "tphG": latest.tph_g if latest.tph_g is not None else 0,
        }
        well = api_request("POST", f"/projects/{PROJECT_ID}/wells", create_payload)
        created += 1

        historical = samples[:-1]
        for sample in historical:
            if sample.elevation is None:
                continue
            sample_payload = {
                "date": sample.sample_date,
                "elev": sample.elevation,
                "nitrate": sample.nitrate if sample.nitrate is not None else 0,
                "benzene": sample.benzene if sample.benzene is not None else 0,
                "mtbe": sample.mtbe if sample.mtbe is not None else 0,
                "toluene": sample.toluene if sample.toluene is not None else 0,
                "xylene": sample.xylene if sample.xylene is not None else 0,
                "pce": sample.pce if sample.pce is not None else 0,
                "tphG": sample.tph_g if sample.tph_g is not None else 0,
            }
            api_request("POST", f"/wells/{well['id']}/samples", sample_payload)
            samples_created += 1

    print(
        json.dumps(
            {
                "project_id": PROJECT_ID,
                "wells_created": created,
                "historical_samples_created": samples_created,
                "coordinate_basis": "provisional_site_center_offsets",
                "site_center": {"lat": SITE_CENTER_LAT, "lon": SITE_CENTER_LON},
            },
            indent=2,
        )
    )


def main() -> int:
    update_project_metadata()
    import_project()
    return 0


if __name__ == "__main__":
    try:
        raise SystemExit(main())
    except subprocess.CalledProcessError as exc:
        print(exc.stderr or exc.stdout, file=sys.stderr)
        raise
