import { useEffect, useState, useCallback, useMemo } from "react";
import { api, listFromCsv, linesToList, fileToBase64, downloadFile } from "@/lib/api";
import { statusColor } from "@/lib/status";
import ModuleShell, { Card, Btn, Input, Textarea } from "@/components/ModuleShell";
import { toast } from "sonner";
import { Save, MapPin, Briefcase, Check, Loader2, Sparkles, Gamepad2, Trophy, ArrowRight, Upload, Linkedin, ShieldCheck, Stethoscope, Download, CalendarClock } from "lucide-react";

const TABS = [
  { id: "resume", label: "Meu Currículo" },
  { id: "games", label: "Jogos" },
  { id: "jobs", label: "Vagas" },
  { id: "exames", label: "Exames" },
];

const FieldLabel = ({ children }) => <label className="text-sm font-semibold text-[#263238] block mb-1">{children}</label>;

function ResumeImportCard({ importing, onImport, onLinkedIn }) {
  return (
    <Card data-testid="resume-import-card">
      <h3 className="font-display font-bold text-[#173B67] flex items-center gap-2"><Sparkles className="h-5 w-5 text-[#7257C7]" /> Preencher automaticamente</h3>
      <p className="text-sm text-[#667085] mt-1">Importe seu currículo e a IA preenche seu perfil. Nada é salvo sem a sua revisão e confirmação.</p>
      <div className="mt-3 flex flex-wrap gap-2">
        <label data-testid="import-pdf-label" className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold cursor-pointer text-white ${importing ? "bg-slate-400" : "bg-[#173B67] hover:bg-[#0f2b4d]"}`}>
          {importing ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />} Importar currículo (PDF)
          <input data-testid="import-pdf-input" type="file" accept="application/pdf" className="hidden" disabled={importing} onChange={(e) => e.target.files[0] && onImport(e.target.files[0], "pdf")} />
        </label>
        <label className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold cursor-pointer text-white ${importing ? "bg-slate-400" : "bg-[#0A66C2] hover:opacity-90"}`}>
          <Linkedin className="h-4 w-4" /> Importar PDF do LinkedIn
          <input data-testid="import-linkedin-pdf-input" type="file" accept="application/pdf" className="hidden" disabled={importing} onChange={(e) => e.target.files[0] && onImport(e.target.files[0], "linkedin_pdf")} />
        </label>
        <Btn data-testid="linkedin-oauth-btn" onClick={onLinkedIn} variant="ghost"><Linkedin className="h-4 w-4 text-[#0A66C2]" /> Entrar com LinkedIn</Btn>
      </div>
      <p className="mt-3 text-[11px] text-[#98a2b3] flex items-start gap-1.5"><ShieldCheck className="h-3.5 w-3.5 mt-0.5 shrink-0 text-[#20B486]" /> Seus dados são usados apenas para montar seu perfil profissional (LGPD). Você revisa tudo antes de salvar. Aceita PDF de até 5MB.</p>
    </Card>
  );
}

function ResumeForm({ f, setF, save, saving }) {
  const upd = (key) => (e) => setF({ ...f, [key]: e.target.value });
  return (
    <Card>
      <div className="grid gap-4">
        <div><FieldLabel>Título profissional</FieldLabel><Input data-testid="resume-headline" placeholder="Ex: Desenvolvedora Python Sênior" value={f.headline} onChange={upd("headline")} /></div>
        <div><FieldLabel>Resumo de carreira</FieldLabel><Textarea data-testid="resume-summary" rows={3} value={f.summary} onChange={upd("summary")} /></div>
        <div className="grid grid-cols-2 gap-4">
          <div><FieldLabel>Localização</FieldLabel><Input data-testid="resume-location" placeholder="Cidade/UF" value={f.location} onChange={upd("location")} /></div>
          <div><FieldLabel>Modelo de trabalho</FieldLabel><Input placeholder="remoto / híbrido / presencial" value={f.work_mode} onChange={upd("work_mode")} /></div>
        </div>
        <div><FieldLabel>Pretensão salarial</FieldLabel><Input placeholder="Ex: R$ 12.000" value={f.desired_salary} onChange={upd("desired_salary")} /></div>
        <div><FieldLabel>Habilidades (separadas por vírgula)</FieldLabel><Input data-testid="resume-skills" placeholder="Python, FastAPI, AWS" value={f.skills} onChange={upd("skills")} /></div>
        <div><FieldLabel>Idiomas (separados por vírgula)</FieldLabel><Input placeholder="Português, Inglês" value={f.languages} onChange={upd("languages")} /></div>
        <div><FieldLabel>Experiências (uma por linha)</FieldLabel><Textarea data-testid="resume-experiences" rows={3} placeholder="Cargo — Empresa (período): descrição" value={f.experiences} onChange={upd("experiences")} /></div>
        <div><FieldLabel>Formação (uma por linha)</FieldLabel><Textarea rows={2} placeholder="Curso — Instituição" value={f.education} onChange={upd("education")} /></div>
        <div className="flex justify-end">
          <Btn data-testid="resume-save" onClick={save} disabled={saving} variant="accent">
            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />} Salvar currículo
          </Btn>
        </div>
      </div>
    </Card>
  );
}

