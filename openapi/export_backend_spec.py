"""Write the Backend's OpenAPI spec to a file without running the server.

Run it with the Backend's Python environment, from anywhere:

    python openapi/export_backend_spec.py <path-to-Backend-checkout> openapi/backend.json

Settings are placeholders: building the spec doesn't touch the database or Firebase.
"""

import json
import os
import sys

backend_dir, output = sys.argv[1], sys.argv[2]
os.environ.setdefault("DATABASE_URL", "postgresql+psycopg://spec:spec@localhost:5432/spec")
os.environ.setdefault("SECRET_KEY", "spec-export-placeholder")
sys.path.insert(0, backend_dir)

from app.main import app  # noqa: E402

with open(output, "w", encoding="utf-8", newline="\n") as f:
    json.dump(app.openapi(), f, indent=2, sort_keys=True)
    f.write("\n")

with open(output, encoding="utf-8") as f:
    spec = json.load(f)
print("paths:", ", ".join(sorted(spec["paths"])))
print("schemas:", len(spec["components"]["schemas"]))
