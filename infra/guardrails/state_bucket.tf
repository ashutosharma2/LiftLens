# Keeps the app stack's Terraform state, so GitHub can plan and apply it too
# (ADR-017). It lives here because this stack is never destroyed and GitHub
# can't change it. The guardrails and data stacks keep their state on my laptop.

# No force_destroy: AWS refuses to delete a bucket that still holds files.
resource "aws_s3_bucket" "state" {
  bucket_prefix = "liftlens-tfstate-"
}

# The state holds the account ID and every resource's name: never public.
resource "aws_s3_bucket_public_access_block" "state" {
  bucket                  = aws_s3_bucket.state.id
  block_public_acls       = true
  block_public_policy     = true
  ignore_public_acls      = true
  restrict_public_buckets = true
}

# Refuse any request that doesn't use HTTPS.
resource "aws_s3_bucket_policy" "state" {
  bucket = aws_s3_bucket.state.id

  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Sid       = "HttpsOnly"
      Effect    = "Deny"
      Principal = "*"
      Action    = "s3:*"
      Resource  = [aws_s3_bucket.state.arn, "${aws_s3_bucket.state.arn}/*"]
      Condition = { Bool = { "aws:SecureTransport" = "false" } }
    }]
  })

  depends_on = [aws_s3_bucket_public_access_block.state]
}

# Every write keeps the file it replaces, so a damaged state can be undone.
resource "aws_s3_bucket_versioning" "state" {
  bucket = aws_s3_bucket.state.id

  versioning_configuration {
    status = "Enabled"
  }
}

resource "aws_s3_bucket_lifecycle_configuration" "state" {
  bucket = aws_s3_bucket.state.id

  # The current state never expires; the versions it replaced go after 90 days.
  # Terraform's lock file leaves a delete marker behind each time, so clear those too.
  rule {
    id     = "old-state-versions"
    status = "Enabled"
    filter { prefix = "app/" }

    noncurrent_version_expiration { noncurrent_days = 90 }
    expiration { expired_object_delete_marker = true }
  }

  # A saved plan is only needed until it's approved. With versioning on, expiring
  # a file only hides it, so the hidden copy is deleted a day later.
  rule {
    id     = "saved-plans"
    status = "Enabled"
    filter { prefix = "plans/" }

    expiration { days = 7 }
    noncurrent_version_expiration { noncurrent_days = 1 }
  }

  rule {
    id     = "abort-unfinished-uploads"
    status = "Enabled"
    filter {}

    abort_incomplete_multipart_upload { days_after_initiation = 1 }
  }

  depends_on = [aws_s3_bucket_versioning.state]
}
