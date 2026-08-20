import { useState } from "react";
import { useNavigate, Link } from "react-router-dom";
import { useAuth, formatApiErrorDetail } from "@/context/AuthContext";
import { Zap, Loader2, Mail, Lock, User, Building2, Briefcase } from "lucide-react";

const SocialButtons = () => (
  <div className="space-y-2" data-testid="social-buttons">
    {[
      { id: "google", label: "Continuar com Google" },
      { id: "linkedin", label: "Continuar com LinkedIn" },
    ].map((p) => (
      <button
        key={p.id}
        type="button"
        disabled
        data-testid={`social-${p.id}`}
        title="Em breve"
        className="w-full flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium text-[#667085] opacity-60 cursor-not-allowed"
      >
        {p.label} <span className="text-xs text-[#7257C7]">(em breve)</span>
      </button>
    ))}
  </div>
);

export function AuthShell({ title, subtitle, children }) {
  return (
    <div className="min-h-screen grid lg:grid-cols-2">
      <div className="hidden lg:flex flex-col justify-between p-12 bg-gradient-to-br from-[#173B67] to-[#2C75B9] text-white">
        <div className="flex items-center gap-2">
          <div className="h-10 w-10 rounded-xl bg-white/15 flex items-center justify-center">
            <Zap className="h-5 w-5" />
          </div>
          <span className="font-display text-xl font-extrabold">Nexo Pessoas</span>
        </div>
        <div>
          <h2 className="font-display text-4xl font-extrabold leading-tight">
            Conexões que geram evolução
          </h2>
          <p className="mt-4 text-white/80 max-w-md">
            O ecossistema que conecta talentos, empresas e toda a jornada do colaborador —
            com inteligência artificial em cada etapa.
          </p>
        </div>
        <p className="text-white/60 text-sm">Portal do candidato 100% gratuito.</p>
      </div>
      <div className="flex items-center justify-center p-6 sm:p-12 bg-[#F5F8FB]">
        <div className="w-full max-w-sm">
          <h1 className="font-display text-3xl font-extrabold text-[#173B67]">{title}</h1>
          <p className="mt-1 text-sm text-[#667085]">{subtitle}</p>
          <div className="mt-8">{children}</div>
        </div>
      </div>
    </div>
  );
}

export function Login() {
  const { login } = useAuth();
  const nav = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      await login(email, password);
      nav("/dashboard");
    } catch (err) {
      setError(formatApiErrorDetail(err.response?.data?.detail) || err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthShell title="Entrar" subtitle="Acesse sua conta Nexo Pessoas">
      <form onSubmit={submit} className="space-y-4" data-testid="login-form">
        {error && (
          <div data-testid="login-error" className="rounded-lg bg-red-50 text-red-600 text-sm px-3 py-2">
            {error}
          </div>
        )}
        <div className="relative">
          <Mail className="absolute left-3 top-3 h-4 w-4 text-[#667085]" />
          <input
            data-testid="login-email"
            type="email" required placeholder="E-mail" value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="w-full rounded-xl border border-slate-200 pl-10 pr-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#2C75B9]"
          />
        </div>
        <div className="relative">
          <Lock className="absolute left-3 top-3 h-4 w-4 text-[#667085]" />
          <input
            data-testid="login-password"
            type="password" required placeholder="Senha" value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="w-full rounded-xl border border-slate-200 pl-10 pr-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#2C75B9]"
          />
        </div>
        <button
          data-testid="login-submit" type="submit" disabled={loading}
          className="w-full flex items-center justify-center gap-2 rounded-xl bg-[#173B67] text-white py-2.5 font-semibold text-sm hover:bg-[#0f2b4d] disabled:opacity-60"
        >
          {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : "Entrar"}
        </button>
      </form>
      <div className="my-5 flex items-center gap-3 text-xs text-[#667085]">
        <div className="h-px flex-1 bg-slate-200" /> ou <div className="h-px flex-1 bg-slate-200" />
      </div>
      <SocialButtons />
      <p className="mt-6 text-sm text-[#667085] text-center">
        Não tem conta?{" "}
        <Link to="/register" data-testid="go-register" className="text-[#173B67] font-semibold hover:underline">
          Cadastre-se
        </Link>
      </p>
    </AuthShell>
  );
}

