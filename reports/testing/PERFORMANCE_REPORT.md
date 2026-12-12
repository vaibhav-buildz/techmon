# Performance report

## Local baseline and candidate

The original lockfile was installed from a temporary archive of `master` and built with Node 24.16.0, Next.js Turbopack, the existing Google Fonts and synthetic Supabase values. The candidate used the same machine, Next.js build command and synthetic settings with its updated dependency tree.

| Metric | Baseline | Candidate | Interpretation |
| --- | ---: | ---: | --- |
| Files directly under `.next/static/chunks` | 37 | 37 | Counts files in the shared output directory, including assets unrelated to individual routes. |
| Sum of uncompressed file sizes | 1,504,807 bytes | 1,440,230 bytes | 64,577 bytes smaller, a 4.29% decrease in this build snapshot. |
| Production smoke requests at active domain | 5 passed | No candidate deployed | Individual HEAD tests took 464–887 ms. These are one-time request durations, with no before-and-after production comparison. |

The chunk snapshot is neither a per-route transfer measurement nor a Core Web Vitals result. Build times varied with cache state and host load. Core Web Vitals, route-specific transfer sizes, database query costs, realtime latency and browser memory trends remain unmeasured. No runtime performance improvement is asserted.

## Phase 2

A disposable PostgreSQL transaction inserted 10,000 synthetic posts, with 25% archived, and explained a 25-row newest-first query after `ANALYZE`. It used `idx_posts_created_at`, touched three shared buffers, filtered eight archived rows and measured 0.081 ms execution and 0.260 ms planning. All fixture changes rolled back. This is an isolated SQL measurement without the browser role and network cost. Web Vitals, sustained upload performance, and production before-and-after latency remain unmeasured.

The final Phase 2 build produced 38 files and 1,457,282 uncompressed bytes in the shared static chunk directory. That is 17,052 bytes (+1.18%) above the Phase 1 candidate and 47,525 bytes (-3.16%) below the original baseline.
