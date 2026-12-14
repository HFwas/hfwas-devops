package com.hfwas.devops.pm.query.model;

public record ScrollRequest(QuerySpec query, String status, String cursor, Integer limit) {}
