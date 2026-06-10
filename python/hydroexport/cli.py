#!/home/rtoony/ai-env/bin/python
"""CLI entrypoint for HydroAutoCA exhibit export pipeline.

Database connection: set HYDROAUTOCA_DATABASE_URL or pass --dsn.
"""
from __future__ import annotations

import argparse
import json
import os
import sys
from pathlib import Path

from .db import load_project, load_wells
from .gis import project_wells
from .layout import compute_sheet_layout
from .models import (
    ChartLayerConfig,
    ChartSpec,
    ContourLabelConfig,
    ExhibitSpec,
    ExhibitType,
    InterpretationConfig,
    LayerConfig,
    OrgBranding,
    SheetSize,
    SurfaceParameter,
)
from .renderer_dxf import render_dxf
from .renderer_pdf import render_pdf
from .renderer_tvc import render_tvc
from .templates import resolve_title_block


def load_interpretation_config() -> InterpretationConfig:
    raw = os.environ.get("HYDROAUTOCA_INTERPRETATION_CONFIG_JSON")
    if not raw:
        return InterpretationConfig()

    data = json.loads(raw)
    contour_labels = data.get("contourLabels") or {}
    return InterpretationConfig(
        clip_buffer_ft=float(data.get("clipBufferFeet", 0) or 0),
        simplify_tolerance_ft=float(data.get("simplifyToleranceFeet", 0) or 0),
        contour_labels=ContourLabelConfig(
            mode=str(contour_labels.get("mode", "auto") or "auto"),
            suppressed_levels=[
                float(level)
                for level in contour_labels.get("suppressedLevels", []) or []
            ],
        ),
    )


def load_org_branding() -> OrgBranding | None:
    """Parse HYDROAUTOCA_ORG_BRANDING_JSON into an OrgBranding, if present."""
    raw = os.environ.get("HYDROAUTOCA_ORG_BRANDING_JSON")
    if not raw:
        return None

    data = json.loads(raw)
    return OrgBranding(
        name=data.get("name", ""),
        logo_url=data.get("logoUrl"),
        address=data.get("address"),
        city_state_zip=data.get("cityStateZip"),
        phone=data.get("phone"),
        website=data.get("website"),
    )


def build_spec(args) -> ExhibitSpec:
    """Build an ExhibitSpec from CLI arguments."""
    param_map = {
        "elevation": SurfaceParameter.ELEVATION,
        "benzene": SurfaceParameter.BENZENE,
        "mtbe": SurfaceParameter.MTBE,
        "toluene": SurfaceParameter.TOLUENE,
        "xylene": SurfaceParameter.XYLENE,
        "nitrate": SurfaceParameter.NITRATE,
        "pce": SurfaceParameter.PCE,
        "tph_g": SurfaceParameter.TPH_G,
    }
    sheet_map = {
        "letter_portrait": SheetSize.LETTER_PORTRAIT,
        "letter_landscape": SheetSize.LETTER_LANDSCAPE,
        "tabloid_landscape": SheetSize.TABLOID_LANDSCAPE,
    }

    param = param_map.get(args.parameter, SurfaceParameter.ELEVATION)
    exhibit_type = (
        ExhibitType.POTENTIOMETRIC if param == SurfaceParameter.ELEVATION
        else ExhibitType.ISOCONCENTRATION
    )

    return ExhibitSpec(
        project_id=args.project_id,
        exhibit_type=exhibit_type,
        surface_parameter=param,
        selected_event_date=args.event_date,
        interpretation_boundary=json.loads(os.environ["HYDROAUTOCA_INTERPRETATION_BOUNDARY_JSON"])
        if os.environ.get("HYDROAUTOCA_INTERPRETATION_BOUNDARY_JSON")
        else None,
        interpretation_config=load_interpretation_config(),
        sheet_size=sheet_map.get(args.sheet_size, SheetSize.LETTER_PORTRAIT),
        target_srid=args.srid,
        contour_interval=args.contour_interval,
        basemap_source=args.basemap,
        layer_config=LayerConfig(
            wells=True, contours=True, tin=args.tin,
            basemap=not args.no_basemap,
            gradient_arrow=True, data_table=True, well_labels=True,
        ),
        output_dir=args.output_dir,
        viewport_center_x=args.center_x if args.center_x is not None else None,
        viewport_center_y=args.center_y if args.center_y is not None else None,
        viewport_scale=args.scale if args.scale else None,
    )


