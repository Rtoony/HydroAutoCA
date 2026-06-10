"""PDF exhibit renderer using matplotlib.

Uses SheetLayout for viewport/frame math and ResolvedTitleBlock for title block data.
"""
from __future__ import annotations

import math
from pathlib import Path

import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
import matplotlib.patches as mpatches
import numpy as np

from .basemap import fetch_basemap
from .gis import build_delaunay, calculate_gradient, generate_contours, geometry_from_geojson, get_value, refine_clip_geometry
from .layout import SheetLayout
from .models import ExhibitSpec, ProjectInfo, SurfaceParameter, WellData
from .templates import ResolvedTitleBlock


# Map surface parameter to contour color
CONTOUR_COLORS = {
    SurfaceParameter.ELEVATION: "#047857",
    SurfaceParameter.BENZENE: "#b91c1c",
    SurfaceParameter.MTBE: "#c2410c",
    SurfaceParameter.TOLUENE: "#7c3aed",
    SurfaceParameter.XYLENE: "#0369a1",
    SurfaceParameter.NITRATE: "#15803d",
    SurfaceParameter.PCE: "#7c2d12",
    SurfaceParameter.TPH_G: "#92400e",
}

CONTOUR_LABEL_COLORS = {
    SurfaceParameter.ELEVATION: "#065f46",
    SurfaceParameter.BENZENE: "#991b1b",
    SurfaceParameter.MTBE: "#9a3412",
    SurfaceParameter.TOLUENE: "#6d28d9",
    SurfaceParameter.XYLENE: "#075985",
    SurfaceParameter.NITRATE: "#166534",
    SurfaceParameter.PCE: "#9a3412",
    SurfaceParameter.TPH_G: "#b45309",
}


