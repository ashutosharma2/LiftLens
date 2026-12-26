# ADR-015: My own domain for its free first year

- Status: Accepted. Terraform written, nothing applied yet
- Date: 2026-12-23

## Scenario

The app lives at CloudFront's default address, a random string that nobody can read out or remember. I wanted a name that says what it is.

## Obstacle

1. The project stays at $0, so a domain with a yearly bill is out.
2. The name's DNS will be at its registrar, outside AWS, because Route 53 is off-limits here. Terraform can't add the records itself.
3. CloudFront accepts a name only together with [a trusted certificate that covers it](https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/CNAMEs.html), and AWS issues that certificate only after a DNS record proves the name is mine. Everything else in the app is in ap-south-1, but CloudFront reads certificates from us-east-1.
4. A free first year ends. After that, somebody else can register the name and put their own page on it, including a copy of the sign-in page.
5. A browser keeps stored files per address, so whatever the app saves on a phone under the new name can't be read from the CloudFront address.

## Action

The domain comes from the GitHub student pack, which gives one free for a year. I'll let it go after that instead of renewing it. The CloudFront address keeps working the whole time and is what the app goes back to.

In Terraform the name is optional (`custom_domain`, empty by default), and it goes live in two applies:

1. Setting `custom_domain` creates the certificate. The output `certificate_dns_record` is the record to add at the registrar.
2. Once AWS shows the certificate as issued, setting `custom_domain_live` adds the name and the certificate to the distribution. If the certificate isn't issued yet, Terraform stops with a message saying what to do, before it touches the distribution. Then the domain itself is pointed at CloudFront.

Both settings are committed as defaults in `infra/app/variables.tf`, so a plan made by GitHub ([ADR-018](018-apply-the-app-stack-from-github.md)) knows about the name too. Without them, GitHub would plan to remove it. Both applies run on my laptop: GitHub isn't allowed to create the certificate, and I don't merge until the name works. GitHub's roles can read the certificate's status and tags, which a plan needs.

Clearing `custom_domain` undoes both. Terraform moves the distribution back to CloudFront's certificate first and deletes mine after that.

What it costs:

- Public certificates have [no additional charge](https://aws.amazon.com/certificate-manager/pricing/), with no time limit mentioned. They renew themselves while they're in use and the DNS record stays in place.
- The certificate is served by name (`sni-only`). The other setting, a dedicated IP address, [has a monthly charge](https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/cnames-https-dedicated-ip-or-sni.html) and must never be used.
- The name is only another way to reach the same distribution, so CloudFront's free limits don't change.

Alternatives considered:

- A free subdomain from is-a.dev. Its terms don't allow a site behind a login on a main name. A name nested under my portfolio might pass, but its reviewers can refuse a name or take it back.
- Forwarding the domain to the CloudFront address. The random address would still be what people see, and name.com's [free forwarding can't accept HTTPS](https://www.name.com/support/articles/205188658-adding-url-forwarding), which browsers insist on for some domain endings.
- Paying to keep the name after the first year. It would remove obstacles 4 and 5 but break the $0 rule.
- One apply that waits for the certificate. It would sit there until I had added a record that Terraform only prints at the end.

## Result

Checked on 2026-12-23 with Terraform's mock provider, so without AWS: no name set, certificate only, live, name cleared, live before the certificate is issued (refused), and badly written names (refused).

Two plans against the real account on the same day matched the design. With no name set, nothing changes. With a name set, the certificate is the only thing added, and the distribution isn't touched. On 2026-12-26 I compared the three steps with each other the way a pull request does ([ADR-019](019-compare-the-code-on-a-pull-request.md)): no name changes nothing, a name adds the certificate and nothing else, and going live changes only the distribution's names and certificate. Nothing has been applied, so the DNS check and the live address are still untested.

Still to decide is what happens near the end of the year to people who use the name and to anything saved on a phone under it. That has to be settled before photo posters ([ADR-014](014-posters-and-a-plain-app.md), step 2) are built.