def build_chart_spec(args) -> ChartSpec:
    """Build a ChartSpec from environment variables."""
    raw = os.environ.get("HYDROAUTOCA_CHART_SPEC_JSON")
    if not raw:
        raise ValueError("HYDROAUTOCA_CHART_SPEC_JSON is required for chart export.")

    data = json.loads(raw)
    layer_data = data.get("layerConfig") or {}
    
    sheet_map = {
        "letter_portrait": SheetSize.LETTER_PORTRAIT,
        "letter_landscape": SheetSize.LETTER_LANDSCAPE,
        "tabloid_landscape": SheetSize.TABLOID_LANDSCAPE,
    }

    return ChartSpec(
        id=data.get("id", "draft"),
        project_id=args.project_id,
        organization_id=data.get("organizationId", "default"),
        name=data.get("name", "Trend Chart"),
        well_ids=data.get("wellIds", []),
        analytes=data.get("analytes", []),
        monitoring_event_id=data.get("monitoringEventId"),
        start_date=data.get("startDate"),
        end_date=data.get("endDate"),
        sheet_size=sheet_map.get(data.get("sheetSize", "tabloid_landscape").lower(), SheetSize.TABLOID_LANDSCAPE),
        layer_config=ChartLayerConfig(
            show_points=layer_data.get("show_points", True),
            show_lines=layer_data.get("show_lines", True),
            show_grid=layer_data.get("show_grid", True),
            show_legend=layer_data.get("show_legend", True),
            log_scale=layer_data.get("log_scale", False),
        )
    )


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        description="HydroAutoCA Exhibit Export Pipeline",
        formatter_class=argparse.RawDescriptionHelpFormatter,
    )
    parser.add_argument("--project-id", required=True, help="Project ID from database")
    parser.add_argument("--format", choices=["pdf", "dxf", "both", "chart"], default="both")
    parser.add_argument("--parameter", default="elevation",
                        choices=["elevation", "benzene", "mtbe", "toluene", "xylene", "nitrate", "pce", "tph_g"])
    parser.add_argument("--event-date", help="Sampling event date in YYYY-MM-DD (required for maps)")
    parser.add_argument("--contour-interval", type=float, default=None)
    parser.add_argument("--sheet-size", default="letter_portrait",
                        choices=["letter_portrait", "letter_landscape", "tabloid_landscape"])
    parser.add_argument("--srid", type=int, default=2226)
    parser.add_argument("--scale", type=float, default=None)
    parser.add_argument("--center-x", type=float, default=None, help="Viewport center easting override in target SRID units")
    parser.add_argument("--center-y", type=float, default=None, help="Viewport center northing override in target SRID units")
    parser.add_argument("--basemap", default="esri_worldimagery",
                        choices=["esri_worldimagery", "osm", "esri_topo"])
    parser.add_argument("--no-basemap", action="store_true")
    parser.add_argument("--tin", action="store_true")
    parser.add_argument("--output-dir", default="output")
    parser.add_argument("--job-id", default=None, help="Export job ID for collision-safe output naming")
    parser.add_argument("--dsn", default=None, help="Database connection string")

    args = parser.parse_args(argv)

    # Default contour intervals
    if args.contour_interval is None:
        defaults = {"elevation": 0.5, "benzene": 50, "mtbe": 20,
                    "toluene": 10, "xylene": 20, "nitrate": 2, "pce": 5, "tph_g": 100}
        args.contour_interval = defaults[args.parameter]

    print(f"Loading project {args.project_id}...")
    project = load_project(args.project_id, args.dsn)

    # Load organization branding from env (injected by Node worker bridge)
    branding = load_org_branding()
    if branding:
        project.branding = branding
        print(f"  Branding: {branding.name}")

    if args.format == "chart":
        print("Handling Chart export...")
        chart_spec = build_chart_spec(args)
        
        # Load wells for chart - needs historical data
        # For charts, we load ALL historical data by passing None as event_date to load_wells
        wells = load_wells(args.project_id, None, args.dsn)
        
        from datetime import datetime
        # Resolve title block for chart
        tb_overrides_env = os.environ.get("HYDROAUTOCA_TITLE_BLOCK_JSON")
        tb_overrides = json.loads(tb_overrides_env) if tb_overrides_env else None

        title_block = resolve_title_block(
            template_name="standard_tabloid_landscape",
            project_name=project.project_name,
            project_address=project.project_address,
            sheet_title=chart_spec.name,
            job_number=project.job_number,
            date=datetime.now().strftime("%b %Y").upper(),
            drawn_by=project.drawn_by,
            checked_by=project.checked_by,
            scale_text="N.T.S.",
            sheet_number="C-1",
            overrides=tb_overrides,
            branding=branding,
        )

        output_dir = Path(args.output_dir)
        job_num = project.job_number.replace(".", "_")
        unique_suffix = f"_{args.job_id}" if args.job_id else ""
        pdf_path = output_dir / f"{job_num}_trend_chart{unique_suffix}.pdf"
        
        print(f"\nRendering Chart PDF -> {pdf_path}")
        render_tvc(chart_spec, project, wells, title_block, pdf_path)
        print(f"  Chart saved: {pdf_path}")
        return 0

    if not args.event_date:
        print("ERROR: --event-date is required for map exports.", file=sys.stderr)
        return 1

    wells = load_wells(args.project_id, args.event_date, args.dsn)

    if not wells:
        print(f"ERROR: No wells found for event date {args.event_date}.", file=sys.stderr)
        return 1

    if len(wells) < 3:
        print(
            f"ERROR: Event date {args.event_date} has only {len(wells)} wells with data. "
            "At least 3 wells are required for authoritative map output.",
            file=sys.stderr,
        )
        return 1

    print(f"  Project: {project.project_name}")
    print(f"  Wells: {len(wells)}")
    print(f"  Parameter: {args.parameter}")
    print(f"  Event date: {args.event_date}")

    # Project wells to target CRS
    wells = project_wells(wells, args.srid)
    for w in wells:
        print(f"    {w.name}: E={w.easting:.2f} N={w.northing:.2f} elev={w.elevation:.2f}")

    spec = build_spec(args)
    if spec.layer_config.contours and spec.interpretation_boundary is None:
        print(
            "ERROR: Interpretation boundary is required when contour rendering is enabled.",
            file=sys.stderr,
        )
        return 1

    # Compute shared layout
    map_frame_env = os.environ.get("HYDROAUTOCA_MAP_FRAME_JSON")
    if map_frame_env:
        mf = json.loads(map_frame_env)
        margin_in = mf.get("margin_in", 0.6)
        tb_height_in = mf.get("tb_height_in", 1.1)
        axis_pad_in = mf.get("axis_pad_in", 0.55)
    else:
        margin_in, tb_height_in, axis_pad_in = 0.6, 1.1, 0.55

    layout = compute_sheet_layout(
        wells,
        spec.sheet_size.width_in,
        spec.sheet_size.height_in,
        margin_in=margin_in,
        tb_height_in=tb_height_in,
        axis_pad_in=axis_pad_in,
        scale_override=spec.viewport_scale,
        center_x_override=spec.viewport_center_x,
        center_y_override=spec.viewport_center_y,
    )
    print(f"  Scale: 1\"={layout.scale:.0f}'")

    # Resolve title block
    if spec.surface_parameter == SurfaceParameter.ELEVATION:
        sheet_title = project.sheet1_title
        sheet_number = "1"
    else:
        sheet_title = project.sheet2_title
        sheet_number = "2"

    tb_overrides_env = os.environ.get("HYDROAUTOCA_TITLE_BLOCK_JSON")
    tb_overrides = json.loads(tb_overrides_env) if tb_overrides_env else None

    title_block = resolve_title_block(
        template_name="standard_letter_portrait",
        project_name=project.project_name,
        project_address=project.project_address,
        sheet_title=sheet_title,
        job_number=project.job_number,
        date=project.exhibit_date,
        drawn_by=project.drawn_by,
        checked_by=project.checked_by,
        scale_text=f'1"={layout.scale:.0f}\'',
        sheet_number=sheet_number,
        overrides=tb_overrides,
        branding=branding,
    )

    output_dir = Path(spec.output_dir)
    job_num = project.job_number.replace(".", "_")
    param_name = args.parameter
    unique_suffix = f"_{args.job_id}" if args.job_id else ""

    if args.format in ("pdf", "both"):
        pdf_path = output_dir / f"{job_num}_{param_name}{unique_suffix}.pdf"
        print(f"\nRendering PDF -> {pdf_path}")
        render_pdf(spec, project, wells, layout, title_block, pdf_path)
        print(f"  PDF saved: {pdf_path}")

    if args.format in ("dxf", "both"):
        dxf_path = output_dir / f"{job_num}_{param_name}{unique_suffix}.dxf"
        print(f"\nRendering DXF -> {dxf_path}")
        render_dxf(spec, project, wells, layout, title_block, dxf_path)
        print(f"  DXF saved: {dxf_path}")

    print("\nDone.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
