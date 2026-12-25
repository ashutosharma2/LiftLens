# ADR-019: Compare the code on a pull request, without AWS access

- Status: Accepted. First run on 2026-12-25, on its own pull request
- Date: 2026-12-25

## Scenario

GitHub plans and applies the app stack after a merge ([ADR-018](018-apply-the-app-stack-from-github.md)). That's the first time I see what a change does. I want to see it on the pull request, while I can still change my mind. It's step 3 of [ADR-016](016-publish-the-site-from-github.md), where I planned to give pull requests a role that can only read settings.

## Obstacle

1. A pull request runs its own version of the workflow and the scripts, before anyone has reviewed it. With AWS access it could print the account ID, names and addresses in a public log. My rule is to show names and never values, and a script can't keep that rule if the pull request can edit the script.
2. Without AWS access, Terraform can't plan. The app stack looks up its table, its user pool and CloudFront's policies.
3. My first try with made-up answers missed a new permission on the API's role. The policy mentions the log group's address, which Terraform doesn't know before it creates one, so it left the whole policy blank in both versions.

## Action

My decision: compare the code, with no AWS access. There's nothing to leak, so the rule holds whatever the pull request does.

`.github/workflows/compare-app.yml` runs when a pull request touches the app's Terraform or the API. It uses no secrets and can only read the repo. The work is in `infra/compare/`:

1. **Copy** `main` and the pull request out of git, and build the API package for each.
2. **Plan** both with Terraform's test mode, which makes up AWS's answers. Every address that another resource uses has a fixed, different one in `fake_aws.tftest.hcl`, so policies can be compared.
3. **Plan each version twice.** A value that differs between two plans of the same code is made up, so it's ignored.
4. **Compare**, and name the resources and settings that differ on the run's summary page.
5. **Name what doesn't show.** If a setting's code was edited and the plans show no difference, it's listed for me to read. Lookups, variables, outputs and provider versions are listed the same way.

It also says when a change is one that GitHub will stop on after the merge, with the same rules as the real plan (`infra/scripts/plan_summary.py`).

It informs and doesn't block. The real plan and my approval still come after the merge.

It costs nothing: GitHub Actions is free for public repos, and there's nothing new in AWS.

Alternatives considered:

- **A real plan on every pull request, with a role that only reads.** It shows the full effect, but anyone who can push a branch could print what the role can read.
- **A real plan after I approve it.** I'd have to read the workflow, the scripts and the Terraform files each time, because Terraform files can start programs too.
- **A plan on my laptop, posted by a script.** It would run the pull request's code with my laptop's stronger access.
- **A comment on the pull request.** Easier to find than a summary page, but the job would need permission to write to the repo.

What gets harder: a new resource that others refer to needs an entry in `fake_aws.tftest.hcl`. Without one, the comparison lists the setting for me to read.

## Result

Checked on 2026-12-25:

- 19 cases on copies of the real app stack, planned with the real Terraform, each give exactly the expected report. Five of them change permissions. An unchanged copy and an edited comment report nothing.
- On the merge that GitHub applied the same day, it names the same function and the same package change as the real plan did.
- On the `custom-domain` branch, which is meant to change nothing until a domain is set, it finds no difference and lists the edited code.
- The tests found two gaps before this was finished. Caching the API's answers looked like no change, because the provider doesn't let a test fill in a cache policy's ID. That's why step 5 exists. An unset list and an empty one looked different, and they mean the same.

- The first run on GitHub took 35 seconds and found no difference, which was right: that pull request didn't touch the app. Its public log had no private values. It hasn't had a real difference to show on GitHub yet.

What it can't see: whether AWS would update something or delete and recreate it, changes made in AWS by hand, and the data and guardrails stacks. An edit can also hide behind another one to a setting with the same name in the same resource, such as the second of two origins.
