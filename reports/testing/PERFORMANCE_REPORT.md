# Performance report

## Local baseline and candidate

The original lockfile was installed from a temporary archive of `master` and built with Node 24.16.0, Next.js Turbopack, the existing Google Fonts and synthetic Supabase values. The candidate used the same machine, Next.js build command and synthetic settings with its updated dependency tree.

| Metric | Baseline | Candidate | Interpretation |
| --- | ---: | ---: | --- |
| Files directly under `.next/static/chunks` | 37 | 37 | Counts files in the shared output directory, including assets unrelated to individual routes. |
| Sum of uncompressed file sizes | 1,504,807 bytes | 1,440,230 bytes | 64,577 bytes smaller, a 4.29% decrease in this build snapshot. |
| Production smoke requests at active domain | 5 passed | No candidate deployed | Individual HEAD tests took 464–887 ms. These are one-time request durations, with no before-and-after production comparison. |

The chunk snapshot is neither a per-route transfer measurement nor a Core Web Vitals result. Build times varied with cache state and host load. Core Web Vitals, route-specific transfer sizes, database query costs, realtime latency and browser memory trends remain unmeasured. No runtime performance improvement is asserted.
