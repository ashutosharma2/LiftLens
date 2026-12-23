variable "api_function_name" {
  description = "The API Lambda CloudFront may invoke."
  type        = string
}

variable "api_function_url" {
  description = "The API's Function URL, served at /api/*."
  type        = string
}

variable "custom_domain" {
  description = "The app's own domain name, or empty to use only the CloudFront address."
  type        = string
  default     = ""

  validation {
    condition     = var.custom_domain == "" || can(regex("^([a-z0-9]([a-z0-9-]*[a-z0-9])?\\.)+[a-z]{2,}$", var.custom_domain))
    error_message = "Give the bare name in lower case, such as example.com, without https:// or a slash."
  }
}

variable "custom_domain_live" {
  description = "Serve the app at custom_domain. Turn on only after its certificate is issued."
  type        = bool
  default     = false
}
