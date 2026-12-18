package dev.usage;

import com.fasterxml.jackson.annotation.JsonProperty;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.core.io.ClassPathResource;
import org.springframework.stereotype.Component;

import java.io.IOException;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.*;

@Component
class UsageData {
    record Observation(LocalDate date, String service, String region, Long requests, Long errors,
                       @JsonProperty("p95_ms") Integer p95,
                       @JsonProperty("cost_usd") BigDecimal cost) {
        Observation {
            service = normalize(service);
            if (date == null || service.isBlank() || region == null || region.isBlank()
                    || requests == null || errors == null || requests < 0 || errors < 0 || errors > requests) {
                throw new IllegalArgumentException("Invalid usage observation for " + service + " on " + date);
            }
            if (cost != null) cost = cost.stripTrailingZeros();
        }

        Key key() { return new Key(date, service, region); }
    }

    record Key(LocalDate date, String service, String region) {}
    record Metadata(List<String> services, LocalDate minDate, LocalDate maxDate, int rawCount,
                    int retainedCount, int missingLatency, int excludedCosts, Set<Key> conflicts) {}
    record Snapshot(List<Observation> rows, Metadata metadata) {}

    final Snapshot snapshot;

    UsageData(ObjectMapper mapper) throws IOException {
        try (var stream = new ClassPathResource("service-usage.json").getInputStream()) {
            snapshot = clean(Arrays.asList(mapper.readValue(stream, Observation[].class)));
        }
    }

    static String normalize(String name) {
        return name == null ? "" : name.trim().toLowerCase(Locale.ROOT);
    }

    static Snapshot clean(List<Observation> raw) {
        if (raw.isEmpty()) throw new IllegalArgumentException("Empty usage dataset");
        var keys = new HashSet<Key>();
        var conflicts = new LinkedHashSet<Key>();
        var rows = new ArrayList<Observation>();
        int missing = 0, excluded = 0;
        // Compare all normalized fields before discarding unusable costs.
        for (var row : new LinkedHashSet<>(raw)) {
            if (!keys.add(row.key())) conflicts.add(row.key());
            if (row.p95 == null) missing++;
            if (row.cost != null && row.cost.signum() < 0) {
                excluded++;
                row = new Observation(row.date, row.service, row.region, row.requests, row.errors, row.p95, null);
            }
            rows.add(row);
        }
        rows.sort(Comparator.comparing(Observation::date).reversed().thenComparing(Observation::service));
        var services = rows.stream().map(Observation::service).distinct().sorted().toList();
        var meta = new Metadata(services, rows.getLast().date, rows.getFirst().date, raw.size(),
                rows.size(), missing, excluded, Collections.unmodifiableSet(conflicts));
        return new Snapshot(List.copyOf(rows), meta);
    }
}
