# GEO-02 normalization implementation

Run from repository root with Python 3.10+:

```sh
python -m unittest discover -s research/tests -v
python research/normalize.py --input data/articles.jsonl --output research/data
```

Input stays unchanged. Outputs: events.json (all unique article identities), events.csv, events.geojson (valid coordinate pairs only; EPSG:4326 longitude/latitude), quality-report.json (input hash, accounting, invalid rows, duplicates and conflicts). Missing values are null, never zero-filled. GMT takes precedence over Hanoi wall clock; legacy Hanoi +00:00 is reinterpreted as +07:00. Duplicate article IDs/URLs are consolidated, first non-null value retained and conflicting values flagged. This is article-level deduplication, not proof of distinct physical events. Raw-text fallback handles common Vietnamese patterns; unparsed fields require review. Magnitude type and historical administrative boundaries are not inferred. Source URL and input line references remain available.

OpenLayers should load events.geojson with dataProjection EPSG:4326 and featureProjection matching the view (usually EPSG:3857). Unmapped records remain in events.json and CSV. The supplied workflow builds and uploads artifacts; it does not replace the current Pages deployment. Integrate the normalization command into the existing Pages build before deployment, once its workflow is verified.

Acceptance: fixture tests pass; run on the full historical source and review quality-report before publishing. Counts from GEO-01 are baseline, not expected exact normalized counts. Scope 02f–02h assumed to be validation, exports, and automated verification because exact prior subtask text was unavailable.
