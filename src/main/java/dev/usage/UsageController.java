package dev.usage;

import org.springframework.http.HttpStatus;
import org.springframework.util.MultiValueMap;
import org.springframework.web.bind.annotation.*;
import java.util.Map;
import java.util.Set;
import java.time.LocalDate;
import java.time.format.DateTimeParseException;

@RestController
class UsageController {
    private final UsageData.Snapshot data;

    UsageController(UsageData usage) {
        this.data = usage.snapshot;
    }

    @GetMapping("/api/usage")
    UsageReport usage(@RequestParam MultiValueMap<String, String> params) {
        params.forEach((name, values) -> {
            if (!Set.of("service","from","to").contains(name) || values.size() != 1)
                throw new IllegalArgumentException("Use service, from and to at most once each.");
        });
        String service = null;
        if (params.containsKey("service")) {
            service = UsageData.normalize(params.getFirst("service"));
            if (!data.metadata().services().contains(service))
                throw new IllegalArgumentException("Unknown service. Select a service from the list.");
        }
        var meta = data.metadata();
        try {
            var from = params.containsKey("from") ? LocalDate.parse(params.getFirst("from")) : meta.minDate();
            var to = params.containsKey("to") ? LocalDate.parse(params.getFirst("to")) : meta.maxDate();
            if (from.isBefore(meta.minDate()) || to.isAfter(meta.maxDate()) || from.isAfter(to))
                throw new IllegalArgumentException("Choose an ordered date range within " + meta.minDate() + " to " + meta.maxDate() + ".");
            return UsageReport.build(data, service, from, to);
        } catch (DateTimeParseException e) {
            throw new IllegalArgumentException("Use a valid date in YYYY-MM-DD format.");
        }
    }

    @ExceptionHandler(IllegalArgumentException.class)
    @ResponseStatus(HttpStatus.BAD_REQUEST)
    Map<String, String> invalidFilter(IllegalArgumentException error) {
        return Map.of("error", error.getMessage());
    }
}
