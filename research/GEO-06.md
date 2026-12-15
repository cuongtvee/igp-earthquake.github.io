# GEO-06 — Spatiotemporal Analytics

Overlay this archive on GEO-02 / GEO-05. Generate research/data using normalize.py, run `node --test research/map/*.test.mjs` from repository root and serve using `python -m http.server 8000`. Visit /research/map/ and select Không gian–thời gian.

- a: eligible records require valid epicenter and zoned timestamp for clustering/centroids. Calendar frames use UTC+7.
- b/c: play/pause, slider, daily/monthly/yearly periods, cumulative option, shared filters. Sidebar remains the full filtered catalog; map shows the selected frame. Return to frame after other layers using Khung thời gian.
- d: DBSCAN variant with simultaneous Haversine distance and absolute elapsed-time thresholds; minPts includes self. Default 10 km, 7 days, 5 events. Temporal ordering prunes pair comparisons; worst case O(n²). Depth and magnitude are not part of metric. Clusters can span longer than epsilon through density reachability. Noise is gray. No causal inference.
- e: regional counts on aligned calendar bins; source locality names, not administrative boundaries. Missing dates excluded.
- f: spherical mean epicenter by observed period, displacement between successive observed periods; not a physical migration path. Undefined centroid for cancelling vectors; missing periods not interpolated. Map displays labeled centroids, not connecting lines.
- g: JSON contains filter settings, last successful cluster parameters/results, regional bins and migration; CSV contains centroid statistics. Export is for the filtered catalog, not only the animation frame. Original event IDs and URLs are retained in cluster records.
- h: Node unit/regression checks. Browser integration and historical catalog validation still required. No GitHub writes in this iteration.
