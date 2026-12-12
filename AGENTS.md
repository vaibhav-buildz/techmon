<!-- BEGIN:nextjs-agent-rules -->
# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` before writing any code. Heed deprecation notices.
<!-- END:nextjs-agent-rules -->

## Git workflow

- Use the current default branch for verified, routine low-risk work. Before changing it, check whether a push deploys to production and account for that deployment.
- Reuse a relevant branch for larger, security-sensitive or potentially breaking work. Continue the current TechMon remediation on `testing/production-readiness`.
- Verify the Git author email is associated with `vaibhav-buildz`. Commit, push and verify synchronization at each completed milestone.
- Use the existing draft PR into `master` for the remediation. When release gates and required reviews pass, merge with a regular merge commit and verify the default branch before deleting the completed temporary branch.
- Preserve commit history. Avoid force pushes, history rewrites, bypassing required checks, and unverified production changes.
