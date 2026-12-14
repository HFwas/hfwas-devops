package com.hfwas.devops.pm.workitem.service;

import lombok.extern.slf4j.Slf4j;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

@Slf4j
final class AfterCommit {
    private AfterCommit() {}

    static void send(Runnable operation) {
        if (!TransactionSynchronizationManager.isSynchronizationActive()) {
            operation.run();
            return;
        }
        TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
            @Override
            public void afterCommit() {
                try {
                    operation.run();
                } catch (RuntimeException error) {
                    log.error("工作项已提交，通知投递失败", error);
                }
            }
        });
    }
}
