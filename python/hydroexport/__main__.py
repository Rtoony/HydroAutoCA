"""Allow running as `python -m hydroexport`."""
from .cli import main

raise SystemExit(main())
