output "api_url" {
  description = "The API's Function URL. It answers only requests signed by the app's CloudFront distribution."
  value       = module.api.function_url
}

output "api_function_name" {
  value = module.api.function_name
}

output "site_url" {
  description = "The app's CloudFront address, which works with or without a custom domain. The API is at /api/* on the same address."
  value       = module.web.site_url
}

output "site_bucket" {
  description = "Bucket the deploy script uploads the built app to."
  value       = module.web.bucket_name
}

output "distribution_id" {
  description = "CloudFront distribution the deploy script clears the cache of."
  value       = module.web.distribution_id
}

output "certificate_dns_record" {
  description = "Record to add at the domain's registrar to prove the name is ours. Keep it there, or the certificate stops renewing."
  value       = module.web.certificate_dns_record
}
