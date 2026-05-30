"""Engine: anomaly detection, designation, trust/verdict, resilience."""

from __future__ import annotations

from datetime import datetime, timezone

import pytest

from app import cost, fixtures
from app.graph import build_graph
from app.pipeline import VerifyContext, run_pipeline
from app.report import verify_product
from app.schemas import VerificationReport

NOW = datetime(2026, 4, 1, tzinfo=timezone.utc)

ANOMALY_SCENARIOS = [
    fixtures.tampered,
    fixtures.foreign_signer,
    fixtures.over_consumption,
    fixtures.dangling_ref,
    fixtures.impossible_ordering,
    fixtures.missing_fields,
    fixtures.cycle,
]
DESIGNATION_SCENARIOS = [
    fixtures.clean,
    fixtures.missing_fields,
    fixtures.cost_product_of_canada,
    fixtures.cost_made_in_canada,
    fixtures.cost_not_qualified,
]


def _run(scenario):
    g = build_graph(scenario.attestations)
    sink = run_pipeline(g, VerifyContext(registry=scenario.registry, root=scenario.root, now=NOW))
    return g, sink


@pytest.mark.parametrize("build", ANOMALY_SCENARIOS, ids=lambda f: f.__name__)
def test_anomaly_is_detected(build):
    s = build()
    _, sink = _run(s)
    found = {f.category for f in sink.all}
    assert s.expect_categories <= found, f"{s.name}: missing {s.expect_categories - found}"


def test_clean_chain_has_no_findings():
    s = fixtures.clean()
    _, sink = _run(s)
    assert sink.all == []


@pytest.mark.parametrize("build", DESIGNATION_SCENARIOS, ids=lambda f: f.__name__)
def test_designation(build):
    s = build()
    g, _ = _run(s)
    _, des = cost.analyze(g, s.root)
    assert des.label == s.expect_designation


def test_missing_fields_yields_interval_and_tentative():
    s = fixtures.missing_fields()
    g, _ = _run(s)
    _, des = cost.analyze(g, s.root)
    assert des.canadian_pct.lo < des.canadian_pct.hi  # genuine interval, not a point
    assert des.qualifier.value == "TENTATIVE"


def test_clean_math_over_compromised_chain_is_flagged():
    """The differentiator: 100% Canadian but a forged signer => COMPROMISED + REJECT."""
    s = fixtures.foreign_signer()
    rep = verify_product(s.attestations, s.registry, s.root, now=NOW)
    assert rep.designation.label.value == "PRODUCT_OF_CANADA"
    assert rep.trust_state.value == "COMPROMISED"
    assert rep.verdict.value == "REJECT"


def test_double_spend_rejected_but_fanout_ok():
    """Over-consumption is flagged; legitimate fan-out (clean chain) is not."""
    assert verify_product(*_args(fixtures.over_consumption())).verdict.value == "REJECT"
    assert verify_product(*_args(fixtures.clean())).verdict.value == "OK"


def _args(s):
    return (s.attestations, s.registry, s.root)


class _FailingPlugin:
    name = "boom"

    def assess(self, payload):  # noqa: ANN001
        raise RuntimeError("sidecar down")


def test_resilient_to_failing_risk_plugin():
    s = fixtures.clean()
    rep = verify_product(s.attestations, s.registry, s.root, now=NOW, price_plugin=_FailingPlugin())
    assert rep.verdict is not None  # never raised
    assert any(f.category.value == "incomplete_data" for f in rep.findings)


def test_all_reports_json_round_trip():
    for s in fixtures.all_scenarios():
        rep = verify_product(s.attestations, s.registry, s.root, now=NOW)
        VerificationReport.model_validate_json(rep.model_dump_json())
