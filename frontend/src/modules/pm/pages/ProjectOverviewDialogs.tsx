import { useState, type ReactNode } from 'react'
import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Controller, useForm } from 'react-hook-form'
import { toast } from 'sonner'
import { z } from 'zod'
import { ConfirmDialog } from '@/components/console/ConfirmDialog'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import { tenantMemberApi } from '@/modules/user/api'
import { projectStatuses, useOverviewUpdate, type ProjectOverview, type ProjectStatus } from '../api/overview'

const profileSchema = z.object({
  name: z.string().trim().min(1, '请填写项目名称').max(128, '项目名称最多 128 个字符'),
  status: z.enum(['planned', 'active', 'completed']),
  description: z.string().max(2000, '项目描述最多 2000 个字符'),
})

export function ProjectStatusSelect({ value, onChange, inline, disabled }: {
  value: ProjectStatus
  onChange: (status: ProjectStatus) => void
  inline?: boolean
  disabled?: boolean
}) {
  return (
    <Select value={value} disabled={disabled} onValueChange={onChange}>
      <SelectTrigger
        aria-label="项目状态"
        size={inline ? 'sm' : 'default'}
        className={inline
          ? 'gap-1 border-0 bg-primary/10 px-2 text-xs font-semibold text-primary shadow-none data-[size=sm]:h-7'
          : 'w-full'}
      >
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {Object.entries(projectStatuses).map(([code, name]) => (
          <SelectItem key={code} value={code}>{name}</SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}

type DialogProps = { project: ProjectOverview; close: () => void }

function Editor({ title, close, pending, children }: {
  title: string
  close: () => void
  pending: boolean
  children: ReactNode
}) {
  return (
    <Dialog open onOpenChange={open => { if (!open && !pending) close() }}>
      <DialogContent aria-describedby={undefined} className="max-h-[90svh] w-[calc(100%-2rem)] max-w-lg overflow-auto">
        <DialogHeader className="mb-4 border-0 pb-0"><DialogTitle>{title}</DialogTitle></DialogHeader>
        {children}
      </DialogContent>
    </Dialog>
  )
}

function FormActions({ pending, close, error, disabled, children, submit = '保存' }: {
  pending: boolean
  close: () => void
  error?: string
  disabled?: boolean
  children?: ReactNode
  submit?: string
}) {
  return (
    <>
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      <DialogFooter className="mt-0 border-0 pt-0">
        {children}
        <Button type="button" variant="outline" disabled={pending} onClick={close}>取消</Button>
        <Button type="submit" disabled={pending || disabled}>{pending ? '正在保存…' : submit}</Button>
      </DialogFooter>
    </>
  )
}

export function EditOverviewDialog({ project, close }: DialogProps) {
  const save = useOverviewUpdate(project.id)
  const { control, handleSubmit, register, formState: { errors } } = useForm({
    resolver: zodResolver(profileSchema),
    defaultValues: { name: project.name, status: project.status, description: project.description ?? '' },
  })
  return (
    <Editor title="编辑概览" close={close} pending={save.isPending}>
      <form className="grid gap-4" onSubmit={handleSubmit(values => save.mutate(values, { onSuccess: close }))}>
        <div className="grid gap-2">
          <Label htmlFor="project-name">项目名称</Label>
          <Input id="project-name" aria-invalid={!!errors.name} aria-describedby="name-error" {...register('name')} />
          {errors.name && <p id="name-error" className="text-xs text-destructive">{errors.name.message}</p>}
        </div>
        <div className="grid gap-2">
          <Label>项目状态</Label>
          <Controller name="status" control={control} render={({ field }) => (
            <ProjectStatusSelect value={field.value} onChange={field.onChange} />
          )} />
        </div>
        <div className="grid gap-2">
          <Label htmlFor="project-description">项目描述</Label>
          <Textarea id="project-description" aria-invalid={!!errors.description}
            className="max-h-64 min-h-25" {...register('description')} />
          {errors.description && <p className="text-xs text-destructive">{errors.description.message}</p>}
        </div>
        <FormActions pending={save.isPending} close={close}
          error={Object.keys(errors).length ? '请修正表单中的错误' : save.error?.message} />
      </form>
    </Editor>
  )
}

export function AnnouncementDialog({ project, close }: DialogProps) {
  const save = useOverviewUpdate(project.id)
  const [confirm, setConfirm] = useState(false)
  const { register, handleSubmit, formState: { errors } } = useForm({
    resolver: zodResolver(z.object({
      announcement: z.string().trim().max(2000, '公告最多 2000 个字符')
        .refine(text => !!text || !!project.announcement, '请填写公告内容'),
    })),
    defaultValues: { announcement: project.announcement },
  })
  function publish(announcement: string) {
    save.mutate({ announcement }, { onSuccess: close })
  }
  return (
    <Editor title="编辑公告" close={close} pending={save.isPending}>
      <form className="grid gap-4" onSubmit={handleSubmit(({ announcement }) =>
        announcement ? publish(announcement) : setConfirm(true))}>
        <div className="grid gap-2">
          <Label htmlFor="project-announcement">公告内容</Label>
          <Textarea id="project-announcement" className="max-h-64 min-h-25"
            aria-invalid={!!errors.announcement} {...register('announcement')} />
        </div>
        <FormActions pending={save.isPending} close={close} error={errors.announcement?.message ?? save.error?.message}>
          {project.announcement && (
            <Button type="button" variant="ghost" disabled={save.isPending} className="mr-auto text-destructive"
              onClick={() => setConfirm(true)}>清空公告</Button>
          )}
        </FormActions>
      </form>
      <ConfirmDialog open={confirm} onOpenChange={setConfirm} destructive title="清空公告？"
        description="清空后，所有项目成员都将看不到这条公告。" confirmText="确认清空"
        confirmDisabled={save.isPending} onConfirm={() => publish('')} />
    </Editor>
  )
}

export function InviteMemberDialog({ project: { tenantId }, close }: DialogProps) {
  const [keyword, setKeyword] = useState('')
  const [selected, setSelected] = useState('')
  const client = useQueryClient()
  const users = useQuery({
    queryKey: ['pm-available-members', tenantId, keyword.trim()],
    queryFn: () => tenantMemberApi.available(tenantId, keyword.trim()),
    retry: false,
  })
  const invite = useMutation({
    mutationFn: (userId: string) => tenantMemberApi.add(tenantId, { userIds: [userId], tenantRole: 'member' }),
    onSuccess: async () => {
      await client.invalidateQueries({ queryKey: ['pm-members', tenantId] })
      client.removeQueries({ queryKey: ['pm-available-members', tenantId] })
      toast.success('已加入租户')
      close()
    },
  })
  const canAdd = users.data?.some(user => String(user.id) === selected)
  return (
    <Editor title="邀请租户成员" close={close} pending={invite.isPending}>
      <form className="grid gap-4" onSubmit={e => {
        e.preventDefault()
        if (canAdd && !invite.isPending) invite.mutate(selected)
      }}>
        <p className="text-sm">所选账号将以普通成员身份直接加入当前租户，可访问租户内项目。</p>
        <Label htmlFor="member-search">搜索成员</Label>
        <Input type="search" id="member-search" value={keyword} maxLength={80} disabled={invite.isPending}
          onChange={e => { setKeyword(e.target.value); setSelected('') }} />
        {users.isPending ? <p role="status">正在加载…</p> : users.isError ? (
          <Button type="button" variant="outline" onClick={() => void users.refetch()}>成员加载失败，重试</Button>
        ) : !users.data.length ? <p className="text-sm text-muted-foreground">暂无可选成员</p> : (
          <RadioGroup aria-label="可选成员" value={selected} onValueChange={setSelected}
            disabled={invite.isPending} className="max-h-56 overflow-auto p-1">
            {users.data.map(user => (
              <Label key={user.id} className="flex cursor-pointer items-center gap-2">
                <RadioGroupItem value={String(user.id)} />
                <span className="truncate">{user.displayName}</span>
                <span className="truncate text-xs text-muted-foreground">{user.username}</span>
              </Label>
            ))}
          </RadioGroup>
        )}
        <FormActions close={close} pending={invite.isPending} disabled={!canAdd} error={invite.error?.message} submit="确认加入" />
      </form>
    </Editor>
  )
}
