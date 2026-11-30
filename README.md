# Smart English AI 2.0 — English Quest

New lower-secondary English learning platform. [Approved Master Plan](docs/MASTER_PLAN.md) · [Architecture](docs/DATABASE_ARCHITECTURE.md) · [Contracts](docs/CONTRACTS.md) · [Education](docs/EDUCATION.md) · [Release policy](docs/RELEASE_POLICY.md) · [Status](docs/IMPLEMENTATION.md).

Foundation candidate only. No legacy learning content, learner data, production credentials or migrations to hosted Supabase.

Use Node 22.16+; once the reviewed lockfile is committed, `npm ci`, `npm run dev`. First bootstrap candidate CI generates a real package-lock and CLI-generated local migration/config as artifacts. Review and commit these before declaring Foundation PASS. `npm run test:contracts` needs only Node. Local database setup: see docs/DATABASE_ARCHITECTURE.md. No hosted DB writes from CI.
