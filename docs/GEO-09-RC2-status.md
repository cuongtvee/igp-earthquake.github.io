# GEO-09b.4–09b.5 — RC2 integration status

GEO-08 source archive recovered and patched locally. Baseline SHA256: `67019ac9094c35505c2056751ef1e4ee04e5b99584bda3026a51343ea1c3eb0c`.

RC2 archive: `GEO-09-RC2-source.zip`, SHA256 `e6d0d0aab2d2513ce021a8c28f34f4f283edb2f1de4e736fbb079cf621f6bb26`. 35 files; all 33 baseline paths retained. No historical or generated dataset in archive.

- Transitive ID/URL dedup; conflicts recorded for review.
- Bounded incremental crawler with known-page overlap, explicit backfill, fail-closed behavior; partial metadata extraction.
- Six-hour cron (00/06/12/18 ICT), schedule gated by `GEO_ENABLE_SCHEDULE=true` after live acceptance.
- Build and upload before data commit; PR quality checks; update metadata in UI; generated outputs ignored.
- Local regression: 17 Python + 49 JS = 66/66 PASS. Three-record reduced fixture: normalize/validate/acceptance/build and JS syntax PASS. Full historical data, live crawler, browser, CI, Pages not verified.

GEO-09b.4: local fixes complete, subject to acceptance. GEO-09b.5: SOURCE COMMIT PENDING. Direct Git from archive runtime fails DNS; this commit records evidence only, not source. Import the RC2 ZIP downloaded from the chat into the existing `dev/geo-v1` checkout, review changes, run tests on real data, stage source only and push. Keep main and legacy data untouched until acceptance. No schedule or deployment has been activated.
