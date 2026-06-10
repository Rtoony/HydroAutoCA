"""GIS utilities — projection, contouring, gradient calculation."""
from __future__ import annotations

import math
from typing import Optional

import numpy as np
from pyproj import Transformer
from scipy.interpolate import LinearNDInterpolator
from scipy.spatial import Delaunay
from shapely.geometry import GeometryCollection, LineString, MultiLineString, Polygon, shape
from shapely.geometry.base import BaseGeometry

from .models import InterpretationConfig, SurfaceParameter, WellData


# NAD83 California Zone 2 (US feet)
DEFAULT_SRID = 2226


def project_wells(wells: list[WellData], target_srid: int = DEFAULT_SRID) -> list[WellData]:
    """Populate authoritative projected coordinates for export.

    Preference order:
    1. Stored surveyed projected coordinates when geometry_srid is available
    2. Fallback reprojection from WGS84 lat/lon
    """
    fallback_transformer = Transformer.from_crs("EPSG:4326", f"EPSG:{target_srid}", always_xy=True)
    for w in wells:
        if w.surveyed_easting is not None and w.surveyed_northing is not None and w.geometry_srid:
            if w.geometry_srid == target_srid:
                w.easting = w.surveyed_easting
                w.northing = w.surveyed_northing
                continue
            transformer = Transformer.from_crs(f"EPSG:{w.geometry_srid}", f"EPSG:{target_srid}", always_xy=True)
            w.easting, w.northing = transformer.transform(w.surveyed_easting, w.surveyed_northing)
            continue

        w.easting, w.northing = fallback_transformer.transform(w.lon, w.lat)
    return wells


def get_value(well: WellData, param: SurfaceParameter) -> float:
    """Get the value for a given surface parameter from a well."""
    return getattr(well, param.value)


def compute_viewport(wells: list[WellData], margin_ft: float = 80.0):
    """Compute bounding box in projected coordinates with margin."""
    eastings = [w.easting for w in wells]
    northings = [w.northing for w in wells]
    min_e, max_e = min(eastings), max(eastings)
    min_n, max_n = min(northings), max(northings)
    return (
        min_e - margin_ft,
        min_n - margin_ft,
        max_e + margin_ft,
        max_n + margin_ft,
    )


def auto_scale(wells: list[WellData], sheet_w_in: float, sheet_h_in: float,
               margin_in: float = 1.5, tb_height_in: float = 1.2) -> float:
    """Compute scale (ft/inch) that fits all wells on the sheet.

    Returns the next standard engineering scale >= the required minimum.
    """
    usable_w = sheet_w_in - 2 * margin_in
    usable_h = sheet_h_in - 2 * margin_in - tb_height_in

    bbox = compute_viewport(wells, margin_ft=40)
    extent_e = bbox[2] - bbox[0]
    extent_n = bbox[3] - bbox[1]

    required_scale = max(extent_e / usable_w, extent_n / usable_h)

    # Standard engineering scales
    standard_scales = [10, 20, 30, 40, 50, 60, 80, 100, 200]
    for s in standard_scales:
        if s >= required_scale:
            return float(s)
    return float(standard_scales[-1])


def build_delaunay(wells: list[WellData]):
    """Build Delaunay triangulation from projected well coordinates."""
    points = np.array([[w.easting, w.northing] for w in wells])
    if len(points) < 3:
        return None, points
    tri = Delaunay(points)
    return tri, points


def generate_contours(wells: list[WellData], param: SurfaceParameter,
                      interval: float, grid_resolution: int = 200,
                      clip_polygon: BaseGeometry | None = None):
    """Generate contour lines using scipy interpolation on a regular grid.

    Returns list of (level, LineString or MultiLineString).
    """
    if len(wells) < 3:
        return []

    points = np.array([[w.easting, w.northing] for w in wells])
    values = np.array([get_value(w, param) for w in wells])

    bbox = compute_viewport(wells, margin_ft=20)
    xi = np.linspace(bbox[0], bbox[2], grid_resolution)
    yi = np.linspace(bbox[1], bbox[3], grid_resolution)
    xi_grid, yi_grid = np.meshgrid(xi, yi)

    # Linear interpolation (respects TIN exactly)
    interp = LinearNDInterpolator(points, values)
    zi_grid = interp(xi_grid, yi_grid)

    # Generate contour levels
    valid = values[~np.isnan(values)]
    if len(valid) == 0:
        return []
    z_min, z_max = np.nanmin(valid), np.nanmax(valid)
    start = math.ceil(z_min / interval) * interval
    levels = np.arange(start, z_max + interval / 2, interval)

    import matplotlib
    matplotlib.use("Agg")
    import matplotlib.pyplot as plt

    fig, ax = plt.subplots()
    cs = ax.contour(xi_grid, yi_grid, zi_grid, levels=levels)

    contour_lines = []
    for i, level in enumerate(cs.levels):
        segments = cs.allsegs[i]
        lines = []
        for seg in segments:
            if len(seg) >= 2:
                lines.append(LineString(seg))
        if lines:
            geometry = lines[0] if len(lines) == 1 else MultiLineString(lines)
            if clip_polygon is not None:
                geometry = geometry.intersection(clip_polygon)
            for clipped_geometry in _extract_linework(geometry):
                contour_lines.append((float(level), clipped_geometry))
    plt.close(fig)

    return contour_lines


