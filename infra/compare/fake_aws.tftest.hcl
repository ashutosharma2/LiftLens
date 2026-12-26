# Lets Terraform plan the app stack without AWS (ADR-019). It's copied next to
# both versions of the code by compare_app.py and never runs on its own.
#
# Every address and ID that another resource uses is made up here, and each one
# is different. Without them Terraform leaves the whole setting blank, so a
# changed permission would look like no change. Two the same would hide a swap.
# A new resource or lookup that others refer to needs its own entry.

mock_provider "aws" {
  override_data {
    target = data.aws_dynamodb_table.measurements
    values = { arn = "arn:aws:dynamodb:ap-south-1:000000000000:table/fake" }
  }
  override_data {
    target = data.aws_cognito_user_pools.users
    values = { ids = ["fake-user-pool"] }
  }
  override_data {
    target = data.aws_cognito_user_pool_clients.users
    values = { client_ids = ["fake-client"], client_names = ["liftlens-web"] }
  }

  # The provider doesn't let a test set the IDs of the two cache policies or the
  # origin request policy, so those stay empty. The comparison names them when
  # the code around them is edited.
  override_data {
    target = module.web.data.aws_cloudfront_response_headers_policy.security
    values = { id = "fake-security-headers" }
  }

  override_resource {
    target          = module.api.aws_cloudwatch_log_group.api
    override_during = plan
    values          = { arn = "arn:aws:logs:ap-south-1:000000000000:log-group:fake" }
  }
  override_resource {
    target          = module.api.aws_iam_role.api
    override_during = plan
    values          = { arn = "arn:aws:iam::000000000000:role/fake", id = "fake-role" }
  }
  override_resource {
    target          = module.api.aws_lambda_function.api
    override_during = plan
    values          = { arn = "arn:aws:lambda:ap-south-1:000000000000:function:fake" }
  }
  override_resource {
    target          = module.api.aws_lambda_function_url.api
    override_during = plan
    values          = { function_url = "https://fake-api.example.com/" }
  }

  override_resource {
    target          = module.web.aws_s3_bucket.site
    override_during = plan
    values = {
      arn                         = "arn:aws:s3:::fake-site"
      id                          = "fake-site"
      bucket                      = "fake-site"
      bucket_regional_domain_name = "fake-site.example.com"
    }
  }
  override_resource {
    target          = module.web.aws_cloudfront_distribution.site
    override_during = plan
    values          = { arn = "arn:aws:cloudfront::000000000000:distribution/FAKE", id = "FAKE" }
  }
  override_resource {
    target          = module.web.aws_cloudfront_function.spa_routes
    override_during = plan
    values          = { arn = "arn:aws:cloudfront::000000000000:function/fake" }
  }
  # Only there while the app has a domain of its own.
  override_resource {
    target          = module.web.aws_acm_certificate.site
    override_during = plan
    values = {
      arn    = "arn:aws:acm:us-east-1:000000000000:certificate/fake"
      status = "ISSUED"
    }
  }
  override_resource {
    target          = module.web.aws_cloudfront_origin_access_control.s3
    override_during = plan
    values          = { id = "fake-oac-s3" }
  }
  override_resource {
    target          = module.web.aws_cloudfront_origin_access_control.api
    override_during = plan
    values          = { id = "fake-oac-api" }
  }
}

# The same plan twice: whatever differs between the two is made up by Terraform.
run "first" {
  command = plan
}

run "second" {
  command = plan
}
