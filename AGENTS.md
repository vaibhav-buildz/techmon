<!-- BEGIN:nextjs-agent-rules -->
# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` before writing any code. Heed deprecation notices.
<!-- END:nextjs-agent-rules -->

## Git workflow

- After PR #1 is merged, use `master` directly for verified routine work, including tests, bug fixes, and documentation. Check the production deployment impact before pushing.
- Reuse an existing branch for high-risk work when possible. Keep the current remediation on `testing/production-readiness` until the database and deployment gates pass.
- Verify the Git author email is associated with `vaibhav-buildz`. Commit, push and verify synchronization at each completed milestone.
- Use draft PR #1 for the remediation. After release gates and required checks and reviews pass, merge with a regular merge commit. Switch to `master`, fast-forward from `origin/master`, and verify that the complete PR head is an ancestor of the default branch before deleting the temporary branch.
- Preserve commit history. Avoid force pushes, history rewrites, bypassing required checks, and unverified production changes.
