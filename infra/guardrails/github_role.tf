# GitHub Actions publishes the site with this role (ADR-016). It lives here,
# next to the budget lock, so nothing GitHub runs can change it.

# Lets AWS check the signed token GitHub gives each job. No stored keys.
resource "aws_iam_openid_connect_provider" "github" {
  url            = "https://token.actions.githubusercontent.com"
  client_id_list = ["sts.amazonaws.com"]
}

locals {
  # How GitHub names this repo in its tokens. Repos created after 2026-07-15
  # include the owner's and the repo's ID, so another account that takes over
  # the name can't use the role. The IDs are public.
  github_repo = "repo:ashutosharma2@218767265/LiftLens@1284498708"
}

resource "aws_iam_role" "github_deploy" {
  name        = "liftlens-github-deploy"
  description = "Publishes the site from GitHub Actions. Locked by the budget action."

  # Only a job in the repo's "production" environment, which GitHub starts
  # after my approval and only from main.
  assume_role_policy = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Effect    = "Allow"
      Principal = { Federated = aws_iam_openid_connect_provider.github.arn }
      Action    = "sts:AssumeRoleWithWebIdentity"
      Condition = {
        StringEquals = {
          "token.actions.githubusercontent.com:aud" = "sts.amazonaws.com"
          "token.actions.githubusercontent.com:sub" = "${local.github_repo}:environment:production"
        }
      }
    }]
  })
}

# Enough to publish the built site and nothing else. No permission to change
# permissions, and nothing on the table, the user pool or the API.
resource "aws_iam_role_policy" "github_deploy" {
  name = "publish-site"
  role = aws_iam_role.github_deploy.id

  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [
      {
        # Compare what's in the bucket with the new build. The app stack picks
        # the end of the bucket's name, so it's matched by its fixed start.
        Sid       = "ListSiteBucket"
        Effect    = "Allow"
        Action    = "s3:ListBucket"
        Resource  = "arn:aws:s3:::liftlens-web-*"
        Condition = { StringEquals = { "aws:ResourceAccount" = local.account_id } }
      },
      {
        # Upload the new files and remove the old ones.
        Sid       = "ReplaceSiteFiles"
        Effect    = "Allow"
        Action    = ["s3:PutObject", "s3:DeleteObject"]
        Resource  = "arn:aws:s3:::liftlens-web-*/*"
        Condition = { StringEquals = { "aws:ResourceAccount" = local.account_id } }
      },
      {
        # Clear CloudFront's cache, on the app's distribution only. Matched by
        # tag, so it still fits after the app stack is rebuilt.
        Sid      = "ClearSiteCache"
        Effect   = "Allow"
        Action   = "cloudfront:CreateInvalidation"
        Resource = "arn:aws:cloudfront::${local.account_id}:distribution/*"
        Condition = {
          StringEquals = {
            "aws:ResourceTag/Project" = "LiftLens"
            "aws:ResourceTag/Stack"   = "app"
          }
        }
      },
    ]
  })
}
