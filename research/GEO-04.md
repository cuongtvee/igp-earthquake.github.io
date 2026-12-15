# GEO-04 — Temporal Analytics

Overlay this archive on the repository after GEO-02 and GEO-03. The map page now includes a Temporal Analytics toggle. The sidebar filters remain active for both views; selecting a scatter point switches back to the map and opens the source event details.

## Run

```sh
python research/normalize.py --input data/articles.jsonl --output research/data
node --test research/map/*.test.mjs
python -m http.server 8000
```

Open `/research/map/` and choose `Phân tích thời gian`.

## Methods and limits
- UTC timestamps are converted to fixed UTC+07:00 calendar days (appropriate for this modern catalog). Publication date is not substituted for event time.
- Daily/monthly/yearly bins include zero counts between selected boundaries. Without explicit dates, boundaries come from the first and last dated filtered events. Zero counts mean no catalog records, not proven absence of earthquakes or uninterrupted observation.
- Missing event time excludes a record from temporal plots; missing magnitude/depth independently excludes the corresponding scatter point. Records without coordinates are retained in temporal analysis.
- Cumulative counts start from zero in the chosen interval, not from the beginning of the source catalog. First/last bins may be partial. Counts are not completeness-adjusted rates.
- SVG rendering has no new external dependency. Scatter selection is mouse/touch based; overlapping points may obscure one another. Daily bins are capped at 20,000; use monthly/yearly for long ranges.
- The existing OpenLayers CDN and map tile dependencies remain. The map must initialize successfully before the dataset is filtered.

## Acceptance
- Node tests: 9 temporal tests + 8 map regression tests, all passed locally.
- Browser interaction, full historical data, deployment and remote commit are not verified. Earlier GitHub write attempts failed with HTTP 403; no new remote write attempted for this archive.
