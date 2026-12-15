# GEO-03 — OpenLayers map integration
Static additive module at `research/map/`; no overwrite of existing site or GEO-02 source. OpenLayers 10.6.1 hosted build, OSM tiles with default attribution. Internet required for library and tiles. For production consider vendoring/building OL and reviewing OSM tile usage policy.

## Scope
03a static shell; 03b OSM + GeoJSON EPSG:4326 → EPSG:3857; 03c magnitude styling; 03d cluster toggle and cluster member selection; 03e details/provenance; 03f inclusive Vietnam-date, magnitude, depth and accent-insensitive location filters; 03g linked paginated list, selection highlight and fit; 03h model tests and deployment guidance.

## Local acceptance
From repository root, first apply GEO-02, then:
```sh
python research/normalize.py --input data/articles.jsonl --output research/data
node --test research/map/model.test.mjs
python -m http.server 8000
```
Open http://localhost:8000/research/map/. Verify tiles and features load, cluster click shows members, selection highlights marker, dates use Hanoi wall-clock dates, invalid ranges show warning, missing coordinates stay in list, original source link opens, reset restores all rows. No event-location guessing. If existing Pages workflow publishes a staging directory, copy `research/map/` and generated `research/data/` into the same relative structure in that directory; do not change the current workflow blindly. Dataset generation must run before upload. Browser acceptance and full dataset reconciliation remain pending.
