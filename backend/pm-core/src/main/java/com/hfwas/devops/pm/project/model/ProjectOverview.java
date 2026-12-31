package com.hfwas.devops.pm.project.model;

import java.time.Instant;
import java.util.List;
import java.util.Map;

public record ProjectOverview(
        Long id, Long tenantId, String code, String name, String description,
        Instant createTime, String creatorName, String status, String announcement, boolean writable,
        Map<String, Metric> metrics, List<Activity> activities) {

    public record Metric(int count, int overdue) {}

    public record Activity(String id, Long actorId, String actorName, Instant createTime,
                           String summary, Long itemId, String itemKey, String itemTitle) {}
}
