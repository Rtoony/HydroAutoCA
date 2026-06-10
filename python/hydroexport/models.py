"""Data models for the export pipeline."""
from __future__ import annotations

from dataclasses import dataclass, field
from enum import Enum
from typing import Optional


class SheetSize(Enum):
    LETTER_PORTRAIT = "LETTER_PORTRAIT"      # 8.5 x 11
    LETTER_LANDSCAPE = "LETTER_LANDSCAPE"    # 11 x 8.5
    TABLOID_LANDSCAPE = "TABLOID_LANDSCAPE"  # 17 x 11

    @property
    def width_in(self) -> float:
        return {
            "LETTER_PORTRAIT": 8.5,
            "LETTER_LANDSCAPE": 11.0,
            "TABLOID_LANDSCAPE": 17.0,
        }[self.value]

    @property
    def height_in(self) -> float:
        return {
            "LETTER_PORTRAIT": 11.0,
            "LETTER_LANDSCAPE": 8.5,
            "TABLOID_LANDSCAPE": 11.0,
        }[self.value]


class ExhibitType(Enum):
    POTENTIOMETRIC = "potentiometric"
    ISOCONCENTRATION = "isoconcentration"


class SurfaceParameter(Enum):
    ELEVATION = "elevation"
    BENZENE = "benzene"
    MTBE = "mtbe"
    TOLUENE = "toluene"
    XYLENE = "xylene"
    NITRATE = "nitrate"
    PCE = "pce"
    TPH_G = "tph_g"


@dataclass
class WellData:
    id: str
    name: str
    lat: float
    lon: float
    toc: float
    dtw: float
    elevation: float
    surveyed_easting: float | None = None
    surveyed_northing: float | None = None
    geometry_srid: int | None = None
    geometry_source: str | None = None
    benzene: float = 0.0
    mtbe: float = 0.0
    toluene: float = 0.0
    xylene: float = 0.0
    nitrate: float = 0.0
    pce: float = 0.0
    tph_g: float = 0.0
    sample_date: str | None = None
    easting: float = 0.0  # populated by projection
    northing: float = 0.0


@dataclass
class OrgBranding:
    name: str
    logo_url: Optional[str] = None
    address: Optional[str] = None
    city_state_zip: Optional[str] = None
    phone: Optional[str] = None
    website: Optional[str] = None


@dataclass
class ProjectInfo:
    project_id: str
    project_name: str
    project_address: str
    job_number: str
    exhibit_date: str
    sheet1_title: str
    sheet2_title: str
    sheet3_title: str
    drawn_by: str
    checked_by: str
    client_name: str = ""
    site_name: str = ""
    branding: Optional[OrgBranding] = None


@dataclass
class LayerConfig:
    wells: bool = True
    contours: bool = True
    tin: bool = False
    basemap: bool = True
    gradient_arrow: bool = True
    data_table: bool = True
    well_labels: bool = True


@dataclass
class ContourLabelConfig:
    mode: str = "auto"
    suppressed_levels: list[float] = field(default_factory=list)


@dataclass
class InterpretationConfig:
    clip_buffer_ft: float = 0.0
    simplify_tolerance_ft: float = 0.0
    contour_labels: ContourLabelConfig = field(default_factory=ContourLabelConfig)


@dataclass
class ExhibitSpec:
    """Drives a single repeatable export."""
    project_id: str
    exhibit_type: ExhibitType
    surface_parameter: SurfaceParameter
    selected_event_date: str
    interpretation_boundary: dict | None = None
    interpretation_config: InterpretationConfig = field(default_factory=InterpretationConfig)
    sheet_size: SheetSize = SheetSize.LETTER_PORTRAIT
    target_srid: int = 2226  # NAD83 / California zone 2 (ft)
    contour_interval: float = 0.5
    basemap_source: str = "esri_worldimagery"
    layer_config: LayerConfig = field(default_factory=LayerConfig)
    output_dir: str = "output"
    # viewport override (if None, auto-fit to wells)
    viewport_center_x: Optional[float] = None
    viewport_center_y: Optional[float] = None
    viewport_scale: Optional[float] = None  # ft per inch


@dataclass
class MonitoringEvent:
    id: str
    project_id: str
    organization_id: str
    name: str
    event_date: str  # ISO date string


@dataclass
class ChartLayerConfig:
    show_points: bool = True
    show_lines: bool = True
    show_grid: bool = True
    show_legend: bool = True
    log_scale: bool = False


@dataclass
class ChartSpec:
    id: str
    project_id: str
    organization_id: str
    name: str
    well_ids: list[str]
    analytes: list[str]
    monitoring_event_id: Optional[str] = None
    start_date: Optional[str] = None
    end_date: Optional[str] = None
    sheet_size: SheetSize = SheetSize.TABLOID_LANDSCAPE
    layer_config: ChartLayerConfig = field(default_factory=ChartLayerConfig)
