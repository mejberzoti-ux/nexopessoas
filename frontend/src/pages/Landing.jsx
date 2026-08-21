import { useEffect, useRef, useState, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import {
  Zap, Menu, X, ArrowRight, ScanFace, MapPin, TrendingDown, Cake, Trophy, Star,
  FileText, CheckCircle2, ShieldCheck, Sparkles, Smartphone, Users, CreditCard,
  Brain, Download, Play, Building2, CalendarClock, BadgeCheck, Fingerprint,
} from "lucide-react";

const NAVY = "#173B67", GREEN = "#20B486", PURPLE = "#7257C7", BLUE = "#2C75B9";

const PHOTO_TEAM = "https://images.unsplash.com/photo-1572021335469-31706a17aaef?crop=entropy&cs=srgb&fm=jpg&q=85&w=1200";
const PHOTO_OFFICE = "https://images.pexels.com/photos/7658416/pexels-photo-7658416.jpeg?auto=compress&cs=tinysrgb&w=1200";
const PHOTO_PHONE = "https://images.pexels.com/photos/36713020/pexels-photo-36713020.jpeg?auto=compress&cs=tinysrgb&w=1200";

/* ---------------- PWA install hook ---------------- */
function usePWAInstall() {
  const [deferred, setDeferred] = useState(null);
  const [installed, setInstalled] = useState(false);
  useEffect(() => {
    const onPrompt = (e) => { e.preventDefault(); setDeferred(e); };
    const onInstalled = () => setInstalled(true);
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);
  const install = async () => {
    if (!deferred) return false;
    deferred.prompt();
    await deferred.userChoice;
    setDeferred(null);
    return true;
  };
  return { canInstall: !!deferred, installed, install };
}

/* ---------------- Device frames ---------------- */
const Phone = ({ children, className = "" }) => (
  <div className={`relative mx-auto w-[248px] h-[510px] rounded-[2.4rem] bg-[#0f2038] p-3 shadow-2xl shadow-[#173B67]/30 ${className}`}>
    <div className="absolute left-1/2 -translate-x-1/2 top-2 h-5 w-24 rounded-full bg-[#0f2038] z-10" />
    <div className="h-full w-full rounded-[1.8rem] bg-white overflow-hidden relative">{children}</div>
  </div>
);

const Browser = ({ children, className = "" }) => (
  <div className={`rounded-2xl bg-white shadow-2xl shadow-[#173B67]/20 border border-slate-200 overflow-hidden ${className}`}>
    <div className="flex items-center gap-1.5 px-4 py-2.5 bg-slate-100 border-b border-slate-200">
      <span className="h-2.5 w-2.5 rounded-full bg-[#E9826E]" />
      <span className="h-2.5 w-2.5 rounded-full bg-[#F5B841]" />
      <span className="h-2.5 w-2.5 rounded-full bg-[#20B486]" />
      <span className="ml-3 text-[10px] text-[#667085] bg-white rounded-full px-3 py-0.5 border border-slate-200">app.nexopessoas.com</span>
    </div>
    {children}
  </div>
);

/* ---------------- Mini live screens (the "demo video") ---------------- */
const ScreenPonto = () => (
  <div className="h-full w-full bg-gradient-to-b from-[#173B67] to-[#2C75B9] p-4 flex flex-col text-white">
    <p className="text-xs opacity-80 mt-6">Registro de ponto</p>
    <p className="font-display font-extrabold text-lg">Reconhecimento facial</p>
    <div className="relative mx-auto mt-5 h-40 w-40 rounded-2xl border-2 border-white/40 overflow-hidden bg-white/10">
      <ScanFace className="absolute inset-0 m-auto h-20 w-20 text-white/70" />
      <div className="absolute left-2 right-2 h-0.5 bg-[#20B486] shadow-[0_0_12px_#20B486] animate-scan" />
    </div>
    <div className="mt-4 flex items-center gap-1.5 text-xs bg-white/10 rounded-full px-3 py-1.5 w-fit mx-auto">
      <MapPin className="h-3.5 w-3.5 text-[#20B486]" /> Geolocalização confirmada
    </div>
    <div className="mt-auto mb-2 rounded-xl bg-[#20B486] text-center py-2.5 text-sm font-bold flex items-center justify-center gap-1.5">
      <CheckCircle2 className="h-4 w-4" /> Ponto registrado 08:59
    </div>
  </div>
);

const bars = [40, 65, 52, 78, 60, 90];
const ScreenDashboard = () => (
  <div className="p-4 bg-[#F5F8FB]">
    <p className="text-xs text-[#667085]">Painel RH / DP</p>
    <div className="grid grid-cols-3 gap-2 mt-2">
      {[["Turnover", "4,2%", GREEN], ["Headcount", "128", NAVY], ["Aniversários", "3", PURPLE]].map(([l, v, c]) => (
        <div key={l} className="rounded-xl bg-white border border-slate-200 p-2">
          <p className="text-[9px] text-[#667085]">{l}</p>
          <p className="font-display font-extrabold text-sm" style={{ color: c }}>{v}</p>
        </div>
      ))}
    </div>
    <div className="mt-2 rounded-xl bg-white border border-slate-200 p-3">
      <p className="text-[10px] text-[#667085] mb-2">Custo por departamento</p>
      <div className="flex items-end gap-1.5 h-20">
        {bars.map((h) => (
          <div key={h} className="flex-1 rounded-t-md" style={{ height: `${h}%`, background: h % 2 ? BLUE : GREEN }} />
        ))}
      </div>
    </div>
    <div className="mt-2 flex items-center gap-2 rounded-xl bg-[#E9826E]/10 text-[#c15540] p-2 text-[10px]">
      <TrendingDown className="h-3.5 w-3.5" /> 2 fins de experiência esta semana
    </div>
  </div>
);

const ScreenCandidato = () => (
  <div className="h-full w-full bg-white p-4 flex flex-col">
    <p className="text-xs text-[#667085] mt-6">Portal do candidato</p>
    <p className="font-display font-extrabold text-[#173B67] text-lg">Seu perfil</p>
    <div className="relative mx-auto mt-3 h-28 w-28">
      <svg viewBox="0 0 36 36" className="h-28 w-28 -rotate-90">
        <circle cx="18" cy="18" r="15.5" fill="none" stroke="#E6EEF6" strokeWidth="3.5" />
        <circle cx="18" cy="18" r="15.5" fill="none" stroke={GREEN} strokeWidth="3.5" strokeDasharray="97" strokeDashoffset="20" strokeLinecap="round" />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="font-display font-extrabold text-2xl text-[#173B67]">82</span>
        <span className="text-[9px] text-[#667085]">aderência</span>
      </div>
    </div>
    <div className="mt-3 space-y-1.5">
      {[["Comunicação", 90], ["Liderança", 72], ["Técnica", 85]].map(([l, v]) => (
        <div key={l}>
          <div className="flex justify-between text-[10px] text-[#667085]"><span>{l}</span><span>{v}%</span></div>
          <div className="h-1.5 rounded-full bg-slate-100"><div className="h-1.5 rounded-full animate-grow" style={{ width: `${v}%`, background: PURPLE }} /></div>
        </div>
      ))}
    </div>
    <div className="mt-auto flex items-center gap-2 rounded-xl bg-[#7257C7]/10 text-[#7257C7] p-2 text-[10px] font-semibold">
      <Trophy className="h-3.5 w-3.5" /> +150 XP · Nível Explorador
    </div>
  </div>
);

const ScreenFolha = () => (
  <div className="p-4 bg-white">
    <div className="flex items-center justify-between">
      <div>
        <p className="text-xs text-[#667085]">Holerite · 06/2026</p>
        <p className="font-display font-extrabold text-[#173B67]">Maria Souza</p>
      </div>
      <span className="text-[10px] rounded-full bg-[#20B486]/15 text-[#20B486] px-2 py-0.5 font-bold">validada</span>
    </div>
    <div className="mt-3 space-y-1.5 text-[11px]">
      {[["Salário base", "R$ 5.000,00", "#334155"], ["INSS", "− R$ 509,60", "#dc2626"], ["IRRF", "− R$ 347,57", "#dc2626"], ["Coparticipação VR", "− R$ 200,00", "#dc2626"]].map(([l, v, c]) => (
        <div key={l} className="flex justify-between border-b border-slate-100 pb-1"><span className="text-[#667085]">{l}</span><span style={{ color: c }}>{v}</span></div>
      ))}
    </div>
    <div className="mt-3 rounded-xl bg-[#20B486] text-white p-3 flex items-center justify-between">
      <span className="text-xs font-semibold">Líquido</span>
      <span className="font-display font-extrabold">R$ 3.942,83</span>
    </div>
    <div className="mt-2 flex items-center gap-1.5 text-[10px] text-[#667085]"><FileText className="h-3.5 w-3.5" /> Enviado por e-mail em PDF</div>
  </div>
);

const SHOWCASE = [
  { id: "ponto", label: "Ponto facial", device: "phone", node: <ScreenPonto /> },
  { id: "dash", label: "Dashboard RH", device: "browser", node: <ScreenDashboard /> },
  { id: "candidato", label: "Portal gamificado", device: "phone", node: <ScreenCandidato /> },
  { id: "folha", label: "Folha & holerite", device: "browser", node: <ScreenFolha /> },
];

function ScreenShowcase() {
  const [i, setI] = useState(0);
  const timer = useRef(null);
  const start = useCallback(() => {
    clearInterval(timer.current);
    timer.current = setInterval(() => setI((p) => (p + 1) % SHOWCASE.length), 3800);
  }, []);
  useEffect(() => { start(); return () => clearInterval(timer.current); }, [start]);
  const go = (n) => { setI(n); start(); };
  const cur = SHOWCASE[i];
  return (
    <div data-testid="screen-showcase" className="relative">
      <div className="flex items-center justify-center min-h-[540px]">
        <div key={cur.id} className="showcase-active">
          {cur.device === "phone" ? <Phone>{cur.node}</Phone> : <Browser className="w-[340px] sm:w-[420px]">{cur.node}</Browser>}
        </div>
      </div>
      <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
        {SHOWCASE.map((s, n) => (
          <button
            key={s.id}
            data-testid={`showcase-tab-${s.id}`}
            onClick={() => go(n)}
            className={`text-xs font-semibold rounded-full px-3 py-1.5 transition-colors ${n === i ? "bg-[#20B486] text-white shadow-lg shadow-[#20B486]/30" : "bg-white/90 text-[#667085] hover:text-[#173B67]"}`}
          >
            {s.label}
          </button>
        ))}
      </div>
    </div>
  );
}

/* ---------------- Sections data ---------------- */
const SERVICES = [
  { icon: Brain, color: PURPLE, title: "Recrutamento com IA", desc: "Match inteligente entre vagas e talentos, triagem automática de currículos e score de aderência." },
  { icon: Trophy, color: GREEN, title: "Portal do candidato gamificado", desc: "Gratuito para sempre. Avaliações em formato de jogo, XP, níveis e perfil comportamental." },
  { icon: ScanFace, color: NAVY, title: "Ponto por reconhecimento facial", desc: "Registro com prova de vida (liveness) por IA e geolocalização — sem fraude, sem catraca." },
  { icon: CreditCard, color: BLUE, title: "Folha & benefícios", desc: "Cálculo de INSS, IRRF, VT, 13º e férias. Cartões de benefícios (VR, VA, Caju e mais)." },
  { icon: ShieldCheck, color: PURPLE, title: "Admissão & assinatura digital", desc: "Contratos CLT/PJ gerados e assinados com validade jurídica (ZapSign)." },
  { icon: Users, color: GREEN, title: "Gestão de RH & DP", desc: "Turnover, headcount, aniversários, férias, avaliações 360 e trilhas de carreira." },
];

const STATS = [["3", "portais em 1", "candidato, empresa e funcionário"], ["100%", "digital", "admissão à rescisão"], ["IA", "nativa", "recrutamento, ponto e atestados"], ["0", "papel", "holerites e contratos em PDF"]];

/* ---------------- Reusable ---------------- */
const Reveal = ({ children, delay = 0, className = "" }) => {
  const ref = useRef(null);
  const [show, setShow] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const obs = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setShow(true); obs.disconnect(); } }, { threshold: 0.15 });
    obs.observe(el);
    return () => obs.disconnect();
  }, []);
  return <div ref={ref} className={`${show ? "animate-fade-up" : "opacity-0"} ${className}`} style={{ animationDelay: `${delay}ms` }}>{children}</div>;
};

