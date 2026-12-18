package dev.usage;

import dev.usage.UsageData.Observation;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.Comparator;
import java.util.List;
import java.util.stream.Collectors;

record UsageReport(UsageData.Metadata metadata, Totals totals, List<Summary> services,
                   List<Observation> observations, Attention attention) {
    record Totals(long requests, long errors, Double errorRate, BigDecimal spend, int missingCosts) {}
    record Summary(String service, Totals totals) {}

    static Totals aggregate(List<Observation> rows) {
        long requests = 0, errors = 0;
        BigDecimal spend = null;
        int missing = 0;
        for (var row : rows) {
            requests = Math.addExact(requests, row.requests());
            errors = Math.addExact(errors, row.errors());
            if (row.cost() == null) missing++;
            else spend = spend == null ? row.cost() : spend.add(row.cost());
        }
        Double rate = requests == 0 ? null : 100.0 * errors / requests;
        return new Totals(requests, errors, rate, spend, missing);
    }

    static UsageReport build(UsageData.Snapshot data, String service, LocalDate from, LocalDate to) {
        var rows = data.rows().stream()
                .filter(row -> !row.date().isBefore(from) && !row.date().isAfter(to))
                .filter(row -> service == null || service.equals(row.service())).toList();
        var groups = rows.stream().collect(Collectors.groupingBy(Observation::service));
        var summary = groups.entrySet().stream()
                .map(entry -> new Summary(entry.getKey(), aggregate(entry.getValue())))
                .sorted(Comparator.comparingLong((Summary s) -> s.totals.errors).reversed()
                        .thenComparing(Summary::service))
                .toList();
        return new UsageReport(data.metadata(), aggregate(rows), summary, rows, Attention.compare(groups, from, to));
    }
}