def geometry_from_geojson(geojson: dict | None) -> BaseGeometry | None:
    """Create a shapely Polygon or MultiPolygon from GeoJSON-like coordinates."""
    if not geojson:
        return None
    geometry_type = geojson.get("type")
    if geometry_type not in {"Polygon", "MultiPolygon"}:
        raise ValueError("Interpretation boundary must be a GeoJSON Polygon or MultiPolygon.")

    geometry = shape(geojson)
    if geometry.is_empty or geometry.area <= 0:
        raise ValueError("Interpretation boundary geometry must be valid and non-empty.")

    if not geometry.is_valid:
        geometry = geometry.buffer(0)

    if geometry.is_empty or geometry.area <= 0:
        raise ValueError("Interpretation boundary geometry must be valid and non-empty.")
    return geometry


def refine_clip_geometry(
    geometry: BaseGeometry | None,
    config: InterpretationConfig | None = None,
) -> BaseGeometry | None:
    """Apply clip refinement controls before contour clipping."""
    if geometry is None:
        return None

    clip_geometry = geometry
    if not clip_geometry.is_valid:
        clip_geometry = clip_geometry.buffer(0)

    if config is not None:
        if config.clip_buffer_ft:
            clip_geometry = clip_geometry.buffer(config.clip_buffer_ft)
        if config.simplify_tolerance_ft:
            clip_geometry = clip_geometry.simplify(config.simplify_tolerance_ft, preserve_topology=True)

    if not clip_geometry.is_valid:
        clip_geometry = clip_geometry.buffer(0)

    if clip_geometry.is_empty or clip_geometry.area <= 0:
        raise ValueError("Interpretation boundary refinement produced an empty geometry.")
    return clip_geometry


def _extract_linework(geometry):
    if geometry.is_empty:
        return []
    if isinstance(geometry, LineString):
        return [geometry]
    if isinstance(geometry, MultiLineString):
        return [line for line in geometry.geoms if not line.is_empty and len(line.coords) >= 2]
    if isinstance(geometry, GeometryCollection):
        parts = []
        for sub_geometry in geometry.geoms:
            parts.extend(_extract_linework(sub_geometry))
        return parts
    return []


def calculate_gradient(wells: list[WellData]):
    """Calculate groundwater gradient via least-squares plane fit.

    Returns (magnitude_ft_per_ft, bearing_degrees).
    """
    if len(wells) < 3:
        return 0.0, 0.0

    points = np.array([[w.easting, w.northing, w.elevation] for w in wells])
    x, y, z = points[:, 0], points[:, 1], points[:, 2]

    # Center for numerical stability
    mx, my, mz = x.mean(), y.mean(), z.mean()
    dx, dy, dz = x - mx, y - my, z - mz

    # Least squares: z = Ax + By + C
    xx = np.dot(dx, dx)
    xy = np.dot(dx, dy)
    xz = np.dot(dx, dz)
    yy = np.dot(dy, dy)
    yz = np.dot(dy, dz)

    det = xx * yy - xy * xy
    if abs(det) < 1e-12:
        return 0.0, 0.0

    A = (yy * xz - xy * yz) / det
    B = (xx * yz - xy * xz) / det

    magnitude = math.sqrt(A * A + B * B)

    # Flow direction (downhill): bearing from North
    angle_rad = math.atan2(-A, -B)  # -A=East, -B=North components of flow
    bearing = 90 - math.degrees(angle_rad)
    if bearing < 0:
        bearing += 360
    if bearing >= 360:
        bearing -= 360

    return magnitude, bearing
