# Proteus CV

Proteus CV is a production-oriented resume tailoring platform for technical candidates. It ingests a user's complete experience inventory, extracts requirements from a job description, grounds draft generation in cited evidence fragments, and lets the user review and export ATS-friendly application documents.

## Architecture

- `apps/web`: Next.js web application for profile management, tailoring review, and export flows.
- `backend`: FastAPI application plus Dramatiq worker for domain logic, orchestration, and rendering.
- `infra`: infrastructure-as-code, Supabase migrations, Docker, and monitoring assets.
- `shared`: OpenAPI artifacts and evaluation fixtures used across prompt and contract testing.

## Product flow

1. Upload or paste source material into a profile.
2. Normalize raw profile sources into structured profile fragments.
3. Import a job post from URL or raw text.
4. Run tailoring to produce grounded drafts for a resume and cover letter.
5. Review citations, missing skills, and validation findings.
6. Export an HTML preview and PDF artifact once approved.

## Quick start

### Backend

```bash
python3.11 -m venv .venv
source .venv/bin/activate
pip install -e ".[dev]"
brew install just
just backend-dev
```

Proteus CV requires Python 3.11 or newer. If `python3` resolves to Apple's system Python 3.9, install a newer interpreter first and recreate the virtual environment.

If virtual environment creation was interrupted and `.venv/bin/activate` is missing, remove the partial `.venv` directory and run the commands above again.

### Environment variables

`backend/src/proteus_cv/config.py` is part of the application code and is intended to be committed. Put real secrets and local overrides in `.env` or `.env.local` instead.

```bash
cp .env.example .env
cp .env.local.example .env.local
```

Both `.env` and `.env.*` are gitignored, so they are safe places for API keys and machine-specific settings. Keep `.env.example` free of secrets and use it only as a public template.

Recommended layout:

- `.env`: non-secret local defaults
- `.env.local`: real `OPENAI_API_KEY`, `GEMINI_API_KEY`, and Supabase keys
- `.env.example`: placeholders only

To switch the live LLM provider, set one of these in `.env` or `.env.local`:

```bash
PROTEUS_LLM_PROVIDER=gemini
# or
PROTEUS_LLM_PROVIDER=openai
```

To enable real auth, also set:

```bash
NEXT_PUBLIC_ENABLE_SUPABASE_AUTH=true
NEXT_PUBLIC_SUPABASE_URL=...
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=...
SUPABASE_URL=...
SUPABASE_PUBLISHABLE_KEY=...
```

If you only want Supabase Storage right now and do not want the frontend sign-in screen, leave `NEXT_PUBLIC_ENABLE_SUPABASE_AUTH=false` or unset.

To enable Supabase Storage for uploaded resume files and exported PDFs, also set:

```bash
PROTEUS_STORAGE_BACKEND=supabase
SUPABASE_SECRET_KEY=...
```

### Web

```bash
cd apps/web
pnpm install
pnpm dev
```

## Key implementation choices

- Modular monolith instead of microservices for faster delivery and simpler operations.
- Retrieval-first tailoring using normalized `profile_fragments`.
- Provider-agnostic AI and scraper interfaces.
- Async job orchestration with Dramatiq and Redis, with inline fallback for local development.
- HTML and PDF rendering from the same Jinja template system for review parity.

## License

This project is licensed under the MIT License. See [LICENSE](./LICENSE) for details.
