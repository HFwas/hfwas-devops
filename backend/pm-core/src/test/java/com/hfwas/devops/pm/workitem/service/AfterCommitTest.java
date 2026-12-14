package com.hfwas.devops.pm.workitem.service;

import org.junit.jupiter.api.Test;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

import java.util.concurrent.atomic.AtomicInteger;

import static org.junit.jupiter.api.Assertions.assertEquals;

class AfterCommitTest {
    @Test
    void deferUntilCommitAndIsolateDeliveryFailure() {
        var sent = new AtomicInteger();
        TransactionSynchronizationManager.initSynchronization();
        try {
            AfterCommit.send(() -> { throw new IllegalStateException("delivery failed"); });
            AfterCommit.send(sent::incrementAndGet);
            assertEquals(0, sent.get());
            TransactionSynchronizationManager.getSynchronizations().forEach(TransactionSynchronization::afterCommit);
            assertEquals(1, sent.get());
        } finally {
            TransactionSynchronizationManager.clearSynchronization();
        }
    }

    @Test
    void rollbackDiscardsDelivery() {
        var sent = new AtomicInteger();
        TransactionSynchronizationManager.initSynchronization();
        try {
            AfterCommit.send(sent::incrementAndGet);
            TransactionSynchronizationManager.getSynchronizations().forEach(callback ->
                    callback.afterCompletion(TransactionSynchronization.STATUS_ROLLED_BACK));
            assertEquals(0, sent.get());
        } finally {
            TransactionSynchronizationManager.clearSynchronization();
        }
    }
}
