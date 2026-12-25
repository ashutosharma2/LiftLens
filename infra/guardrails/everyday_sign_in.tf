# What I sign in with every day: it reads settings and logs, and changes
# nothing. Changes need the admin user, a separate sign-in with its own
# password and MFA (ADR-020). That one isn't managed here, so no plan can
# take away the only way back in.
data "aws_ssoadmin_instances" "this" {}

locals {
  sso_instance_arn  = tolist(data.aws_ssoadmin_instances.this.arns)[0]
  identity_store_id = tolist(data.aws_ssoadmin_instances.this.identity_store_ids)[0]
}

data "aws_identitystore_user" "everyday" {
  identity_store_id = local.identity_store_id

  alternate_identifier {
    unique_attribute {
      attribute_path  = "UserName"
      attribute_value = var.everyday_user
    }
  }
}

resource "aws_ssoadmin_permission_set" "read_only" {
  instance_arn     = local.sso_instance_arn
  name             = "liftlens-read-only"
  description      = "Everyday sign-in. Reads settings and logs, never check-ins or the accounts list."
  session_duration = "PT4H"
}

# AWS's own list of read permissions, which AWS keeps up to date.
resource "aws_ssoadmin_managed_policy_attachment" "read_only" {
  instance_arn       = local.sso_instance_arn
  permission_set_arn = aws_ssoadmin_permission_set.read_only.arn
  managed_policy_arn = "arn:aws:iam::aws:policy/ReadOnlyAccess"
}

# That list also reads table rows and user accounts. On tables and user pools
# this blocks everything except reading their settings, so a new way to read
# the data is blocked too if AWS adds one.
resource "aws_ssoadmin_permission_set_inline_policy" "no_user_data" {
  instance_arn       = local.sso_instance_arn
  permission_set_arn = aws_ssoadmin_permission_set.read_only.arn

  inline_policy = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Sid    = "SettingsOnlyOnUserData"
      Effect = "Deny"
      NotAction = [
        "dynamodb:Describe*",        # the table's settings
        "dynamodb:List*",            # its tags
        "cognito-idp:Describe*",     # the user pool's and app client's settings
        "cognito-idp:GetUserPool*",  # its MFA settings
        "cognito-idp:ListUserPool*", # its app clients
      ]
      Resource = [
        "arn:aws:dynamodb:*:${local.account_id}:table/*",
        "arn:aws:cognito-idp:*:${local.account_id}:userpool/*",
      ]
    }]
  })
}

# Gives the everyday user this access. It waits for both policies, so the
# sign-in never exists without the block.
resource "aws_ssoadmin_account_assignment" "everyday" {
  instance_arn       = local.sso_instance_arn
  permission_set_arn = aws_ssoadmin_permission_set.read_only.arn
  principal_type     = "USER"
  principal_id       = data.aws_identitystore_user.everyday.user_id
  target_type        = "AWS_ACCOUNT"
  target_id          = local.account_id

  depends_on = [
    aws_ssoadmin_managed_policy_attachment.read_only,
    aws_ssoadmin_permission_set_inline_policy.no_user_data,
  ]
}
