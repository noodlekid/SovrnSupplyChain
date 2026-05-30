"""Self-test scorecard — run every fixture through the full engine and report pass/fail.

Mirrors the event-day self-test harness: for each scenario it checks that the expected
anomaly categories are detected and the expected designation is produced. Exits non-zero
if anything regresses, so it can gate CI.

Run:  uv run python -m scripts.scorecard
"""

from __future__ import annotations

import sys
from datetime import datetime, timezone

from app.fixtures import all_scenarios
from app.report import verify_product

NOW = datetime(2026, 4, 1, tzinfo=timezone.utc)


def main() -> int:
    print(f"{'scenario':24} {'PASS':5} {'verdict':7} {'trust':19} {'designation':18} detected")
    print("-" * 110)
    all_ok = True
    for s in all_scenarios():
        rep = verify_product(s.attestations, s.registry, s.root, now=NOW, query_id=s.name)
        found = {f.category for f in rep.findings}
        cat_ok = s.expect_categories <= found
        des_ok = s.expect_designation is None or rep.designation.label == s.expect_designation
        ok = cat_ok and des_ok
        all_ok = all_ok and ok
        detected = ",".join(sorted(c.value for c in found)) or "-"
        print(
            f"{s.name:24} {'OK' if ok else 'FAIL':5} {rep.verdict.value:7} "
            f"{rep.trust_state.value:19} {rep.designation.label.value:18} {detected}"
        )
        if not cat_ok:
            print(f"    ! missing categories: {sorted(c.value for c in (s.expect_categories - found))}")
        if not des_ok:
            print(f"    ! designation: expected {s.expect_designation.value}, got {rep.designation.label.value}")
    print("-" * 110)
    print("RESULT:", "ALL PASS" if all_ok else "FAILURES")
    return 0 if all_ok else 1


if __name__ == "__main__":
    sys.exit(main())
