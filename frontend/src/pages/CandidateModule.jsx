import { useEffect, useState } from "react";
import { api, listFromCsv, linesToList } from "@/lib/api";
import ModuleShell, { Card, Btn, Input, Textarea } from "@/components/ModuleShell";
import { toast } from "sonner";
import { Save, MapPin, Briefcase, Check, Loader2, Sparkles, Gamepad2, Trophy, ArrowRight } from "lucide-react";

const TABS = [
  { id: "resume", label: "Meu Currículo" },
  { id: "games", label: "Jogos" },
  { id: "jobs", label: "Vagas" },
];

function ResumeTab() {
  const [f, setF] = useState({
    headline: "", summary: "", location: "", work_mode: "", desired_salary: "",
    skills: "", languages: "", experiences: "", education: "",
  });
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    api.get("/resume/me").then((r) => {
      const d = r.data || {};
      setF({
        headline: d.headline || "", summary: d.summary || "", location: d.location || "",
        work_mode: d.work_mode || "", desired_salary: d.desired_salary || "",
        skills: (d.skills || []).join(", "), languages: (d.languages || []).join(", "),
        experiences: (d.experiences || []).join("\n"), education: (d.education || []).join("\n"),
      });
    });
  }, []);

  const save = async () => {
    setSaving(true);
    try {
      await api.put("/resume/me", {
        headline: f.headline, summary: f.summary, location: f.location,
        work_mode: f.work_mode, desired_salary: f.desired_salary,
        skills: listFromCsv(f.skills), languages: listFromCsv(f.languages),
        experiences: linesToList(f.experiences), education: linesToList(f.education),
      });
      toast.success("Currículo salvo! Empresas já podem encontrar você.");
    } catch (e) {
      toast.error("Erro ao salvar");
    } finally {
      setSaving(false);
    }
  };

  const L = ({ children }) => <label className="text-sm font-semibold text-[#263238] block mb-1">{children}</label>;

  return (
    <div className="max-w-2xl" data-testid="resume-tab">
      <Card>
        <div className="grid gap-4">
          <div><L>Título profissional</L><Input data-testid="resume-headline" placeholder="Ex: Desenvolvedora Python Sênior" value={f.headline} onChange={(e) => setF({ ...f, headline: e.target.value })} /></div>
          <div><L>Resumo de carreira</L><Textarea data-testid="resume-summary" rows={3} value={f.summary} onChange={(e) => setF({ ...f, summary: e.target.value })} /></div>
          <div className="grid grid-cols-2 gap-4">
            <div><L>Localização</L><Input data-testid="resume-location" placeholder="Cidade/UF" value={f.location} onChange={(e) => setF({ ...f, location: e.target.value })} /></div>
            <div><L>Modelo de trabalho</L><Input placeholder="remoto / híbrido / presencial" value={f.work_mode} onChange={(e) => setF({ ...f, work_mode: e.target.value })} /></div>
          </div>
          <div><L>Pretensão salarial</L><Input placeholder="Ex: R$ 12.000" value={f.desired_salary} onChange={(e) => setF({ ...f, desired_salary: e.target.value })} /></div>
          <div><L>Habilidades (separadas por vírgula)</L><Input data-testid="resume-skills" placeholder="Python, FastAPI, AWS" value={f.skills} onChange={(e) => setF({ ...f, skills: e.target.value })} /></div>
          <div><L>Idiomas (separados por vírgula)</L><Input placeholder="Português, Inglês" value={f.languages} onChange={(e) => setF({ ...f, languages: e.target.value })} /></div>
          <div><L>Experiências (uma por linha)</L><Textarea data-testid="resume-experiences" rows={3} placeholder="Cargo — Empresa (período): descrição" value={f.experiences} onChange={(e) => setF({ ...f, experiences: e.target.value })} /></div>
          <div><L>Formação (uma por linha)</L><Textarea rows={2} placeholder="Curso — Instituição" value={f.education} onChange={(e) => setF({ ...f, education: e.target.value })} /></div>
          <div className="flex justify-end">
            <Btn data-testid="resume-save" onClick={save} disabled={saving} variant="accent">
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />} Salvar currículo
            </Btn>
          </div>
        </div>
      </Card>
    </div>
  );
}

