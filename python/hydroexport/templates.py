"""Title block template definitions — data-driven, consumed by renderers."""
from __future__ import annotations

from dataclasses import dataclass, field
from typing import Any

from .models import OrgBranding


@dataclass
class TitleBlockField:
    """A single field in a title block template."""
    key: str           # data key from TitleBlockData (e.g. "project_name")
    label: str         # display label (e.g. "PROJECT")
    font_size: float   # relative size (1.0 = standard)
    font_weight: str   # "normal" or "bold"


@dataclass
class TitleBlockColumn:
    """A column in the title block layout."""
    name: str
    width_ratio: float  # fraction of total title block width
    fields: list[TitleBlockField] = field(default_factory=list)
    subdivisions: list[dict[str, Any]] = field(default_factory=list)


@dataclass
class TitleBlockTemplate:
    """Complete title block template definition."""
    name: str
    columns: list[TitleBlockColumn]

    def to_dict(self) -> dict:
        """Serialize for JSON storage in DB."""
        return {
            "name": self.name,
            "columns": [
                {
                    "name": col.name,
                    "width_ratio": col.width_ratio,
                    "fields": [
                        {"key": f.key, "label": f.label, "font_size": f.font_size, "font_weight": f.font_weight}
                        for f in col.fields
                    ],
                    "subdivisions": col.subdivisions,
                }
                for col in self.columns
            ],
        }


# --- Built-in templates ---

STANDARD_LETTER_PORTRAIT = TitleBlockTemplate(
    name="standard_letter_portrait",
    columns=[
        TitleBlockColumn(
            name="consultant",
            width_ratio=0.18,
            fields=[
                TitleBlockField("consultant_name", "", 1.0, "bold"),
                TitleBlockField("consultant_address", "", 0.7, "normal"),
                TitleBlockField("consultant_city", "", 0.7, "normal"),
            ],
        ),
        TitleBlockColumn(
            name="revision",
            width_ratio=0.08,
            fields=[
                TitleBlockField("revision_number", "REV", 0.6, "bold"),
            ],
        ),
        TitleBlockColumn(
            name="project_info",
            width_ratio=0.46,
            fields=[
                TitleBlockField("project_name", "PROJECT", 1.2, "bold"),
                TitleBlockField("project_address", "", 0.8, "normal"),
                TitleBlockField("sheet_title", "SHEET TITLE", 1.4, "bold"),
            ],
        ),
        TitleBlockColumn(
            name="metadata",
            width_ratio=0.28,
            subdivisions=[
                {"row": 0, "col": 0, "key": "date", "label": "DATE", "font_size": 0.85},
                {"row": 0, "col": 1, "key": "job_number", "label": "JOB NO.", "font_size": 0.85},
                {"row": 1, "col": 0, "key": "scale_text", "label": "SCALE", "font_size": 0.8},
                {"row": 1, "col": 1, "key": "drawn_checked", "label": "DRWN/CHKD", "font_size": 0.8},
                {"row": 2, "col_span": 2, "key": "sheet_number", "label": "SHEET", "font_size": 1.8},
            ],
        ),
    ],
)

STANDARD_TABLOID_LANDSCAPE = TitleBlockTemplate(
    name="standard_tabloid_landscape",
    columns=[
        TitleBlockColumn(
            name="consultant",
            width_ratio=0.15,
            fields=[
                TitleBlockField("consultant_name", "", 1.0, "bold"),
                TitleBlockField("consultant_address", "", 0.7, "normal"),
                TitleBlockField("consultant_city", "", 0.7, "normal"),
            ],
        ),
        TitleBlockColumn(
            name="revision",
            width_ratio=0.05,
            fields=[
                TitleBlockField("revision_number", "REV", 0.6, "bold"),
            ],
        ),
        TitleBlockColumn(
            name="project_info",
            width_ratio=0.55,
            fields=[
                TitleBlockField("project_name", "PROJECT", 1.2, "bold"),
                TitleBlockField("project_address", "", 0.8, "normal"),
                TitleBlockField("sheet_title", "SHEET TITLE", 1.4, "bold"),
            ],
        ),
        TitleBlockColumn(
            name="metadata",
            width_ratio=0.25,
            subdivisions=[
                {"row": 0, "col": 0, "key": "date", "label": "DATE", "font_size": 0.85},
                {"row": 0, "col": 1, "key": "job_number", "label": "JOB NO.", "font_size": 0.85},
                {"row": 1, "col": 0, "key": "scale_text", "label": "SCALE", "font_size": 0.8},
                {"row": 1, "col": 1, "key": "drawn_checked", "label": "DRWN/CHKD", "font_size": 0.8},
                {"row": 2, "col_span": 2, "key": "sheet_number", "label": "SHEET", "font_size": 1.8},
            ],
        ),
    ],
)


# Registry of available templates
TEMPLATES: dict[str, TitleBlockTemplate] = {
    "standard_letter_portrait": STANDARD_LETTER_PORTRAIT,
    "standard_tabloid_landscape": STANDARD_TABLOID_LANDSCAPE,
}


def get_template(name: str) -> TitleBlockTemplate:
    """Look up a template by name."""
    template = TEMPLATES.get(name)
    if template is None:
        raise ValueError(f"Unknown title block template: {name!r}. Available: {list(TEMPLATES)}")
    return template


@dataclass
class ResolvedTitleBlock:
    """Title block with all fields resolved from project/spec data.

    This is what the renderers actually consume — no more hardcoded text assumptions.
    """
    template: TitleBlockTemplate

    # Consultant
    consultant_name: str = "ACME HYDROGEOLOGY"
    consultant_address: str = "123 Aquifer Lane"
    consultant_city: str = "Santa Rosa, CA 95401"

    # Project
    project_name: str = ""
    project_address: str = ""
    sheet_title: str = ""

    # Metadata
    date: str = ""
    job_number: str = ""
    scale_text: str = "N.T.S."
    drawn_by: str = ""
    checked_by: str = ""
    drawn_checked: str = ""

    # Sheet
    sheet_number: str = "1"
    total_sheets: str = "2"
    revision_number: str = "1"

    def get_field(self, key: str) -> str:
        """Resolve a field key to its display value."""
        return getattr(self, key, "")


def resolve_title_block(
    template_name: str,
    project_name: str,
    project_address: str,
    sheet_title: str,
    job_number: str,
    date: str,
    drawn_by: str,
    checked_by: str,
    scale_text: str,
    sheet_number: str,
    total_sheets: str = "2",
    overrides: dict[str, str] | None = None,
    branding: OrgBranding | None = None,
) -> ResolvedTitleBlock:
    """Build a fully resolved title block from project data + optional overrides."""
    template = get_template(template_name)
    tb = ResolvedTitleBlock(
        template=template,
        project_name=project_name,
        project_address=project_address,
        sheet_title=sheet_title,
        job_number=job_number,
        date=date,
        scale_text=scale_text,
        drawn_by=drawn_by,
        checked_by=checked_by,
        drawn_checked=f"{drawn_by}/{checked_by}",
        sheet_number=sheet_number,
        total_sheets=total_sheets,
    )

    if branding:
        tb.consultant_name = branding.name
        if branding.address:
            tb.consultant_address = branding.address
        if branding.city_state_zip:
            tb.consultant_city = branding.city_state_zip

    # Apply overrides from titleBlockConfig
    if overrides:
        for key, value in overrides.items():
            if hasattr(tb, key):
                object.__setattr__(tb, key, value)

    return tb
