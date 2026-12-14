package com.hfwas.devops.pm.workitem.service;

import com.hfwas.devops.pm.field.model.FieldDefinition;
import com.hfwas.devops.pm.workitem.entity.PmWorkItem;
import com.hfwas.devops.pm.workitem.model.TransitionPostFunctionType;
import com.hfwas.devops.pm.workitem.model.TransitionPostFunctionVO;
import com.hfwas.devops.pm.workitem.model.TransitionVO;
import com.hfwas.devops.user.context.CurrentUserAccessor;
import com.hfwas.devops.user.message.MessageCategories;
import com.hfwas.devops.user.message.model.SiteMessageCommand;
import com.hfwas.devops.user.message.spi.ExternalNotifyPublisher;
import lombok.RequiredArgsConstructor;
import org.apache.commons.lang3.StringUtils;
import org.springframework.stereotype.Service;

import java.util.List;
import java.util.Map;

@Service
@RequiredArgsConstructor
public class TransitionPostFunctionExecutor {

    private final WorkItemFieldApplicator fieldApplicator;
    private final WorkItemNotifications notifications;
    private final com.hfwas.devops.pm.project.service.ProjectAccessGuard guard;
    private final ExternalNotifyPublisher externalNotifyPublisher;
    private final CurrentUserAccessor currentUserAccessor;

    /** 顺序计算字段变更，在每个通知位置冻结载荷，预览期间不执行外发。 */
    public List<Runnable> plan(PmWorkItem item, String fromStatus, TransitionVO transition,
                               List<FieldDefinition> definitions, Map<String, String> labels) {
        List<Runnable> messages = new java.util.ArrayList<>();
        if (transition.getPostFunctions() == null) return messages;
        for (var fn : transition.getPostFunctions()) {
            if (fn == null || StringUtils.isBlank(fn.getType())) continue;
            String type = fn.getType().trim();
            if (TransitionPostFunctionType.SET_FIELD.equals(type)) {
                applySetField(item, fn, definitions);
                continue;
            }
            SiteMessageCommand command = buildMessageCommand(item, fn, fromStatus, transition.getToStatus(), labels);
            switch (type) {
                case TransitionPostFunctionType.NOTIFY_ASSIGNEE -> {
                    Long recipient = item.getAssigneeId();
                    if (recipient != null && !recipient.equals(currentUserAccessor.currentUserId())) {
                        messages.add(() -> notifications.deliver(recipient, command));
                    }
                }
                case TransitionPostFunctionType.NOTIFY_USER -> {
                    Long recipient = fn.getUserId();
                    if (recipient == null) throw new IllegalArgumentException("通知缺少 userId");
                    messages.add(() -> notifications.deliver(recipient, command));
                }
                case TransitionPostFunctionType.WEBHOOK -> messages.add(() -> externalNotifyPublisher.dispatch(command));
                default -> throw new IllegalArgumentException("不支持的后置函数类型 " + type);
            }
        }
        return messages;
    }

    private void applySetField(PmWorkItem item, TransitionPostFunctionVO fn, List<FieldDefinition> definitions) {
        if (StringUtils.isBlank(fn.getFieldKey())) {
            throw new IllegalArgumentException("SET_FIELD 后置函数缺少 fieldKey");
        }
        fieldApplicator.apply(item, fn.getFieldKey(), fn.getValue(), definitions);
    }

    private SiteMessageCommand buildMessageCommand(PmWorkItem item, TransitionPostFunctionVO fn,
                                                   String fromStatus, String toStatus,
                                                   Map<String, String> labels) {
        String fromLabel = labels.getOrDefault(fromStatus, fromStatus);
        String toLabel = labels.getOrDefault(toStatus, toStatus);
        String defaultTitle = "工作项状态已更新";
        String defaultContent = "工作项「" + displayTitle(item) + "」已从「" + fromLabel + "」流转到「" + toLabel + "」。";
        return SiteMessageCommand.builder()
                .category(MessageCategories.OPERATION)
                .title(renderTemplate(StringUtils.defaultIfBlank(fn.getTitle(), defaultTitle),
                        item, fromLabel, toLabel))
                .content(renderTemplate(StringUtils.defaultIfBlank(fn.getContent(), defaultContent),
                        item, fromLabel, toLabel))
                .tenantId(guard.resolve(item.getProjectId()).getTenantId())
                .bizType("work_item")
                .bizId(String.valueOf(item.getId()))
                .linkUrl("/pm/projects/" + item.getProjectId() + "/items/" + item.getId()
                        + "?type=" + item.getTypeCode())
                .senderId(currentUserAccessor.currentUserId())
                .senderName(currentUserAccessor.currentDisplayName())
                .build();
    }

    private String renderTemplate(String template, PmWorkItem item, String fromLabel, String toLabel) {
        if (template == null) {
            return "";
        }
        return template
                .replace("{title}", displayTitle(item))
                .replace("{itemKey}", StringUtils.defaultIfBlank(item.getItemKey(), "#" + item.getId()))
                .replace("{fromStatus}", fromLabel)
                .replace("{toStatus}", toLabel);
    }

    private String displayTitle(PmWorkItem item) {
        return StringUtils.defaultIfBlank(item.getTitle(), "#" + item.getId());
    }
}
