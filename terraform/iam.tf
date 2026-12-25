resource "google_service_account" "scraper" {
  account_id   = "ff14-pf-scraper"
  display_name = "FF14 PF Scraper"
  description  = "Identity for the Cloud Run scraper job"
}

resource "google_storage_bucket_iam_member" "scraper_writer" {
  bucket = google_storage_bucket.raw.name
  role   = "roles/storage.objectCreator"
  member = "serviceAccount:${google_service_account.scraper.email}"
}

resource "google_project_iam_member" "scheduler_run_invoker" {
  project = var.project_id
  role    = "roles/run.invoker"
  member  = "serviceAccount:${google_service_account.scraper.email}"
}

output "scraper_sa_email" {
  value = google_service_account.scraper.email
}

# The nightly sync on mona-omarchy reads the bucket with a key for this account.
resource "google_service_account" "sync" {
  account_id   = "ff14-pf-sync"
  display_name = "FF14 PF Warehouse Sync"
  description  = "Read-only access to the raw bucket for the self-hosted warehouse"
}

resource "google_storage_bucket_iam_member" "sync_reader" {
  bucket = google_storage_bucket.raw.name
  role   = "roles/storage.objectViewer"
  member = "serviceAccount:${google_service_account.sync.email}"
}
