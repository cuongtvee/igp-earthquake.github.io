# GEO-05 Spatial Analytics

Apply over GEO-02/03/04 at repository root. Run `node --test research/map/*.test.mjs`, then `python -m http.server 8000` and open `/research/map/`. Select Phân tích không gian; choose Heatmap, Lưới mật độ, or DBSCAN and Cập nhật layer. Thống kê opens regional and magnitude-depth views. Shared filters apply to all analyses. Click a grid cell, DBSCAN member, or regional name to inspect events; original article links remain in event detail.

## Scientific contract
- Haversine spherical distance (R=6371.0088 km), horizontal epicentral distance only. DBSCAN defaults epsilon 10 km, minPts 5 including self. Deterministic event ID ordering; noise gray; palette repeats after six clusters. Complexity O(n²) time and worst-case memory; no time or depth dimension.
- Geographic grid anchored at (-180,-90), step 0.1/0.25/0.5/1 degrees; spherical cell area, count/area, occupied cells only. Density is catalog counts per km² in filtered interval, not a time-normalized rate. Map projection clips polar latitudes.
- Heatmap is pixel-based visual smoothing, not physical KDE, equal event weights.
- Regional grouping uses normalized source locality strings (case/accent folding and removal of leading khu vực/vùng), no administrative boundary assignment or historical boundary reconciliation. Missing coordinates retained in regional and magnitude-depth statistics. Missing magnitude/depth excluded independently from means; scatter requires both. No imputation.
- Clicks inspect event memberships rather than persistently narrowing the shared filter. No external datasets or hazard inference.

## Validation
27 Node tests passed (8 GEO-03, 9 GEO-04, 10 GEO-05); JS syntax checks passed. Browser integration and full historical dataset not tested. No GitHub write attempted in this release (previous 403). No deployment performed.
