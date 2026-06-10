"""Database access — reads project/well/sample data from HydroAutoCA PostgreSQL.

Connection is configured via environment variable or explicit DSN argument.
No embedded credentials — the calling process must provide HYDROAUTOCA_DATABASE_URL.
"""
from __future__ import annotations

import os
from typing import Optional

import psycopg2
import psycopg2.extras

from .models import ProjectInfo, WellData

# Environment variable for database connection
_ENV_KEY = "HYDROAUTOCA_DATABASE_URL"


def _get_conn(dsn: Optional[str] = None):
    """Connect to the HydroAutoCA PostgreSQL database.

    Resolution order:
    1. Explicit dsn argument
    2. HYDROAUTOCA_DATABASE_URL environment variable
    """
    url = dsn or os.environ.get(_ENV_KEY)
    if not url:
        raise ConnectionError(
            f"No database connection configured. "
            f"Set {_ENV_KEY} environment variable or pass --dsn argument."
        )
    return psycopg2.connect(url, connect_timeout=10)


def load_project(project_id: str, dsn: Optional[str] = None) -> ProjectInfo:
    """Load project metadata."""
    sql = """
        SELECT "projectName", "projectAddress", "jobNumber", "exhibitDate",
               "sheet1Title", "sheet2Title", "sheet3Title",
               COALESCE("drawnBy", '') as "drawnBy",
               COALESCE("checkedBy", '') as "checkedBy"
        FROM "Project"
        WHERE id = %s
    """
    conn = _get_conn(dsn)
    try:
        with conn.cursor(cursor_factory=psycopg2.extras.RealDictCursor) as cur:
            cur.execute(sql, (project_id,))
            row = cur.fetchone()
    finally:
        conn.close()

    if not row:
        raise ValueError(f"Project {project_id} not found")

    return ProjectInfo(
        project_id=project_id,
        project_name=row["projectName"],
        project_address=row["projectAddress"] or "",
        job_number=row["jobNumber"],
        exhibit_date=row["exhibitDate"],
        sheet1_title=row["sheet1Title"],
        sheet2_title=row["sheet2Title"],
        sheet3_title=row["sheet3Title"],
        drawn_by=row["drawnBy"],
        checked_by=row["checkedBy"],
    )


def load_wells(project_id: str, event_date: str, dsn: Optional[str] = None) -> list[WellData]:
    """Load wells with sample data for an explicit event date."""
    sql = """
        SELECT w.id, w.name, w.lat, w.lon, w."surveyedEasting", w."surveyedNorthing",
               w."geometrySrid", w."geometrySource", w.toc, w.dtw, w.elevation,
               s."sampleDate" as sample_date,
               s.elev,
               COALESCE(s.benzene, 0) as benzene,
               COALESCE(s.mtbe, 0) as mtbe,
               COALESCE(s.toluene, 0) as toluene,
               COALESCE(s.xylene, 0) as xylene,
               COALESCE(s.nitrate, 0) as nitrate,
               COALESCE(s.pce, 0) as pce,
               COALESCE(s."tphG", 0) as tph_g
        FROM "Well" w
        JOIN LATERAL (
            SELECT "sampleDate", elev, benzene, mtbe, toluene, xylene, nitrate, pce, "tphG"
            FROM "SampleEvent"
            WHERE "wellId" = w.id
              AND "sampleDate"::date = %s::date
            ORDER BY "sampleDate" DESC, id DESC
            LIMIT 1
        ) s ON true
        WHERE w."projectId" = %s
        ORDER BY w.name
    """
    conn = _get_conn(dsn)
    try:
        with conn.cursor(cursor_factory=psycopg2.extras.RealDictCursor) as cur:
            cur.execute(sql, (event_date, project_id))
            rows = cur.fetchall()
    finally:
        conn.close()

    return [
        WellData(
            id=r["id"], name=r["name"],
            lat=float(r["lat"]), lon=float(r["lon"]),
            surveyed_easting=float(r["surveyedEasting"]) if r["surveyedEasting"] is not None else None,
            surveyed_northing=float(r["surveyedNorthing"]) if r["surveyedNorthing"] is not None else None,
            geometry_srid=int(r["geometrySrid"]) if r["geometrySrid"] is not None else None,
            geometry_source=r["geometrySource"],
            toc=float(r["toc"]), dtw=float(r["dtw"]),
            elevation=float(r["elev"]),
            benzene=float(r["benzene"]), mtbe=float(r["mtbe"]),
            toluene=float(r["toluene"]), xylene=float(r["xylene"]),
            nitrate=float(r["nitrate"]),
            pce=float(r["pce"]),
            tph_g=float(r["tph_g"]),
            sample_date=r["sample_date"].date().isoformat() if r["sample_date"] is not None else None,
        )
        for r in rows
    ]
