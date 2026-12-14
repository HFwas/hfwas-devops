package com.hfwas.devops.pm.workitem.service;

import com.hfwas.devops.user.message.model.SiteMessageCommand;
import com.hfwas.devops.user.message.spi.SiteMessagePublisher;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
public class WorkItemNotifications {
    private final SiteMessagePublisher publisher;

    // afterCommit 回调中原事务仍绑定在线程上，站内信需要独立提交。
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void deliver(Long recipient, SiteMessageCommand command) {
        publisher.publishToUser(recipient, command);
    }
}