function JobsTab() {
  const [jobs, setJobs] = useState([]);
  const load = () => api.get("/jobs").then((r) => setJobs(r.data.jobs));
  useEffect(() => { load(); }, []);

  const apply = async (id) => {
    try {
      await api.post(`/jobs/${id}/apply`, { cover: "" });
      toast.success("Candidatura enviada!");
      load();
    } catch (e) {
      toast.error(e.response?.data?.detail || "Erro ao candidatar");
    }
  };

  return (
    <div className="grid gap-4 md:grid-cols-2" data-testid="jobs-tab">
      {jobs.length === 0 && <p className="text-sm text-[#667085]">Nenhuma vaga aberta no momento.</p>}
      {jobs.map((j) => (
        <Card key={j.id} data-testid={`job-${j.id}`}>
          <div className="flex items-start justify-between">
            <div>
              <h3 className="font-display font-bold text-[#173B67] text-lg">{j.title}</h3>
              <p className="text-sm text-[#667085]">{j.company_name}</p>
            </div>
            <Sparkles className="h-4 w-4 text-[#7257C7]" />
          </div>
          <p className="mt-2 text-sm text-[#263238] line-clamp-2">{j.description}</p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {(j.requirements || []).slice(0, 4).map((r, i) => (
              <span key={i} className="rounded-full bg-slate-100 px-2 py-0.5 text-xs text-[#263238]">{r}</span>
            ))}
          </div>
          <div className="mt-3 flex items-center gap-3 text-xs text-[#667085]">
            <span className="inline-flex items-center gap-1"><MapPin className="h-3.5 w-3.5" />{j.location || "—"}</span>
            <span className="inline-flex items-center gap-1"><Briefcase className="h-3.5 w-3.5" />{j.work_mode || "—"}</span>
          </div>
          <div className="mt-4">
            {j.applied ? (
              <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#20B486]">
                <Check className="h-4 w-4" /> Candidatura enviada
              </span>
            ) : (
              <Btn data-testid={`apply-${j.id}`} onClick={() => apply(j.id)}>Candidatar-se</Btn>
            )}
          </div>
        </Card>
      ))}
    </div>
  );
}

export default function CandidateModule() {
  const [tab, setTab] = useState("resume");
  return (
    <ModuleShell title="Portal do Candidato" tabs={TABS} active={tab} onTab={setTab}>
      {tab === "resume" && <ResumeTab />}
      {tab === "games" && <GamesTab />}
      {tab === "jobs" && <JobsTab />}
    </ModuleShell>
  );
}

