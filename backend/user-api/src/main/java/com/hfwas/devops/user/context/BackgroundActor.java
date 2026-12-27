package com.hfwas.devops.user.context;

/** Internal job identity; never accepts externally supplied roles or authorities. */
public interface BackgroundActor {
    void runAs(Long userId, Long tenantId, Runnable task);
}
