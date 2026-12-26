# GitHub Actions plans and applies the app stack with these two roles (ADR-018).
# They live here, next to the budget lock, so nothing GitHub runs can change them.

locals {
  api_function_arn  = "arn:aws:lambda:${local.region}:${local.account_id}:function:liftlens-api"
  api_log_group_arn = "arn:aws:logs:${local.region}:${local.account_id}:log-group:/aws/lambda/liftlens-api"
  cloudfront_arn    = "arn:aws:cloudfront::${local.account_id}"

  # What Terraform reads to compare the app stack with AWS, for both roles.
  # Settings only: no check-ins, no accounts, no log lines and no site files.
  read_app_settings = [
    {
      # The API: its settings, its address and who may call it.
      Sid    = "ReadApi"
      Effect = "Allow"
      Action = [
        "lambda:GetFunction",
        "lambda:GetFunctionCodeSigningConfig",
        "lambda:GetFunctionUrlConfig",
        "lambda:GetPolicy",
        "lambda:ListVersionsByFunction",
      ]
      Resource = local.api_function_arn
    },
    {
      # What the API's own role may do.
      Sid      = "ReadApiRole"
      Effect   = "Allow"
      Action   = ["iam:GetRole", "iam:GetRolePolicy", "iam:ListAttachedRolePolicies", "iam:ListRolePolicies"]
      Resource = "arn:aws:iam::${local.account_id}:role/liftlens-api-role"
    },
    {
      # How long the API's logs are kept, not what's in them.
      Sid      = "ReadApiLogSettings"
      Effect   = "Allow"
      Action   = "logs:ListTagsForResource"
      Resource = [local.api_log_group_arn, "${local.api_log_group_arn}:*"]
    },
    {
      # The site bucket's settings, not its files.
      Sid    = "ReadSiteBucketSettings"
      Effect = "Allow"
      Action = [
        "s3:GetAccelerateConfiguration",
        "s3:GetBucketAcl",
        "s3:GetBucketCORS",
        "s3:GetBucketLogging",
        "s3:GetBucketObjectLockConfiguration",
        "s3:GetBucketPolicy",
        "s3:GetBucketPublicAccessBlock",
        "s3:GetBucketRequestPayment",
        "s3:GetBucketTagging",
        "s3:GetBucketVersioning",
        "s3:GetBucketWebsite",
        "s3:GetEncryptionConfiguration",
        "s3:GetLifecycleConfiguration",
        "s3:GetReplicationConfiguration",
        "s3:ListBucket",
        "s3:ListTagsForResource",
      ]
      Resource  = "arn:aws:s3:::liftlens-web-*"
      Condition = { StringEquals = { "aws:ResourceAccount" = local.account_id } }
    },
    {
      # The distribution and the parts it uses.
      Sid    = "ReadCloudFront"
      Effect = "Allow"
      Action = [
        "cloudfront:DescribeFunction",
        "cloudfront:GetCachePolicy",
        "cloudfront:GetDistribution",
        "cloudfront:GetFunction",
        "cloudfront:GetOriginAccessControl",
        "cloudfront:GetOriginRequestPolicy",
        "cloudfront:GetResponseHeadersPolicy",
        "cloudfront:ListTagsForResource",
      ]
      Resource = [
        "${local.cloudfront_arn}:cache-policy/*",
        "${local.cloudfront_arn}:distribution/*",
        "${local.cloudfront_arn}:function/liftlens-spa-routes",
        "${local.cloudfront_arn}:origin-access-control/*",
        "${local.cloudfront_arn}:origin-request-policy/*",
        "${local.cloudfront_arn}:response-headers-policy/*",
      ]
    },
    {
      # My domain's certificate: its status and tags. CloudFront reads
      # certificates from us-east-1. The private key can't be read this way.
      Sid      = "ReadCertificate"
      Effect   = "Allow"
      Action   = ["acm:DescribeCertificate", "acm:ListTagsForCertificate"]
      Resource = "arn:aws:acm:us-east-1:${local.account_id}:certificate/*"
    },
    {
      # The table's settings and the user pool's app clients, never their contents.
      Sid    = "ReadTableAndUserPoolSettings"
      Effect = "Allow"
      Action = [
        "cognito-idp:ListUserPoolClients",
        "dynamodb:DescribeContinuousBackups",
        "dynamodb:DescribeTable",
        "dynamodb:DescribeTimeToLive",
        "dynamodb:ListTagsOfResource",
      ]
      Resource = [
        "arn:aws:cognito-idp:${local.region}:${local.account_id}:userpool/*",
        "arn:aws:dynamodb:${local.region}:${local.account_id}:table/liftlens-measurements",
      ]
    },
    {
      # Finding things by name. AWS can't limit these to one resource.
      Sid    = "FindByName"
      Effect = "Allow"
      Action = [
        "cloudfront:ListCachePolicies",
        "cloudfront:ListOriginRequestPolicies",
        "cloudfront:ListResponseHeadersPolicies",
        "cognito-idp:ListUserPools",
        "logs:DescribeLogGroups",
      ]
      Resource = "*"
    },
    {
      # The app stack's state, and nothing else in that bucket.
      Sid      = "ReadState"
      Effect   = "Allow"
      Action   = "s3:GetObject"
      Resource = "${aws_s3_bucket.state.arn}/app/terraform.tfstate"
    },
    {
      # Terraform looks for other workspaces when it starts. There are none.
      Sid       = "LookForWorkspaces"
      Effect    = "Allow"
      Action    = "s3:ListBucket"
      Resource  = aws_s3_bucket.state.arn
      Condition = { StringEquals = { "s3:prefix" = "env:/" } }
    },
  ]
}