function GamesTab() {
  const [questions, setQuestions] = useState([]);
  const [step, setStep] = useState(0);
  const [answers, setAnswers] = useState({});
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => { api.get("/games/questions").then((r) => setQuestions(r.data.questions)); }, []);

  const choose = (qid, idx) => {
    setAnswers({ ...answers, [qid]: idx });
    if (step < questions.length - 1) setTimeout(() => setStep(step + 1), 200);
  };

  const submit = async () => {
    setLoading(true);
    try {
      const payload = { answers: Object.entries(answers).map(([id, option]) => ({ id, option })) };
      const { data } = await api.post("/games/submit", payload);
      setResult(data);
      toast.success(data.message);
    } catch (e) { toast.error("Erro ao gerar perfil"); }
    finally { setLoading(false); }
  };

  if (result) {
    const p = result.profile;
    return (
      <div className="max-w-2xl" data-testid="games-result">
        <Card>
          <div className="flex items-center gap-3">
            <div className="h-14 w-14 rounded-2xl bg-[#7257C7]/10 flex items-center justify-center">
              <Trophy className="h-7 w-7 text-[#7257C7]" />
            </div>
            <div>
              <p className="text-xs font-semibold text-[#7257C7] uppercase tracking-wide">Seu perfil</p>
              <h3 className="font-display text-2xl font-extrabold text-[#173B67]">{p.profile_label}</h3>
            </div>
          </div>
          <p className="mt-3 text-sm text-[#263238]">{p.summary}</p>
          <div className="mt-5 space-y-2">
            {Object.entries(p.traits).sort((a, b) => b[1] - a[1]).map(([k, v]) => (
              <div key={k}>
                <div className="flex justify-between text-xs text-[#667085] mb-0.5"><span>{k}</span><span>{v}%</span></div>
                <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                  <div className="h-full rounded-full bg-gradient-to-r from-[#7257C7] to-[#2C75B9]" style={{ width: `${v}%` }} />
                </div>
              </div>
            ))}
          </div>
          {result.added_skills?.length > 0 && (
            <div className="mt-5 rounded-xl bg-[#20B486]/5 border border-[#20B486]/20 p-4">
              <p className="text-sm font-semibold text-[#20B486] flex items-center gap-1.5"><Sparkles className="h-4 w-4" /> Habilidades adicionadas ao seu currículo</p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {result.added_skills.map((s, i) => <span key={i} className="rounded-full bg-white border border-[#20B486]/30 px-2 py-0.5 text-xs text-[#263238]">{s}</span>)}
              </div>
            </div>
          )}
          <div className="mt-5"><Btn data-testid="games-restart" onClick={() => { setResult(null); setStep(0); setAnswers({}); }} variant="ghost">Refazer jogo</Btn></div>
        </Card>
      </div>
    );
  }

  if (questions.length === 0) return <p className="text-sm text-[#667085]">Carregando jogo...</p>;

  const q = questions[step];
  const answeredAll = Object.keys(answers).length === questions.length;

  return (
    <div className="max-w-2xl" data-testid="games-tab">
      <Card>
        <div className="flex items-center gap-2 text-[#7257C7] mb-3">
          <Gamepad2 className="h-5 w-5" />
          <span className="text-sm font-semibold">Jogo do Perfil · {step + 1}/{questions.length}</span>
        </div>
        <div className="h-2 rounded-full bg-slate-100 overflow-hidden mb-5">
          <div className="h-full rounded-full bg-[#7257C7] transition-all" style={{ width: `${((step + 1) / questions.length) * 100}%` }} />
        </div>
        <h3 className="font-display text-xl font-bold text-[#173B67]">{q.text}</h3>
        <div className="mt-4 grid gap-2">
          {q.options.map((opt, i) => (
            <button
              key={i}
              data-testid={`game-option-${i}`}
              onClick={() => choose(q.id, i)}
              className={`text-left rounded-xl border px-4 py-3 text-sm transition-colors ${
                answers[q.id] === i ? "border-[#7257C7] bg-[#7257C7]/5 text-[#173B67] font-semibold" : "border-slate-200 hover:border-[#7257C7]/50"
              }`}
            >
              {opt}
            </button>
          ))}
        </div>
        <div className="mt-5 flex justify-between">
          <Btn variant="ghost" onClick={() => setStep(Math.max(0, step - 1))} disabled={step === 0}>Voltar</Btn>
          {step < questions.length - 1 ? (
            <Btn variant="purple" onClick={() => setStep(step + 1)} disabled={answers[q.id] === undefined}>Próxima <ArrowRight className="h-4 w-4" /></Btn>
          ) : (
            <Btn data-testid="games-submit" variant="accent" onClick={submit} disabled={!answeredAll || loading}>
              {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trophy className="h-4 w-4" />} Ver meu perfil
            </Btn>
          )}
        </div>
      </Card>
    </div>
  );
}
