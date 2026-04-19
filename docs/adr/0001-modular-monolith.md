# ADR 0001: Modular Monolith First

## Status

Accepted

## Decision

Start with a modular monolith instead of splitting the product into separate scraper, AI, export, and API services.

## Rationale

- The domain is still changing quickly.
- Shared data contracts are easier to evolve within one codebase.
- Queue-backed workers already provide operational separation for the slow paths.
- This keeps the path to production simpler while still preserving clean seams for later extraction.

