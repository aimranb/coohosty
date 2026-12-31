'use client';
import { useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { LoaderCircle, ArrowRight, Eye, EyeOff } from 'lucide-react';
import { Logo } from '@/components/ui/logo';

export function LoginForm() {
  const t = useTranslations('admin'); const router = useRouter();
  const [busy, setBusy] = useState(false), [error, setError] = useState(''), [visible, setVisible] = useState(false), [withCode, setWithCode] = useState(false);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const data = new FormData(event.currentTarget);
    setBusy(true); setError('');
    let status = 0;
    try {
      const response = await fetch(withCode ? '/api/auth/code' : '/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(withCode ? { code: data.get('code') } : { email: data.get('email'), password: data.get('password'), remember: data.get('remember') === 'on' }) });
      status = response.status;
      if (!response.ok) throw new Error();
      router.replace('/admin/commandes'); router.refresh();
    } catch {
      setError(t(status === 429 ? 'loginBlocked' : status === 400 || status === 401 ? withCode ? 'codeError' : 'loginError' : 'loginDown')); setBusy(false);
    }
  }
  const button = <button className="button" disabled={busy} type="submit">{t(busy ? 'signingIn' : 'signIn')}{busy ? <LoaderCircle className="spinner" size={16}/> : <ArrowRight size={16}/>}</button>;
  return <div className="login-card"><Logo/><h1>{t('login')}</h1><p>{t(withCode ? 'codeHelp' : 'loginDescription')}</p>
    <form method="post" onSubmit={submit} key={String(withCode)}>
      {withCode ? <div className="field"><label htmlFor="admin-code">{t('code')}</label><input id="admin-code" className="login-code" name="code" type="text" inputMode="numeric" autoComplete="one-time-code" required autoFocus maxLength={12} placeholder="0000 0000"/></div>
        : <><div className="field"><label htmlFor="admin-email">{t('email')}</label><input id="admin-email" name="email" type="email" required autoComplete="username" autoCapitalize="none" autoCorrect="off" spellCheck={false}/></div>
          <div className="field"><label htmlFor="admin-password">{t('password')}</label><div className="login-secret"><input id="admin-password" name="password" type={visible ? 'text' : 'password'} required autoComplete="current-password" autoCapitalize="none" autoCorrect="off" spellCheck={false} maxLength={72}/><button type="button" onClick={() => setVisible(!visible)} aria-pressed={visible} aria-label={t('showPassword')}>{visible ? <EyeOff size={19}/> : <Eye size={19}/>}</button></div></div>
          <label className="login-remember"><input type="checkbox" name="remember"/>{t('remember')}</label></>}
      {button}
      {error && <p className="alert" role="alert">{error}</p>}
    </form>
    <button type="button" className="login-switch" onClick={() => { setWithCode(!withCode); setError(''); setVisible(false); }}>{t(withCode ? 'usePassword' : 'useCode')}</button>
  </div>;
}
