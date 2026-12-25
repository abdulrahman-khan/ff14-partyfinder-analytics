variable "project_id" {
  description = "Your GCP project ID"
  type        = string
  default     = "ff14-pf-data"
}

variable "region" {
  description = "GCP region"
  type        = string
  default     = "us-central1"
}

variable "billing_account" {
  description = "Cloud Billing account ID (format XXXXXX-XXXXXX-XXXXXX). Find via: gcloud billing accounts list"
  type        = string
}

variable "alert_email" {
  description = "Email address for budget and pipeline failure alerts"
  type        = string
  default     = "ak47thefirelord@gmail.com"
}
