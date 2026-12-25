import { useState } from 'react'
import { z } from 'zod'
import { Navigate } from 'react-router'
import { CircleHelp, Eye, EyeOff } from 'lucide-react'
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { LoginArtwork, LoginWaves } from './LoginArtwork'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Button } from '@/components/ui/button'
import { userAuthApi } from '@/modules/user/api'
import { saveToken, clearSession, isAuthenticated } from '@/shared/session'

function LoginHelp({ forgot = false }: { forgot?: boolean }) {
  const [open, setOpen] = useState(false)
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          className={
            forgot
              ? 'h-auto p-0 text-[13px] font-normal text-primary hover:bg-transparent hover:text-primary hover:underline'
              : 'h-auto gap-1.5 p-0 font-normal hover:bg-transparent hover:text-primary [&_svg]:size-[18px]'
          }
        >
          {forgot ? (
            '忘记密码？'
          ) : (
            <>
              <CircleHelp aria-hidden />
              登录帮助
            </>
          )}
        </Button>
      </DialogTrigger>
      <DialogContent
        overlayClassName="bg-foreground/26"
        className="w-[90%] max-w-[380px] rounded-[14px] p-7"
        aria-describedby="login-help-text"
      >
        <DialogTitle className="mb-3.5 text-2xl font-bold">登录帮助</DialogTitle>
        <p id="login-help-text" className="mb-6 text-sm leading-[1.8]">
          请使用平台管理员分配的账号登录。若忘记密码或账号被停用，请联系管理员重置密码或恢复访问权限。
        </p>
        <Button className="h-[46px] w-full text-base font-semibold" onClick={() => setOpen(false)}>
          知道了
        </Button>
      </DialogContent>
    </Dialog>
  )
}

const fieldClass =
  'h-[46px] border-[color-mix(in_srgb,var(--input),var(--muted-foreground)_22%)] px-3.5 shadow-none focus-visible:border-primary focus-visible:ring-3 focus-visible:ring-primary/12 aria-invalid:border-destructive'

