# GEO-09 — Source recovery, integration & deployment

Status: IN PROGRESS. GitHub branch creation succeeded; original GEO-08 RC1 archive is not yet available for inspection. Do not treat this document as implementation or test evidence.

## Baseline
- Base: main at 7cc8c9dc9a94d9398ba4cc536dccd2ba3bbcea10.
- Integration branch: dev/geo-v1.
- Existing root: .nojekyll, README.md, index.html, data/.
- Existing data: article_urls.json, articles.csv, articles.jsonl, errors.jsonl, images/, raw_html/.
- Previous session reported 59/59 tests passing for GEO-08, not independently reproduced here.
- Expected archive: GEO-08.zip (generated in the 14 Dec 2026 GEO-08 conversation). Recover original bytes; do not substitute an unrelated demo.

## Acceptance checklist
- [x] GEO-09a: Create integration branch through GitHub.
- [ ] GEO-09b: Recover archive, record SHA-256, inspect file list and source; exclude secrets, caches, generated artifacts. Merge source without overwriting legacy site or data blindly. Compare against GEO-01–08 requirements.
- [ ] GEO-09c: Audit real dataset, event IDs, dedup, timestamps/timezones, coordinate bounds, magnitude/depth units, provenance and rejected records. Record before/after counts and data hashes. Preserve historical source records.
- [ ] GEO-09d: Re-run actual Python and JS test suites and browser acceptance. Zero discovered tests is a failure. Verify map, filters, temporal/spatial analysis, Gutenberg–Richter, overlay provenance and research workspace per recovered requirements.
- [ ] GEO-09e: Build static production artifact; confirm project-relative URLs, preserve legacy root, publish research UI at /research/. Check all referenced assets exist; do not publish private files.
- [ ] GEO-09f: Review actual workflows; test PR CI, build on main, Pages deploy with job-scoped permissions. Protect production from invalid dataset or failed build.
- [ ] GEO-09g: Select GitHub Actions under Settings > Pages after review; merge only after tests pass; confirm deployment run and URL.
- [ ] GEO-09h: Smoke test production root and /research/, browser console, real data, links, filters and analytics; document deployment SHA and rollback procedure.

## Expected commands (validate against recovered source)
```bash
python3 -m unittest discover -s research/tests -v
node --test research/map/*.test.mjs
python3 research/normalize.py
python3 research/validate.py
node research/map/acceptance.mjs
python3 research/build_site.py
python3 -m http.server 8000 --directory _geo_site
```

## GEO-10 (after GEO-09 acceptance)
Scheduled incremental update at 00:00, 06:00, 12:00, 18:00 ICT (cron UTC: '0 5,11,17,23 * * *'); manual dispatch. Respect source crawl constraints, bounded retries, dedup and provenance; preserve last valid dataset and site on failure. Use shared build/deploy logic from the scheduled workflow rather than depending on push events created by GITHUB_TOKEN. Serialize production deployments; no schedule is active yet.

## Release decision
NO-GO until original source is recovered, reviewed, built, and tested with real data. No changes to main or existing production site are authorized by this plan alone.
