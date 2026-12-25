# The measurements API: one Lambda behind a Function URL that answers only
# requests CloudFront has signed (the web module grants that). Every request
# also needs a valid Cognito token, checked in the handler; reserved
# concurrency caps how many run at once.

data "archive_file" "package" {
  type        = "zip"
  source_dir  = var.package_dir
  output_path = "${path.root}/.terraform/build/api.zip"
  # Without this the zip would depend on the file permissions of whoever built it.
  output_file_mode = "0644"
}

resource "aws_cloudwatch_log_group" "api" {
  name              = "/aws/lambda/${var.function_name}"
  retention_in_days = 7
}

resource "aws_lambda_function" "api" {
  function_name    = var.function_name
  description      = "LiftLens measurements API (POST and GET /api/measurements)."
  role             = aws_iam_role.api.arn
  runtime          = "python3.13"
  architectures    = ["arm64"]
  handler          = "app.handler"
  filename         = data.archive_file.package.output_path
  source_code_hash = data.archive_file.package.output_base64sha256
  timeout          = 10
  memory_size      = 256

  # Caps concurrent runs, and so how fast a flood of requests can spend.
  reserved_concurrent_executions = 2

  environment {
    variables = {
      TABLE_NAME        = var.table_name
      COGNITO_ISSUER    = var.cognito_issuer
      COGNITO_CLIENT_ID = var.client_id
    }
  }

  depends_on = [aws_cloudwatch_log_group.api]
}

# AWS_IAM: only signed requests get through, and the only signer allowed is
# the app's CloudFront distribution (ADR-010).
resource "aws_lambda_function_url" "api" {
  function_name      = aws_lambda_function.api.function_name
  authorization_type = "AWS_IAM"
}

resource "aws_iam_role" "api" {
  name = "${var.function_name}-role"

  assume_role_policy = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Effect    = "Allow"
      Principal = { Service = "lambda.amazonaws.com" }
      Action    = "sts:AssumeRole"
    }]
  })
}

# Save and read measurements in this one table, and write its own logs. Nothing else.
resource "aws_iam_role_policy" "api" {
  name = "measurements-table-and-logs"
  role = aws_iam_role.api.id

  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [
      {
        Sid      = "SaveAndReadMeasurements"
        Effect   = "Allow"
        Action   = ["dynamodb:PutItem", "dynamodb:Query"]
        Resource = var.table_arn
      },
      {
        Sid      = "WriteOwnLogs"
        Effect   = "Allow"
        Action   = ["logs:CreateLogStream", "logs:PutLogEvents"]
        Resource = "${aws_cloudwatch_log_group.api.arn}:*"
      },
    ]
  })
}
