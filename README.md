# Service Brief

Service Brief helps an operations lead decide which service to investigate first each morning. It ranks services by failed requests and flags the largest qualifying rise in error rate in a historical snapshot from October 1–30, 2026.

## Run locally

Install a JDK supporting Java 21, Node.js 24.18.0 and npm 12.0.2 on your PATH. The project targets Java 21. The Windows 11 review used JDK 25.0.3. The first run needs access to Maven Central and the npm registry.

From the repository root, run the start command for your platform.

| Platform | Start | Run tests |
| --- | --- | --- |
| Windows PowerShell | `.\mvnw.cmd spring-boot:run` | `.\mvnw.cmd test` |
| macOS or Linux | `./mvnw spring-boot:run` | `./mvnw test` |

Open [Service Brief](http://127.0.0.1:8080/) and stop the server with Ctrl+C. The Maven 3.9.16 wrapper runs `npm ci` and Vite. Spring Boot 3.3.5 serves the React build and the read-only API on the same port. Jackson loads and cleans the bundled [JSON](src/main/resources/service-usage.json) in memory at startup.

## Try the investigation

1. Select **search** in the Service dropdown. The request count falls from 44,817,354 across all services to 6,930,654 for search. **Reset** restores the full snapshot.
2. Set **From** to October 17 and choose **Investigate search**. The weighted rate rose from 0.841% on October 17–23 to 2.695% on October 24–30. The change of 1.855 percentage points uses unrounded rates.
3. Select the October 30 bar or use the arrow keys. The expanded **Daily observations** table shows 9,911 errors in 276,439 requests that day, giving 3.585%.

[See the same 14 records and totals in the API](http://127.0.0.1:8080/api/usage?service=search&from=2026-10-17&to=2026-10-30). The optional `service`, `from` and `to` filters apply to the report. Dates are inclusive. Invalid filters return HTTP 400. React requests a second report across all services for the same dates during drill-down, keeping the tiles comparable at the cost of transferring more rows.

## Reading the numbers

- **Total requests** sums requests in the selected observations. **Error rate** is 100 × total errors / total requests. The rate is unavailable when the request count is zero. Chart gaps indicate missing or unavailable rates.
- **Recorded spend** sums valid USD costs with BigDecimal. If none are valid, spend is unavailable. The full snapshot records $16,860.28 and 168,255 errors.
- **Needs attention** compares the seven calendar days ending on the selected end date with the previous seven for each selected service. Both weeks must fall within the selection, cover all seven distinct days and have positive request totals. The largest increase of at least 0.10 percentage points wins, with alphabetical tie-breaking. This is a triage heuristic. The dashboard distinguishes insufficient coverage from a change below the threshold.

## Data decisions

- Trimming and lowercasing with `Locale.ROOT` groups Payments-API with payments-api. Removing the exact October 12 duplicate after normalization leaves **240 observations from 241 rows across eight services**.
- Two October 19 payments-api records share a region but differ in metrics. Both count toward totals and are flagged in input order. No record was reassigned to web-gateway, which lacks that date.
- Two missing daily p95 values remain unavailable. Daily p95 values are never combined. Search’s unexplained −$130.28 on October 9 is excluded from spend. Each affected row keeps its other metrics.

With more history, I would compare each service against several weeks of matching weekdays to separate recurring traffic patterns from unusual changes.
