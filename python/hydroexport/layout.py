"""Shared sheet layout contract — single source of truth for PDF and DXF viewport math."""
from __future__ import annotations

from dataclasses import dataclass

from .gis import auto_scale, compute_viewport
from .models import WellData


@dataclass(frozen=True)
class MapFrame:
    """Dimensions of the usable map area within the sheet (inches)."""
    width_in: float
    height_in: float


@dataclass(frozen=True)
class SheetLayout:
    """Authoritative layout contract consumed by both PDF and DXF renderers.

    All dimensions are in inches (sheet) or feet (viewport).
    """
    # Sheet dimensions
    sheet_width_in: float
    sheet_height_in: float

    # Layout zones
    margin_in: float
    tb_height_in: float      # title block height
    axis_pad_in: float        # clearance between map frame and title block (PDF label space)

    # Map frame (computed)
    map_frame: MapFrame

    # Scale
    scale: float              # feet per inch

    # Viewport in projected coordinates (feet)
    viewport_west: float
    viewport_east: float
    viewport_south: float
    viewport_north: float
    viewport_center_x: float
    viewport_center_y: float

    # Computed extents
    map_extent_e: float       # viewport width in feet
    map_extent_n: float       # viewport height in feet


def compute_sheet_layout(
    wells: list[WellData],
    sheet_width_in: float,
    sheet_height_in: float,
    margin_in: float = 0.6,
    tb_height_in: float = 1.1,
    axis_pad_in: float = 0.55,
    scale_override: float | None = None,
    center_x_override: float | None = None,
    center_y_override: float | None = None,
) -> SheetLayout:
    """Compute a complete sheet layout from wells and sheet parameters.

    This is the single function both PDF and DXF renderers must call.
    """
    # Map frame dimensions
    map_w_in = sheet_width_in - 2 * margin_in
    map_h_in = sheet_height_in - 2 * margin_in - tb_height_in - axis_pad_in

    # Scale
    scale = scale_override or auto_scale(
        wells, sheet_width_in, sheet_height_in, margin_in, tb_height_in + axis_pad_in,
    )

    # Well bounding box
    bbox = compute_viewport(wells, margin_ft=scale * 0.3)
    auto_center_e = (bbox[0] + bbox[2]) / 2
    auto_center_n = (bbox[1] + bbox[3]) / 2
    center_e = center_x_override if center_x_override is not None else auto_center_e
    center_n = center_y_override if center_y_override is not None else auto_center_n

    # Map extent in feet
    map_extent_e = map_w_in * scale
    map_extent_n = map_h_in * scale

    # Viewport bounds
    viewport_west = center_e - map_extent_e / 2
    viewport_east = center_e + map_extent_e / 2
    viewport_south = center_n - map_extent_n / 2
    viewport_north = center_n + map_extent_n / 2

    return SheetLayout(
        sheet_width_in=sheet_width_in,
        sheet_height_in=sheet_height_in,
        margin_in=margin_in,
        tb_height_in=tb_height_in,
        axis_pad_in=axis_pad_in,
        map_frame=MapFrame(width_in=map_w_in, height_in=map_h_in),
        scale=scale,
        viewport_west=viewport_west,
        viewport_east=viewport_east,
        viewport_south=viewport_south,
        viewport_north=viewport_north,
        viewport_center_x=center_e,
        viewport_center_y=center_n,
        map_extent_e=map_extent_e,
        map_extent_n=map_extent_n,
    )
