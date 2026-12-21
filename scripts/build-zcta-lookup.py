#!/usr/bin/env python3
"""Build a compact same-origin Census 2025 ZCTA lookup asset.

Usage:
    python3 scripts/build-zcta-lookup.py /path/to/2025_Gaz_zcta_national.zip [output_path]

Reads the pipe-delimited (or tab-delimited) Census ZCTA Gazetteer file directly
from the downloaded ZIP archive, validates GEOID/INTPTLAT/INTPTLONG, preserves
leading zeros, and writes compact JSON containing only coordinates keyed by
5-digit ZCTA code.
"""

from __future__ import annotations

import hashlib
import io
import json
import math
import re
import sys
import zipfile
from pathlib import Path

SOURCE_URL = (
    "https://www2.census.gov/geo/docs/maps-data/data/gazetteer/"
    "2025_Gazetteer/2025_Gaz_zcta_national.zip"
)
ZIP_RE = re.compile(r"^\d{5}$")


def parse_number(raw: str) -> float | None:
    value = raw.strip()
    if not value:
        return None
    try:
        num = float(value)
    except ValueError:
        return None
    return num if math.isfinite(num) else None


def round_compact(num: float) -> float:
    # Retain full precision provided by Census (up to 6 decimal places),
    # stripping floating-point artifacts without dropping source digits.
    return round(num, 6)


def main() -> int:
    if len(sys.argv) < 2:
        print("Usage: build-zcta-lookup.py <input.zip> [output.json]", file=sys.stderr)
        return 1

    input_zip = Path(sys.argv[1])
    output_json = Path(sys.argv[2]) if len(sys.argv) >= 3 else Path("public/data/zcta-2025.json")

    zip_bytes = input_zip.read_bytes()
    sha256 = hashlib.sha256(zip_bytes).hexdigest()

    zctas: dict[str, list[float]] = {}
    stats = {
        "totalRows": 0,
        "accepted": 0,
        "skippedInvalidGeoid": 0,
        "skippedInvalidCoords": 0,
        "duplicates": 0,
        "leadingZeroCount": 0,
        "minLat": math.inf,
        "maxLat": -math.inf,
        "minLng": math.inf,
        "maxLng": -math.inf,
    }

    with zipfile.ZipFile(io.BytesIO(zip_bytes)) as archive:
        txt_members = [name for name in archive.namelist() if name.lower().endswith(".txt")]
        if not txt_members:
            raise ValueError("No .txt Gazetteer file found inside ZIP archive.")
        member_name = txt_members[0]

        with archive.open(member_name) as raw_file:
            text_stream = io.TextIOWrapper(raw_file, encoding="utf-8-sig")
            header_line = text_stream.readline().rstrip("\r\n")
            delimiter = "|" if "|" in header_line else "\t"
            headers = [h.strip().upper() for h in header_line.split(delimiter)]

            try:
                idx_geoid = headers.index("GEOID")
                idx_lat = headers.index("INTPTLAT")
                idx_lng = headers.index("INTPTLONG")
            except ValueError as exc:
                raise ValueError(f"Missing required column in header {headers!r}") from exc

            for line in text_stream:
                stripped = line.rstrip("\r\n")
                if not stripped:
                    continue
                stats["totalRows"] += 1
                parts = stripped.split(delimiter)
                if len(parts) <= max(idx_geoid, idx_lat, idx_lng):
                    stats["skippedInvalidCoords"] += 1
                    continue

                geoid = parts[idx_geoid].strip()
                if not ZIP_RE.match(geoid):
                    stats["skippedInvalidGeoid"] += 1
                    continue

                lat = parse_number(parts[idx_lat])
                lng = parse_number(parts[idx_lng])
                if lat is None or lng is None or not (-90.0 <= lat <= 90.0) or not (-180.0 <= lng <= 180.0):
                    stats["skippedInvalidCoords"] += 1
                    continue

                if geoid in zctas:
                    stats["duplicates"] += 1
                    continue

                lat_val = round_compact(lat)
                lng_val = round_compact(lng)
                zctas[geoid] = [lat_val, lng_val]
                stats["accepted"] += 1
                if geoid.startswith("0"):
                    stats["leadingZeroCount"] += 1
                stats["minLat"] = min(stats["minLat"], lat_val)
                stats["maxLat"] = max(stats["maxLat"], lat_val)
                stats["minLng"] = min(stats["minLng"], lng_val)
                stats["maxLng"] = max(stats["maxLng"], lng_val)

    ordered = dict(sorted(zctas.items()))
    payload = {
        "source": "U.S. Census Bureau 2025 ZCTA Gazetteer",
        "sourceUrl": SOURCE_URL,
        "member": member_name,
        "fields": ["INTPTLAT", "INTPTLONG"],
        "recordCount": len(ordered),
        "zctas": ordered,
    }

    output_json.parent.mkdir(parents=True, exist_ok=True)
    serialized = json.dumps(payload, separators=(",", ":"), ensure_ascii=True)
    output_json.write_text(serialized, encoding="utf-8")

    # Quick spot checks
    sample_keys = ["00601", "01001", "02138", "07030", "10001", "48150", "48201", "60605", "90210", "96815", "99501"]
    samples = {k: ordered.get(k) for k in sample_keys}

    print(
        json.dumps(
            {
                "outputPath": str(output_json),
                "outputBytes": output_json.stat().st_size,
                "sourceZipBytes": len(zip_bytes),
                "sourceZipSha256": sha256,
                "memberName": member_name,
                "delimiter": delimiter,
                "headers": headers,
                "stats": stats,
                "samples": samples,
            },
            indent=2,
        )
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