function ResumeTab() {
  const [f, setF] = useState({
    headline: "", summary: "", location: "", work_mode: "", desired_salary: "",
    skills: "", languages: "", experiences: "", education: "",
  });
  const [saving, setSaving] = useState(false);
  const [importing, setImporting] = useState(false);

  const applyExtracted = (d) => {
    setF((prev) => ({
      ...prev,
      headline: d.headline || prev.headline,
      summary: d.summary || prev.summary,
      location: d.location || prev.location,
      work_mode: d.work_mode || prev.work_mode,
      skills: (d.skills || []).join(", ") || prev.skills,
      languages: (d.languages || []).join(", ") || prev.languages,
      experiences: (d.experiences || []).join("\n") || prev.experiences,
      education: (d.education || []).join("\n") || prev.education,
    }));
  };

  const importPdf = async (file, source) => {
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) return toast.error("Arquivo muito grande (máx 5MB)");
    setImporting(true);
    try {
      const b64 = await fileToBase64(file);
      const { data } = await api.post("/resume/import-pdf", { file_base64: b64, filename: file.name, source });
      applyExtracted(data.extractedData || {});
      toast.success("Dados extraídos! Revise abaixo e clique em Salvar currículo.", { duration: 7000 });
    } catch (e) {
      toast.error(e.response?.data?.detail || "Não foi possível processar o arquivo.");
    } finally {
      setImporting(false);
    }
  };

  const startLinkedIn = async () => {
    try {
      const { data } = await api.get("/auth/linkedin/url");
      window.location.href = data.url;
    } catch (e) {
      toast.info(e.response?.data?.detail || "Login com LinkedIn indisponível no momento.");
    }
  };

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

  return (
    <div className="max-w-2xl space-y-4" data-testid="resume-tab">
      <ResumeImportCard importing={importing} onImport={importPdf} onLinkedIn={startLinkedIn} />
      <ResumeForm f={f} setF={setF} save={save} saving={saving} />
    </div>
  );
}
function JobsTab() {
  const [jobs, setJobs] = useState([]);
  const load = useCallback(() => api.get("/jobs").then((r) => setJobs(r.data.jobs)), []);
  useEffect(() => { load(); }, [load]);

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
            {(j.requirements || []).slice(0, 4).map((r) => (
              <span key={r} className="rounded-full bg-slate-100 px-2 py-0.5 text-xs text-[#263238]">{r}</span>
            ))}
          </div>
          <div className="mt-3 flex items-center gap-3 text-xs text-[#667085]">
            <span className="inline-flex items-center gap-1"><MapPin className="h-3.5 w-3.5" />{j.location || "—"}</span>
            <span className="inline-flex items-center gap-1"><Briefcase className="h-3.5 w-3.5" />{j.work_mode || "—"}</span>
          </div>
          <div className="mt-4">
            {j.applied ? (
              (() => {
                const st = j.application_status || "recebida";
                const meta = {
                  recebida: { label: "Candidatura enviada", color: "#20B486" },
                  entrevista: { label: "Convidado(a) para entrevista", color: "#2C75B9" },
                  aprovado: { label: "Aprovado(a) no processo 🎉", color: "#20B486" },
                  reprovado: { label: "Não selecionado(a) desta vez", color: "#E9826E" },
                }[st] || { label: "Candidatura enviada", color: "#20B486" };
                return (
                  <span data-testid={`application-status-${j.id}`} className="inline-flex items-center gap-1.5 text-sm font-semibold" style={{ color: meta.color }}>
                    <Check className="h-4 w-4" /> {meta.label}
                  </span>
                );
              })()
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
      {tab === "exames" && <ExamesTab />}
    </ModuleShell>
  );
}

const ASO_LABELS = { admissional: "Admissional", periodico: "Periódico", demissional: "Demissional", retorno: "Retorno ao trabalho", mudanca_funcao: "Mudança de função" };

function ExamesTab() {
  const [exams, setExams] = useState([]);
  const load = useCallback(() => api.get("/aso/me").then((r) => setExams(r.data.exams)).catch(() => {}), []);
  useEffect(() => { load(); }, [load]);

  const baixar = async (e) => {
    try {
      await downloadFile(`/aso/${e.id}/pdf`, `guia_aso_${e.id.slice(0, 8)}.pdf`);
    } catch (err) { toast.error("Erro ao baixar a guia"); }
  };

  const fmtDate = (iso) => { try { return new Date(iso).toLocaleString("pt-BR"); } catch { return iso; } };
  const stColor = (s) => statusColor(s);

  return (
    <div className="max-w-2xl space-y-3" data-testid="exames-tab">
      <p className="text-sm text-[#667085]">Exames ocupacionais (ASO) agendados pela empresa. Baixe a guia e apresente na clínica.</p>
      {exams.length === 0 && <p className="text-sm text-[#667085]">Nenhum exame agendado ainda.</p>}
      {exams.map((e) => (
        <Card key={e.id} data-testid={`aso-card-${e.id}`}>
          <div className="flex items-start justify-between gap-3">
            <div>
              <h3 className="font-display font-bold text-[#173B67] flex items-center gap-2"><Stethoscope className="h-5 w-5 text-[#7257C7]" /> ASO {ASO_LABELS[e.exam_type] || e.exam_type}</h3>
              <p className="text-sm text-[#263238] mt-1 flex items-center gap-1.5"><CalendarClock className="h-4 w-4 text-[#2C75B9]" /> {fmtDate(e.scheduled_at)}</p>
              <p className="text-sm text-[#667085]">{e.clinic_name}{e.clinic_address ? ` · ${e.clinic_address}` : ""}</p>
              {e.company_name && <p className="text-xs text-[#667085] mt-0.5">Empresa: {e.company_name}</p>}
              {e.result && <p className="text-sm mt-1 font-semibold" style={{ color: stColor(e.status) }}>Resultado: {e.result.replace("_", " ")}</p>}
            </div>
            <span className="text-xs rounded-full px-2 py-0.5 font-semibold whitespace-nowrap" style={{ backgroundColor: `${stColor(e.status)}20`, color: stColor(e.status) }}>{e.status}</span>
          </div>
          <div className="mt-3 flex justify-end">
            <Btn data-testid={`aso-download-${e.id}`} onClick={() => baixar(e)} variant="ghost"><Download className="h-4 w-4" /> Baixar guia</Btn>
          </div>
        </Card>
      ))}
    </div>
  );
}

function GamesTab() {
  const [questions, setQuestions] = useState([]);
  const [step, setStep] = useState(0);
  const [answers, setAnswers] = useState({});
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);
  const sortedTraits = useMemo(
    () => (result?.profile?.traits ? Object.entries(result.profile.traits).sort((a, b) => b[1] - a[1]) : []),
    [result]
  );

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
            {sortedTraits.map(([k, v]) => (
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
                {result.added_skills.map((s) => <span key={s} className="rounded-full bg-white border border-[#20B486]/30 px-2 py-0.5 text-xs text-[#263238]">{s}</span>)}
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
              key={opt}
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
