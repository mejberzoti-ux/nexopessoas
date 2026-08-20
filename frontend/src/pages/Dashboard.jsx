import { useAuth } from "@/context/AuthContext";
import { useNavigate, Navigate } from "react-router-dom";
import { Zap, LogOut, Briefcase, Building2, Sparkles, ArrowRight, Loader2 } from "lucide-react";

export default function Dashboard() {
  const { user, logout } = useAuth();
  const nav = useNavigate();

  if (user === null)
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-[#2C75B9]" />
      </div>
    );
  if (user === false) return <Navigate to="/login" replace />;

  const isCompany = user.role === "company";

  return (
    <div className="min-h-screen bg-[#F5F8FB]" data-testid="dashboard-page">
      <header className="border-b border-slate-200 bg-white">
        <div className="max-w-6xl mx-auto px-6 py-4 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="h-9 w-9 rounded-xl bg-gradient-to-br from-[#173B67] to-[#2C75B9] flex items-center justify-center">
              <Zap className="h-5 w-5 text-white" />
            </div>
            <span className="font-display text-xl font-extrabold text-[#173B67]">Nexo Pessoas</span>
          </div>
          <button
            data-testid="logout-btn"
            onClick={async () => { await logout(); nav("/login"); }}
            className="inline-flex items-center gap-2 text-sm font-semibold text-[#667085] hover:text-[#173B67]"
          >
            <LogOut className="h-4 w-4" /> Sair
          </button>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-6 py-12">
        <div className="flex items-center gap-3">
          <div className={`h-12 w-12 rounded-2xl flex items-center justify-center ${isCompany ? "bg-[#7257C7]/10" : "bg-[#20B486]/10"}`}>
            {isCompany ? <Building2 className="h-6 w-6 text-[#7257C7]" /> : <Briefcase className="h-6 w-6 text-[#20B486]" />}
          </div>
          <div>
            <h1 className="font-display text-3xl font-extrabold text-[#173B67]" data-testid="welcome-name">
              Olá, {user.name}
            </h1>
            <p className="text-sm text-[#667085]">
              Perfil: <span className="font-semibold capitalize">{user.role === "candidate" ? "Candidato" : user.role === "company" ? "Empresa" : "Admin"}</span> · {user.email}
            </p>
          </div>
        </div>

        <div className="mt-10 grid gap-4 md:grid-cols-3">
          {(isCompany
            ? [
                { t: "Publicar vaga", d: "Crie vagas com descrição assistida por IA", soon: true },
                { t: "Triagem inteligente", d: "Ranking de aderência candidato–vaga", soon: true },
                { t: "Área de documentos", d: "Medicina do trabalho e contabilidade", soon: true },
              ]
            : [
                { t: "Meu currículo", d: "Cadastre e melhore seu currículo com IA", soon: true },
                { t: "Jogos avaliativos", d: "Descubra seu perfil de forma divertida", soon: true },
                { t: "Vagas para você", d: "Recomendações personalizadas", soon: true },
              ]
          ).map((c, i) => (
            <div key={c.t} data-testid={`feature-card-${i}`} className="rounded-2xl bg-white border border-slate-200 p-6 hover:-translate-y-1 transition-transform">
              <div className="flex items-center gap-2 text-[#7257C7]">
                <Sparkles className="h-4 w-4" />
                {c.soon && <span className="text-xs font-medium">em breve</span>}
              </div>
              <h3 className="font-display mt-3 text-lg font-bold text-[#173B67]">{c.t}</h3>
              <p className="mt-1 text-sm text-[#667085]">{c.d}</p>
              <div className="mt-4 inline-flex items-center gap-1 text-sm font-semibold text-[#173B67]/60">
                Acessar <ArrowRight className="h-4 w-4" />
              </div>
            </div>
          ))}
        </div>

        {isCompany && (
          <div className="mt-8 rounded-2xl bg-gradient-to-br from-[#173B67] to-[#2C75B9] text-white p-8">
            <h3 className="font-display text-xl font-bold">Ative um plano para desbloquear tudo</h3>
            <p className="mt-1 text-white/80 text-sm">Recrutamento com IA, admissão digital, ponto e muito mais.</p>
            <button
              data-testid="view-plans-btn"
              onClick={() => nav("/")}
              className="mt-4 inline-flex items-center gap-2 rounded-xl bg-white text-[#173B67] px-5 py-2.5 font-semibold text-sm hover:bg-white/90"
            >
              Ver planos <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        )}
      </main>
    </div>
  );
}
