import io
import json

import pytest

import plan_summary
from plan_summary import summarize

SECRET = "123456789012-do-not-print"


def resource(kind, before, after, actions=("update",), unknown=None, name="this"):
    return {
        "address": f"module.app.{kind}.{name}",
        "type": kind,
        "change": {
            "actions": list(actions),
            "before": before,
            "after": after,
            "after_unknown": unknown or {},
        },
    }


def plan(*resources, **extra):
    return {"format_version": "1.2", "resource_changes": list(resources), **extra}


def new_code(**before):
    return resource(
        "aws_lambda_function",
        {"source_code_hash": SECRET, "reserved_concurrent_executions": 2, "arn": SECRET, **before},
        {"source_code_hash": SECRET + "2", "reserved_concurrent_executions": 2, "arn": SECRET},
        unknown={"last_modified": True},
    )


def test_new_api_code_may_be_applied_and_names_only_the_settings():
    text, allowed = summarize(plan(new_code()))
    assert allowed
    assert "- update `module.app.aws_lambda_function.this`: last_modified, source_code_hash" in text


@pytest.mark.parametrize(
    "change",
    [
        new_code(),
        resource("aws_iam_role_policy", {"policy": SECRET}, {"policy": SECRET + "2"}),
        resource("aws_lambda_function", None, {"environment": [{"variables": {SECRET: SECRET}}]}, ["create"]),
        resource("aws_s3_bucket", {"bucket": SECRET}, None, ["delete"]),
        resource("aws_cloudfront_distribution", {"origin": [{"id": SECRET}]}, {"origin": []}),
        resource("aws_lambda_function", {"tags": {"Owner": SECRET}}, {"tags": {}}),
    ],
)
def test_never_prints_a_value(change):
    outputs = {"site_bucket": {"actions": ["update"], "before": SECRET, "after": SECRET + "2"}}
    text, _ = summarize(plan(change, output_changes=outputs))
    assert SECRET not in text
    assert "- output `site_bucket`" in text


@pytest.mark.parametrize("kind", sorted(plan_summary.PERMISSION_TYPES))
@pytest.mark.parametrize("actions", [["update"], ["create"], ["delete"], ["delete", "create"]])
def test_permission_resources_stop_the_run(kind, actions):
    text, allowed = summarize(plan(resource(kind, {"policy": "a"}, {"policy": "b"}, actions)))
    assert not allowed
    assert "changes permissions" in text
    assert f"-target='module.app.{kind}.this'" in text


def test_giving_the_api_another_role_counts_as_a_permission_change():
    text, allowed = summarize(plan(resource("aws_lambda_function", {"role": "a"}, {"role": "b"})))
    assert not allowed
    assert "changes permissions" in text


@pytest.mark.parametrize(
    "actions", [["create"], ["delete"], ["delete", "create"], ["create", "delete"], ["forget"]]
)
def test_only_updates_are_allowed(actions):
    _, allowed = summarize(plan(resource("aws_lambda_function", {"a": 1}, {"a": 2}, actions)))
    assert not allowed


def test_a_kind_of_resource_nobody_listed_stops_the_run():
    _, allowed = summarize(plan(resource("aws_sqs_queue", {"a": 1}, {"a": 2})))
    assert not allowed


@pytest.mark.parametrize("after", [{}, {"reserved_concurrent_executions": -1}])
def test_removing_the_cap_on_the_api_stops_the_run(after):
    text, allowed = summarize(
        plan(resource("aws_lambda_function", {"reserved_concurrent_executions": 2}, after))
    )
    assert not allowed
    assert "how many copies" in text


def test_changing_tags_stops_the_run():
    text, allowed = summarize(
        plan(resource("aws_lambda_function", {"tags_all": {"Stack": "app"}}, {"tags_all": {}}))
    )
    assert not allowed
    assert "tags" in text


@pytest.mark.parametrize(
    "change",
    [
        resource(
            "aws_lambda_function",
            {"reserved_concurrent_executions": 0},
            {"reserved_concurrent_executions": 2},
        ),
        resource("aws_lambda_function", {"reserved_concurrent_executions": 0}, {}),
        resource("aws_cloudfront_distribution", {"enabled": False}, {"enabled": True}),
    ],
)
def test_a_plan_that_would_undo_the_kill_switch_stops_without_laptop_steps(change):
    text, allowed = summarize(plan(change, new_code()))
    assert not allowed
    assert "The kill switch is on" in text
    assert "terraform" not in text


def test_one_forbidden_change_stops_the_allowed_ones_too():
    text, allowed = summarize(
        plan(new_code(), resource("aws_iam_role_policy", {"policy": "a"}, {"policy": "b"}))
    )
    assert not allowed
    assert "-target='module.app.aws_iam_role_policy.this'" in text
    assert "-target='module.app.aws_lambda_function.this'" not in text


def test_the_laptop_steps_sign_in_as_the_admin_first():
    text, _ = summarize(plan(resource("aws_iam_role_policy", {"policy": "a"}, {"policy": "b"})))
    assert "aws sso login --profile liftlens-admin" in text
    assert text.index("aws sso login") < text.index("terraform") < text.index("Sign out")


def test_unchanged_and_read_resources_are_left_out():
    quiet = resource("aws_iam_role", {"a": 1}, {"a": 1}, ["no-op"])
    lookup = resource("aws_iam_policy_document", None, {"a": 1}, ["read"])
    text, allowed = summarize(plan(quiet, lookup, new_code()))
    assert allowed
    assert "aws_iam" not in text


@pytest.mark.parametrize(
    "broken", [{"format_version": "2.0"}, {}, {"format_version": "1.2", "errored": True}]
)
def test_a_plan_it_cannot_judge_is_an_error(broken):
    with pytest.raises(ValueError):
        summarize(broken)


def test_exit_status(monkeypatch, capsys):
    for change, status in ((new_code(), 0), (resource("aws_iam_role", {"a": 1}, {"a": 2}), 3)):
        monkeypatch.setattr("sys.stdin", io.StringIO(json.dumps(plan(change))))
        assert plan_summary.main() == status
    assert "Stopped" in capsys.readouterr().out
