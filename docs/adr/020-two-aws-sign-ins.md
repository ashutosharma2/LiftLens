# ADR-020: Two AWS sign-ins, and the everyday one only reads

- Status: Accepted. Live since 2026-12-26
- Date: 2026-12-26

## Scenario

GitHub publishes the site and applies the app stack ([ADR-016](016-publish-the-site-from-github.md), [ADR-018](018-apply-the-app-stack-from-github.md)), with roles that can do only that. My own sign-in can still do anything in AWS. Before shrinking it, I looked at what I had used it for, in AWS's records from 2026-10-01 to 2026-12-25.

## Obstacle

1. There were two keys with full access: my sign-in and the `liftlens-deploy` role it switches into. Each could use 475 AWS services. They had used 31 and 11.
2. Two jobs came back again and again: updating the API's code and publishing the site. GitHub does both now. What's left for my laptop is rare and needs strong access: the guardrails, permissions, new resources, and undoing the budget lock.
3. A smaller role next to the big one doesn't help much. After one sign-in, any program on the laptop can fetch credentials for every role that user has.
4. AWS's ready-made read-only policy also reads the measurement table and the list of accounts.

## Action

My decisions: two separate sign-ins, and the everyday one can't read check-ins or the accounts list.

| Sign-in | Can do | When |
|---|---|---|
| Everyday user (`liftlens`) | Read settings, logs, costs and Terraform plans | Every day |
| Admin user (`liftlens-admin`), with its own email address, password and MFA | Everything, and switch into `liftlens-deploy` | Only to change something GitHub can't |

The everyday access is in `infra/guardrails/everyday_sign_in.tf`, a stack GitHub can't change:

1. A **permission set**, `liftlens-read-only`, with 4-hour sessions.
2. AWS's **`ReadOnlyAccess`** policy, which AWS keeps up to date.
3. A **block** on everything about tables and user pools except their settings. It names what stays allowed instead of what's forbidden, so if AWS adds a new way to read a table, that's blocked too.
4. The **assignment** to my everyday user. It waits for the block, so the sign-in never exists without it.

The admin user is made by hand and isn't in Terraform, so no plan can remove the only way back in. `liftlens-deploy` keeps full access, because it creates and repairs things GitHub isn't allowed to. Only the admin user can switch into it, and the $1 budget still locks it.

To switch over without locking myself out, the order is: create the admin user, test it, apply the read-only access, test that, and only then take full access away from my everyday user. The steps are in [infra/README.md](../../infra/README.md#reference-the-two-sign-ins).

It costs nothing. IAM Identity Center has no charge, and that isn't a trial or a monthly allowance.

Alternatives considered:

- **One sign-in with two roles.** Protects against my own mistakes, but a bad program could fetch the admin role after a normal sign-in.
- **An everyday sign-in that can also deploy the app.** GitHub does that already, so it would leave change access open every day for nothing.
- **Shrinking only `liftlens-deploy`.** My sign-in would still be able to do everything.
- **A custom list of the actions I've used.** It would break whenever I need something new. Reading plus a block needs no upkeep.

Costs are the one thing to look up in the console only: AWS bills $0.01 for every request for them from the command line.

What gets harder: every change from the laptop needs a second sign-in through a private browser window, and signing out afterwards.

## Result

Live on 2026-12-26: 4 resources added, and then full access taken away from my everyday user. When it asks for `AdministratorAccess` now, AWS answers "No access". The admin user and `liftlens-deploy` still work, and after signing out neither does.

Tested first in a 15-minute session limited to exactly this access, and again with the real sign-in:

- The plans of all three stacks run, and so do reading a GitHub plan, the API's logs, the alarms and the budget.
- Refused: reading the table (three ways), listing accounts or looking one up, writing to the state bucket, and switching into `liftlens-deploy`.
- AWS's policy simulator refuses 19 ways to read or change user data, even for someone allowed to do everything else.
- My first version named the forbidden actions one by one. It missed two that AWS's policy allows, `SearchVectors` and `ReadDataForReplication`, which is why the block now names what stays allowed.
- `aws sso logout` leaves the credentials of `liftlens-deploy` on the laptop until they expire, up to an hour later. The sign-out steps delete them.
- Switching over showed the weakness from obstacle 3 for real. The admin profile's first two sign-ins were approved by my everyday user, most likely because the link opened in a browser window that was already signed in. AWS gave it full access without asking for another password.

What it doesn't cover:

- While I'm signed in as the admin, a bad program on the laptop could use that access. Credentials it had already copied keep working until they expire, up to 4 hours later.
- My GitHub sign-in is on the same laptop. It can merge a change and approve a deploy, so whoever takes it over could change the site and the app, but not permissions, the data or the guardrails.
- Whoever controls the admin user's mailbox can reset its password. MFA still stands in the way, so the mailbox and the MFA device both need protecting.
