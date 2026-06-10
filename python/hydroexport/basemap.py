"""Basemap tile fetching and caching for exhibit backgrounds."""
from __future__ import annotations

import hashlib
import json
import os
from datetime import UTC, datetime
from pathlib import Path
from typing import Optional

import numpy as np


DEFAULT_TILE_CACHE_DIR = Path(os.environ.get("HYDROAUTOCA_TILE_CACHE_DIR", "/app/var/tile-cache"))
BASEMAP_METADATA_PATH = os.environ.get("HYDROAUTOCA_BASEMAP_METADATA_PATH")


def _normalize_bbox(bbox: tuple[float, float, float, float]) -> list[float]:
    return [round(value, 3) for value in bbox]


def _build_cache_key(bbox: tuple[float, float, float, float], source: str, target_srid: int) -> str:
    normalized = {
        "bbox": _normalize_bbox(bbox),
        "source": source,
        "targetSrid": target_srid,
    }
    return hashlib.md5(json.dumps(normalized, sort_keys=True).encode()).hexdigest()


def _write_metadata(metadata: dict[str, object]) -> None:
    if not BASEMAP_METADATA_PATH:
        return

    metadata_path = Path(BASEMAP_METADATA_PATH)
    metadata_path.parent.mkdir(parents=True, exist_ok=True)
    metadata_path.write_text(json.dumps(metadata, sort_keys=True), encoding="utf-8")


def fetch_basemap(
    bbox: tuple[float, float, float, float],
    target_srid: int = 2226,
    source: str = "esri_worldimagery",
    dpi: int = 150,
) -> Optional[tuple[np.ndarray, tuple]]:
    """Fetch basemap tiles for the given bounding box in projected CRS."""
    import contextily as cx

    tile_cache_dir = DEFAULT_TILE_CACHE_DIR
    tile_cache_dir.mkdir(parents=True, exist_ok=True)

    cache_key = _build_cache_key(bbox, source, target_srid)
    cache_path = tile_cache_dir / f"{cache_key}.npz"

    metadata: dict[str, object] = {
        "source": source,
        "targetSrid": target_srid,
        "bbox": _normalize_bbox(bbox),
        "cacheKey": cache_key,
        "cachePath": str(cache_path),
        "dpi": dpi,
        "status": "not_attempted",
        "fetched": False,
        "cacheHit": False,
        "fetchedAt": None,
    }

    if cache_path.exists():
        data = np.load(cache_path, allow_pickle=True)
        metadata["status"] = "cache_hit"
        metadata["cacheHit"] = True
        _write_metadata(metadata)
        return data["img"], tuple(data["extent"])

    providers = {
        "esri_worldimagery": cx.providers.Esri.WorldImagery,
        "osm": cx.providers.OpenStreetMap.Mapnik,
        "esri_topo": cx.providers.Esri.WorldTopoMap,
    }
    provider = providers.get(source, cx.providers.Esri.WorldImagery)

    try:
        img, extent = cx.bounds2img(
            bbox[0], bbox[1], bbox[2], bbox[3],
            source=provider,
            ll=False,
        )
        np.savez_compressed(cache_path, img=img, extent=np.array(extent))
        metadata["status"] = "fetched"
        metadata["fetched"] = True
        metadata["fetchedAt"] = datetime.now(UTC).isoformat()
        _write_metadata(metadata)
        return img, extent
    except Exception as error:
        metadata["status"] = "fetch_failed"
        metadata["error"] = str(error)
        _write_metadata(metadata)
        print(f"Warning: basemap fetch failed: {error}")
        return None
