> **RC2 update:** See `docs/GEO-09-integration-review.md` for current crawler behavior, schedule and acceptance. This document describes the original RC1 baseline.

# GEO-08 — Integration and deployment (release candidate)

Overlay this archive on the existing repository root. Existing raw data is not included or replaced. GEO-02 through GEO-07 are consolidated. Do not deploy synthetic data.

## Local acceptance

```sh
python -m unittest discover -s research/tests -v
node --test research/map/*.test.mjs
python research/normalize.py
python research/validate.py
node research/map/acceptance.mjs
python research/build_site.py
python -m http.server 8000 --directory _geo_site
```

Open `/research/map/`. Exercise all four analytics buttons, map clustering and filters, ST animation and exports, source links, and mobile layout. Verify OpenLayers CDN and OSM tiles. The build preserves common legacy root static assets, but inspect the old website for assets outside the allowlist before switching Pages. The normalization report preserves raw SHA256, source lines and duplicate flags. Scientific acceptance requires review of sample source bulletins and independent calculations; unit tests alone do not establish scientific validity.

## Crawler

`python research/crawl.py --pages 3 --step 10` scans recent listing pages with a 2 s request delay and robots check. It appends unseen IDs only after the batch parses successfully, never overwrites old data, and fails on unexpected formats. It does not backfill older pages automatically, download images, or recognize every historical bulletin format. Live source and pagination have not been verified. Run manually before enabling scheduled production crawling. If a batch fails no new records are written; inspect source and adapt parser.

## Pages

In repository Settings > Pages select GitHub Actions. Review/disable any conflicting Pages workflow before committing this workflow. `geo08-pages.yml` runs on main changes, manual dispatch (crawl defaults false), and daily at 00:23 UTC (07:23 Vietnam). Scheduled or explicitly requested crawling commits only the updated raw JSONL after validation, then stages/deploys the site. Branch protection must permit the bot commit or crawling job will fail. A failing gate prevents deployment. Existing deployed site remains untouched until successful deployment. For a first release, remove/comment the schedule block until the manual crawler and browser smoke checks pass. Do not commit `_geo_site`, generated research/data or synthetic fixtures. GitHub permissions must be granted externally; branch creation was denied HTTP 403.

## Acceptance evidence
- GitHub full raw audit: 2314 valid JSON rows, 2259 unique item IDs, 1780 rows with numeric coordinate pairs, 1671 Hanoi timestamps ending +00:00. Blob ae877768bf8634e852fde8d0bce09cb368cd424b. These are raw-row counts, not normalized counts.
- 10 Python + 49 JS tests passed locally; synthetic 2314-row catalog with 2259 unique IDs, 1780 mapped, cross-format validation and scientific invariant check passed. Site staging and JS syntax passed. Synthetic data excluded from archive.
- Historical normalization, live crawler, real map/browser UX and deployment remain unverified. Chromium navigation blocked by administrator; external network unavailable in local runtime. No GitHub write occurred. No final acceptance claimed.
