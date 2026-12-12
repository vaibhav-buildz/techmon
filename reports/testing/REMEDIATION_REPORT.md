# Remediation report

| Milestone | Changes | Verification |
| --- | --- | --- |
| Cron boundary | Require the Vercel bearer secret and Supabase service role. Return generic backend errors. | Five route tests include denied requests, incomplete configuration, authorized success and backend failure. |
| Database access | Guard moderation flags, scope profile administration, archive reads and group memberships. Provision group creator membership transactionally. | Isolated SQL cases DB-01–DB-08 and DB-15–DB-19. |
| Messaging and database compatibility | Make the attachment bucket private with authorized signed URLs. Add scoped counts and publication entries. | Isolated SQL cases DB-09–DB-14. Full Storage and Realtime integration pending. |
| Dependencies and automation | Upgrade Next.js and its lint preset, apply compatible audit fixes, pin test tools, add isolated SQL tests and verification workflow. | Dependency audit, type checking, production build and SQL suite executed locally. |
| Public UI and deployment verification | Associate login and signup labels, announce errors, show pending email verification, add baseline HTTP headers and add browser and public smoke checks. | See [final results](FINAL_TEST_REPORT.md). |

The SQL changes are incremental and were exercised against the repository baseline. They were not applied to the hosted Supabase project. All data used for writes in verification was synthetic.
