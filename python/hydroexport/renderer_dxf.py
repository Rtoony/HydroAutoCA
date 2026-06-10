"""DXF exhibit renderer using ezdxf — proper model space with real-world coordinates.

Uses SheetLayout for viewport/frame math and ResolvedTitleBlock for title block data.
"""
from __future__ import annotations

import math
from pathlib import Path

import ezdxf
from ezdxf.enums import TextEntityAlignment

from .gis import (
    build_delaunay,
    calculate_gradient,
    compute_viewport,
    generate_contours,
    geometry_from_geojson,
    get_value,
    refine_clip_geometry,
)
from .layout import SheetLayout
from .models import ExhibitSpec, ProjectInfo, SurfaceParameter, WellData
from .templates import ResolvedTitleBlock


LAYER_COLORS = {
    "WELL_LOCATIONS": 7,
    "WELL_LABELS": 7,
    "TIN_SURFACE": 253,
    "GW_CONTOURS": 3,
    "CONTOUR_LABELS": 3,
    "GRADIENT_ARROW": 5,
    "SHEET_BORDER": 7,
    "TITLE_BLOCK": 7,
    "TITLE_TEXT": 7,
}


def render_dxf(
    spec: ExhibitSpec,
    project: ProjectInfo,
    wells: list[WellData],
    layout: SheetLayout,
    title_block: ResolvedTitleBlock,
    output_path: Path,
) -> Path:
    """Render a DXF file with model-space geometry in real-world coordinates."""
    L = layout
    doc = ezdxf.new("R2010")
    msp = doc.modelspace()

    contour_color = 3 if spec.surface_parameter == SurfaceParameter.ELEVATION else 1
    for name, color in LAYER_COLORS.items():
        actual_color = contour_color if "CONTOUR" in name else color
        doc.layers.add(name, color=actual_color)

    param = spec.surface_parameter
    text_height = L.scale * 0.02

    # --- Wells ---
    if spec.layer_config.wells:
        for w in wells:
            arm = 2.0
            msp.add_line((w.easting - arm, w.northing, 0), (w.easting + arm, w.northing, 0),
                         dxfattribs={"layer": "WELL_LOCATIONS"})
            msp.add_line((w.easting, w.northing - arm, 0), (w.easting, w.northing + arm, 0),
                         dxfattribs={"layer": "WELL_LOCATIONS"})
            msp.add_circle((w.easting, w.northing), radius=3.0,
                           dxfattribs={"layer": "WELL_LOCATIONS"})

    # --- Well labels ---
    if spec.layer_config.well_labels:
        for w in wells:
            value = get_value(w, param)
            msp.add_text(w.name, height=text_height,
                         dxfattribs={"layer": "WELL_LABELS"}).set_placement(
                (w.easting + 5, w.northing + 5), align=TextEntityAlignment.LEFT)
            msp.add_text(f"{value:.2f}", height=text_height * 0.85,
                         dxfattribs={"layer": "WELL_LABELS"}).set_placement(
                (w.easting + 5, w.northing - text_height * 1.5), align=TextEntityAlignment.LEFT)

    # --- TIN edges ---
    if spec.layer_config.tin:
        tri, points = build_delaunay(wells)
        if tri is not None:
            for simplex in tri.simplices:
                for i in range(3):
                    j = (i + 1) % 3
                    p1, p2 = points[simplex[i]], points[simplex[j]]
                    msp.add_line((p1[0], p1[1], 0), (p2[0], p2[1], 0),
                                 dxfattribs={"layer": "TIN_SURFACE"})

    # --- Contours ---
    if spec.layer_config.contours:
        clip_polygon = refine_clip_geometry(
            geometry_from_geojson(spec.interpretation_boundary),
            spec.interpretation_config,
        )
        contours = generate_contours(wells, param, spec.contour_interval, clip_polygon=clip_polygon)
        label_height = L.scale * 0.015
        n_contours = len(contours)
        label_every = 1 if n_contours <= 10 else 2 if n_contours <= 25 else 5 if n_contours <= 50 else 10
        label_mode = spec.interpretation_config.contour_labels.mode
        suppressed_levels = spec.interpretation_config.contour_labels.suppressed_levels
        for idx, (level, geom) in enumerate(contours):
            def _add_polyline(coords):
                if len(coords) >= 2:
                    msp.add_lwpolyline([(c[0], c[1]) for c in coords],
                                       dxfattribs={"layer": "GW_CONTOURS"})
                    if len(coords) > 3 and _should_label_contour(
                        level,
                        idx,
                        label_mode,
                        label_every,
                        suppressed_levels,
                        spec.contour_interval,
                    ):
                        mid = len(coords) // 2
                        msp.add_text(f"{level:.1f}", height=label_height,
                                     dxfattribs={"layer": "CONTOUR_LABELS"}).set_placement(
                            (coords[mid][0], coords[mid][1]), align=TextEntityAlignment.MIDDLE_CENTER)

            if geom.geom_type == "LineString":
                _add_polyline(list(geom.coords))
            elif geom.geom_type == "MultiLineString":
                for line in geom.geoms:
                    _add_polyline(list(line.coords))

    # --- Gradient arrow ---
    if spec.layer_config.gradient_arrow and param == SurfaceParameter.ELEVATION:
        magnitude, bearing = calculate_gradient(wells)
        if magnitude > 0:
            bbox = compute_viewport(wells)
            arrow_x = bbox[0] + (bbox[2] - bbox[0]) * 0.15
            arrow_y = bbox[1] + (bbox[3] - bbox[1]) * 0.15
            arrow_len = (bbox[2] - bbox[0]) * 0.1
            angle_rad = math.radians(90 - bearing)
            dx = arrow_len * math.cos(angle_rad)
            dy = arrow_len * math.sin(angle_rad)
            msp.add_line((arrow_x, arrow_y, 0), (arrow_x + dx, arrow_y + dy, 0),
                         dxfattribs={"layer": "GRADIENT_ARROW"})
            head_len = arrow_len * 0.2
            for sign in [-1, 1]:
                hx = -head_len * math.cos(angle_rad + sign * 0.4)
                hy = -head_len * math.sin(angle_rad + sign * 0.4)
                msp.add_line((arrow_x + dx, arrow_y + dy, 0),
                             (arrow_x + dx + hx, arrow_y + dy + hy, 0),
                             dxfattribs={"layer": "GRADIENT_ARROW"})
            msp.add_text(f"GW Flow i={magnitude:.4f} ft/ft {bearing:.0f}deg",
                         height=L.scale * 0.015,
                         dxfattribs={"layer": "GRADIENT_ARROW"}).set_placement(
                (arrow_x, arrow_y - L.scale * 0.03), align=TextEntityAlignment.LEFT)

    # --- Paper space layout ---
    _add_paper_layout(doc, L, title_block, wells)

    output_path.parent.mkdir(parents=True, exist_ok=True)
    doc.saveas(str(output_path))
    return output_path


