# OpenAPI

Export the backend schema after dependency install:

```bash
PYTHONPATH=backend/src python scripts/export_openapi.py
```

The generated file should be committed when API contracts change so the frontend can diff shape changes explicitly.

