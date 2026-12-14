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

### Direct-message query plans

The disposable local database ran `EXPLAIN (ANALYZE, BUFFERS)` under the actual `authenticated` database role and a synthetic participant's claims. The fixture used two conversations containing 10,000 synthetic text rows each. Each query filtered by one conversation.

| Query | Existing index | Composite index |
| --- | --- | --- |
| Most recent 20 messages for a sidebar preview | 3.351 ms, 181 shared buffers, 10,000 rows scanned and sorted | 0.290 ms, 6 shared buffers, 20 rows scanned in reverse order |
| First 1,000 messages in chronological order | 4.968 ms, 176 shared buffers, 10,000 rows scanned and sorted | 0.823 ms, 26 shared buffers, 1,000 rows scanned in order |

The fixture and experimental index rolled back. The candidate migration adds the same index on `(conversation_id, created_at)` and retains the existing index. These are single-run SQL execution times. The application still needs cursor pagination for long conversations and retains its per-conversation sidebar queries. Hosted measurements and index build duration are open. Estimate the production index build and coordinate its lock window before applying the migration to a hosted database.

## Phase 3 local API and browser measurements

The disposable fixture contained 2,000 posts, 200 groups split evenly between public and private, and 1,000 messages in one conversation. Measurements used an authenticated viewer and the loopback PostgREST endpoint. Each row summarizes ten sequential requests after one warm-up. Request duration includes decoding the response.

| Query | Rows | Median | p90 |
| --- | ---: | ---: | ---: |
| Feed default response window | 1,000 | 8.6 ms | 9.1 ms |
| Feed first 25 | 25 | 2.6 ms | 2.7 ms |
| Feed next 25 by timestamp cursor | 25 | 2.7 ms | 3.1 ms |
| Groups visible to the viewer | 100 | 5.6 ms | 6.5 ms |
| Member counts for the visible groups | 100 | 6.3 ms | 6.6 ms |
| Messaging sidebar, latest 20 | 20 | 2.9 ms | 3.2 ms |
| Message history, first 1,000 | 1,000 | 7.2 ms | 7.5 ms |

The first run hit PostgreSQL timeout `57014` on the group count request. The follow-up migration resolves visible IDs before aggregating under row-level security. An authorization regression sends a mixed batch of 200 public and private IDs and verifies counts for outsiders and members. The default feed returned 1,000 of 2,000 posts. The cursor measurement is a benchmark query. The product still needs a stable multi-column cursor and application-level pagination to cover equal timestamps and a moving feed.

Five fresh Chromium desktop navigations to the populated Groups page used `web-vitals` 5.1.0 and a real type-to-filter interaction. LCP samples were 172, 124, 132, 124 and 120 ms, with a median of 124 ms. CLS was 0 and INP was 24 ms in all five runs. These are local lab results with desktop CPU and loopback networking. Production field metrics and representative mobile/network-throttled samples remain open.

An authenticated SQL transaction separately measured three query plans. The 25-row feed used `idx_posts_created_at` and executed in 0.181 ms, with 9 shared buffer hits. The 200-row group fixture returned 100 visible rows using a sequential scan and sort in 2.469 ms, with 571 shared buffer hits. The count function returned those 100 rows in 5.650 ms when supplied all 200 IDs, with 1,177 shared buffer hits. All fixtures rolled back. These are individual server-side runs.

On 13 December, the mixed-visibility fixture reproduced PostgreSQL error `57014` after Docker restarted and the integration tests ran alongside three browser workers. Migration 16 keeps the visible group lookup and the per-group membership count separate and disables JIT only inside the count function. It uses the caller's row-level security for both lookups. The earlier 6.3 ms figure describes the warm PostgREST run on migration 15.

The 200-ID authorization fixture passed three targeted reruns with the browser suite active, then passed again in the full 14-scenario integration suite. The targeted Node test durations were 1.00, 2.05 and 1.76 seconds, including fixture writes and queries from two accounts. These timings are distinct from the warm single-request measurements above.

## Stable feed cursor

