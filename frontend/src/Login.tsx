import { useState } from 'react'
import { z } from 'zod'
import { Navigate } from 'react-router'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Button } from '@/components/ui/button'
import { userAuthApi } from '@/modules/user/api'
import { saveToken, clearSession, isAuthenticated } from '@/shared/session'

export function Login() {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  if (isAuthenticated()) return <Navigate replace to="/workbench" />

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    const form = event.currentTarget
    const data = new FormData(form)
    const username = String(data.get('username') ?? '').trim()
    const password = String(data.get('password') ?? '')
    const result = z.object({
      username: z.string().min(1, '请输入账号').max(100, '账号不能超过 100 个字符'),
      password: z.string().trim().min(1, '请输入密码'),
    }).safeParse({ username, password })
    if (!result.success) {
      const issue = result.error.issues[0]
      setError(issue.message)
      form.querySelector<HTMLInputElement>('input[name="' + String(issue.path[0]) + '"]')?.focus()
      return
    }
    setBusy(true)
    setError('')
    try {
      const { token } = await userAuthApi.login(username, password)
      clearSession()
      saveToken(token)
      const next = new URLSearchParams(window.location.search).get('next')
      const target = next?.startsWith('/') && !next.startsWith('//') && !next.includes('\\')
        ? new URL(next, window.location.origin) : null
      window.location.replace(target?.origin === window.location.origin ? target.href : '/workbench')
    } catch (e) {
      setError(e instanceof Error ? e.message : '登录失败，请稍后重试')
      setBusy(false)
    }
  }

  return <main className="grid min-h-dvh place-items-center bg-radial-[ellipse_at_top] from-primary/10 to-background to-60% p-4">
    <Card className="w-full max-w-[400px] gap-0 rounded-2xl p-9 shadow-lg">
      <div className="flex items-center gap-2.5 text-[17px] font-bold">
        <svg className="size-9 rounded-lg bg-primary p-1.5 text-primary-foreground" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2" aria-hidden>
          <path d="M4 5v14M20 5v14M4 12h16"/><circle cx="12" cy="12" r="3" fill="currentColor"/>
        </svg>HFWAS DevOps
      </div>
      <h1 className="mt-[30px] mb-5 text-2xl font-bold">账号密码登录</h1>
      <form onSubmit={submit} onChange={() => setError('')}>
        <Label htmlFor="username">账号</Label>
        <Input className="mt-1.5 mb-4 h-11" id="username" name="username" autoComplete="username" placeholder="请输入账号" />
        <Label htmlFor="password">密码</Label>
        <Input className="mt-1.5 h-11" id="password" name="password" type="password" autoComplete="current-password" placeholder="请输入密码" />
        <p role="alert" className="mt-2.5 min-h-5 text-sm text-destructive">{error}</p>
        <Button className="mt-2 h-11 w-full" disabled={busy}>{busy ? '登录中…' : '登录'}</Button>
      </form>
    </Card>
  </main>
}