/* ---------------- Page ---------------- */
export default function Landing() {
  const nav = useNavigate();
  const { canInstall, installed, install } = usePWAInstall();
  const [menu, setMenu] = useState(false);

  const scrollTo = (id) => { setMenu(false); document.getElementById(id)?.scrollIntoView({ behavior: "smooth" }); };

  return (
    <div className="min-h-screen bg-[#F5F8FB] overflow-x-hidden" data-testid="landing-page">
      {/* Header */}
      <header className="sticky top-0 z-40 border-b border-slate-200 bg-white/80 backdrop-blur-md">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-3 flex items-center gap-3">
          <button onClick={() => scrollTo("top")} className="flex items-center gap-2" data-testid="brand-logo">
            <span className="h-9 w-9 rounded-xl bg-gradient-to-br from-[#173B67] to-[#20B486] flex items-center justify-center"><Zap className="h-5 w-5 text-white" /></span>
            <span className="font-display text-lg font-extrabold text-[#173B67]">Nexo Pessoas</span>
          </button>
          <nav className="ml-6 hidden lg:flex items-center gap-6 text-sm font-semibold text-[#667085]">
            <button onClick={() => scrollTo("servicos")} className="hover:text-[#173B67]">Serviços</button>
            <button onClick={() => scrollTo("plataforma")} className="hover:text-[#173B67]">A plataforma</button>
            <button onClick={() => scrollTo("recursos")} className="hover:text-[#173B67]">Recursos</button>
            <button onClick={() => scrollTo("app")} className="hover:text-[#173B67]">App</button>
          </nav>
          <div className="ml-auto hidden sm:flex items-center gap-3">
            <button data-testid="nav-login" onClick={() => nav("/login")} className="text-sm font-semibold text-[#667085] hover:text-[#173B67]">Entrar</button>
            <button data-testid="nav-pricing" onClick={() => nav("/pricing")} className="rounded-full bg-[#173B67] text-white px-4 py-2 text-sm font-semibold hover:bg-[#0f2b4d]">Ver planos</button>
          </div>
          <button className="ml-auto sm:hidden p-2 text-[#173B67]" onClick={() => setMenu((m) => !m)} data-testid="mobile-menu-btn" aria-label="Menu">
            {menu ? <X className="h-6 w-6" /> : <Menu className="h-6 w-6" />}
          </button>
        </div>
        {menu && (
          <div className="sm:hidden border-t border-slate-200 bg-white px-4 py-3 space-y-2" data-testid="mobile-menu">
            {[["Serviços", "servicos"], ["A plataforma", "plataforma"], ["Recursos", "recursos"], ["App", "app"]].map(([l, id]) => (
              <button key={id} onClick={() => scrollTo(id)} className="block w-full text-left py-2 text-sm font-semibold text-[#263238]">{l}</button>
            ))}
            <div className="flex gap-2 pt-2">
              <button onClick={() => nav("/login")} className="flex-1 rounded-full border border-slate-200 py-2 text-sm font-semibold">Entrar</button>
              <button onClick={() => nav("/pricing")} className="flex-1 rounded-full bg-[#173B67] text-white py-2 text-sm font-semibold">Ver planos</button>
            </div>
          </div>
        )}
      </header>

      {/* Hero */}
      <section id="top" className="relative">
        <div className="absolute inset-0 -z-10 bg-gradient-to-b from-[#eaf3ff] via-[#F5F8FB] to-[#F5F8FB]" />
        <div className="max-w-6xl mx-auto px-4 sm:px-6 pt-12 sm:pt-16 pb-8 grid lg:grid-cols-2 gap-10 items-center">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full bg-[#7257C7]/10 text-[#7257C7] px-3 py-1 text-xs sm:text-sm font-semibold animate-fade-up">
              <Sparkles className="h-4 w-4" /> RH inteligente · site + app iOS e Android
            </div>
            <h1 className="font-display mt-5 text-4xl sm:text-5xl lg:text-6xl font-extrabold tracking-tight text-[#173B67] leading-[1.05] animate-fade-up" style={{ animationDelay: "80ms" }}>
              Conexões que geram <span className="text-[#20B486]">evolução</span>
            </h1>
            <p className="mt-5 text-base md:text-lg text-[#667085] max-w-xl animate-fade-up" style={{ animationDelay: "160ms" }}>
              A plataforma completa de recursos humanos: recrutamento com IA, ponto por reconhecimento facial,
              folha, benefícios e admissão digital — tudo em um portal para candidatos, empresas e funcionários.
            </p>
            <div className="mt-7 flex flex-wrap gap-3 animate-fade-up" style={{ animationDelay: "240ms" }}>
              <button data-testid="hero-cta-start" onClick={() => nav("/register")} className="inline-flex items-center gap-2 rounded-full bg-[#173B67] text-white px-6 py-3 text-sm font-bold hover:bg-[#0f2b4d]">
                Começar agora <ArrowRight className="h-4 w-4" />
              </button>
              <button data-testid="hero-cta-demo" onClick={() => scrollTo("plataforma")} className="inline-flex items-center gap-2 rounded-full bg-white border border-slate-200 text-[#173B67] px-6 py-3 text-sm font-bold hover:border-[#20B486]">
                <Play className="h-4 w-4 text-[#20B486]" /> Ver funcionando
              </button>
            </div>
            <p className="mt-4 text-xs text-[#667085] animate-fade-up" style={{ animationDelay: "300ms" }}>
              Portal do candidato <b className="text-[#20B486]">gratuito para sempre</b> · planos B2B para empresas
            </p>
          </div>
          <div className="relative animate-fade-up" style={{ animationDelay: "200ms" }}>
            <div className="absolute -top-6 -right-4 h-40 w-40 rounded-full bg-[#20B486]/20 blur-2xl" />
            <div className="absolute bottom-0 -left-6 h-40 w-40 rounded-full bg-[#7257C7]/20 blur-2xl" />
            <div className="relative flex items-center justify-center gap-4">
              <Browser className="w-[300px] hidden sm:block animate-float"><ScreenDashboard /></Browser>
              <div className="animate-float" style={{ animationDelay: "1s" }}><Phone className="scale-90"><ScreenPonto /></Phone></div>
            </div>
          </div>
        </div>

        {/* stats */}
        <div className="max-w-6xl mx-auto px-4 sm:px-6 pb-4">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            {STATS.map(([n, t, d], i) => (
              <Reveal key={t} delay={i * 80}>
                <div className="rounded-2xl bg-white border border-slate-200 p-4 text-center">
                  <p className="font-display font-extrabold text-2xl text-[#173B67]">{n}</p>
                  <p className="text-sm font-semibold text-[#20B486]">{t}</p>
                  <p className="text-xs text-[#667085] mt-0.5">{d}</p>
                </div>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      {/* Services */}
      <section id="servicos" className="max-w-6xl mx-auto px-4 sm:px-6 py-16">
        <Reveal>
          <h2 className="font-display text-3xl sm:text-4xl font-extrabold text-[#173B67] text-center">Tudo o que o seu RH precisa</h2>
          <p className="mt-3 text-base md:text-lg text-[#667085] text-center max-w-2xl mx-auto">Do primeiro currículo à rescisão — recrutamento, ponto, folha e gestão em uma única plataforma.</p>
        </Reveal>
        <div className="mt-10 grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {SERVICES.map((s, i) => (
            <Reveal key={s.title} delay={i * 70}>
              <div data-testid={`service-card-${i}`} className="h-full rounded-2xl bg-white border border-slate-200 p-6 hover:-translate-y-1 hover:shadow-xl hover:shadow-[#173B67]/5 transition-all">
                <span className="inline-flex h-12 w-12 items-center justify-center rounded-xl" style={{ background: `${s.color}15` }}>
                  <s.icon className="h-6 w-6" style={{ color: s.color }} />
                </span>
                <h3 className="mt-4 font-display font-bold text-lg text-[#173B67]">{s.title}</h3>
                <p className="mt-2 text-sm text-[#667085]">{s.desc}</p>
              </div>
            </Reveal>
          ))}
        </div>
      </section>

      {/* Platform showcase */}
      <section id="plataforma" style={{ background: "linear-gradient(180deg,#0f2b4d,#173B67)" }}>
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-16 grid lg:grid-cols-2 gap-10 items-center">
          <div className="text-white order-2 lg:order-1">
            <div className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-sm font-semibold text-[#7ee7c4]"><Play className="h-4 w-4" /> Veja funcionando</div>
            <h2 className="font-display mt-4 text-3xl sm:text-4xl font-extrabold leading-tight">A plataforma em ação, na palma da mão</h2>
            <p className="mt-4 text-base md:text-lg text-white/70">Prévias reais das telas: registro de ponto facial, painel de RH, portal gamificado do candidato e folha de pagamento — atualizando em tempo real, como no app.</p>
            <ul className="mt-6 space-y-3">
              {[["Ponto facial com prova de vida e GPS", ScanFace], ["Indicadores de RH e DP em tempo real", TrendingDown], ["Perfil do candidato com IA e gamificação", Trophy], ["Holerite calculado e enviado em PDF", FileText]].map(([t, Icon]) => (
                <li key={t} className="flex items-center gap-3 text-sm text-white/90"><span className="h-8 w-8 rounded-lg bg-white/10 flex items-center justify-center"><Icon className="h-4 w-4 text-[#20B486]" /></span>{t}</li>
              ))}
            </ul>
            <button onClick={() => nav("/register")} className="mt-7 inline-flex items-center gap-2 rounded-full bg-[#20B486] text-white px-6 py-3 text-sm font-bold hover:bg-[#1a986f]">Criar minha conta <ArrowRight className="h-4 w-4" /></button>
          </div>
          <div className="order-1 lg:order-2"><ScreenShowcase /></div>
        </div>
      </section>

      {/* Feature deep-dives with photos */}
      <section id="recursos" className="max-w-6xl mx-auto px-4 sm:px-6 py-16 space-y-16">
        <FeatureRow
          tag="Para empresas" tagColor={PURPLE} photo={PHOTO_TEAM}
          title="Recrute com inteligência artificial"
          desc="Publique vagas, receba candidatos e deixe a IA ranquear os melhores perfis por aderência à vaga. Avaliações gamificadas revelam competências comportamentais antes da entrevista."
          points={[["Match e score de aderência por IA", Brain], ["Banco de talentos e jogos avaliativos", Trophy], ["Admissão digital em minutos", BadgeCheck]]}
          cta={() => nav("/pricing")} ctaLabel="Ver planos B2B"
        />
        <FeatureRow
          reverse tag="Para funcionários" tagColor={GREEN} photo={PHOTO_PHONE}
          title="Ponto, holerite e benefícios no celular"
          desc="Bata o ponto com reconhecimento facial e geolocalização, acompanhe o feed da empresa, baixe holerites em PDF e assine contratos — tudo pelo app, sem papel."
          points={[["Ponto facial com prova de vida", Fingerprint], ["Holerite, 13º e férias em PDF", FileText], ["Cartões de benefícios (VR, VA, Caju)", CreditCard]]}
          cta={() => nav("/register")} ctaLabel="Criar conta grátis"
        />
        <FeatureRow
          tag="Gestão de RH & DP" tagColor={BLUE} photo={PHOTO_OFFICE}
          title="Decisões guiadas por dados"
          desc="Acompanhe turnover, headcount, custos por departamento, aniversários e fins de experiência. Faça avaliações 360, trilhas de carreira e confira a folha contra a contabilidade."
          points={[["Dashboards e alertas automáticos", TrendingDown], ["Avaliações 360 e trilhas de carreira", Users], ["Conferência de folha × contabilidade", CalendarClock]]}
          cta={() => nav("/pricing")} ctaLabel="Conhecer planos"
        />
      </section>

      {/* App / PWA */}
      <section id="app" className="max-w-6xl mx-auto px-4 sm:px-6 pb-16">
        <div className="rounded-3xl bg-gradient-to-br from-[#173B67] to-[#2C75B9] p-8 sm:p-12 text-white relative overflow-hidden">
          <div className="absolute -right-10 -top-10 h-48 w-48 rounded-full bg-[#20B486]/30 blur-3xl" />
          <div className="relative grid lg:grid-cols-2 gap-8 items-center">
            <div>
              <div className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-sm font-semibold"><Smartphone className="h-4 w-4 text-[#7ee7c4]" /> App iOS e Android</div>
              <h2 className="font-display mt-4 text-3xl sm:text-4xl font-extrabold">Instale como aplicativo</h2>
              <p className="mt-4 text-base md:text-lg text-white/75">Adicione o Nexo Pessoas à tela de início do seu celular e use como um app nativo — tela cheia, ícone próprio e acesso rápido ao ponto e ao holerite.</p>
              <div className="mt-6 flex flex-wrap gap-3">
                {canInstall && !installed && (
                  <button data-testid="pwa-install-btn" onClick={install} className="inline-flex items-center gap-2 rounded-full bg-[#20B486] text-white px-6 py-3 text-sm font-bold hover:bg-[#1a986f]">
                    <Download className="h-4 w-4" /> Instalar o app
                  </button>
                )}
                {installed && <span className="inline-flex items-center gap-2 rounded-full bg-white/15 px-6 py-3 text-sm font-bold"><CheckCircle2 className="h-4 w-4 text-[#20B486]" /> App instalado</span>}
                <button onClick={() => nav("/register")} className="inline-flex items-center gap-2 rounded-full bg-white text-[#173B67] px-6 py-3 text-sm font-bold hover:bg-slate-100">Começar agora</button>
              </div>
              <div className="mt-5 grid sm:grid-cols-2 gap-2 text-xs text-white/70">
                <p className="flex items-center gap-2"><span className="h-6 w-6 rounded-md bg-white/10 flex items-center justify-center"></span> iPhone: Compartilhar → "Adicionar à Tela de Início"</p>
                <p className="flex items-center gap-2"><span className="h-6 w-6 rounded-md bg-white/10 flex items-center justify-center"></span> Android: menu ⋮ → "Instalar aplicativo"</p>
              </div>
            </div>
            <div className="flex justify-center animate-float"><Phone className="scale-95"><ScreenCandidato /></Phone></div>
          </div>
        </div>
      </section>

      {/* Final CTA */}
      <section className="max-w-4xl mx-auto px-4 sm:px-6 pb-20 text-center">
        <Reveal>
          <h2 className="font-display text-3xl sm:text-4xl font-extrabold text-[#173B67]">Pronto para evoluir o seu RH?</h2>
          <p className="mt-3 text-base md:text-lg text-[#667085]">Crie sua conta gratuita como candidato ou escolha um plano para a sua empresa.</p>
          <div className="mt-7 flex flex-wrap justify-center gap-3">
            <button onClick={() => nav("/register")} className="rounded-full bg-[#173B67] text-white px-7 py-3 text-sm font-bold hover:bg-[#0f2b4d]">Criar conta grátis</button>
            <button onClick={() => nav("/pricing")} className="rounded-full bg-white border border-slate-200 text-[#173B67] px-7 py-3 text-sm font-bold hover:border-[#20B486]">Ver planos B2B</button>
          </div>
        </Reveal>
      </section>

      <footer className="border-t border-slate-200 bg-white">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 flex flex-col sm:flex-row items-center gap-3 justify-between text-sm text-[#667085]">
          <div className="flex items-center gap-2">
            <span className="h-8 w-8 rounded-lg bg-gradient-to-br from-[#173B67] to-[#20B486] flex items-center justify-center"><Zap className="h-4 w-4 text-white" /></span>
            <span className="font-display font-extrabold text-[#173B67]">Nexo Pessoas</span>
          </div>
          <p>Pagamento seguro via Stripe · Portal do candidato gratuito</p>
          <p>© {new Date().getFullYear()} Nexo Pessoas</p>
        </div>
      </footer>
    </div>
  );
}

function FeatureRow({ tag, tagColor, photo, title, desc, points, reverse, cta, ctaLabel }) {
  return (
    <Reveal>
      <div className={`grid lg:grid-cols-2 gap-8 items-center ${reverse ? "lg:[direction:rtl]" : ""}`}>
        <div className="[direction:ltr]">
          <span className="inline-block rounded-full px-3 py-1 text-xs font-bold" style={{ background: `${tagColor}15`, color: tagColor }}>{tag}</span>
          <h3 className="font-display mt-3 text-2xl sm:text-3xl font-extrabold text-[#173B67]">{title}</h3>
          <p className="mt-3 text-base text-[#667085]">{desc}</p>
          <ul className="mt-5 space-y-3">
            {points.map(([t, Icon]) => (
              <li key={t} className="flex items-center gap-3 text-sm text-[#263238]"><span className="h-9 w-9 rounded-xl flex items-center justify-center" style={{ background: `${tagColor}12` }}><Icon className="h-4 w-4" style={{ color: tagColor }} /></span>{t}</li>
            ))}
          </ul>
          <button onClick={cta} className="mt-6 inline-flex items-center gap-2 rounded-full bg-[#173B67] text-white px-5 py-2.5 text-sm font-bold hover:bg-[#0f2b4d]">{ctaLabel} <ArrowRight className="h-4 w-4" /></button>
        </div>
        <div className="[direction:ltr] relative">
          <div className="absolute -inset-3 rounded-3xl bg-gradient-to-br from-[#20B486]/10 to-[#7257C7]/10 -z-10" />
          <img src={photo} alt={title} loading="lazy" className="rounded-3xl w-full h-72 sm:h-80 object-cover shadow-xl shadow-[#173B67]/10" />
        </div>
      </div>
    </Reveal>
  );
}
