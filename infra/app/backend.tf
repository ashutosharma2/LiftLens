# This stack's state is in the private bucket made by the guardrails stack
# (ADR-017). The bucket's name isn't in the repo, so init needs it once:
#   terraform init -backend-config=backend.hcl   (see infra/README.md)
terraform {
  backend "s3" {
    key          = "app/terraform.tfstate"
    region       = "ap-south-1"
    use_lockfile = true # one run at a time, through a lock file next to the state
  }
}
