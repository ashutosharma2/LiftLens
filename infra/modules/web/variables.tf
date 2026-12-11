variable "api_function_name" {
  description = "The API Lambda CloudFront may invoke."
  type        = string
}

variable "api_function_url" {
  description = "The API's Function URL, served at /api/*."
  type        = string
}
