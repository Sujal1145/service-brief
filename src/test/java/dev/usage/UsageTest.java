package dev.usage;

import com.fasterxml.jackson.databind.ObjectMapper;
import dev.usage.UsageData.Observation;
import org.junit.jupiter.api.Test;
import java.io.IOException;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import static org.junit.jupiter.api.Assertions.*;

class UsageTest {
    private static final LocalDate DAY = LocalDate.of(2026, 10, 1);

    private Observation row(String name, long requests, long errors, String cost) {
        return new Observation(DAY, name, "east", requests, errors, null,
                cost == null ? null : new BigDecimal(cost));
    }

    @Test
    void deduplicatesAfterNormalizationAndKeepsDistinctConflicts() {
        var data = UsageData.clean(List.of(row(" API ", 100, 4, "2.30"),
                row("api", 100, 4, "2.30"), row("Api", 20, 1, "-1")));
        assertEquals(List.of("api"), data.metadata().services());
        assertEquals(2, data.rows().size());
        assertEquals(1, data.metadata().conflicts().size());
        assertNull(data.rows().getLast().cost());
        assertNull(data.rows().getFirst().p95());
        var totals = UsageReport.aggregate(data.rows());
        assertEquals(120, totals.requests());
        assertEquals(5, totals.errors());
        assertEquals(0, new BigDecimal("2.30").compareTo(totals.spend()));
    }

    @Test
    void weightsByRequestVolume() {
        var totals = UsageReport.aggregate(List.of(row("a", 10, 5, null), row("b", 990, 5, null)));
        assertEquals(1.0, totals.errorRate());
        assertNull(totals.spend());
        assertNull(UsageReport.aggregate(List.of(row("a", 0, 0, "0"))).errorRate());
    }

    @Test
    void rejectsInvalidCounts() {
        assertThrows(IllegalArgumentException.class, () -> row("api", 1, 2, "0"));
    }

    @Test
    void comparesTwoCompleteWeeksAtThresholdAndRejectsMissingDays() {
        var rows = DAY.datesUntil(DAY.plusDays(14)).map(day ->
                new Observation(day, "a", "east", 1000L, day.isBefore(DAY.plusDays(7)) ? 2L : 3L, null, null)).toList();
        var result = Attention.compare(java.util.Map.of("a", rows), DAY, DAY.plusDays(13));
        assertEquals("increase", result.status());
        assertEquals(0.10, result.changePoints(), 1e-10);
        assertEquals("insufficient", Attention.compare(java.util.Map.of("a", rows.subList(1,14)),
                DAY, DAY.plusDays(13)).status());
    }

    @Test
    void reconcilesPackagedSnapshot() throws IOException {
        var data = new UsageData(new ObjectMapper().findAndRegisterModules()).snapshot;
        var meta = data.metadata();
        assertEquals(241, meta.rawCount());
        assertEquals(240, meta.retainedCount());
        assertEquals(8, meta.services().size());
        assertEquals(2, meta.missingLatency());
        assertEquals(1, meta.excludedCosts());
        assertEquals(1, meta.conflicts().size());
        var totals = UsageReport.aggregate(data.rows());
        assertEquals(44817354, totals.requests());
        assertEquals(168255, totals.errors());
        assertEquals(new BigDecimal("16860.28"), totals.spend());
    }
}
