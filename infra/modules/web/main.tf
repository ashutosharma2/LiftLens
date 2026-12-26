# The web app: built files in a private S3 bucket, served over HTTPS by
# CloudFront, with the API behind the same address at /api/* (ADR-010).
# CloudFront signs every request it sends to S3 and to the API, so neither
# answers anyone who goes around it.
#
# Cost: on CloudFront's flat-rate Free plan since 2026-12-26 ($0, no overage
# charges), which also covers this bucket's storage with its S3 credit. Without
# the plan, CloudFront is free up to 10M requests and 1 TB a month.

# AWS's ready-made policies. The Free plan doesn't allow custom ones (ADR-010).
data "aws_cloudfront_cache_policy" "cached" {
  name = "Managed-CachingOptimized"
}

data "aws_cloudfront_cache_policy" "uncached" {
  name = "Managed-CachingDisabled"
}

# Forwards every viewer header except Host, including x-liftlens-token and
# x-amz-content-sha256, which the API needs.
data "aws_cloudfront_origin_request_policy" "all_but_host" {
  name = "Managed-AllViewerExceptHostHeader"
}

# HSTS, nosniff, frame and referrer headers on every response.
data "aws_cloudfront_response_headers_policy" "security" {
  name = "Managed-SecurityHeadersPolicy"
}

# Holds only the build output, which the deploy script can always recreate,
# so destroying the stack may empty it.
resource "aws_s3_bucket" "site" {
  bucket_prefix = "liftlens-web-"
  force_destroy = true
}

resource "aws_s3_bucket_public_access_block" "site" {
  bucket                  = aws_s3_bucket.site.id
  block_public_acls       = true
  block_public_policy     = true
  ignore_public_acls      = true
  restrict_public_buckets = true
}

# The project's 30-day expiry rule is for user uploads. These files are the
# app itself, so they never expire; only unfinished uploads are cleaned up (ADR-010).
resource "aws_s3_bucket_lifecycle_configuration" "site" {
  bucket = aws_s3_bucket.site.id

  rule {
    id     = "abort-unfinished-uploads"
    status = "Enabled"
    filter {}

    abort_incomplete_multipart_upload {
      days_after_initiation = 1
    }
  }
}

# Read-only access to the files, for this one distribution and nothing else.
resource "aws_s3_bucket_policy" "site" {
  bucket = aws_s3_bucket.site.id

  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Sid       = "AllowCloudFrontRead"
      Effect    = "Allow"
      Principal = { Service = "cloudfront.amazonaws.com" }
      Action    = "s3:GetObject"
      Resource  = "${aws_s3_bucket.site.arn}/*"
      Condition = {
        StringEquals = { "AWS:SourceArn" = aws_cloudfront_distribution.site.arn }
      }
    }]
  })

  depends_on = [aws_s3_bucket_public_access_block.site]
}

# CloudFront signs its requests to the bucket and to the API.
resource "aws_cloudfront_origin_access_control" "s3" {
  name                              = "liftlens-web-s3"
  description                       = "Signs CloudFront's requests to the site bucket."
  origin_access_control_origin_type = "s3"
  signing_behavior                  = "always"
  signing_protocol                  = "sigv4"
}

resource "aws_cloudfront_origin_access_control" "api" {
  name                              = "liftlens-web-api"
  description                       = "Signs CloudFront's requests to the API's Function URL."
  origin_access_control_origin_type = "lambda"
  signing_behavior                  = "always"
  signing_protocol                  = "sigv4"
}

resource "aws_cloudfront_function" "spa_routes" {
  name    = "liftlens-spa-routes"
  comment = "Serves index.html for app pages such as /history."
  runtime = "cloudfront-js-2.0"
  publish = true
  code    = file("${path.module}/spa_routes.js")
}

locals {
  # The Function URL without "https://" and the trailing slash.
  api_domain = replace(replace(var.api_function_url, "https://", ""), "/", "")
}

# An optional name of our own, on top of the *.cloudfront.net address, which
# always keeps working. The name's DNS is managed at its registrar, so it takes
# two applies: the first creates this certificate, the second uses it once the
# registrar has the record that proves the name is ours (certificate_dns_record).
# Clearing custom_domain removes both.
locals {
  has_domain  = var.custom_domain != ""
  domain_live = local.has_domain && var.custom_domain_live
}

