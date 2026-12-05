package com.medcbme.controller;

import com.medcbme.model.Dtos.HealthResponse;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

import java.time.Instant;

@RestController
public class HealthController {

    @GetMapping({"/health", "/api/v1/spring/health"})
    public HealthResponse health() {
        return new HealthResponse("ok", "medcbme-spring", "0.1.0", Instant.now());
    }
}
