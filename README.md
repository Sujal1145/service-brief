# Service overview

Local, read-only dashboard for the October 1–30, 2026 snapshot. Start with the weekly change, then select a service and expand **Daily observations** to investigate.

## Run

Install a JDK (Java 21 target), Node.js 24.18.0 and npm 12.0.2 on PATH. The Maven 3.9.16 wrapper downloads Maven and dependencies on first use. Allow internet access to Maven Central and the npm registry. Run from the repository root.

| Platform | Start | Test |
| --- | --- | --- |
| Windows PowerShell | `.\mvnw.cmd spring-boot:run` | `.\mvnw.cmd test` |
| macOS / Linux | `./mvnw spring-boot:run` | `./mvnw test` |

Open [127.0.0.1:8080](http://127.0.0.1:8080). Stop with Ctrl+C. Maven runs `npm ci` and Vite before compilation. Spring Boot 3.3.5 serves the built React assets and JSON on the same port. No database or separate frontend server is needed.

## API and metrics

[GET /api/usage?service=search&from=2026-10-17&to=2026-10-30](http://127.0.0.1:8080/api/usage?service=search&from=2026-10-17&to=2026-10-30)

All parameters are optional. Dates are inclusive and must fall within the snapshot. Invalid filters return HTTP 400. The response contains filtered observations, totals, services ranked by errors and a weekly comparison. Metadata always describes the full dataset.

- Error rate (%) = 100 × total errors / total requests. A zero denominator is unavailable. The miniature chart uses the same formula per day, scaled to the selection's peak, with gaps for missing days.
- Recorded spend sums available USD amounts with BigDecimal. No valid costs means unavailable. Daily p95 is shown as recorded in milliseconds and never combined.
- **Needs attention** compares each service's last seven calendar days ending on the selected end date against the preceding seven. Both weeks must be selected, have positive total requests and contain all seven distinct dates. Show the largest increase of at least 0.10 percentage points, breaking ties alphabetically. This is a triage heuristic, not an SLA. Missing coverage and below-threshold results have separate states.

## Data decisions

Jackson reads the unchanged `src/main/resources/service-usage.json` at startup. Invalid dates, blank services or regions, missing or negative counts and errors exceeding requests fail startup.

- Trim and lowercase services with Locale.ROOT. Remove exact normalized duplicates, including payments-api on October 12. **241 rows → 240 observations across eight services**.
- Flag differing observations with the same date, service and region. Keep both in input order within a tie and include both in totals. On October 19 payments-api has two distinct ap-south-1 rows and web-gateway has no row. No reassignment is assumed.
- Keep both missing latencies. Treat negative cost as unavailable, excluding search's unexplained −$130.28 on October 9. Keep the other metrics. The snapshot totals 44,817,354 requests, 168,255 errors and $16,860.28 recorded spend.

With more history, compare each service against weekday and weekend baselines to distinguish recurring traffic patterns from unusual changes.
