# Alerts and logs

## Scraper (Google Cloud)

`terraform/monitoring.tf` sends three alerts to one email address.

| Alert | Catches |
|---|---|
| Dead-letter written | no listings were found, usually because the xivpf.com page changed |
| Error log | errors inside a run |
| Job failed | crashes, timeouts and out-of-memory kills |

The scraper exits normally when it finds no listings, so the first alert is the only sign of a silent break.

Query for [Logs Explorer](https://console.cloud.google.com/logs/query):

```
resource.type="cloud_run_job" resource.labels.job_name="ff14-pf-scraper"
```

Add `textPayload:"Dead-letter record written"` to see failed scrapes only.

`terraform/budget.tf` emails at 50%, 90% and 100% of $5 a month.
It does not stop spending.

## Nightly sync and website (mona-omarchy)

```powershell
ssh mona-omarchy "systemctl --user list-timers ff14-sync.timer"        # last and next run
ssh mona-omarchy "journalctl --user -u ff14-sync -n 60 --no-pager"     # what the last run did
ssh mona-omarchy "journalctl --user -u ff14-web -n 60 --no-pager"      # website errors
```

Google checks `https://ff14.monamoe.dev/health` every 15 minutes and emails the same address when it fails.
The page returns 503 when the newest scrape on the site is more than 28 hours old, so a failed 04:30 update sends an email at about 09:00.
The same alert covers the site, the tunnel or mona-omarchy being down.

If the sync fails, the site stays up with older data.
