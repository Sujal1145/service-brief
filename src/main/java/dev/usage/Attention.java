package dev.usage;

import dev.usage.UsageData.Observation;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;

record Attention(String status, String service, Window previous, Window latest, Double changePoints) {
    private static final double THRESHOLD = 0.10;
    record Window(LocalDate from, LocalDate to, double rate) {}

    static Attention compare(Map<String,List<Observation>> groups, LocalDate from, LocalDate to) {
        var insufficient = new Attention("insufficient", null, null, null, null);
        if (from.isAfter(to.minusDays(13))) return insufficient;

        Attention best = null;
        for (var entry : groups.entrySet()) {
            var previous = window(entry.getValue(), to.minusDays(7));
            var latest = window(entry.getValue(), to);
            if (previous == null || latest == null) continue;
            double delta = latest.rate - previous.rate;
            String name = entry.getKey();
            if (best == null || delta > best.changePoints ||
                    (delta == best.changePoints && name.compareTo(best.service) < 0)) {
                best = new Attention("increase", name, previous, latest, delta);
            }
        }
        if (best == null) return insufficient;
        // Allow for floating-point subtraction at the threshold.
        if (best.changePoints + 1e-12 < THRESHOLD)
            return new Attention("stable", null, null, null, null);
        return best;
    }

    private static Window window(List<Observation> rows, LocalDate end) {
        var start = end.minusDays(6);
        var week = rows.stream().filter(r -> !r.date().isBefore(start) && !r.date().isAfter(end)).toList();
        if (week.stream().map(Observation::date).distinct().count() != 7) return null;
        var rate = UsageReport.aggregate(week).errorRate();
        return rate == null ? null : new Window(start, end, rate);
    }
}
