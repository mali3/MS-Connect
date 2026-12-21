# Census 2025 ZCTA Lookup Asset Provenance

## Source

- **Dataset**: U.S. Census Bureau 2025 National ZCTA Gazetteer (`2025_Gaz_zcta_national.zip`)
- **URL**: `https://www2.census.gov/geo/docs/maps-data/data/gazetteer/2025_Gazetteer/2025_Gaz_zcta_national.zip`
- **Archive Last-Modified Header**: `Wed, 10 Sep 2025 17:30:11 GMT`
- **Archive Size**: `952,026` bytes
- **Archive SHA-256**: `51516a4283bab5cd2376eec75609ddc4b363a18297e8adeeaac7b03cf7c84dbe`
- **Archive Member**: `2025_Gaz_zcta_national.txt` (`2,369,685` bytes, UTF-8, pipe-delimited `|`)
- **Source Columns**: `GEOID|GEOIDFQ|ALAND|AWATER|ALAND_SQMI|AWATER_SQMI|INTPTLAT|INTPTLONG`

## Generated Asset

- **Output Path**: `public/data/zcta-2025.json` (served same-origin at `/data/zcta-2025.json`)
- **Fields Retained**: `GEOID` (string object key, leading zeros preserved), `INTPTLAT` (index `0`), `INTPTLONG` (index `1`)
- **Output Size**: `1,046,906` bytes uncompressed (`377,069` bytes gzipped)
- **Total Rows Read**: `33,791`
- **Valid Records Written**: `33,791`
- **Skipped (invalid GEOID)**: `0`
- **Skipped (invalid coordinates)**: `0`
- **Duplicate GEOIDs**: `0`
- **Leading-Zero ZCTAs Preserved**: `2,583` (e.g., `00601`, `01001`, `02138`, `07030`)
- **Coordinate Bounds**:
  - Latitude: `-14.324258` to `71.264377`
  - Longitude: `-176.632435` to `145.754396`

## Notes and Limitations

- ZCTAs (ZIP Code Tabulation Areas) are approximate Census representations of U.S. Postal Service ZIP code service areas. Some valid postal ZIP codes (such as PO-box-only, military, or unique single-organization ZIP codes) do not have a ZCTA polygon or internal point.
- Coordinates are Census internal points (`INTPTLAT`, `INTPTLONG`) and are intended for approximate distance/radius filtering only, not turn-by-turn navigation or exact clinic addresses.
- The asset is fetched lazily on demand only when a user searches for a valid 5-digit ZIP code that is not already present in the bundled `MI_ZIPS` regional table, and is cached in memory for the remainder of the session.

## Regeneration

```bash
curl -sSL -o /tmp/2025_Gaz_zcta_national.zip \
  "https://www2.census.gov/geo/docs/maps-data/data/gazetteer/2025_Gazetteer/2025_Gaz_zcta_national.zip"
python3 scripts/build-zcta-lookup.py /tmp/2025_Gaz_zcta_national.zip public/data/zcta-2025.json
```