def _should_label_contour(
    level: float,
    idx: int,
    mode: str,
    label_every: int,
    suppressed_levels: list[float],
    contour_interval: float,
) -> bool:
    if any(math.isclose(level, suppressed, abs_tol=max(1e-6, contour_interval * 1e-3)) for suppressed in suppressed_levels):
        return False
    if mode == "none":
        return False
    if mode == "all":
        return True
    return idx % label_every == 0


def _add_paper_layout(doc, L: SheetLayout, tb: ResolvedTitleBlock, wells: list[WellData]):
    """Add a paper space layout with viewport and title block from resolved template."""
    layout = doc.layouts.new(f"Sheet {tb.sheet_number}")

    m = L.margin_in
    sw, sh = L.sheet_width_in, L.sheet_height_in

    # Sheet border
    for start, end in [
        ((m, m), (sw - m, m)),
        ((sw - m, m), (sw - m, sh - m)),
        ((sw - m, sh - m), (m, sh - m)),
        ((m, sh - m), (m, m)),
    ]:
        layout.add_line(start, end, dxfattribs={"layer": "SHEET_BORDER"})

    # Title block separator
    layout.add_line((m, m + L.tb_height_in), (sw - m, m + L.tb_height_in),
                    dxfattribs={"layer": "TITLE_BLOCK"})

    # Title block text — driven by ResolvedTitleBlock
    layout.add_text(tb.project_name, height=0.14,
                    dxfattribs={"layer": "TITLE_TEXT"}).set_placement(
        (m + 0.3, m + 0.7), align=TextEntityAlignment.LEFT)
    layout.add_text(tb.sheet_title, height=0.12,
                    dxfattribs={"layer": "TITLE_TEXT"}).set_placement(
        (m + 0.3, m + 0.4), align=TextEntityAlignment.LEFT)
    layout.add_text(
        f"Job: {tb.job_number}  Date: {tb.date}  Scale: {tb.scale_text}  {tb.drawn_checked}",
        height=0.08, dxfattribs={"layer": "TITLE_TEXT"},
    ).set_placement((m + 0.3, m + 0.15), align=TextEntityAlignment.LEFT)

    # Viewport
    vp_w = sw - 2 * m
    vp_h = sh - 2 * m - L.tb_height_in
    layout.add_viewport(
        center=(m + vp_w / 2, m + L.tb_height_in + vp_h / 2),
        size=(vp_w, vp_h),
        view_center_point=(L.viewport_center_x, L.viewport_center_y),
        view_height=vp_h * L.scale,
        dxfattribs={"layer": "SHEET_BORDER"},
    )

    layout.page_setup(size=(sw, sh), margins=(0, 0, 0, 0))
