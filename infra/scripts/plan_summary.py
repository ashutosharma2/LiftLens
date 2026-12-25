"""Says what a Terraform plan would change, without saying any values (ADR-018).

The logs of a public repo are public, so this prints only which resources
change and which of their settings. It also decides whether GitHub may apply
the plan, or whether it has to stop and leave it to me.

Usage:
    terraform show -json app.tfplan | python3 infra/scripts/plan_summary.py

Exit status: 0 when GitHub may apply the plan, 3 when it may not. Anything else
means the plan couldn't be read.
"""

import json
import sys

STOPPED = 3

# The only resources GitHub may touch, and it may only update them. A type that
# isn't here stops the run, so a new one is left to me until I add it.
GITHUB_MAY_UPDATE = {
    "aws_cloudfront_distribution",
    "aws_cloudfront_function",
    "aws_cloudfront_origin_access_control",
    "aws_cloudwatch_log_group",
    "aws_lambda_function",
    "aws_s3_bucket",
    "aws_s3_bucket_lifecycle_configuration",
}

# Only used to give the right reason. Leaving a type out still stops the run.
PERMISSION_TYPES = {
    "aws_iam_role",
    "aws_iam_role_policy",
    "aws_lambda_function_url",
    "aws_lambda_permission",
    "aws_s3_bucket_policy",
    "aws_s3_bucket_public_access_block",
}

PERMISSIONS = "changes permissions"
KILL_SWITCH = "would undo the kill switch"


def has_unknown(value):
    """True if any part of the value is only known after the apply."""
    if isinstance(value, dict):
        return any(has_unknown(v) for v in value.values())
    if isinstance(value, list):
        return any(has_unknown(v) for v in value)
    return value is True


def changed_settings(change):
    """Names of the top-level settings that differ. Never their values."""
    before, after = change.get("before") or {}, change.get("after") or {}
    unknown = change.get("after_unknown") or {}
    if not isinstance(unknown, dict):
        unknown = {}
    names = set(before) | set(after) | set(unknown)
    return sorted(
        name
        for name in names
        if has_unknown(unknown.get(name)) or before.get(name) != after.get(name)
    )


def undoes_kill_switch(resource):
    """The kill switch sets the API to 0 copies and disables the distribution."""
    before, after = resource["change"].get("before") or {}, resource["change"].get("after") or {}
    if resource["type"] == "aws_lambda_function":
        name = "reserved_concurrent_executions"
        return before.get(name) == 0 and after.get(name) != 0
    if resource["type"] == "aws_cloudfront_distribution":
        return before.get("enabled") is False and after.get("enabled") is not False
    return False


def removes_cost_cap(resource):
    """Without a reserved number, any number of copies of the API may run."""
    if resource["type"] != "aws_lambda_function" or resource["change"]["actions"] != ["update"]:
        return False
    after = (resource["change"].get("after") or {}).get("reserved_concurrent_executions")
    return after is None or after < 0


def reasons_to_stop(resource):
    kind, change = resource["type"], resource["change"]
    settings = changed_settings(change)
    reasons = []
    if undoes_kill_switch(resource):
        reasons.append(KILL_SWITCH)
    if kind in PERMISSION_TYPES:
        reasons.append(PERMISSIONS)
    elif change["actions"] != ["update"]:
        reasons.append("creates, deletes or replaces something")
    elif kind not in GITHUB_MAY_UPDATE:
        reasons.append("isn't a kind of resource GitHub may update")
    if kind == "aws_lambda_function" and "role" in settings:
        reasons.append(PERMISSIONS)
    if removes_cost_cap(resource):
        reasons.append("removes the limit on how many copies of the API may run")
    # The kill switch and GitHub's own roles find the app by its tags.
    if {"tags", "tags_all"} & set(settings):
        reasons.append("changes tags, which the kill switch relies on")
    return reasons


def changed_resources(plan):
    return [
        r
        for r in plan.get("resource_changes", [])
        if r["change"]["actions"] not in (["no-op"], ["read"])
    ]


def changed_outputs(plan):
    outputs = plan.get("output_changes") or {}
    return sorted(name for name, change in outputs.items() if change["actions"] != ["no-op"])


def laptop_steps(addresses):
    targets = " ".join(f"-target='{address}'" for address in addresses)
    return [
        "Run these on the laptop, and read the plan before the last one:",
        "",
        "```sh",
        "git switch main && git pull",
        "backend/api/build.sh",
        "aws sso login --profile liftlens-admin --no-browser   # open the link in a private window",
        "export AWS_PROFILE=liftlens-deploy",
        f"terraform -chdir=infra/app plan {targets} -out=laptop.tfplan",
        "terraform -chdir=infra/app apply laptop.tfplan",
        "```",
        "",
        "Sign out as the admin (infra/README.md, the two sign-ins).",
        'Then choose "Re-run all jobs" here, which makes a new plan for the rest.',
    ]


def summarize(plan):
    """Returns the public text and whether GitHub may apply the plan."""
    if not str(plan.get("format_version", "")).startswith("1."):
        raise ValueError("this plan format is newer than the script")
    if plan.get("errored"):
        raise ValueError("Terraform marked this plan as failed")

    resources = changed_resources(plan)
    lines = ["### What this plan changes in the app stack", ""]
    for r in resources:
        action = " and ".join(r["change"]["actions"])
        lines.append(f"- {action} `{r['address']}`: {', '.join(changed_settings(r['change']))}")
    for name in changed_outputs(plan):
        lines.append(f"- output `{name}`")

    stops = [(r["address"], reasons) for r in resources if (reasons := reasons_to_stop(r))]
    if not stops:
        return "\n".join(lines), True

    lines += ["", "### Stopped: GitHub may not apply this plan", ""]
    lines += [f"- `{address}` {' and '.join(dict.fromkeys(reasons))}" for address, reasons in stops]
    lines.append("")
    if any(KILL_SWITCH in reasons for _, reasons in stops):
        lines.append(
            "The kill switch is on. Find out why first, then bring the app back by hand: "
            '"Restoring after the kill switch" in infra/README.md.'
        )
    else:
        lines += laptop_steps([address for address, _ in stops])
    return "\n".join(lines), False


def main():
    text, allowed = summarize(json.load(sys.stdin))
    print(text)
    return 0 if allowed else STOPPED


if __name__ == "__main__":
    sys.exit(main())