def render_pdf(
    spec: ExhibitSpec,
    project: ProjectInfo,
    wells: list[WellData],
    layout: SheetLayout,
    title_block: ResolvedTitleBlock,
    output_path: Path,
) -> Path:
    """Render a complete PDF exhibit."""
    L = layout  # shorthand

    fig = plt.figure(figsize=(L.sheet_width_in, L.sheet_height_in), dpi=150)
    fig.patch.set_facecolor("white")

    # Map axes in figure coordinates
    map_left = L.margin_in / L.sheet_width_in
    map_bottom = (L.margin_in + L.tb_height_in + L.axis_pad_in) / L.sheet_height_in
    map_width = L.map_frame.width_in / L.sheet_width_in
    map_height = L.map_frame.height_in / L.sheet_height_in

    ax = fig.add_axes([map_left, map_bottom, map_width, map_height])
    ax.set_xlim(L.viewport_west, L.viewport_east)
    ax.set_ylim(L.viewport_south, L.viewport_north)
    ax.set_aspect("equal", adjustable="box")

    # --- Basemap ---
    if spec.layer_config.basemap:
        basemap = fetch_basemap(
            (L.viewport_west, L.viewport_south, L.viewport_east, L.viewport_north),
            spec.target_srid, spec.basemap_source,
        )
        if basemap is not None:
            img, extent = basemap
            ax.imshow(img, extent=extent, origin="upper", alpha=0.55, zorder=0)

    # --- TIN edges ---
    if spec.layer_config.tin:
        tri, points = build_delaunay(wells)
        if tri is not None:
            ax.triplot(points[:, 0], points[:, 1], tri.simplices,
                       color="#94a3b8", linewidth=0.3, alpha=0.5, zorder=1)

    # --- Contours ---
    param = spec.surface_parameter
    contour_color = CONTOUR_COLORS[param]
    label_color = CONTOUR_LABEL_COLORS[param]
    clip_polygon = refine_clip_geometry(
        geometry_from_geojson(spec.interpretation_boundary),
        spec.interpretation_config,
    )
    contours = generate_contours(wells, param, spec.contour_interval, clip_polygon=clip_polygon)

    n_contours = len(contours)
    label_every = 1 if n_contours <= 10 else 2 if n_contours <= 25 else 5 if n_contours <= 50 else 10
    min_label_len = L.map_extent_e * 0.08
    label_mode = spec.interpretation_config.contour_labels.mode
    suppressed_levels = spec.interpretation_config.contour_labels.suppressed_levels

    for idx, (level, geom) in enumerate(contours):
        should_label = _should_label_contour(level, idx, label_mode, label_every, suppressed_levels, spec.contour_interval)

        def _plot_and_label(coords, _should_label=should_label, _level=level):
            ax.plot(coords[:, 0], coords[:, 1], color=contour_color,
                    linewidth=1.2, linestyle="--", zorder=3)
            if not _should_label or len(coords) < 3:
                return
            seg_len = np.sqrt(np.sum(np.diff(coords, axis=0) ** 2, axis=1)).sum()
            if seg_len < min_label_len:
                return
            mid = len(coords) // 2
            ax.annotate(f"{_level:.1f}", xy=(coords[mid, 0], coords[mid, 1]),
                        fontsize=5.5, color=label_color, fontweight="bold",
                        ha="center", va="center", zorder=4,
                        bbox=dict(boxstyle="round,pad=0.15", fc="white",
                                  ec="none", alpha=0.85))

        if geom.geom_type == "LineString":
            _plot_and_label(np.array(geom.coords))
        elif geom.geom_type == "MultiLineString":
            for line in geom.geoms:
                _plot_and_label(np.array(line.coords))

    # --- Wells ---
    if spec.layer_config.wells:
        for w in wells:
            ax.plot(w.easting, w.northing, "o", color="#0f172a",
                    markeredgecolor="white", markeredgewidth=1.2,
                    markersize=6, zorder=5)

    # --- Well labels ---
    if spec.layer_config.well_labels:
        for w in wells:
            value = get_value(w, param)
            label = f"{w.name}\n{value:.1f}"
            ax.annotate(label, xy=(w.easting, w.northing),
                        xytext=(8, 6), textcoords="offset points",
                        fontsize=5, fontweight="bold", color="#0f172a", zorder=6,
                        bbox=dict(boxstyle="round,pad=0.2", fc="white",
                                  ec="#64748b", alpha=0.9, linewidth=0.5))

    # --- Gradient arrow ---
    if spec.layer_config.gradient_arrow and param == SurfaceParameter.ELEVATION:
        magnitude, bearing = calculate_gradient(wells)
        if magnitude > 0:
            arrow_x = L.viewport_west + L.map_extent_e * 0.12
            arrow_y = L.viewport_south + L.map_extent_n * 0.12
            arrow_len = L.map_extent_e * 0.08
            angle_rad = math.radians(90 - bearing)
            dx = arrow_len * math.cos(angle_rad)
            dy = arrow_len * math.sin(angle_rad)
            ax.annotate("", xy=(arrow_x + dx, arrow_y + dy), xytext=(arrow_x, arrow_y),
                        arrowprops=dict(arrowstyle="->", color="#1e40af", lw=2.0), zorder=7)
            ax.text(arrow_x, arrow_y - L.map_extent_n * 0.03,
                    f"GW Flow\ni={magnitude:.4f} ft/ft\n{bearing:.0f}\u00b0",
                    fontsize=4.5, color="#1e40af", ha="center", fontweight="bold", zorder=7,
                    bbox=dict(boxstyle="round,pad=0.2", fc="white",
                              ec="#1e40af", alpha=0.9, linewidth=0.5))

    # --- Axis formatting ---
    ax.tick_params(labelsize=5, length=2, width=0.5)
    ax.set_xlabel("Easting (ft)", fontsize=6, labelpad=2)
    ax.set_ylabel("Northing (ft)", fontsize=6, labelpad=2)
    ax.xaxis.get_major_formatter().set_useOffset(False)
    ax.yaxis.get_major_formatter().set_useOffset(False)
    ax.ticklabel_format(style="plain", axis="both")
    ax.xaxis.set_major_locator(plt.MaxNLocator(nbins=5))
    ax.yaxis.set_major_locator(plt.MaxNLocator(nbins=8))
    for label in ax.get_xticklabels():
        label.set_rotation(35)
        label.set_fontsize(4.5)
        label.set_ha("right")
    for spine in ax.spines.values():
        spine.set_linewidth(1.5)

    # --- Scale bar ---
    sb_y = L.viewport_south + L.map_extent_n * 0.03
    sb_x = L.viewport_east - L.map_extent_e * 0.35
    bar_len = L.scale * 1.0
    ax.plot([sb_x, sb_x + bar_len], [sb_y, sb_y], "k-", linewidth=2, zorder=8)
    for x in [sb_x, sb_x + bar_len]:
        ax.plot([x, x], [sb_y - L.map_extent_n * 0.005, sb_y + L.map_extent_n * 0.005],
                "k-", linewidth=1.5, zorder=8)
    ax.text(sb_x + bar_len / 2, sb_y + L.map_extent_n * 0.01,
            f'{bar_len:.0f} ft (1"={L.scale:.0f}\')',
            fontsize=5, ha="center", va="bottom", fontweight="bold", zorder=8)

    # --- North arrow ---
    na_x = L.viewport_east - L.map_extent_e * 0.06
    na_y = L.viewport_north - L.map_extent_n * 0.06
    na_len = L.map_extent_n * 0.05
    ax.annotate("", xy=(na_x, na_y), xytext=(na_x, na_y - na_len),
                arrowprops=dict(arrowstyle="->", color="black", lw=1.5), zorder=8)
    ax.text(na_x, na_y + L.map_extent_n * 0.01, "N",
            fontsize=7, fontweight="bold", ha="center", zorder=8)

    # --- Title block ---
    _draw_title_block(fig, L, title_block)

    # --- Sheet border ---
    border = mpatches.FancyBboxPatch(
        (L.margin_in / L.sheet_width_in, L.margin_in / L.sheet_height_in),
        (L.sheet_width_in - 2 * L.margin_in) / L.sheet_width_in,
        (L.sheet_height_in - 2 * L.margin_in) / L.sheet_height_in,
        boxstyle="square,pad=0", transform=fig.transFigure,
        facecolor="none", edgecolor="black", linewidth=2.0, zorder=10,
    )
    fig.patches.append(border)

    # Save
    output_path.parent.mkdir(parents=True, exist_ok=True)
    fig.savefig(str(output_path), dpi=150, bbox_inches=None, pad_inches=0, facecolor="white")
    plt.close(fig)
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


