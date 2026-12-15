# GEO-07 — Seismological Research Analytics
Overlay on GEO-02 normalized data; includes GEO-03–06 UI. Run `node --test research/map/*.test.mjs`, then `python -m http.server 8000` and open `/research/map/`. Select Thống kê địa chấn.

- Frequency: nearest bin center (0.1, 0.2, 0.5, 1), zero-count bins included, cumulative counts and log10 counts. Nonfinite or |M|>20 excluded; latter is a defensive input guard, not a scientific threshold.
- MAXC: highest tied modal bin. Exploratory; may underestimate completeness. Manual Mc must align with bin center.
- Aki–Utsu approximate b = log10(e)/(mean M - Mc + width/2), using binned magnitudes at or above Mc; a = log10(N)+b Mc. Default minimum N=50 is a configurable heuristic, not an acceptance standard. Constant samples suppressed. Asymptotic SE=b/sqrt(N) only reported for N>=100; clustering and Mc uncertainty are not accounted for.
- Inter-event intervals in UTC hours, sorted by time, zero intervals retained, missing timestamps excluded. Filters can censor intervals; not recurrence estimates.
- Energy proxy J=10^(4.8+1.5M), summed in linear space; assumes a suitable magnitude scale, which source data may not establish. Not measured radiated energy.
- Comparison by normalized source locality or UTC+7 year, common Mc for fit, local MAXC for diagnostics. Unknown group retained. No rate normalization or significance test.
- Export JSON includes version, filter parameters, inputs and source URLs, individual intervals and proxy values. No bootstrap or formal goodness-of-fit. Magnitude filters may bias estimates, especially Mc. No prediction capability.

References: https://academic.oup.com/gji/article/213/2/940/4819287 ; https://academic.oup.com/gji/article/238/1/433/7664401 ; https://academic.oup.com/gji/article/242/2/ggaf193/8152189 .

Validation: 49 Node unit tests passed (11 new); syntax checks passed. Browser and full historical dataset not tested. No GitHub push attempted.
