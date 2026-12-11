# CloudWatch alarms on the API and the table (docs/system-design.md).
# Ordinary problems email me through their own topic. A request flood also
# publishes to the guardrail topic, which runs the kill switch within minutes
# instead of waiting hours for the budget to notice.
# Cost: 5 of the 10 always-free alarm metrics; SNS email is free up to 1,000 a month.

locals {
  # Names from the app and data stacks. Written out rather than looked up, so
  # this stack still plans and applies when the app stack is destroyed.
  api_function_name = "liftlens-api"
  table_name        = "liftlens-measurements"

  # A flood is at least this many API requests in 5 minutes. Ten users all
  # checking in at once make about 60; a flood makes about 300,000.
  flood_requests = 1000
}

# Topic for ordinary alarms. It only emails me, so publishing here can never
# stop the app.
resource "aws_sns_topic" "ops" {
  name = "liftlens-ops-alerts"
}

# Only CloudWatch alarms in this account may publish to it.
resource "aws_sns_topic_policy" "ops" {
  arn = aws_sns_topic.ops.arn

  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Sid       = "AllowAlarmsPublish"
      Effect    = "Allow"
      Principal = { Service = "cloudwatch.amazonaws.com" }
      Action    = "SNS:Publish"
      Resource  = aws_sns_topic.ops.arn
      Condition = {
        StringEquals = { "aws:SourceAccount" = local.account_id }
        ArnLike      = { "aws:SourceArn" = "arn:aws:cloudwatch:${local.region}:${local.account_id}:alarm:liftlens-*" }
      }
    }]
  })
}

# Email delivery. It starts unconfirmed: AWS emails a link that has to be clicked once.
resource "aws_sns_topic_subscription" "ops_email" {
  topic_arn = aws_sns_topic.ops.arn
  protocol  = "email"
  endpoint  = var.alert_email
}

# Any 5xx from the API: a bug (500), a crash, or the table refusing requests (503).
resource "aws_cloudwatch_metric_alarm" "api_server_errors" {
  alarm_name          = "liftlens-api-server-errors"
  alarm_description   = "The API answered with a server error (5xx). Check the API's logs."
  namespace           = "AWS/Lambda"
  metric_name         = "Url5xxCount"
  dimensions          = { FunctionName = local.api_function_name }
  statistic           = "Sum"
  period              = 300
  evaluation_periods  = 1
  threshold           = 1
  comparison_operator = "GreaterThanOrEqualToThreshold"
  treat_missing_data  = "notBreaching"
  alarm_actions       = [aws_sns_topic.ops.arn]
  ok_actions          = [aws_sns_topic.ops.arn]
}

# Requests refused because both reserved concurrency slots were busy (429).
resource "aws_cloudwatch_metric_alarm" "api_throttles" {
  alarm_name          = "liftlens-api-throttles"
  alarm_description   = "The API refused requests because both concurrency slots were busy."
  namespace           = "AWS/Lambda"
  metric_name         = "Throttles"
  dimensions          = { FunctionName = local.api_function_name }
  statistic           = "Sum"
  period              = 300
  evaluation_periods  = 1
  threshold           = 1
  comparison_operator = "GreaterThanOrEqualToThreshold"
  treat_missing_data  = "notBreaching"
  alarm_actions       = [aws_sns_topic.ops.arn]
  ok_actions          = [aws_sns_topic.ops.arn]
}

# Reads or writes the table refused for going over its provisioned rate.
# Two metrics added together, so it counts as two of the free alarm metrics.
resource "aws_cloudwatch_metric_alarm" "table_throttles" {
  alarm_name          = "liftlens-table-throttles"
  alarm_description   = "The measurements table refused reads or writes over its provisioned rate."
  threshold           = 1
  comparison_operator = "GreaterThanOrEqualToThreshold"
  evaluation_periods  = 1
  treat_missing_data  = "notBreaching"
  alarm_actions       = [aws_sns_topic.ops.arn]
  ok_actions          = [aws_sns_topic.ops.arn]

  metric_query {
    id          = "throttled"
    expression  = "reads + writes"
    label       = "Throttled reads and writes"
    return_data = true
  }

  metric_query {
    id = "reads"
    metric {
      namespace   = "AWS/DynamoDB"
      metric_name = "ReadThrottleEvents"
      dimensions  = { TableName = local.table_name }
      stat        = "Sum"
      period      = 300
    }
  }

  metric_query {
    id = "writes"
    metric {
      namespace   = "AWS/DynamoDB"
      metric_name = "WriteThrottleEvents"
      dimensions  = { TableName = local.table_name }
      stat        = "Sum"
      period      = 300
    }
  }
}

# A request flood: runs the kill switch and emails me. It acts only when it
# goes off, never on returning to normal, because the kill switch stops the
# app on any message it receives.
resource "aws_cloudwatch_metric_alarm" "api_flood" {
  alarm_name          = "liftlens-api-flood"
  alarm_description   = "At least ${local.flood_requests} API requests in 5 minutes. The kill switch has stopped the app; restore it by hand after finding the cause."
  namespace           = "AWS/Lambda"
  metric_name         = "UrlRequestCount"
  dimensions          = { FunctionName = local.api_function_name }
  statistic           = "Sum"
  period              = 300
  evaluation_periods  = 1
  threshold           = local.flood_requests
  comparison_operator = "GreaterThanOrEqualToThreshold"
  treat_missing_data  = "notBreaching"
  alarm_actions       = [aws_sns_topic.guardrail.arn, aws_sns_topic.ops.arn]
}