resource "aws_iam_role" "github_plan" {
  name        = "liftlens-github-plan"
  description = "Plans the app stack from GitHub Actions. Changes nothing in it. Locked by the budget action."

  # Any job on main, before my approval. A job on another branch, or one that
  # runs for a pull request, has a different name in its token.
  assume_role_policy = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Effect    = "Allow"
      Principal = { Federated = aws_iam_openid_connect_provider.github.arn }
      Action    = "sts:AssumeRoleWithWebIdentity"
      Condition = {
        StringEquals = {
          "token.actions.githubusercontent.com:aud" = "sts.amazonaws.com"
          "token.actions.githubusercontent.com:sub" = "${local.github_repo}:ref:refs/heads/main"
        }
      }
    }]
  })
}

# Read the app's settings, and leave the plan where only I can read it.
resource "aws_iam_role_policy" "github_plan" {
  name = "plan-app-stack"
  role = aws_iam_role.github_plan.id

  policy = jsonencode({
    Version = "2012-10-17"
    Statement = concat(local.read_app_settings, [
      {
        Sid      = "SavePlan"
        Effect   = "Allow"
        Action   = "s3:PutObject"
        Resource = "${aws_s3_bucket.state.arn}/plans/*"
      },
    ])
  })
}

resource "aws_iam_role" "github_apply" {
  name        = "liftlens-github-apply"
  description = "Applies an approved plan for the app stack from GitHub Actions. Locked by the budget action."

  # Only a job in the "production-app" environment, which GitHub starts after
  # my approval and only from main. Publishing the site uses "production", so
  # that job can't borrow this role.
  assume_role_policy = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Effect    = "Allow"
      Principal = { Federated = aws_iam_openid_connect_provider.github.arn }
      Action    = "sts:AssumeRoleWithWebIdentity"
      Condition = {
        StringEquals = {
          "token.actions.githubusercontent.com:aud" = "sts.amazonaws.com"
          "token.actions.githubusercontent.com:sub" = "${local.github_repo}:environment:production-app"
        }
      }
    }]
  })
}

# Change settings on the app resources that aren't about permissions. It can't
# create, delete or tag anything, or touch a permission. Without iam:PassRole,
# AWS also refuses to give the API a different role.
resource "aws_iam_role_policy" "github_apply" {
  name = "update-app-stack"
  role = aws_iam_role.github_apply.id

  policy = jsonencode({
    Version = "2012-10-17"
    Statement = concat(local.read_app_settings, [
      {
        # New API code, its settings, and how many copies may run at once.
        Sid      = "UpdateApi"
        Effect   = "Allow"
        Action   = ["lambda:PutFunctionConcurrency", "lambda:UpdateFunctionCode", "lambda:UpdateFunctionConfiguration"]
        Resource = local.api_function_arn
      },
      {
        # How long the API's logs are kept.
        Sid      = "SetLogRetention"
        Effect   = "Allow"
        Action   = "logs:PutRetentionPolicy"
        Resource = [local.api_log_group_arn, "${local.api_log_group_arn}:*"]
      },
      {
        # The rule that clears unfinished uploads from the site bucket.
        Sid       = "SetSiteBucketCleanup"
        Effect    = "Allow"
        Action    = "s3:PutLifecycleConfiguration"
        Resource  = "arn:aws:s3:::liftlens-web-*"
        Condition = { StringEquals = { "aws:ResourceAccount" = local.account_id } }
      },
      {
        # The app's distribution only, matched by tag like the kill switch does.
        Sid      = "UpdateDistribution"
        Effect   = "Allow"
        Action   = "cloudfront:UpdateDistribution"
        Resource = "${local.cloudfront_arn}:distribution/*"
        Condition = {
          StringEquals = {
            "aws:ResourceTag/Project" = "LiftLens"
            "aws:ResourceTag/Stack"   = "app"
          }
        }
      },
      {
        # The page-address function, and how CloudFront signs its requests.
        # Those signing settings can't be tagged, and only this app has any.
        Sid    = "UpdateCloudFrontParts"
        Effect = "Allow"
        Action = ["cloudfront:PublishFunction", "cloudfront:UpdateFunction", "cloudfront:UpdateOriginAccessControl"]
        Resource = [
          "${local.cloudfront_arn}:function/liftlens-spa-routes",
          "${local.cloudfront_arn}:origin-access-control/*",
        ]
      },
      {
        # Record what changed.
        Sid      = "SaveState"
        Effect   = "Allow"
        Action   = "s3:PutObject"
        Resource = "${aws_s3_bucket.state.arn}/app/terraform.tfstate"
      },
      {
        # Terraform's lock file, so two runs can't overlap.
        Sid      = "LockState"
        Effect   = "Allow"
        Action   = ["s3:DeleteObject", "s3:GetObject", "s3:PutObject"]
        Resource = "${aws_s3_bucket.state.arn}/app/terraform.tfstate.tflock"
      },
      {
        # Fetch the approved plan, and keep the full output where only I can read it.
        Sid      = "ReadPlanAndSaveOutput"
        Effect   = "Allow"
        Action   = ["s3:GetObject", "s3:PutObject"]
        Resource = "${aws_s3_bucket.state.arn}/plans/*"
      },
    ])
  })
}
