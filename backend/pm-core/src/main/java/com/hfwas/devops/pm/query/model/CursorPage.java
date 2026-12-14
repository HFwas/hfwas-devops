package com.hfwas.devops.pm.query.model;

import java.util.List;

public record CursorPage<T>(List<T> records, boolean hasMore, String nextCursor) {}
