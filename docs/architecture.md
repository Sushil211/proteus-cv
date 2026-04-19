# Architecture Overview

Proteus CV is implemented as a modular monolith with two deployable processes:

- `backend.app_api`: FastAPI HTTP surface
- `backend.app_worker`: Dramatiq worker for async jobs

## Core flow

1. `profiles` collect long-form user data.
2. `profile_sources` store ingest provenance.
3. `profile_fragments` normalize raw text into grounded evidence items.
4. `job_posts` persist the target role input from URL or manual paste.
5. `jd_requirements` normalize the job description into searchable requirements.
6. `tailoring_runs` orchestrate extraction, matching, drafting, and validation.
7. `draft_documents` hold editable review-stage output.
8. `export_artifacts` render review-approved drafts into HTML and PDF outputs.

## Why modular monolith first

- Shared domain logic stays inside one codebase and one deploy boundary.
- Async jobs still work cleanly via queue-backed workers.
- Operational overhead stays manageable through the first several thousand users.
- The provider and workflow seams are strong enough to split later if scraping or rendering become bottlenecks.

