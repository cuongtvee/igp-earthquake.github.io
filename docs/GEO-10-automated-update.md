# GEO-10 — Automated earthquake data update

Baseline: main 51f2c2ea3f0b69772bb854a9faeb612a38df7949. Production Pages deploy succeeded (run 49441783803).

## Phase A: live acceptance (GEO-10a–e)
The geo10-live workflow on dev/geo-10 uses read-only credentials and a temporary candidate catalog. It does not push or deploy. It verifies the actual IGP source, preserves historical bytes, rejects new duplicate IDs/URLs, validates normalized counts and input hashes, runs the scientific gate and build, and checks a second incremental crawl is unchanged. A separate job checks the public Pages root, research route and catalog hash. Review artifacts and logs before promotion. A successful no-change crawl is evidence of access and convergence, not evidence of new article extraction.

## Phase B: production activation (GEO-10f–h)
- Integrate append-only and quality gates into production workflow before data commit.
- Verify a manual crawl and deployment; confirm original history and published catalog match.
- Enable repository variable GEO_ENABLE_SCHEDULE=true only after live and manual acceptance.
- Keep cron 0 5,11,17,23 * * * (00:00,06:00,12:00,18:00 ICT); runs may be delayed by GitHub.
- Fail closed on fetch/parse/validation/build error. Record evidence and recover by rerunning; don't overwrite a valid catalog or deploy an invalid build.
- Treat missing source fields and historical backfill as separate scientific data-quality work.

No schedule activation or production data mutation in Phase A.

## GEO-10a.1: protocol and update status
Live diagnostic run 49442212626: HTTPS robots endpoint connection refused, HTTP robots endpoint returned 200. Use explicit official HTTP transport (no automatic downgrade or skipped robots checks); HTTPS remains selectable. HTTP has no TLS authenticity guarantee. Preserve actual HTTP article URLs and reconcile IDs across schemes. Each successful crawl writes last_checked_utc, status updated/no_change and new_articles; last_data_update_utc changes only on additions. Failed runs do not publish a misleading successful status; use the linked Actions run for latest attempt/failure. Production status-only commits are allowed after validation even when no records are added. Schedule remains gated.

## GEO-10a.3 — robust discovery and parser
Use advertised forward `limitstart` offsets by default; explicit `--step` remains an operator override. Fail closed on missing forward link before overlap, repeated pages, or unresolved article errors. Save listing HTML, failed article HTML and a crawl report (ID, source URL, offset, exception, hash) outside the published catalog. Continue discovery across isolated article errors but never commit a partial batch. Parser supports explicit GMT/UTC or Hanoi/Vietnam UTC+7, colon/word time, fractional seconds and slash/word dates; ambiguous or missing seconds/zone and contradictory explicit times are rejected. Actual failing HTML from run 49443116983 was not captured, so parser coverage must be confirmed by the next live run. No production schedule activation.

## GEO-10a.4 — live pagination reconciliation
Artifact 16834743294 from run 49443834537 confirms six discovered and parsed IDs (5334, 5331, 5330, 5328, 5326, 5324), zero quarantine errors, no overlap reached. Actual K2 pagination uses `?start=6`, `?start=12`, ..., `?start=2418` rather than `limitstart`. Preserve the advertised parameter on subsequent requests, support both forms, and record requested URL and next parameter in evidence. A reduced fixture reproduces the actual K2 pagination markup. No production data changes. Prior GMT failure on later pages remains unverified until live acceptance reaches it.
