"""Edits a copy of the real app stack and checks what the comparison says.
Needs Terraform and its providers, but no AWS access."""

import re
import shutil
import subprocess
from concurrent.futures import ThreadPoolExecutor

import pytest

import compare_app
from compare_plans import compare, read_code, report

API, WEB, APP = "infra/modules/api/main.tf", "infra/modules/web/main.tf", "infra/app/main.tf"
FUNCTION = "module.api.aws_lambda_function.api"
SITE = "module.web.aws_cloudfront_distribution.site"
CREATES = "creates, deletes or replaces something"


def replace(file, old, new):
    def edit(root):
        text = (root / file).read_text()
        assert old in text, f"{old!r} isn't in {file} any more"
        (root / file).write_text(text.replace(old, new, 1))

    return edit


def pattern(file, old, new):
    def edit(root):
        text, count = re.subn(old, new, (root / file).read_text(), count=1, flags=re.S | re.M)
        assert count, f"{old!r} matches nothing in {file} any more"
        (root / file).write_text(text)

    return edit


def append(file, text):
    def edit(root):
        with open(root / file, "a") as target:
            target.write(text)

    return edit


def both(*edits):
    return lambda root: [edit(root) for edit in edits]


ROLE = """
resource "aws_iam_role" "other" {
  name               = "other"
  assume_role_policy = aws_iam_role.api.assume_role_policy
}
"""

# name: (edit, lines the report has to list, in order)
CASES = {
    "nothing": (lambda root: None, []),
    "a comment": (append(API, "\n# only a comment\n"), []),
    "memory": (pattern(API, r"memory_size( *)= \d+", r"memory_size\1= 512"), [f"change `{FUNCTION}`: memory_size"]),
    "API code": (append("backend/api/build/package/app.py", "x = 2\n"), [f"change `{FUNCTION}`: source_code_hash"]),
    "a database permission": (
        replace(API, '"dynamodb:Query"', '"dynamodb:Query", "dynamodb:Scan"'),
        [
            "change `module.api.aws_iam_role_policy.api`: policy",
            "`module.api.aws_iam_role_policy.api` changes permissions",
        ],
    ),
    "the bucket policy": (
        replace(WEB, '"s3:GetObject"', '"s3:*"'),
        [
            "change `module.web.aws_s3_bucket_policy.site`: policy",
            "`module.web.aws_s3_bucket_policy.site` changes permissions",
        ],
    ),
    "who may use the role": (
        replace(API, "lambda.amazonaws.com", "ec2.amazonaws.com"),
        ["change `module.api.aws_iam_role.api`: assume_role_policy", "`module.api.aws_iam_role.api` changes permissions"],
    ),
    "who may call the API": (
        pattern(WEB, r'("cloudfront_url" \{.*?principal *= )"[^"]*"', r'\1"*"'),
        [
            "change `module.web.aws_lambda_permission.cloudfront_url`: principal",
            "`module.web.aws_lambda_permission.cloudfront_url` changes permissions",
        ],
    ),
    "another role": (
        both(replace(API, "aws_iam_role.api.arn", "aws_iam_role.other.arn"), append(API, ROLE)),
        [
            "add `module.api.aws_iam_role.other`",
            f"change `{FUNCTION}`: role",
            "`module.api.aws_iam_role.other` changes permissions",
            f"`{FUNCTION}` changes permissions",
        ],
    ),
    "no limit on copies": (
        pattern(API, r"^  reserved_concurrent_executions[^\n]*\n", ""),
        [
            f"change `{FUNCTION}`: reserved_concurrent_executions",
            f"`{FUNCTION}` removes the limit on how many copies of the API may run",
        ],
    ),
    "a resource added": (
        append(APP, '\nresource "aws_sns_topic" "extra" {\n  name = "extra"\n}\n'),
        ["add `aws_sns_topic.extra`", f"`aws_sns_topic.extra` {CREATES}"],
    ),
    "a resource removed": (
        pattern(WEB, r'^resource "aws_s3_bucket_lifecycle_configuration".*?^\}\n', ""),
        [
            "remove `module.web.aws_s3_bucket_lifecycle_configuration.site`",
            f"`module.web.aws_s3_bucket_lifecycle_configuration.site` {CREATES}",
        ],
    ),
    # The plan can't show these IDs, so the edit itself has to be named.
    "the API's answers cached": (
        replace(WEB, "data.aws_cloudfront_cache_policy.uncached.id", "data.aws_cloudfront_cache_policy.cached.id"),
        [f"`{SITE}`: ordered_cache_behavior.cache_policy_id"],
    ),
    # Two resources with the same made-up address would hide this one.
    "the wrong signature": (
        replace(WEB, "aws_cloudfront_origin_access_control.s3.id", "aws_cloudfront_origin_access_control.api.id"),
        [f"change `{SITE}`: origin"],
    ),
    "protection next to a visible change": (
        both(
            pattern(API, r"memory_size( *)= \d+", r"memory_size\1= 512"),
            replace(API, "depends_on = [", "lifecycle {\n    prevent_destroy = true\n  }\n  depends_on = ["),
        ),
        [f"change `{FUNCTION}`: memory_size", f"`{FUNCTION}`: lifecycle"],
    ),
    # A lookup's answer is made up, so its effect can't show in the plan.
    "a lookup": (
        replace(WEB, "Managed-CachingDisabled", "Managed-CachingOptimized"),
        [f'`{WEB}`: `data "aws_cloudfront_cache_policy" "uncached"`'],
    ),
    "a default tag": (
        replace("infra/app/providers.tf", '"LiftLens"', '"Other"'),
        ['`infra/app/providers.tf`: `provider "aws"`'],
    ),
    "a provider version": (
        append("infra/app/.terraform.lock.hcl", "\n# edited\n"),
        ["`infra/app/.terraform.lock.hcl`"],
    ),
    "a file the code reads": (
        append("infra/modules/web/spa_routes.js", "// edited\n"),
        ["change `module.web.aws_cloudfront_function.spa_routes`: code", "`infra/modules/web/spa_routes.js`"],
    ),
}


