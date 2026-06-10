#!/usr/bin/env python3
from __future__ import annotations

import json
import os
from dataclasses import dataclass
from typing import Any
from urllib import error, request

from pyproj import Transformer


PROJECT_ID = "cmmpqvqak002yo001whiemx0i"
API_BASE = os.environ.get("HYDROAUTOCA_API_BASE", "http://127.0.0.1:3001/api")
HEADERS = {
    "Content-Type": "application/json",
    "x-user-email": os.environ.get("HYDROAUTOCA_USER_EMAIL", "engineer@hydroautoca.local"),
    "x-user-name": os.environ.get("HYDROAUTOCA_USER_NAME", "HydroAuto Engineer"),
    "x-organization-name": os.environ.get("HYDROAUTOCA_ORGANIZATION", "HydroAutoCA"),
}


@dataclass(frozen=True)
class SurveyPoint:
    name: str
    easting: float
    northing: float
    toc: float


SURVEY_POINTS = (
    SurveyPoint("MW-1", 6312158.05, 1991650.42, 140.52),
    SurveyPoint("MW-2", 6312122.03, 1991570.46, 138.27),
    SurveyPoint("MW-3", 6311986.29, 1991558.01, 134.99),
    SurveyPoint("MW-4", 6311963.21, 1991650.42, 134.40),
    SurveyPoint("MW-5", 6312064.94, 1991529.43, 136.10),
    SurveyPoint("MW-6", 6312109.55, 1991623.66, 138.21),
    SurveyPoint("MW-18", 6312303.23, 1991579.63, 140.37),
)


def api_request(method: str, path: str, payload: dict[str, Any] | None = None) -> Any:
    url = f"{API_BASE.rstrip('/')}/{path.lstrip('/')}"
    body = json.dumps(payload).encode("utf-8") if payload is not None else None
    req = request.Request(url, data=body, method=method)
    for key, value in HEADERS.items():
        req.add_header(key, value)

    try:
        with request.urlopen(req) as response:
            return json.loads(response.read().decode("utf-8"))
    except error.HTTPError as exc:
        detail = exc.read().decode("utf-8", errors="replace")
        raise RuntimeError(f"{method} {url} failed: {exc.code} {detail}") from exc


def main() -> int:
    project = api_request("GET", f"/projects/{PROJECT_ID}")
    wells_by_name = {well["name"]: well for well in project["wells"]}

    transformer = Transformer.from_crs("EPSG:2226", "EPSG:4326", always_xy=True)
    updates: list[dict[str, Any]] = []

    for point in SURVEY_POINTS:
        existing = wells_by_name.get(point.name)
        if existing is None:
            raise RuntimeError(f"Well {point.name} not found in project {PROJECT_ID}")

        lon, lat = transformer.transform(point.easting, point.northing)
        payload = {
            "lat": round(lat, 8),
            "lon": round(lon, 8),
            "surveyedEasting": point.easting,
            "surveyedNorthing": point.northing,
            "geometrySrid": 2226,
            "geometrySource": "SURVEY_PDF_2025_04_01",
            "toc": point.toc,
            "dtw": existing["toc"] - existing["elevation"],
        }
        updated = api_request("PATCH", f"/wells/{existing['id']}", payload)
        updates.append(
            {
                "name": point.name,
                "wellId": existing["id"],
                "lat": updated["lat"],
                "lon": updated["lon"],
                "surveyedEasting": updated.get("surveyedEasting"),
                "surveyedNorthing": updated.get("surveyedNorthing"),
                "geometrySrid": updated.get("geometrySrid"),
                "geometrySource": updated.get("geometrySource"),
                "toc": updated["toc"],
                "dtw": updated["dtw"],
                "source": {
                    "coordinateSystem": "EPSG:2226",
                    "easting": point.easting,
                    "northing": point.northing,
                    "surveyDate": "2025-04-01",
                    "surveyDocument": "SURVEY_2650_01_20250401_MW3_MW6.pdf",
                },
            }
        )

    api_request(
        "PATCH",
        f"/projects/{PROJECT_ID}",
        {
            "coordinateSystem": "NAD83 / California zone 2 (ftUS)",
            "targetSrid": 2226,
        },
    )

    print(
        json.dumps(
            {
                "projectId": PROJECT_ID,
                "surveyCoordinateUpdate": "complete",
                "updatedWellCount": len(updates),
                "coordinateBasis": "surveyed_ca_zone_2_from_pdf",
                "surveyDocument": "SURVEY_2650_01_20250401_MW3_MW6.pdf",
                "updates": updates,
            },
            indent=2,
        )
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
