output "deploy_role_arn" {
  description = "Role the app stack is deployed with (profile liftlens-deploy)."
  value       = aws_iam_role.deploy.arn
}

output "github_deploy_role_arn" {
  description = "Role GitHub Actions publishes the site with. Goes in the repo's AWS_ROLE_ARN secret."
  value       = aws_iam_role.github_deploy.arn
}

output "github_plan_role_arn" {
  description = "Role GitHub Actions plans the app stack with. Goes in the repo's PLAN_ROLE_ARN secret."
  value       = aws_iam_role.github_plan.arn
}

output "github_apply_role_arn" {
  description = "Role GitHub Actions applies an approved plan with. Goes in the AWS_ROLE_ARN secret of the production-app environment."
  value       = aws_iam_role.github_apply.arn
}

output "guardrail_topic_arn" {
  description = "SNS topic the budget publishes to."
  value       = aws_sns_topic.guardrail.arn
}

output "state_bucket" {
  description = "Holds the app stack's Terraform state. Goes in infra/app/backend.hcl, which isn't committed."
  value       = aws_s3_bucket.state.id
}

output "kill_switch_function_name" {
  description = "Invoke manually to test the kill switch."
  value       = aws_lambda_function.kill_switch.function_name
}

output "ops_topic_arn" {
  description = "SNS topic the ordinary CloudWatch alarms email through."
  value       = aws_sns_topic.ops.arn
}