def _draw_title_block(fig, L: SheetLayout, tb: ResolvedTitleBlock):
    """Draw the title block from a ResolvedTitleBlock — template-driven layout."""
    tb_left = L.margin_in / L.sheet_width_in
    tb_bottom = L.margin_in / L.sheet_height_in
    tb_width = (L.sheet_width_in - 2 * L.margin_in) / L.sheet_width_in
    tb_height_frac = L.tb_height_in / L.sheet_height_in

    ax = fig.add_axes([tb_left, tb_bottom, tb_width, tb_height_frac])
    ax.set_xlim(0, 1)
    ax.set_ylim(0, 1)
    ax.axis("off")

    # Top border
    ax.axhline(y=1.0, color="black", linewidth=2.0)

    # Column positions from template
    template = tb.template
    x_pos = 0.0
    col_x = []
    for col in template.columns:
        col_x.append(x_pos)
        x_pos += col.width_ratio

    # Vertical dividers
    for x in col_x[1:]:
        ax.axvline(x=x, color="black", linewidth=0.8)

    # --- Consultant column ---
    cx = col_x[0] + template.columns[0].width_ratio / 2
    ax.text(cx, 0.7, tb.consultant_name, fontsize=8, fontweight="bold", ha="center", va="center")
    ax.text(cx, 0.45, tb.consultant_address, fontsize=5, ha="center", va="center", color="#444")
    ax.text(cx, 0.3, tb.consultant_city, fontsize=5, ha="center", va="center", color="#444")

    # --- Revision column ---
    rx = col_x[1] + template.columns[1].width_ratio / 2
    ax.text(rx, 0.88, "REV", fontsize=5, fontweight="bold", ha="center", va="center", color="#666")
    ax.axhline(y=0.78, xmin=col_x[1], xmax=col_x[1] + template.columns[1].width_ratio, color="black", linewidth=0.5)
    ax.text(rx, 0.55, tb.revision_number, fontsize=7, fontweight="bold", ha="center")

    # --- Project info column ---
    px = col_x[2] + 0.04
    px_end = col_x[2] + template.columns[2].width_ratio
    ax.text(px, 0.88, "PROJECT", fontsize=4.5, fontweight="bold", color="#666", va="center")
    ax.text(px, 0.72, tb.project_name, fontsize=9, fontweight="bold", va="center")
    ax.text(px, 0.55, tb.project_address, fontsize=6, color="#444", va="center")
    ax.axhline(y=0.42, xmin=col_x[2], xmax=px_end, color="black", linewidth=0.5)
    ax.text(px, 0.32, "SHEET TITLE", fontsize=4.5, fontweight="bold", color="#666", va="center")
    ax.text(px, 0.14, tb.sheet_title, fontsize=10, fontweight="bold", va="center")

    # --- Metadata grid column ---
    mx = col_x[3]
    mw = template.columns[3].width_ratio
    mid_x = mx + mw / 2

    ax.axhline(y=0.66, xmin=mx, xmax=mx + mw, color="black", linewidth=0.5)
    ax.axhline(y=0.33, xmin=mx, xmax=mx + mw, color="black", linewidth=0.5)
    ax.axvline(x=mid_x, ymin=0.33, ymax=1.0, color="black", linewidth=0.5)

    # Row 0: Date / Job No
    ax.text(mx + 0.02, 0.9, "DATE", fontsize=4, fontweight="bold", color="#666")
    ax.text(mx + mw * 0.25, 0.75, tb.date, fontsize=6.5, fontweight="bold", ha="center")
    ax.text(mid_x + 0.02, 0.9, "JOB NO.", fontsize=4, fontweight="bold", color="#666")
    ax.text(mid_x + mw * 0.25, 0.75, tb.job_number, fontsize=6.5, fontweight="bold", ha="center")

    # Row 1: Scale / Drawn-Checked
    ax.text(mx + 0.02, 0.57, "SCALE", fontsize=4, fontweight="bold", color="#666")
    ax.text(mx + mw * 0.25, 0.43, tb.scale_text, fontsize=6, fontweight="bold", ha="center")
    ax.text(mid_x + 0.02, 0.57, "DRWN/CHKD", fontsize=4, fontweight="bold", color="#666")
    ax.text(mid_x + mw * 0.25, 0.43, tb.drawn_checked, fontsize=6, fontweight="bold", ha="center")

    # Row 2: Sheet number
    ax.text(mx + 0.02, 0.25, "SHEET", fontsize=4, fontweight="bold", color="#666")
    ax.text(mx + mw * 0.5, 0.12, tb.sheet_number, fontsize=14, fontweight="bold", ha="center")
    ax.text(mx + mw * 0.85, 0.08, f"OF {tb.total_sheets}", fontsize=5, fontweight="bold", color="#666", ha="center")