@pytest.fixture(scope="session")
def app_stack(tmp_path_factory):
    """The app stack as it is now, with a stand-in for the API package."""
    folder = tmp_path_factory.mktemp("compare")
    root = folder / "now"
    folders = ["infra/app", "infra/modules"]
    files = subprocess.run(["git", "ls-files", *folders], cwd=compare_app.REPO, check=True, capture_output=True, text=True)
    for name in files.stdout.splitlines():
        (root / name).parent.mkdir(parents=True, exist_ok=True)
        shutil.copy(compare_app.REPO / name, root / name)
    (root / "backend/api/build/package").mkdir(parents=True)
    (root / "backend/api/build/package/app.py").write_text("x = 1\n")
    (folder / "cache").mkdir()
    env = compare_app.environment(folder / "cache")
    compare_app.init(root, env)
    return folder, root, env


@pytest.fixture(scope="session")
def reports(app_stack):
    """Every case's report. Four at a time, because each plan loads the AWS provider."""
    folder, now, env = app_stack

    def run(case):
        root = folder / case
        shutil.copytree(now, root, symlinks=True)
        CASES[case][0](root)
        return root, compare_app.plan_twice(root, env)

    with ThreadPoolExecutor(4) as pool:
        plans = dict(zip(CASES, pool.map(run, CASES), strict=True))
    before, code = plans["nothing"][1], read_code(now)
    return {case: report(*compare(before, after, code, read_code(root))) for case, (root, after) in plans.items()}


@pytest.mark.parametrize("case", CASES)
def test_reports(case, reports):
    listed = [line[2:] for line in reports[case].splitlines() if line.startswith("- ")]
    assert listed == CASES[case][1]


def test_says_why_terraform_cannot_plan(app_stack):
    folder, now, env = app_stack
    root = folder / "broken"
    shutil.copytree(now, root, symlinks=True)
    append(APP, '\nresource "aws_nope" "x" {}\n')(root)
    with pytest.raises(compare_app.PlanFailed, match="Invalid resource type"):
        compare_app.plan_twice(root, env)


def test_leaves_aws_sign_ins_behind(monkeypatch, tmp_path):
    monkeypatch.setenv("AWS_PROFILE", "someone")
    monkeypatch.setenv("AWS_ACCESS_KEY_ID", "key")
    env = compare_app.environment(tmp_path)
    assert "AWS_PROFILE" not in env and "AWS_ACCESS_KEY_ID" not in env
