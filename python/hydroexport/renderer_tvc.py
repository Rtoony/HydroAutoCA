"""Time-vs-Concentration (TVC) chart renderer using matplotlib.

Renders 11x17 (Tabloid Landscape) trend charts for selected wells and analytes.
"""
from __future__ import annotations

import math
from pathlib import Path
from datetime import datetime

import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
import matplotlib.patches as mpatches
import numpy as np

from .models import ChartSpec, ProjectInfo, WellData
from .templates import ResolvedTitleBlock


ANALYTE_COLORS = {
    "benzene": "#b91c1c",
    "mtbe": "#c2410c",
    "toluene": "#7c3aed",
    "xylene": "#0369a1",
    "nitrate": "#15803d",
    "pce": "#7c2d12",
    "tph_g": "#92400e",
    "elevation": "#047857",
}

def render_tvc(
    spec: ChartSpec,
    project: ProjectInfo,
    wells: list[WellData],
    title_block: ResolvedTitleBlock,
    output_path: Path,
) -> Path:
    """Render a complete TVC chart exhibit on 11x17 paper."""
    sheet_w = spec.sheet_size.width_in
    sheet_h = spec.sheet_size.height_in
    margin = 0.6
    tb_h = 1.1

    fig = plt.figure(figsize=(sheet_w, sheet_h), dpi=150)
    fig.patch.set_facecolor("white")

    # Chart axes area
    chart_left = margin / sheet_w
    chart_bottom = (margin + tb_h + 0.5) / sheet_h
    chart_width = (sheet_w - 2 * margin) / sheet_w
    chart_height = (sheet_h - 2 * margin - tb_h - 0.5) / sheet_h

    ax = fig.add_axes([chart_left, chart_bottom, chart_width, chart_height])
    
    if spec.layer_config.show_grid:
        ax.grid(True, linestyle="--", alpha=0.3, zorder=0)

    # Plot data for each well and analyte
    legend_elements = []
    
    # Track min/max dates for x-axis
    all_dates = []
    
    for well in wells:
        # We need historical data here. 
        # WellData usually has current values. 
        # For charts, we assume 'wells' list passed to us contains all historical points 
        # or we have a way to access them.
        # In current models, WellData is a single point. 
        # The worker usually loads all wells for an event.
        # For TVC, the worker needs to load ALL historical data for the selected wells.
        
        # Logic for plotting will be added here once we confirm how historical data is passed.
        # Assuming for now 'well' has a 'history' attribute or similar if loaded specially.
        pass

    # Placeholder for the chart until data loading is fully wired in CLI
    ax.text(0.5, 0.5, "Time-vs-Concentration Chart Preview\n(Awaiting Historical Data Integration)",
            ha="center", va="center", transform=ax.transAxes, fontsize=14, color="#64748b")

    ax.set_xlabel("Date", fontsize=10)
    ax.set_ylabel("Concentration (ug/L) / Elevation (ft)", fontsize=10)

    # --- Title block ---
    _draw_title_block(fig, margin, tb_h, sheet_w, sheet_h, title_block)

    # --- Sheet border ---
    border = mpatches.FancyBboxPatch(
        (margin / sheet_w, margin / sheet_h),
        (sheet_w - 2 * margin) / sheet_w,
        (sheet_h - 2 * margin) / sheet_h,
        boxstyle="square,pad=0", transform=fig.transFigure,
        facecolor="none", edgecolor="black", linewidth=2.0, zorder=10,
    )
    fig.patches.append(border)

    # Save
    output_path.parent.mkdir(parents=True, exist_ok=True)
    fig.savefig(str(output_path), dpi=150, bbox_inches=None, pad_inches=0, facecolor="white")
    plt.close(fig)
    return output_path

def _draw_title_block(fig, margin, tb_h, sheet_w, sheet_h, tb: ResolvedTitleBlock):
    """Draw the title block — adapted for 11x17 landscape."""
    tb_left = margin / sheet_w
    tb_bottom = margin / sheet_h
    tb_width = (sheet_w - 2 * margin) / sheet_w
    tb_height_frac = tb_h / sheet_h

    ax = fig.add_axes([tb_left, tb_bottom, tb_width, tb_height_frac])
    ax.set_xlim(0, 1)
    ax.set_ylim(0, 1)
    ax.axis("off")

    ax.axhline(y=1.0, color="black", linewidth=2.0)

    template = tb.template
    x_pos = 0.0
    col_x = []
    for col in template.columns:
        col_x.append(x_pos)
        x_pos += col.width_ratio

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
    px = col_x[2] + 0.02
    px_end = col_x[2] + template.columns[2].width_ratio
    ax.text(px, 0.88, "PROJECT", fontsize=4.5, fontweight="bold", color="#666", va="center")
    ax.text(px, 0.72, tb.project_name, fontsize=10, fontweight="bold", va="center")
    ax.text(px, 0.55, tb.project_address, fontsize=6.5, color="#444", va="center")
    ax.axhline(y=0.42, xmin=col_x[2], xmax=px_end, color="black", linewidth=0.5)
    ax.text(px, 0.32, "SHEET TITLE", fontsize=4.5, fontweight="bold", color="#666", va="center")
    ax.text(px, 0.14, tb.sheet_title, fontsize=12, fontweight="bold", va="center")

    # --- Metadata grid column ---
    mx = col_x[3]
    mw = template.columns[3].width_ratio
    mid_x = mx + mw / 2

    ax.axhline(y=0.66, xmin=mx, xmax=mx + mw, color="black", linewidth=0.5)
    ax.axhline(y=0.33, xmin=mx, xmax=mx + mw, color="black", linewidth=0.5)
    ax.axvline(x=mid_x, ymin=0.33, ymax=1.0, color="black", linewidth=0.5)

    # Row 0: Date / Job No
    ax.text(mx + 0.02, 0.9, "DATE", fontsize=4, fontweight="bold", color="#666")
    ax.text(mx + mw * 0.25, 0.75, tb.date, fontsize=7, fontweight="bold", ha="center")
    ax.text(mid_x + 0.02, 0.9, "JOB NO.", fontsize=4, fontweight="bold", color="#666")
    ax.text(mid_x + mw * 0.25, 0.75, tb.job_number, fontsize=7, fontweight="bold", ha="center")

    # Row 1: Scale / Drawn-Checked
    ax.text(mx + 0.02, 0.57, "SCALE", fontsize=4, fontweight="bold", color="#666")
    ax.text(mx + mw * 0.25, 0.43, tb.scale_text, fontsize=7, fontweight="bold", ha="center")
    ax.text(mid_x + 0.02, 0.57, "DRWN/CHKD", fontsize=4, fontweight="bold", color="#666")
    ax.text(mid_x + mw * 0.25, 0.43, tb.drawn_checked, fontsize=7, fontweight="bold", ha="center")

    # Row 2: Sheet number
    ax.text(mx + 0.02, 0.25, "SHEET", fontsize=4, fontweight="bold", color="#666")
    ax.text(mx + mw * 0.5, 0.12, tb.sheet_number, fontsize=16, fontweight="bold", ha="center")
    ax.text(mx + mw * 0.85, 0.08, f"OF {tb.total_sheets}", fontsize=6, fontweight="bold", color="#666", ha="center")
