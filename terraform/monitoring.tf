# Failure alerts for the scraper and the website, sent to one email address.
# The scraper exits 0 when it parses zero listings, so the log alerts (1 and 2) matter most.

resource "google_project_service" "monitoring" {
  service            = "monitoring.googleapis.com"
  disable_on_destroy = false
}

# -- Notification channel ------------------------------------------------------
resource "google_monitoring_notification_channel" "email" {
  display_name = "FF14 PF Alerts"
  type         = "email"

  labels = {
    email_address = var.alert_email
  }

  depends_on = [google_project_service.monitoring]
}

# -- 1. Scraper dead-letter written (xivpf.com HTML changed / zero listings) ---
# Highest value: the scraper writes a dead-letter and still exits 0 when it
# parses zero listings, so this is the only signal that catches a silent break.
resource "google_monitoring_alert_policy" "dead_letter" {
  display_name = "FF14: scraper dead-letter written"
  combiner     = "OR"

  conditions {
    display_name = "Dead-letter record written to GCS"
    condition_matched_log {
      filter = "resource.type=\"cloud_run_job\" AND textPayload:\"Dead-letter record written\""
    }
  }

  alert_strategy {
    notification_rate_limit {
      period = "3600s"
    }
  }

  notification_channels = [google_monitoring_notification_channel.email.id]
  depends_on            = [google_project_service.monitoring]
}

# -- 2. Any scraper ERROR log -----
resource "google_monitoring_alert_policy" "cloud_run_error_log" {
  display_name = "FF14: pipeline ERROR log"
  combiner     = "OR"

  conditions {
    display_name = "Cloud Run job logged an ERROR"
    condition_matched_log {
      filter = "resource.type=\"cloud_run_job\" AND severity>=ERROR"
    }
  }

  alert_strategy {
    notification_rate_limit {
      period = "3600s"
    }
  }

  notification_channels = [google_monitoring_notification_channel.email.id]
  depends_on            = [google_project_service.monitoring]
}

# -- 3. Cloud Run job hard failure (crash / OOM / timeout) ---------------------
resource "google_monitoring_alert_policy" "cloud_run_job_failed" {
  display_name = "FF14: Cloud Run job execution failed"
  combiner     = "OR"

  conditions {
    display_name = "A job execution finished with result=failed"
    condition_threshold {
      filter          = "resource.type = \"cloud_run_job\" AND metric.type = \"run.googleapis.com/job/completed_execution_count\" AND metric.labels.result = \"failed\""
      comparison      = "COMPARISON_GT"
      threshold_value = 0
      duration        = "0s"

      aggregations {
        alignment_period   = "300s"
        per_series_aligner = "ALIGN_SUM"
      }

      trigger {
        count = 1
      }
    }
  }

  notification_channels = [google_monitoring_notification_channel.email.id]
  depends_on            = [google_project_service.monitoring]
}

# -- 4. Website down, or its data more than 28 hours old -----------------------
# /health returns 503 when the nightly update on mona-omarchy has not delivered.
resource "google_monitoring_uptime_check_config" "site" {
  display_name = "FF14: website health"
  timeout      = "10s"
  period       = "900s"

  http_check {
    path         = "/health"
    port         = 443
    use_ssl      = true
    validate_ssl = true
  }

  monitored_resource {
    type = "uptime_url"
    labels = {
      project_id = var.project_id
      host       = "ff14.monamoe.dev"
    }
  }

  depends_on = [google_project_service.monitoring]
}

resource "google_monitoring_alert_policy" "site_health" {
  display_name = "FF14: website down or data out of date"
  combiner     = "OR"

  conditions {
    display_name = "Health check fails from more than one location"
    condition_threshold {
      filter          = "resource.type = \"uptime_url\" AND metric.type = \"monitoring.googleapis.com/uptime_check/check_passed\" AND metric.labels.check_id = \"${google_monitoring_uptime_check_config.site.uptime_check_id}\""
      comparison      = "COMPARISON_GT"
      threshold_value = 1
      duration        = "900s" # long enough to ignore a deploy

      aggregations {
        alignment_period     = "1200s"
        per_series_aligner   = "ALIGN_NEXT_OLDER"
        cross_series_reducer = "REDUCE_COUNT_FALSE"
        group_by_fields      = ["resource.label.host"]
      }

      trigger {
        count = 1
      }
    }
  }

  documentation {
    content = "Open https://ff14.monamoe.dev/health. If it says stale, the nightly update failed: ssh mona-omarchy \"journalctl --user -u ff14-sync -n 60 --no-pager\". If it does not load, the site, the tunnel or mona-omarchy is down."
  }

  notification_channels = [google_monitoring_notification_channel.email.id]
}