export function Login() {
  const [busy, setBusy] = useState(false)
  const [visible, setVisible] = useState(false)
  const [error, setError] = useState<{ message: string; field?: string } | null>(null)
  if (isAuthenticated()) return <Navigate replace to="/workbench" />

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    const form = event.currentTarget
    const data = new FormData(form)
    const username = String(data.get('username') ?? '').trim()
    const password = String(data.get('password') ?? '')
    const result = z
      .object({
        username: z.string().min(1, '请输入账号').max(100, '账号不能超过 100 个字符'),
        password: z.string().trim().min(1, '请输入密码'),
      })
      .safeParse({ username, password })
    if (!result.success) {
      const issue = result.error.issues[0]
      setError({ message: issue.message, field: String(issue.path[0]) })
      form.querySelector<HTMLInputElement>('input[name="' + String(issue.path[0]) + '"]')?.focus()
      return
    }
    setBusy(true)
    setError(null)
    try {
      const { token } = await userAuthApi.login(username, password)
      clearSession()
      saveToken(token)
      const next = new URLSearchParams(window.location.search).get('next')
      const target =
        next?.startsWith('/') && !next.startsWith('//') && !next.includes('\\')
          ? new URL(next, window.location.origin)
          : null
      window.location.replace(target?.origin === window.location.origin ? target.href : '/workbench')
    } catch (e) {
      setError({ message: e instanceof Error ? e.message : '登录失败，请稍后重试' })
      setBusy(false)
    }
  }

  return (
    <div className="isolate flex min-h-dvh flex-col bg-background text-sm text-foreground [font-family:system-ui,sans-serif] [--login-blue:oklch(from_var(--primary)_l_c_calc(h_+_35))]">
      <div
        aria-hidden
        className="pointer-events-none fixed inset-0 -z-20 bg-[radial-gradient(ellipse_at_14%_94%,color-mix(in_srgb,var(--login-blue)_16%,transparent),transparent_48%),radial-gradient(ellipse_at_95%_82%,color-mix(in_srgb,var(--primary)_19%,transparent),transparent_47%),linear-gradient(140deg,color-mix(in_srgb,var(--login-blue)_5%,transparent),transparent_70%)]"
      />
      <LoginWaves />
      <header className="flex h-[68px] items-center justify-between px-5 md:h-[86px] md:px-[3%]">
        <div className="flex items-center gap-2.5 text-[17px] font-bold tracking-[-0.5px] md:text-xl">
          <svg
            className="size-[34px] rounded-[9px] bg-linear-[125deg,var(--primary),var(--login-blue)] p-[5px] text-primary-foreground"
            viewBox="0 0 24 24"
            stroke="currentColor"
            strokeWidth="2.5"
            strokeLinecap="round"
            fill="none"
            aria-hidden
          >
            <path d="M4 5v14M20 5v14M4 12h16" />
            <circle cx="12" cy="12" r="3" fill="currentColor" />
          </svg>
          HFWAS DevOps
        </div>
        <LoginHelp />
      </header>
      <main className="m-auto w-[91%] max-w-[430px] pt-7 pb-[58px] md:w-[94%] md:max-w-[856px]">
        <h1 className="text-center text-[clamp(24px,7vw,32px)] leading-[1.3] font-bold tracking-[-1.5px] md:text-[44px]">
          一站式{' '}
          <span className="bg-linear-[110deg,var(--primary),var(--login-blue)] bg-clip-text text-transparent">
            DevOps
          </span>{' '}
          平台
        </h1>
        <p className="mt-2.5 mb-7 text-center text-[13px] text-foreground/70 md:mt-3.5 md:mb-10 md:text-base md:tracking-[1px]">
          从项目协作、流水线构建到容器部署
        </p>
        <section className="overflow-hidden rounded-[16px] bg-card shadow-[0_22px_70px_-26px_color-mix(in_srgb,var(--login-blue)_26%,transparent)] ring-1 ring-border md:grid md:grid-cols-[1fr_430px] min-[56.3125rem]:grid-cols-[1fr_472px]">
          <aside
            aria-hidden
            className="hidden items-center overflow-hidden border-r bg-linear-[150deg,color-mix(in_srgb,var(--primary)_4%,var(--card)),color-mix(in_srgb,var(--login-blue)_11%,var(--card))] md:grid"
          >
            <LoginArtwork />
          </aside>
          <form
            className="min-w-0 px-6 py-8 md:p-10 min-[56.3125rem]:p-12 min-[56.3125rem]:px-14"
            onSubmit={submit}
            onChange={() => setError(null)}
            aria-busy={busy}
          >
            <h2 className="mb-[22px] text-[22px] leading-8 font-bold md:mb-8 md:text-2xl">账号密码登录</h2>
            <Label htmlFor="username" className="mb-[9px] block leading-5">
              账号
            </Label>
            <Input
              id="username"
              name="username"
              autoComplete="username"
              placeholder="请输入账号"
              aria-invalid={error?.field === 'username'}
              aria-describedby="login-error"
              className={fieldClass}
            />
            <div className="mt-5 mb-[9px] flex items-center justify-between">
              <Label htmlFor="password" className="leading-5">
                密码
              </Label>
              <LoginHelp forgot />
            </div>
            <div className="relative">
              <Input
                id="password"
                name="password"
                autoComplete="current-password"
                placeholder="请输入密码"
                type={visible ? 'text' : 'password'}
                aria-invalid={error?.field === 'password'}
                aria-describedby="login-error"
                className={fieldClass + ' pr-12'}
              />
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="absolute inset-y-0 right-0 size-[46px] text-muted-foreground [&_svg]:size-[18px]"
                aria-label={visible ? '隐藏密码' : '显示密码'}
                onClick={() => setVisible(!visible)}
              >
                {visible ? <Eye aria-hidden /> : <EyeOff aria-hidden />}
              </Button>
            </div>
            <p
              id="login-error"
              role="alert"
              className="min-h-9 py-[7px] text-[13px] wrap-anywhere text-destructive"
            >
              {error?.message}
            </p>
            <Button
              type="submit"
              className="h-[46px] w-full text-base font-semibold disabled:opacity-65"
              disabled={busy}
            >
              {busy ? '登录中…' : '登录'}
            </Button>
          </form>
        </section>
      </main>
      <footer className="p-6 text-center text-xs text-muted-foreground">
        © {new Date().getFullYear()} HFWAS DevOps
      </footer>
    </div>
  )
}
