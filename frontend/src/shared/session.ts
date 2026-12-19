import { TENANT_ID_KEY, TENANT_NAME_KEY } from '@/modules/user/types'

const key = 'devops.session'
export const getToken = () => localStorage.getItem(key)
export const isAuthenticated = () => Boolean(getToken())
export const saveToken = (token: string) => localStorage.setItem(key, token)

export function clearSession() {
  for (const item of [key, TENANT_ID_KEY, TENANT_NAME_KEY]) localStorage.removeItem(item)
}

export function redirectToLogin() {
  const { pathname, search, hash } = window.location
  if (pathname !== '/login') window.location.replace('/login?next=' + encodeURIComponent(pathname + search + hash))
}
