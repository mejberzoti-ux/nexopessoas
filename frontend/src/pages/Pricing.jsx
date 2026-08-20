import { useEffect, useState } from "react";
import axios from "axios";
import { useNavigate } from "react-router-dom";
import { useAuth } from "@/context/AuthContext";
import { Check, Sparkles, Loader2, Zap } from "lucide-react";

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL;
const API = `${BACKEND_URL}/api`;

const CYCLES = [
  { key: "mensal", label: "Mensal", note: "" },
  { key: "anual", label: "Anual", note: "em até 12x" },
  { key: "bianual", label: "Bianual", note: "em até 24x" },
];

const brl = (v) =>
  v.toLocaleString("pt-BR", { style: "currency", currency: "BRL", minimumFractionDigits: 2 });

const installmentsFor = (cycle, amount) => {
  if (cycle === "anual") return `ou 12x de ${brl(amount / 12)}`;
  if (cycle === "bianual") return `ou 24x de ${brl(amount / 24)}`;
  return "cobrança mensal";
};

const periodLabel = (cycle) =>
  cycle === "mensal" ? "/mês" : cycle === "anual" ? "/ano" : "/2 anos";

export default function Pricing() {
  const [plans, setPlans] = useState([]);
  const [cycle, setCycle] = useState("anual");
  const [loadingKey, setLoadingKey] = useState(null);
  const navigate = useNavigate();
  const { user } = useAuth();

  useEffect(() => {
    axios.get(`${API}/plans`).then((r) => setPlans(r.data.plans)).catch(console.error);
  }, []);

  const subscribe = async (plan) => {
    const price = plan.prices[cycle];
    await startCheckout(price.lookup_key);
  };

  const payAvista = async (plan) => {
    const price = plan.prices[cycle];
    await startCheckout(`${price.lookup_key}_avista`);
  };

  const startCheckout = async (lookup_key) => {
    setLoadingKey(lookup_key);
    try {
      const { data } = await axios.post(`${API}/payments/checkout`, {
        lookup_key,
        origin_url: window.location.origin,
        user_id: user && user.id ? user.id : null,
      });
      window.location.href = data.checkout_url;
    } catch (e) {
      console.error(e);
      alert("Não foi possível iniciar o checkout. Tente novamente.");
      setLoadingKey(null);
    }
  };

  return (
    <div className="min-h-screen" data-testid="pricing-page">
      {/* Header */}
      <header className="border-b border-slate-200 bg-white/70 backdrop-blur sticky top-0 z-10">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-4 flex items-center gap-2">
          <button onClick={() => navigate("/")} className="flex items-center gap-2" data-testid="pricing-brand">
            <div className="h-9 w-9 rounded-xl bg-gradient-to-br from-[#173B67] to-[#2C75B9] flex items-center justify-center">
              <Zap className="h-5 w-5 text-white" />
            </div>
            <span className="font-display text-xl font-extrabold tracking-tight text-[#173B67]">
              Nexo Pessoas
            </span>
          </button>
          <div className="ml-auto flex items-center gap-3">
            <button
              data-testid="nav-login"
              onClick={() => navigate("/login")}
              className="text-sm font-semibold text-[#667085] hover:text-[#173B67]"
            >
              Entrar
            </button>
            <button
              data-testid="nav-register"
              onClick={() => navigate("/register")}
              className="rounded-full bg-[#173B67] text-white px-4 py-2 text-sm font-semibold hover:bg-[#0f2b4d]"
            >
              Criar conta
            </button>
          </div>
        </div>
      </header>

      {/* Hero */}
      <section className="max-w-4xl mx-auto px-6 pt-16 pb-8 text-left">
        <div className="inline-flex items-center gap-2 rounded-full bg-[#7257C7]/10 text-[#7257C7] px-3 py-1 text-sm font-medium">
          <Sparkles className="h-4 w-4" /> Planos para empresas
        </div>
        <h1 className="font-display mt-5 text-4xl sm:text-5xl lg:text-6xl font-extrabold tracking-tight text-[#173B67] leading-[1.05]">
          Conexões que geram <span className="text-[#20B486]">evolução</span>
        </h1>
        <p className="mt-5 text-base sm:text-lg text-[#667085] max-w-2xl">
          O portal do candidato é sempre gratuito. Escolha o plano ideal para a sua empresa
          recrutar com inteligência artificial, jogos avaliativos e admissão digital.
        </p>
      </section>

      {/* Cycle toggle */}
      <div className="flex justify-center px-6">
        <div className="inline-flex rounded-full bg-white border border-slate-200 p-1 shadow-sm" data-testid="cycle-toggle">
          {CYCLES.map((c) => (
            <button
              key={c.key}
              data-testid={`cycle-${c.key}`}
              onClick={() => setCycle(c.key)}
              className={`px-5 py-2 rounded-full text-sm font-semibold transition-colors ${
                cycle === c.key ? "bg-[#173B67] text-white" : "text-[#667085] hover:text-[#173B67]"
              }`}
            >
              {c.label}
              {c.note && (
                <span className={`ml-2 text-xs ${cycle === c.key ? "text-[#20B486]" : "text-[#20B486]"}`}>
                  {c.note}
                </span>
              )}
            </button>
          ))}
        </div>
      </div>

      {/* Plans */}
      <section className="max-w-6xl mx-auto px-6 py-12 grid gap-6 md:grid-cols-3 items-stretch">
        {plans.map((plan) => {
          const price = plan.prices[cycle];
          const highlight = plan.highlight;
          return (
            <div
              key={plan.id}
              data-testid={`plan-card-${plan.id}`}
              className={`relative flex flex-col rounded-3xl p-7 bg-white transition-transform hover:-translate-y-1 ${
                highlight
                  ? "ring-2 ring-[#7257C7] shadow-xl shadow-[#7257C7]/10"
                  : "border border-slate-200 shadow-sm"
              }`}
            >
              {highlight && (
                <span className="absolute -top-3 left-7 rounded-full bg-[#7257C7] text-white text-xs font-semibold px-3 py-1">
                  Mais popular
                </span>
              )}
              <h3 className="font-display text-2xl font-bold text-[#173B67]">{plan.name}</h3>
              <p className="mt-1 text-sm text-[#667085] h-10">{plan.tagline}</p>

              <div className="mt-5">
                <div className="flex items-end gap-1">
                  <span className="font-display text-4xl font-extrabold text-[#263238]">
                    {brl(price.amount)}
                  </span>
                  <span className="text-[#667085] mb-1 text-sm">{periodLabel(cycle)}</span>
                </div>
                <p className="mt-1 text-sm text-[#20B486] font-medium">
                  {installmentsFor(cycle, price.amount)}
                </p>
              </div>

              <button
                data-testid={`subscribe-${plan.id}`}
                onClick={() => subscribe(plan)}
                disabled={loadingKey === price.lookup_key}
                className={`mt-6 inline-flex items-center justify-center gap-2 rounded-xl px-5 py-3 font-semibold text-sm transition-colors disabled:opacity-60 ${
                  highlight
                    ? "bg-[#7257C7] text-white hover:bg-[#5f47ad]"
                    : "bg-[#173B67] text-white hover:bg-[#0f2b4d]"
                }`}
              >
                {loadingKey === price.lookup_key ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" /> Redirecionando...
                  </>
                ) : (
                  "Assinar plano"
                )}
              </button>

              {cycle !== "mensal" && (
                <button
                  data-testid={`pay-avista-${plan.id}`}
                  onClick={() => payAvista(plan)}
                  disabled={loadingKey === `${price.lookup_key}_avista`}
                  className="mt-2 inline-flex items-center justify-center gap-2 rounded-xl px-5 py-2.5 font-semibold text-sm border border-[#20B486] text-[#20B486] hover:bg-[#20B486]/5 transition-colors disabled:opacity-60"
                >
                  {loadingKey === `${price.lookup_key}_avista` ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" /> Redirecionando...
                    </>
                  ) : (
                    "Pagar à vista (Pix / boleto)"
                  )}
                </button>
              )}

              <ul className="mt-7 space-y-3">
                {plan.features.map((f) => (
                  <li key={f} className="flex items-start gap-2 text-sm text-[#263238]">
                    <Check className="h-4 w-4 text-[#20B486] mt-0.5 shrink-0" />
                    <span>{f}</span>
                  </li>
                ))}
              </ul>
            </div>
          );
        })}
      </section>

      <footer className="max-w-6xl mx-auto px-6 pb-12 text-center text-sm text-[#667085]">
        Pagamento seguro via Stripe · Assinatura ou à vista (Pix / boleto) · Cancele quando quiser · Cartão de teste: 4242 4242 4242 4242
      </footer>
    </div>
  );
}