export function Register() {
  const { register } = useAuth();
  const nav = useNavigate();
  const [form, setForm] = useState({ name: "", email: "", password: "", role: "candidate" });
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      await register(form);
      nav("/dashboard");
    } catch (err) {
      setError(formatApiErrorDetail(err.response?.data?.detail) || err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthShell title="Criar conta" subtitle="Comece grátis como candidato ou empresa">
      <form onSubmit={submit} className="space-y-4" data-testid="register-form">
        {error && (
          <div data-testid="register-error" className="rounded-lg bg-red-50 text-red-600 text-sm px-3 py-2">
            {error}
          </div>
        )}
        <div className="grid grid-cols-2 gap-2" data-testid="role-selector">
          {[
            { id: "candidate", label: "Candidato", icon: Briefcase, hint: "Gratuito" },
            { id: "company", label: "Empresa", icon: Building2, hint: "Planos" },
          ].map((r) => (
            <button
              key={r.id} type="button"
              data-testid={`role-${r.id}`}
              onClick={() => setForm({ ...form, role: r.id })}
              className={`flex flex-col items-start gap-1 rounded-xl border p-3 text-left transition-colors ${
                form.role === r.id
                  ? "border-[#173B67] bg-[#173B67]/5"
                  : "border-slate-200 hover:border-slate-300"
              }`}
            >
              <r.icon className={`h-5 w-5 ${form.role === r.id ? "text-[#173B67]" : "text-[#667085]"}`} />
              <span className="text-sm font-semibold text-[#263238]">{r.label}</span>
              <span className="text-xs text-[#20B486]">{r.hint}</span>
            </button>
          ))}
        </div>
        <div className="relative">
          <User className="absolute left-3 top-3 h-4 w-4 text-[#667085]" />
          <input
            data-testid="register-name"
            required placeholder="Nome completo" value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
            className="w-full rounded-xl border border-slate-200 pl-10 pr-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#2C75B9]"
          />
        </div>
        <div className="relative">
          <Mail className="absolute left-3 top-3 h-4 w-4 text-[#667085]" />
          <input
            data-testid="register-email"
            type="email" required placeholder="E-mail" value={form.email}
            onChange={(e) => setForm({ ...form, email: e.target.value })}
            className="w-full rounded-xl border border-slate-200 pl-10 pr-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#2C75B9]"
          />
        </div>
        <div className="relative">
          <Lock className="absolute left-3 top-3 h-4 w-4 text-[#667085]" />
          <input
            data-testid="register-password"
            type="password" required minLength={6} placeholder="Senha (mín. 6)" value={form.password}
            onChange={(e) => setForm({ ...form, password: e.target.value })}
            className="w-full rounded-xl border border-slate-200 pl-10 pr-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#2C75B9]"
          />
        </div>
        <button
          data-testid="register-submit" type="submit" disabled={loading}
          className="w-full flex items-center justify-center gap-2 rounded-xl bg-[#173B67] text-white py-2.5 font-semibold text-sm hover:bg-[#0f2b4d] disabled:opacity-60"
        >
          {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : "Criar conta"}
        </button>
      </form>
      <div className="my-5 flex items-center gap-3 text-xs text-[#667085]">
        <div className="h-px flex-1 bg-slate-200" /> ou <div className="h-px flex-1 bg-slate-200" />
      </div>
      <SocialButtons />
      <p className="mt-6 text-sm text-[#667085] text-center">
        Já tem conta?{" "}
        <Link to="/login" data-testid="go-login" className="text-[#173B67] font-semibold hover:underline">
          Entrar
        </Link>
      </p>
    </AuthShell>
  );
}
