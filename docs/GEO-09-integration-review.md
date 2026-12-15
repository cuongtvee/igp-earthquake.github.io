# GEO-09b.4 — Integration fixes (RC2)

Baseline: GEO-08(1).zip, SHA-256 `67019ac9094c35505c2056751ef1e4ee04e5b99584bda3026a51343ea1c3eb0c`.
Overlay only on dev/geo-v1. Existing data and legacy index are not included or replaced. All baseline source paths are preserved.

## Changes
- Normalize: group linked ID/URL aliases transitively; keep earliest row, preserve source lines, flag field conflicts, list duplicate alias IDs/URLs in the quality report. This is bulletin-identity reconciliation, not physical-event deduplication. Conflicting groups still need scientific review.
- Crawler: incremental mode defaults to 30 pages max, stops after two successive pages containing only previously known IDs. Reaching cap without overlap, repeated or empty page, or parsing failure aborts before writing. Historical backfill accepts explicit `--mode backfill --start-page N --pages M`; no automatic full archive guarantee. Existing raw JSONL bytes retained. New title and publication date extracted only if suitable metadata is available; slug is retained. Images/raw HTML and complete legacy CSV regeneration not implemented.
- CI: quality workflow runs Python, JS, normalization, validation, acceptance and static build on PRs/pushes; Pages builds and uploads before committing data, checks branch head, deploys only after build job success. Source commit and site deployment are not atomic: failed Pages deployment can leave a newer dataset in Git and the old deployed site.
- Schedule: `0 5,11,17,23 * * *` UTC (00/06/12/18 ICT). Scheduled jobs skip unless repo variable `GEO_ENABLE_SCHEDULE=true`. Enable only after manual live crawler and browser tests. Manual workflow dispatch on main with crawl enabled is available independently.
- Site: displays latest event time, last successful crawl that added data (if recorded), and build time separately. Generated assets/caches ignored.

## Evidence
- 17 Python and 49 JS tests passed (66 total); 7 new Python regression tests.
- Normalize, validate, seismic acceptance, build and JS syntax check passed using a 3-record reduced fixture from the prior review; not a full historical dataset acceptance.
- Full historical data, live IGP source, real browser/CDN, GitHub workflow execution, Pages deployment: not verified in this environment.
- Direct Git network access from archive-processing runtime failed DNS resolution. Source package is ready for manual local Git import; GitHub connector can record status but does not accept local archive path as a source upload.

## Local integration
From the repository root with clean worktree, switch to dev/geo-v1, extract the RC2 ZIP there, and run:

```sh
python3 -m unittest discover -s research/tests -v
node --test research/map/*.test.mjs
python3 research/normalize.py
python3 research/validate.py
node research/map/acceptance.mjs
python3 research/build_site.py
python3 -m http.server 8000 --directory _geo_site
```

Browse http://localhost:8000/research/map/ and verify legacy root, UI controls, links, OpenLayers and OSM. Review `git status` and stage only `research/`, `.github/workflows/`, `.gitignore`, and this document. No generated data, synthetic fixtures or raw data edits should be staged in this source-only commit. Push dev/geo-v1, inspect CI, then merge only after GEO-09c/d acceptance. Set Pages source to GitHub Actions and verify no conflicting workflow before deployment. For manual crawler acceptance, work on a temporary copy of raw catalog first, then dispatch the production workflow after review.
