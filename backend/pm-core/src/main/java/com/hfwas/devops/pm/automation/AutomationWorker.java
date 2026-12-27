package com.hfwas.devops.pm.automation;

import com.hfwas.devops.common.error.BizException;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/** Bounded polling; database claims and leases coordinate multiple instances. */
@Component
@RequiredArgsConstructor
@Slf4j
public class AutomationWorker {
    private final AutomationExecution execution;

    @Scheduled(fixedDelayString="${pm.automation.poll-delay-ms:2000}")
    public void poll() {
        for (int n=0;n<20;n++) {
            AutomationExecution.Claim claim=execution.claim();
            if(claim==null)return;
            try { execution.execute(claim); }
            catch (RuntimeException e) {
                // Do not put potentially sensitive field values or stack traces into user-facing execution logs.
                log.warn("PM automation run {} failed: {}",claim.id(),e.getClass().getSimpleName());
                execution.failWithReason(claim,!(e instanceof BizException || e instanceof IllegalArgumentException),e instanceof AutomationExecution.NotificationUnavailable);
            }
        }
    }
}
