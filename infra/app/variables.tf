variable "region" {
  description = "AWS region for all LiftLens resources."
  type        = string
  default     = "ap-south-1"
}

variable "table_name" {
  description = "Measurement table created by the data stack."
  type        = string
  default     = "liftlens-measurements"
}

variable "user_pool_name" {
  description = "Cognito user pool created by the data stack."
  type        = string
  default     = "liftlens-users"
}

variable "web_client_name" {
  description = "Cognito app client the browser signs in with."
  type        = string
  default     = "liftlens-web"
}

variable "custom_domain" {
  description = "The app's own domain name, or empty to use only the CloudFront address."
  type        = string
  default     = ""
}

variable "custom_domain_live" {
  description = "Serve the app at custom_domain. Turn on only after its certificate is issued."
  type        = bool
  default     = false
}