Following and Explore request up to 25 rows and display at most 24 per page. On 13 December 2026, a rollback-only fixture of 2,400 synthetic posts with 25% archived rows, repeated timestamps and some missing timestamps exercised the new query shape under the authenticated role. The first page took 1.021 ms with 41 shared buffers. The next page took 0.478 ms with 36 shared buffers. Both used a sequential scan and top-N sort. These are individual database executions. Browser request timings and plans at production volumes remain open.

Five fresh Chromium visits per viewport loaded Following and clicked **Load more posts** with 2,400 synthetic rows, including 25% archived rows and repeated or missing timestamps. The mobile run used 4× CPU throttling and a 100 ms network latency setting, with 1.6 Mbps download and 0.75 Mbps upload. The first and next request timings cover the posts queries in the browser, and the Web Vitals cover the full page and one interaction.

| Lab setup | First posts request, median | Next posts request, median | LCP, median | INP, median | CLS, median |
| --- | ---: | ---: | ---: | ---: | ---: |
| Desktop, 1440×900 | 31 ms | 16 ms | 700 ms | 24 ms | 0.030 |
| Mobile, 390×844, throttled | 174 ms | 162 ms | 4,132 ms | 48 ms | 0.141 |

Mobile LCP ranged from 3,920 to 4,720 ms. These are loopback lab measurements. Production field metrics and production-volume query plans remain open.

## Phase 4 mobile feed comparison

Five fresh Chromium mobile visits per revision used the same 390×844 viewport, 4× CPU throttle, 100 ms latency, 1.6 Mbps download and 0.75 Mbps upload. Both runs used 2,400 synthetic posts with the same timestamp and archive distribution and measured one **Load more posts** interaction. The candidate reuses the shell's resolved profile, starts independent feed lookups together and sizes loading placeholders to match the stories row.

| Metric | Baseline `c854bfc`, median | Candidate, median |
| --- | ---: | ---: |
| LCP | 4,860 ms | 4,368 ms |
| CLS | 0.141 | 0.041 |
| INP | 96 ms | 112 ms |

Baseline LCP samples were 4,700, 4,960, 4,860, 4,472 and 5,624 ms. Candidate samples were 3,912, 4,480, 4,312, 4,368 and 4,372 ms. Mobile load time remains high in this lab profile, and the small interaction sample showed slower median INP. Field measurements require an approved release.

## Final local performance check

The same five-run mobile fixture measured the current `34580f7` baseline and three reversible experiments. Network shaping, viewport, CPU throttle and fixture size were held constant. The table reports medians.

| Variant | LCP | CLS | INP |
| --- | ---: | ---: | ---: |
| Current feed baseline | 3,476 ms | 0.041 | 32 ms |
| Defer the closed camera and detail dialogs | 3,544 ms | 0.041 | 40 ms |
| Start the shell profile and account checks together | 3,512 ms | 0.041 | 56 ms |
| Render a single inline contributor panel | 3,532 ms | 0.041 | 32 ms |

The experiments were reverted. None beat the fresh LCP baseline, and two increased median INP. The earlier CLS improvement remains in the retained feed implementation.

## Autonomous local production samples

Two captured throttled mobile samples on the isolated production build measured LCP of 4,324 and 4,800 ms, CLS of 0.041, and INP of 88 ms. Neither sample horizontally overflowed at 390×844. These observations do not establish a new performance baseline.

## Mobile feed follow-up

Five fresh Chromium mobile contexts per build loaded 240 synthetic posts at 390×844 with 4× CPU throttling, 100 ms latency, 1.6 Mbps download and 0.75 Mbps upload. Each run measured one **Load more posts** interaction. This smaller fixture has its own baseline.

| Build | Median LCP | Median CLS | Median INP |
| --- | ---: | ---: | ---: |
| Existing feed | 2,872 ms | 0 | 40 ms |
| Deferred edit and report dialogs | 2,936 ms | 0 | 48 ms |

The existing feed measured 2,808, 2,864, 2,876, 2,872 and 2,984 ms LCP. The experiment measured 2,932, 2,932, 2,988, 2,936 and 3,060 ms. CLS peaked at 0.041 in both builds. The experiment was reverted after LCP and INP both increased.
