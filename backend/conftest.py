"""
Root pytest configuration for the Python backend.

Every package here (``fraud_detection``, ``recommendations``, ``shared``)
imports sibling modules by their top-level name, e.g. ``scoring`` imports
``shared_math_utils`` from ``shared/``. Pytest only adds each test file's own
directory to ``sys.path``, so the package roots are registered once here
instead of being re-patched by every module.

Fixtures used by more than one package belong in this file.
"""
from __future__ import annotations

import os
import sys

_BACKEND_DIR = os.path.dirname(os.path.abspath(__file__))

for _package in ("shared", "fraud_detection", "recommendations"):
    _path = os.path.join(_BACKEND_DIR, _package)
    if _path not in sys.path:
        sys.path.insert(0, _path)
