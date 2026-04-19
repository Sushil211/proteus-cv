# Monitoring Baseline

Track these signals from day one:

- API request latency and error rate by route
- Tailoring run stage durations and failure counts
- Export success rate and PDF generation latency
- Scraper fallback rate by job source
- Credit consumption and quota-denial counts
- Validation finding frequency, especially unsupported numbers and missing must-have skills

Emit stage transitions as structured logs so failed jobs can be replayed or diagnosed without digging through freeform worker output.