# Proves to browsers that the site at custom_domain is ours. CloudFront reads
# certificates only from us-east-1. Public certificates have no charge and renew
# themselves while the DNS record stays in place.
resource "aws_acm_certificate" "site" {
  count = local.has_domain ? 1 : 0

  region            = "us-east-1"
  domain_name       = var.custom_domain
  validation_method = "DNS"

  # Also makes CloudFront stop using an old certificate before it's deleted.
  lifecycle {
    create_before_destroy = true
  }
}

resource "aws_cloudfront_distribution" "site" {
  enabled             = true
  aliases             = local.domain_live ? [var.custom_domain] : []
  comment             = "LiftLens web app and API"
  default_root_object = "index.html"
  is_ipv6_enabled     = true
  http_version        = "http2and3"

  origin {
    origin_id                = "site"
    domain_name              = aws_s3_bucket.site.bucket_regional_domain_name
    origin_access_control_id = aws_cloudfront_origin_access_control.s3.id
  }

  origin {
    origin_id                = "api"
    domain_name              = local.api_domain
    origin_access_control_id = aws_cloudfront_origin_access_control.api.id

    custom_origin_config {
      http_port              = 80
      https_port             = 443
      origin_protocol_policy = "https-only"
      origin_ssl_protocols   = ["TLSv1.2"]
    }
  }

  # The app: cached, with security headers, and index.html for its own pages.
  default_cache_behavior {
    target_origin_id           = "site"
    viewer_protocol_policy     = "redirect-to-https"
    allowed_methods            = ["GET", "HEAD"]
    cached_methods             = ["GET", "HEAD"]
    compress                   = true
    cache_policy_id            = data.aws_cloudfront_cache_policy.cached.id
    response_headers_policy_id = data.aws_cloudfront_response_headers_policy.security.id

    function_association {
      event_type   = "viewer-request"
      function_arn = aws_cloudfront_function.spa_routes.arn
    }
  }

  # The API: never cached, with the viewer's headers passed on.
  ordered_cache_behavior {
    path_pattern               = "/api/*"
    target_origin_id           = "api"
    viewer_protocol_policy     = "https-only"
    allowed_methods            = ["GET", "HEAD", "OPTIONS", "PUT", "POST", "PATCH", "DELETE"]
    cached_methods             = ["GET", "HEAD"]
    cache_policy_id            = data.aws_cloudfront_cache_policy.uncached.id
    origin_request_policy_id   = data.aws_cloudfront_origin_request_policy.all_but_host.id
    response_headers_policy_id = data.aws_cloudfront_response_headers_policy.security.id
  }

  restrictions {
    geo_restriction {
      restriction_type = "none"
    }
  }

  # CloudFront's own certificate until the custom domain is live. "sni-only"
  # is the free way to serve our own; "vip" is billed monthly, so never use it.
  viewer_certificate {
    cloudfront_default_certificate = !local.domain_live
    acm_certificate_arn            = local.domain_live ? aws_acm_certificate.site[0].arn : null
    ssl_support_method             = local.domain_live ? "sni-only" : null
    minimum_protocol_version       = local.domain_live ? "TLSv1.2_2021" : null
  }

  lifecycle {
    # Subscribing to the Free plan in the console attached the AWS WAF web ACL
    # the plan requires; Terraform leaves it alone (ADR-010).
    ignore_changes = [web_acl_id]

    precondition {
      condition     = !local.domain_live || aws_acm_certificate.site[0].status == "ISSUED"
      error_message = "The certificate for custom_domain isn't issued yet. Add certificate_dns_record at the registrar, wait until ACM shows it as issued, then apply again."
    }
  }
}

# Function URLs need both permissions, each for this distribution only:
# calling the URL, and the invocation behind it.
resource "aws_lambda_permission" "cloudfront_url" {
  statement_id           = "AllowCloudFrontFunctionUrl"
  action                 = "lambda:InvokeFunctionUrl"
  function_name          = var.api_function_name
  principal              = "cloudfront.amazonaws.com"
  source_arn             = aws_cloudfront_distribution.site.arn
  function_url_auth_type = "AWS_IAM"
}

resource "aws_lambda_permission" "cloudfront_invoke" {
  statement_id             = "AllowCloudFrontInvokeViaFunctionUrl"
  action                   = "lambda:InvokeFunction"
  function_name            = var.api_function_name
  principal                = "cloudfront.amazonaws.com"
  source_arn               = aws_cloudfront_distribution.site.arn
  invoked_via_function_url = true
}
