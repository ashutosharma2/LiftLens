"""Shows what a pull request would change in the app stack, without AWS (ADR-019).

Copies both versions out of git, builds each one's API package, has Terraform
plan each with made-up AWS answers, and compares the plans. A pull request can
change this script too. That's fine: there's nothing here for it to leak.

Usage (from anywhere in the repo; only committed changes count):
    python3 infra/compare/compare_app.py [before] [after]    origin/main and HEAD by default
"""

import json
import os
import shutil
import subprocess
import sys
import tempfile
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

from compare_plans import compare, read_code, report

HERE = Path(__file__).resolve().parent
REPO = HERE.parent.parent
FAKE_AWS = HERE / "fake_aws.tftest.hcl"


class PlanFailed(Exception):
    pass


def environment(cache):
    """This machine's settings without any AWS sign-in, in case there is one."""
    env = {k: v for k, v in os.environ.items() if not k.startswith(("AWS_", "TF_"))}
    env["AWS_CONFIG_FILE"] = env["AWS_SHARED_CREDENTIALS_FILE"] = os.devnull
    env["AWS_EC2_METADATA_DISABLED"] = "true"
    env["TF_PLUGIN_CACHE_DIR"] = os.environ.get("TF_PLUGIN_CACHE_DIR", str(cache))
    return env


def copy_version(ref, root):
    root.mkdir(parents=True)
    paths = ["infra/app", "infra/modules", "backend/api", "backend/scoring"]
    archive = subprocess.run(["git", "archive", ref, *paths], cwd=REPO, check=True, capture_output=True)
    subprocess.run(["tar", "-x", "-C", root], input=archive.stdout, check=True)


def init(root, env):
    # -backend=false: no state, so nothing about the real app.
    command = ["terraform", "init", "-backend=false", "-input=false", "-no-color"]
    done = subprocess.run(command, cwd=root / "infra/app", env=env, capture_output=True, text=True)
    if done.returncode:
        raise PlanFailed(f"{root.name}: {done.stderr or done.stdout}")


def plan_twice(root, env):
    """Terraform's two plans of one version, made with fake_aws.tftest.hcl."""
    app = root / "infra/app"
    (app / "compare").mkdir(exist_ok=True)
    shutil.copy(FAKE_AWS, app / "compare")
    command = ["terraform", "test", "-test-directory=compare", "-json", "-verbose"]
    done = subprocess.run(command, cwd=app, env=env, capture_output=True, text=True)
    shutil.rmtree(app / "compare")

    messages = [json.loads(line) for line in done.stdout.splitlines()]
    plans = [m["test_plan"] for m in messages if "test_plan" in m]
    if done.returncode or len(plans) != 2:
        problems = [m["diagnostic"] for m in messages if m.get("@level") == "error" and "diagnostic" in m]
        text = "\n".join(f"{p['summary']}\n{p.get('detail', '')}" for p in problems)
        raise PlanFailed(f"{root.name}: {text or done.stderr or 'Terraform gave no reason'}")
    return plans


def say(text):
    """Prints it, and on GitHub also puts it on the run's summary page."""
    print(text)
    if summary := os.environ.get("GITHUB_STEP_SUMMARY"):
        with open(summary, "a") as file:
            file.write(text + "\n")


def main(before="origin/main", after="HEAD"):
    with tempfile.TemporaryDirectory() as folder:
        work = Path(folder)
        (work / "cache").mkdir()
        env = environment(work / "cache")
        versions = [(before, work / "before"), (after, work / "after")]
        for ref, root in versions:
            copy_version(ref, root)
        roots = [root for _, root in versions]
        code = [read_code(root) for root in roots]
        try:
            with ThreadPoolExecutor() as pool:
                builds = [pool.submit(subprocess.run, [r / "backend/api/build.sh"], check=True) for r in roots]
                for root in roots:  # one at a time: they share the provider cache
                    init(root, env)
                for build in builds:
                    build.result()
                plans = list(pool.map(lambda root: plan_twice(root, env), roots))
        except PlanFailed as problem:
            say(f"Terraform couldn't plan the code.\n\n{problem}")
            return 1

    say(report(*compare(*plans, *code)))
    return 0


if __name__ == "__main__":
    sys.exit(main(*sys.argv[1:]))
