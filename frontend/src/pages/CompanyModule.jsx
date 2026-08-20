import { useEffect, useState, useCallback } from "react";
import { api, listFromCsv, downloadFile } from "@/lib/api";
import { useAuth } from "@/context/AuthContext";
import ModuleShell, { Card, Btn, Input, Textarea } from "@/components/ModuleShell";
import Feed from "@/components/Feed";
import { toast } from "sonner";
import { Plus, Sparkles, Loader2, Users, Star, ChevronRight, UserPlus, FileText, Copy, Check, X, Crown, CreditCard, Building2, TrendingDown, AlertTriangle, Target, UserMinus, Cake, Plane, ShieldCheck, Download, RefreshCw, MailCheck, Upload, ClipboardCheck, Stethoscope, CalendarClock } from "lucide-react";
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, Cell } from "recharts";

const TABS = [
  { id: "jobs", label: "Vagas & IA" },
  { id: "pool", label: "Banco de Talentos" },
  { id: "employees", label: "Funcionários" },
  { id: "gestao", label: "Gestão RH/DP" },
  { id: "dev", label: "Desenvolvimento" },
  { id: "benefits", label: "Benefícios" },
  { id: "atestados", label: "Atestados" },
  { id: "exames", label: "Exames ASO" },
  { id: "feed", label: "Feed" },
];

function AdherenceBar({ value }) {
  const color = value >= 75 ? "#20B486" : value >= 50 ? "#2C75B9" : "#E9826E";
  return (
    <div className="flex items-center gap-2">
      <div className="h-2 flex-1 rounded-full bg-slate-100 overflow-hidden">
        <div className="h-full rounded-full" style={{ width: `${value}%`, backgroundColor: color }} />
      </div>
      <span className="text-sm font-bold" style={{ color }}>{value}%</span>
    </div>
  );
}

function JobsTab() {
  const [jobs, setJobs] = useState([]);
  const [selected, setSelected] = useState(null);
  const [suggestions, setSuggestions] = useState([]);
  const [loadingAI, setLoadingAI] = useState(false);
  const [creating, setCreating] = useState(false);
  const [depts, setDepts] = useState([]);
  const [applicants, setApplicants] = useState(null);
  const [asoFor, setAsoFor] = useState(null);
  const [asoForm, setAsoForm] = useState({ exam_type: "admissional", clinic_name: "", clinic_address: "", scheduled_at: "", notes: "" });
  const [form, setForm] = useState({ title: "", description: "", requirements: "", desirables: "", location: "", work_mode: "", seniority: "", salary_type: "fixo", salary_min: "", salary_max: "", show_salary_publicly: true, department_id: "" });

  const load = useCallback(() => api.get("/jobs").then((r) => setJobs(r.data.jobs)), []);
  useEffect(() => { load(); api.get("/departments").then((r) => setDepts(r.data.departments)).catch(() => {}); }, [load]);

  const createJob = async () => {
    if (!form.title.trim()) return toast.error("Informe o título da vaga");
    if (!form.salary_min || Number(form.salary_min) <= 0) return toast.error("Informe o salário (não é permitido 'a combinar')");
    try {
      await api.post("/jobs", {
        ...form, requirements: listFromCsv(form.requirements), desirables: listFromCsv(form.desirables),
        salary_min: Number(form.salary_min), salary_max: form.salary_type === "faixa" ? Number(form.salary_max) : null,
      });
      toast.success("Vaga publicada!");
      setCreating(false);
      setForm({ title: "", description: "", requirements: "", desirables: "", location: "", work_mode: "", seniority: "", salary_type: "fixo", salary_min: "", salary_max: "", show_salary_publicly: true, department_id: "" });
      load();
    } catch (e) {
      toast.error(e.response?.data?.detail || "Erro ao criar vaga");
    }
  };

  const runAI = async (job) => {
    setSelected(job);
    setSuggestions([]);
    setApplicants(null);
    setLoadingAI(true);
    try {
      const { data } = await api.post(`/jobs/${job.id}/ai-suggest`);
      setSuggestions(data.suggestions || []);
      if (!data.suggestions?.length) toast.info(data.message || "Sem candidatos no banco.");
    } catch (e) {
      toast.error(e.response?.data?.detail || "Falha na IA");
    } finally {
      setLoadingAI(false);
    }
  };

  const viewApplicants = async (job) => {
    setSelected(job);
    setSuggestions([]);
    try {
      const { data } = await api.get(`/jobs/${job.id}/applicants`);
      setApplicants(data.applicants || []);
    } catch (e) {
      toast.error("Erro ao carregar candidaturas");
    }
  };

  const decideApp = async (appId, decision) => {
    try {
      await api.post(`/applications/${appId}/decision`, { decision });
      const labels = { aprovado: "aprovado", reprovado: "reprovado", entrevista: "convidado p/ entrevista" };
      toast.success(`Candidato ${labels[decision]} — notificação enviada`);
      if (selected) viewApplicants(selected);
    } catch (e) {
      toast.error(e.response?.data?.detail || "Erro ao decidir");
    }
  };

  const scheduleAso = async (personId) => {
    if (!asoForm.clinic_name.trim() || !asoForm.scheduled_at) return toast.error("Informe a clínica e a data/hora");
    try {
      await api.post("/company/aso", { person_id: personId, ...asoForm });
      toast.success("Exame ASO agendado — guia enviada ao candidato");
      setAsoFor(null);
      setAsoForm({ exam_type: "admissional", clinic_name: "", clinic_address: "", scheduled_at: "", notes: "" });
    } catch (e) {
      toast.error(e.response?.data?.detail || "Erro ao agendar ASO");
    }
  };

  return (
    <div data-testid="company-jobs-tab">
      <div className="flex justify-between items-center mb-4">
        <p className="text-sm text-[#667085]">Publique vagas e deixe a IA encontrar os melhores talentos.</p>
        <Btn data-testid="new-job-btn" onClick={() => setCreating(!creating)}><Plus className="h-4 w-4" /> Nova vaga</Btn>
      </div>

      {creating && (
        <Card className="mb-5" >
          <div className="grid gap-3">
            <Input data-testid="job-title" placeholder="Título da vaga *" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
            <Textarea data-testid="job-desc" rows={2} placeholder="Descrição / responsabilidades" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
            <div className="grid grid-cols-2 gap-3">
              <Input data-testid="job-req" placeholder="Requisitos obrigatórios (vírgula)" value={form.requirements} onChange={(e) => setForm({ ...form, requirements: e.target.value })} />
              <Input placeholder="Desejáveis (vírgula)" value={form.desirables} onChange={(e) => setForm({ ...form, desirables: e.target.value })} />
              <Input placeholder="Local" value={form.location} onChange={(e) => setForm({ ...form, location: e.target.value })} />
              <Input placeholder="Modelo (remoto/híbrido)" value={form.work_mode} onChange={(e) => setForm({ ...form, work_mode: e.target.value })} />
              <Input placeholder="Senioridade" value={form.seniority} onChange={(e) => setForm({ ...form, seniority: e.target.value })} />
            </div>
            <div className="rounded-xl border border-slate-200 p-3 space-y-2">
              <div className="flex items-center gap-4 text-sm">
                <span className="font-semibold text-[#173B67]">Salário</span>
                <label className="inline-flex items-center gap-1.5 cursor-pointer"><input data-testid="salary-type-fixo" type="radio" name="stype" checked={form.salary_type === "fixo"} onChange={() => setForm({ ...form, salary_type: "fixo" })} /> Valor fixo</label>
                <label className="inline-flex items-center gap-1.5 cursor-pointer"><input data-testid="salary-type-faixa" type="radio" name="stype" checked={form.salary_type === "faixa"} onChange={() => setForm({ ...form, salary_type: "faixa" })} /> Faixa salarial</label>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <Input data-testid="salary-min" type="number" placeholder="Salário (R$) *" value={form.salary_min} onChange={(e) => setForm({ ...form, salary_min: e.target.value })} />
                {form.salary_type === "faixa" && <Input data-testid="salary-max" type="number" placeholder="Até (R$) *" value={form.salary_max} onChange={(e) => setForm({ ...form, salary_max: e.target.value })} />}
              </div>
              <label className="flex items-center gap-2 text-xs text-[#667085] cursor-pointer">
                <input data-testid="show-salary" type="checkbox" checked={form.show_salary_publicly} onChange={(e) => setForm({ ...form, show_salary_publicly: e.target.checked })} />
                Exibir o salário publicamente (o valor é sempre obrigatório internamente)
              </label>
              <p className="text-[11px] text-[#E9826E]">Não é permitido "salário a combinar". Informe um valor ou faixa.</p>
            </div>
            <select data-testid="job-dept" className="rounded-xl border border-slate-200 px-3 py-2.5 text-sm" value={form.department_id} onChange={(e) => setForm({ ...form, department_id: e.target.value })}>
              <option value="">Setor (para budget de vagas)</option>
              {depts.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
            </select>
            <div className="flex justify-end"><Btn data-testid="job-create-submit" onClick={createJob} variant="accent">Publicar vaga</Btn></div>
          </div>
        </Card>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        <div className="space-y-3">
          {jobs.length === 0 && <p className="text-sm text-[#667085]">Nenhuma vaga publicada.</p>}
          {jobs.map((j) => (
            <Card key={j.id} data-testid={`company-job-${j.id}`} className={selected?.id === j.id ? "ring-2 ring-[#7257C7]" : ""}>
              <div className="flex items-start justify-between">
                <div>
                  <h3 className="font-display font-bold text-[#173B67]">{j.title}</h3>
                  <p className="text-xs text-[#667085]">{(j.requirements || []).join(" · ")}</p>
                </div>
                <span className="text-xs rounded-full bg-[#20B486]/10 text-[#20B486] px-2 py-0.5 font-semibold">{j.status}</span>
              </div>
              <div className="mt-3 grid gap-2">
                <Btn data-testid={`ai-suggest-${j.id}`} onClick={() => runAI(j)} variant="purple" className="w-full">
                  <Sparkles className="h-4 w-4" /> Sugerir candidatos com IA
                </Btn>
                <Btn data-testid={`view-applicants-${j.id}`} onClick={() => viewApplicants(j)} variant="ghost" className="w-full">
                  <Users className="h-4 w-4" /> Ver candidaturas
                </Btn>
              </div>
            </Card>
          ))}
        </div>

        <div>
          {selected && (
            <Card data-testid="ai-suggestions-panel">
              <div className="flex items-center gap-2 mb-3">
                <Users className="h-5 w-5 text-[#7257C7]" />
                <h3 className="font-display font-bold text-[#173B67]">Candidatos sugeridos — {selected.title}</h3>
              </div>
              {loadingAI && (
                <div className="flex items-center gap-2 text-sm text-[#667085] py-6 justify-center">
                  <Loader2 className="h-5 w-5 animate-spin text-[#7257C7]" /> A IA está analisando o banco de talentos...
                </div>
              )}
              {!loadingAI && suggestions.length === 0 && (
                <p className="text-sm text-[#667085]">Nenhuma sugestão. Cadastre currículos no banco de talentos.</p>
              )}
              <div className="space-y-4">
                {suggestions.map((s, i) => (
                  <div key={s.candidate_id || s.name} data-testid={`suggestion-${i}`} className="rounded-xl border border-slate-200 p-4">
                    <div className="flex items-center justify-between mb-2">
                      <span className="font-semibold text-[#173B67] flex items-center gap-1.5">
                        {i === 0 && <Star className="h-4 w-4 text-[#20B486] fill-current" />}{s.name}
                      </span>
                    </div>
                    <AdherenceBar value={s.adherence || 0} />
                    <p className="mt-2 text-sm text-[#263238]">{s.summary}</p>
                    {s.matched?.length > 0 && (
                      <p className="mt-2 text-xs text-[#20B486]"><b>Atende:</b> {s.matched.join(", ")}</p>
                    )}
                    {s.missing?.length > 0 && (
                      <p className="text-xs text-[#E9826E]"><b>Atenção:</b> {s.missing.join(", ")}</p>
                    )}
                    {s.interview_questions?.length > 0 && (
                      <details className="mt-2">
                        <summary className="text-xs font-semibold text-[#2C75B9] cursor-pointer">Perguntas para entrevista</summary>
                        <ul className="mt-1 list-disc list-inside text-xs text-[#263238] space-y-0.5">
                          {s.interview_questions.map((q) => <li key={q}>{q}</li>)}
                        </ul>
                      </details>
                    )}
                  </div>
                ))}
              </div>
            </Card>
          )}
          {applicants !== null && (
            <Card data-testid="applicants-panel" className="mt-4">
              <div className="flex items-center gap-2 mb-3">
                <Users className="h-5 w-5 text-[#20B486]" />
                <h3 className="font-display font-bold text-[#173B67]">Candidaturas{selected ? ` — ${selected.title}` : ""}</h3>
              </div>
              {applicants.length === 0 && (
                <p className="text-sm text-[#667085]">Nenhuma candidatura recebida para esta vaga ainda.</p>
              )}
              <div className="space-y-3">
                {applicants.map((a) => {
                  const st = a.status || "recebida";
                  const stColor = st === "aprovado" ? "#20B486" : st === "reprovado" ? "#E9826E" : st === "entrevista" ? "#2C75B9" : "#7257C7";
                  return (
                    <div key={a.id} data-testid={`applicant-${a.id}`} className="rounded-xl border border-slate-200 p-3">
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-[#173B67] text-sm">{a.candidate_name}</span>
                        <span className="text-xs rounded-full px-2 py-0.5 font-semibold" style={{ backgroundColor: `${stColor}20`, color: stColor }}>{st}</span>
                      </div>
                      {a.ai_score != null && <p className="mt-1 text-xs text-[#667085]">Aderência IA: <b className="text-[#7257C7]">{a.ai_score}%</b></p>}
                      {a.cover && <p className="mt-1 text-xs text-[#667085] line-clamp-2">{a.cover}</p>}
                      <div className="mt-2 flex flex-wrap gap-2">
                        <button data-testid={`approve-${a.id}`} onClick={() => decideApp(a.id, "aprovado")} className="text-xs inline-flex items-center gap-1 text-[#20B486] font-semibold hover:underline"><Check className="h-3.5 w-3.5" /> Aprovar</button>
                        <button data-testid={`interview-${a.id}`} onClick={() => decideApp(a.id, "entrevista")} className="text-xs inline-flex items-center gap-1 text-[#2C75B9] font-semibold hover:underline"><Users className="h-3.5 w-3.5" /> Entrevista</button>
                        <button data-testid={`reject-${a.id}`} onClick={() => decideApp(a.id, "reprovado")} className="text-xs inline-flex items-center gap-1 text-[#E9826E] font-semibold hover:underline"><X className="h-3.5 w-3.5" /> Reprovar</button>
                        <button data-testid={`aso-open-${a.id}`} onClick={() => setAsoFor(asoFor === a.id ? null : a.id)} className="text-xs inline-flex items-center gap-1 text-[#7257C7] font-semibold hover:underline"><Stethoscope className="h-3.5 w-3.5" /> Agendar ASO</button>
                      </div>
                      {asoFor === a.id && (
                        <div data-testid={`aso-form-${a.id}`} className="mt-3 rounded-xl bg-[#7257C7]/5 border border-[#7257C7]/20 p-3 space-y-2">
                          <p className="text-xs font-semibold text-[#7257C7]">Agendar exame ocupacional (ASO)</p>
                          <select data-testid="aso-type" className="w-full rounded-lg border border-slate-200 px-2 py-2 text-sm" value={asoForm.exam_type} onChange={(e) => setAsoForm({ ...asoForm, exam_type: e.target.value })}>
                            <option value="admissional">Admissional</option>
                            <option value="periodico">Periódico</option>
                            <option value="demissional">Demissional</option>
                            <option value="retorno">Retorno ao trabalho</option>
                            <option value="mudanca_funcao">Mudança de função</option>
                          </select>
                          <Input data-testid="aso-clinic" placeholder="Clínica / laboratório" value={asoForm.clinic_name} onChange={(e) => setAsoForm({ ...asoForm, clinic_name: e.target.value })} />
                          <Input data-testid="aso-address" placeholder="Endereço (opcional)" value={asoForm.clinic_address} onChange={(e) => setAsoForm({ ...asoForm, clinic_address: e.target.value })} />
                          <Input data-testid="aso-datetime" type="datetime-local" value={asoForm.scheduled_at} onChange={(e) => setAsoForm({ ...asoForm, scheduled_at: e.target.value })} />
                          <div className="flex gap-2">
                            <Btn data-testid={`aso-submit-${a.id}`} onClick={() => scheduleAso(a.candidate_id)} variant="purple" className="!py-1.5"><Stethoscope className="h-4 w-4" /> Agendar e enviar guia</Btn>
                            <Btn onClick={() => setAsoFor(null)} variant="ghost" className="!py-1.5">Cancelar</Btn>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}

function PoolTab() {
  const [pool, setPool] = useState([]);
  useEffect(() => { api.get("/talent-pool").then((r) => setPool(r.data.candidates)); }, []);
  return (
    <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3" data-testid="pool-tab">
      {pool.length === 0 && <p className="text-sm text-[#667085]">Nenhum currículo no banco ainda.</p>}
      {pool.map((c, i) => (
        <Card key={c.candidate_id || c.candidate_name} data-testid={`pool-candidate-${i}`}>
          <h3 className="font-display font-bold text-[#173B67]">{c.candidate_name}</h3>
          <p className="text-sm text-[#667085]">{c.headline}</p>
          <p className="mt-1 text-xs text-[#667085]">{c.location} · {c.work_mode}</p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {(c.skills || []).slice(0, 6).map((s) => (
              <span key={s} className="rounded-full bg-slate-100 px-2 py-0.5 text-xs">{s}</span>
            ))}
          </div>
        </Card>
      ))}
    </div>
  );
}

function EmployeesTab() {
  const [emps, setEmps] = useState([]);
  const [depts, setDepts] = useState([]);
  const [form, setForm] = useState({ name: "", email: "", position: "", birthday: "", department_id: "", contract_type: "CLT", experience_end_date: "" });
  const [holForm, setHolForm] = useState({ employee_id: "", reference: "", gross: "", other_deductions: "", tipo: "mensal", days: "30" });
  const [contracts, setContracts] = useState([]);
  const [holerites, setHolerites] = useState([]);
  const [recRef, setRecRef] = useState("");
  const [recRows, setRecRows] = useState(null);
  const [recLoading, setRecLoading] = useState(false);
  const load = useCallback(() => api.get("/company/employees").then((r) => setEmps(r.data.employees)), []);
  const loadContracts = useCallback(() => api.get("/company/contracts").then((r) => setContracts(r.data.contracts)), []);
  const loadHolerites = useCallback(() => api.get("/company/holerites").then((r) => setHolerites(r.data.holerites)), []);
  useEffect(() => { load(); loadContracts(); loadHolerites(); api.get("/departments").then((r) => setDepts(r.data.departments)); }, [load, loadContracts, loadHolerites]);

  const add = async () => {
    if (!form.name || !form.email) return toast.error("Nome e e-mail obrigatórios");
    try {
      const { data } = await api.post("/company/employees", form);
      toast.success(`Funcionário adicionado. Senha temporária: ${data.temp_password}`, { duration: 8000 });
      setForm({ name: "", email: "", position: "", birthday: "", department_id: "", contract_type: "CLT", experience_end_date: "" });
      load();
    } catch (e) { toast.error(e.response?.data?.detail || "Erro"); }
  };

  const terminate = async (id) => {
    const reason = window.prompt("Motivo do desligamento:") || "";
    try {
      await api.post(`/company/employees/${id}/terminate`, { reason });
      toast.success("Funcionário desligado");
      load();
    } catch (e) { toast.error("Erro ao desligar"); }
  };

  const genContract = async (emp) => {
    const salary = parseFloat(window.prompt(`Salário/remuneração para o contrato de ${emp.name} (${emp.contract_type}):`, "") || "0");
    if (!salary) return;
    try {
      await api.post("/company/contracts", { employee_id: emp.id, salary, role: emp.position });
      toast.success("Contrato gerado e enviado para assinatura do colaborador");
      loadContracts();
    } catch (e) { toast.error(e.response?.data?.detail || "Erro ao gerar contrato"); }
  };

  const sendCertified = async (cid) => {
    try {
      await api.post(`/company/contracts/${cid}/certified`);
      toast.success("Contrato enviado para assinatura certificada (ZapSign)");
      loadContracts();
    } catch (e) { toast.error(e.response?.data?.detail || "Erro ao enviar para ZapSign"); }
  };

  const refreshCertified = async (cid) => {
    try {
      const r = await api.get(`/contracts/${cid}/refresh`);
      toast.info(`Status: ${r.data.contract.status}`);
      loadContracts();
    } catch (e) { toast.error("Erro ao atualizar status"); }
  };

  const createHolerite = async () => {
    if (!holForm.employee_id || !holForm.gross) return toast.error("Selecione o funcionário e o salário");
    try {
      let data;
      if (holForm.tipo === "decimo") {
        ({ data } = await api.post("/company/holerite/decimo", { employee_id: holForm.employee_id, gross: parseFloat(holForm.gross), months: 12 }));
      } else if (holForm.tipo === "ferias") {
        ({ data } = await api.post("/company/holerite/ferias", { employee_id: holForm.employee_id, gross: parseFloat(holForm.gross), days: parseInt(holForm.days || 30) }));
      } else {
        if (!holForm.reference) return toast.error("Informe a referência");
        ({ data } = await api.post("/company/holerite", { employee_id: holForm.employee_id, reference: holForm.reference, gross: parseFloat(holForm.gross), other_deductions: parseFloat(holForm.other_deductions || 0) }));
      }
      const h = data.holerite;
      toast.success(`${data.message}: líquido ${h.net.toLocaleString("pt-BR",{style:"currency",currency:"BRL"})}`, { duration: 7000 });
      setHolForm({ employee_id: "", reference: "", gross: "", other_deductions: "", tipo: "mensal", days: "30" });
      loadHolerites();
    } catch (e) { toast.error("Erro ao gerar"); }
  };

  const validateHolerite = async (id) => {
    try {
      const { data } = await api.post(`/company/holerite/${id}/validate`);
      if (data.holerite.email_status === "enviado") toast.success(data.message);
      else if (data.holerite.email_status === "pendente") toast.warning(data.message, { duration: 8000 });
      else toast.error(data.message);
      loadHolerites();
    } catch (e) { toast.error(e.response?.data?.detail || "Erro ao validar"); }
  };

  const onCsvFile = (file) => {
    const reader = new FileReader();
    reader.onload = () => runReconcile(reader.result);
    reader.readAsText(file);
  };

  const runReconcile = async (csv) => {
    if (!recRef) return toast.error("Informe a competência (ex.: 06/2026)");
    if (!csv || !csv.trim()) return toast.error("Selecione um CSV da contabilidade");
    setRecLoading(true);
    try {
      const { data } = await api.post("/company/payroll/reconcile", { reference: recRef, csv });
      setRecRows(data);
      toast.success(`Conferência: ${data.divergences} divergência(s) em ${data.count} registro(s)`);
    } catch (e) { toast.error(e.response?.data?.detail || "Erro na conferência"); }
    finally { setRecLoading(false); }
  };

  return (
    <div className="grid gap-5 lg:grid-cols-2" data-testid="employees-tab">
      <Card>
        <h3 className="font-display font-bold text-[#173B67] mb-3 flex items-center gap-2"><UserPlus className="h-5 w-5" /> Adicionar funcionário</h3>
        <div className="grid gap-3">
          <Input data-testid="emp-name" placeholder="Nome" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          <Input data-testid="emp-email" placeholder="E-mail" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
          <div className="grid grid-cols-2 gap-3">
            <Input placeholder="Cargo" value={form.position} onChange={(e) => setForm({ ...form, position: e.target.value })} />
            <select data-testid="emp-dept" className="rounded-xl border border-slate-200 px-3 py-2.5 text-sm" value={form.department_id} onChange={(e) => setForm({ ...form, department_id: e.target.value })}>
              <option value="">Setor (opcional)</option>
              {depts.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
            </select>
            <select data-testid="emp-contract" className="rounded-xl border border-slate-200 px-3 py-2.5 text-sm" value={form.contract_type} onChange={(e) => setForm({ ...form, contract_type: e.target.value })}>
              {["CLT", "PJ", "Estagio", "Temporario"].map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
            <div><label className="text-xs text-[#667085]">Fim da experiência</label><Input type="date" value={form.experience_end_date} onChange={(e) => setForm({ ...form, experience_end_date: e.target.value })} /></div>
            <div><label className="text-xs text-[#667085]">Aniversário</label><Input data-testid="emp-birthday" type="date" value={form.birthday} onChange={(e) => setForm({ ...form, birthday: e.target.value })} /></div>
          </div>
          <Btn data-testid="emp-add" onClick={add} variant="accent">Adicionar</Btn>
        </div>

        <h3 className="font-display font-bold text-[#173B67] mt-6 mb-3 flex items-center gap-2"><FileText className="h-5 w-5" /> Gerar holerite / 13º / Férias</h3>
        <div className="grid gap-3">
          <select data-testid="hol-emp" className="rounded-xl border border-slate-200 px-3 py-2.5 text-sm" value={holForm.employee_id} onChange={(e) => setHolForm({ ...holForm, employee_id: e.target.value })}>
            <option value="">Selecione o funcionário</option>
            {emps.filter((e) => e.status !== "desligado").map((e2) => <option key={e2.id} value={e2.id}>{e2.name}</option>)}
          </select>
          <div className="grid grid-cols-2 gap-3">
            <select data-testid="hol-tipo" className="rounded-xl border border-slate-200 px-3 py-2.5 text-sm" value={holForm.tipo} onChange={(e) => setHolForm({ ...holForm, tipo: e.target.value })}>
              <option value="mensal">Mensal</option>
              <option value="decimo">13º salário</option>
              <option value="ferias">Férias</option>
            </select>
            <Input placeholder="Salário bruto" type="number" value={holForm.gross} onChange={(e) => setHolForm({ ...holForm, gross: e.target.value })} />
            {holForm.tipo === "mensal" && <Input placeholder="Ref (06/2026)" value={holForm.reference} onChange={(e) => setHolForm({ ...holForm, reference: e.target.value })} />}
            {holForm.tipo === "mensal" && <Input placeholder="Outros descontos" type="number" value={holForm.other_deductions} onChange={(e) => setHolForm({ ...holForm, other_deductions: e.target.value })} />}
            {holForm.tipo === "ferias" && <Input placeholder="Dias de férias" type="number" value={holForm.days} onChange={(e) => setHolForm({ ...holForm, days: e.target.value })} />}
          </div>
          <Btn data-testid="hol-create" onClick={createHolerite}>Calcular e gerar</Btn>
        </div>
      </Card>

      <Card>
        <h3 className="font-display font-bold text-[#173B67] mb-3">Equipe ({emps.filter((e) => e.status !== "desligado").length} ativos)</h3>
        {emps.length === 0 && <p className="text-sm text-[#667085]">Nenhum funcionário cadastrado.</p>}
        <div className="space-y-2">
          {emps.map((e2) => (
            <div key={e2.id} className="flex items-center justify-between rounded-xl border border-slate-200 px-3 py-2">
              <div>
                <p className="font-semibold text-[#173B67] text-sm">{e2.name} <span className="text-xs font-normal text-[#667085]">· {e2.contract_type}</span></p>
                <p className="text-xs text-[#667085]">{e2.department_name || "sem setor"} · {e2.position || "—"}</p>
              </div>
              <div className="flex items-center gap-2">
                {e2.status === "desligado" ? (
                  <span className="text-xs rounded-full bg-[#E9826E]/10 text-[#E9826E] px-2 py-0.5 font-semibold">desligado</span>
                ) : (
                  <>
                    <button data-testid={`contract-${e2.id}`} onClick={() => genContract(e2)} className="text-xs inline-flex items-center gap-1 text-[#2C75B9] hover:underline font-semibold">
                      <FileText className="h-3.5 w-3.5" /> Contrato
                    </button>
                    <button data-testid={`terminate-${e2.id}`} onClick={() => terminate(e2.id)} className="text-xs inline-flex items-center gap-1 text-[#E9826E] hover:underline font-semibold">
                      <UserMinus className="h-3.5 w-3.5" /> Desligar
                    </button>
                  </>
                )}
              </div>
            </div>
          ))}
        </div>
      </Card>

      <Card data-testid="company-contracts-card" className="lg:col-span-2">
        <h3 className="font-display font-bold text-[#173B67] mb-3 flex items-center gap-2"><ShieldCheck className="h-5 w-5 text-[#20B486]" /> Contratos & Assinatura Certificada</h3>
        {contracts.length === 0 && <p className="text-sm text-[#667085]">Nenhum contrato gerado ainda. Use o botão "Contrato" ao lado de cada funcionário.</p>}
        <div className="space-y-2">
          {contracts.map((c) => (
            <div key={c.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 px-3 py-2">
              <div>
                <p className="font-semibold text-[#173B67] text-sm">{c.title}</p>
                <p className="text-xs text-[#667085]">{c.employee_name} · {c.contract_type} · {(c.salary || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" })}</p>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-xs rounded-full px-2 py-0.5 font-semibold" style={{ backgroundColor: c.status === "assinado" ? "#20B48620" : "#7257C720", color: c.status === "assinado" ? "#20B486" : "#7257C7" }}>
                  {c.status === "assinado" ? (c.signature?.provider === "zapsign" ? "assinado (certificado)" : "assinado") : c.certified ? "aguardando ZapSign" : "aguardando assinatura"}
                </span>
                {c.status !== "assinado" && !c.certified && (
                  <button data-testid={`certified-send-${c.id}`} onClick={() => sendCertified(c.id)} className="text-xs inline-flex items-center gap-1 text-[#20B486] hover:underline font-semibold">
                    <ShieldCheck className="h-3.5 w-3.5" /> Assinatura certificada
                  </button>
                )}
                {c.certified && c.status !== "assinado" && (
                  <button data-testid={`certified-refresh-${c.id}`} onClick={() => refreshCertified(c.id)} className="text-xs inline-flex items-center gap-1 text-[#2C75B9] hover:underline font-semibold">
                    <RefreshCw className="h-3.5 w-3.5" /> Atualizar
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      </Card>

      <Card data-testid="payroll-validation-card" className="lg:col-span-2">
        <h3 className="font-display font-bold text-[#173B67] mb-3 flex items-center gap-2"><MailCheck className="h-5 w-5 text-[#20B486]" /> Folha do mês — validação & envio do recibo</h3>
        {holerites.length === 0 && <p className="text-sm text-[#667085]">Nenhuma folha gerada ainda. Gere um holerite acima.</p>}
        <div className="space-y-2">
          {holerites.map((h) => (
            <div key={h.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 px-3 py-2">
              <div>
                <p className="font-semibold text-[#173B67] text-sm">{h.employee_name || "Funcionário"} · {h.type === "decimo" ? "13º" : h.type === "ferias" ? "Férias" : "Holerite"} {h.reference}</p>
                <p className="text-xs text-[#667085]">Líquido {(h.net || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" })}</p>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-xs rounded-full px-2 py-0.5 font-semibold" style={{ backgroundColor: h.status === "validada" ? "#20B48620" : "#F59E0B20", color: h.status === "validada" ? "#20B486" : "#B45309" }}>
                  {h.status === "validada" ? "validada" : "rascunho"}
                </span>
                {h.status === "validada" && (
                  <span className="text-xs rounded-full px-2 py-0.5 font-semibold" style={{ backgroundColor: h.email_status === "enviado" ? "#20B48620" : "#64748b20", color: h.email_status === "enviado" ? "#20B486" : "#64748b" }}>
                    e-mail: {h.email_status || "—"}
                  </span>
                )}
                {h.status !== "validada" ? (
                  <button data-testid={`validate-holerite-${h.id}`} onClick={() => validateHolerite(h.id)} className="text-xs inline-flex items-center gap-1 text-[#20B486] hover:underline font-semibold">
                    <MailCheck className="h-3.5 w-3.5" /> Validar e enviar
                  </button>
                ) : (
                  <button data-testid={`revalidate-holerite-${h.id}`} onClick={() => validateHolerite(h.id)} className="text-xs inline-flex items-center gap-1 text-[#2C75B9] hover:underline font-semibold">
                    <RefreshCw className="h-3.5 w-3.5" /> Reenviar
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      </Card>

      <Card data-testid="reconcile-card" className="lg:col-span-2">
        <h3 className="font-display font-bold text-[#173B67] mb-1 flex items-center gap-2"><ClipboardCheck className="h-5 w-5 text-[#7257C7]" /> Conferência folha × contabilidade</h3>
        <p className="text-xs text-[#667085] mb-3">Importe o CSV da contabilidade (colunas: <code>email, inss, irrf, fgts, liquido</code>) para conferir automaticamente contra o cálculo do sistema.</p>
        <div className="flex flex-wrap items-center gap-3">
          <Input data-testid="reconcile-ref" placeholder="Competência (06/2026)" value={recRef} onChange={(e) => setRecRef(e.target.value)} className="max-w-[180px]" />
          <label className="inline-flex items-center gap-2 cursor-pointer rounded-xl bg-[#7257C7] text-white px-4 py-2.5 text-sm font-semibold hover:opacity-90" data-testid="reconcile-upload">
            <Upload className="h-4 w-4" /> {recLoading ? "Conferindo..." : "Importar CSV e conferir"}
            <input type="file" accept=".csv,text/csv" className="hidden" onChange={(e) => e.target.files[0] && onCsvFile(e.target.files[0])} />
          </label>
        </div>
        {recRows && (
          <div className="mt-4 overflow-x-auto" data-testid="reconcile-results">
            <p className="text-sm mb-2 font-semibold" style={{ color: recRows.divergences > 0 ? "#dc2626" : "#20B486" }}>
              {recRows.divergences > 0 ? `${recRows.divergences} divergência(s) encontrada(s)` : "Tudo conferido: sem divergências"}
            </p>
            <table className="w-full text-xs">
              <thead>
                <tr className="text-left text-[#667085] border-b border-slate-200">
                  <th className="py-2 pr-3">Funcionário</th>
                  {["INSS", "IRRF", "FGTS", "Líquido"].map((c) => <th key={c} className="py-2 px-2">{c} (sistema × contábil)</th>)}
                </tr>
              </thead>
              <tbody>
                {recRows.rows.map((r) => (
                  <tr key={r.employee} className="border-b border-slate-100">
                    <td className="py-2 pr-3 font-medium text-[#173B67]">{r.employee}{!r.matched && <span className="ml-1 text-[#dc2626]">(sem holerite)</span>}</td>
                    {r.matched ? ["inss", "irrf", "fgts", "net"].map((k) => (
                      <td key={k} className="py-2 px-2" style={{ color: r.fields[k].ok ? "#334155" : "#dc2626", fontWeight: r.fields[k].ok ? 400 : 700 }}>
                        {r.fields[k].system.toLocaleString("pt-BR", { minimumFractionDigits: 2 })} × {r.fields[k].accounting.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}
                        {!r.fields[k].ok && <span className="block text-[10px]">Δ {r.fields[k].diff > 0 ? "+" : ""}{r.fields[k].diff.toFixed(2)}</span>}
                      </td>
                    )) : <td colSpan={4} className="py-2 px-2 text-[#dc2626]">{r.message}</td>}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}

const DEPT_COLORS = ["#173B67", "#2C75B9", "#20B486", "#7257C7", "#E9826E", "#667085"];

function DevelopmentTab() {
  const [emps, setEmps] = useState([]);
  const [cycles, setCycles] = useState([]);
  const [tracks, setTracks] = useState([]);
  const [ev, setEv] = useState({ employee_id: "", competencies: "", evaluator_ids: [], include_self: true });
  const [tr, setTr] = useState({ role: "", steps: "" });

  const load = useCallback(() => {
    api.get("/evaluations/company").then((r) => setCycles(r.data.evaluations));
    api.get("/career-tracks").then((r) => setTracks(r.data.tracks));
  }, []);
  useEffect(() => {
    api.get("/company/employees").then((r) => setEmps(r.data.employees.filter((e) => e.status !== "desligado")));
    load();
  }, [load]);

  const toggleEvaluator = (id) => setEv((s) => ({ ...s, evaluator_ids: s.evaluator_ids.includes(id) ? s.evaluator_ids.filter((x) => x !== id) : [...s.evaluator_ids, id] }));

  const createEval = async () => {
    if (!ev.employee_id || !ev.competencies.trim()) return toast.error("Selecione o avaliado e as competências");
    try {
      await api.post("/evaluations", { employee_id: ev.employee_id, competencies: listFromCsv(ev.competencies),
        evaluator_ids: ev.evaluator_ids, include_self: ev.include_self });
      toast.success("Ciclo de avaliação 360 criado");
      setEv({ employee_id: "", competencies: "", evaluator_ids: [], include_self: true });
      load();
    } catch (e) { toast.error(e.response?.data?.detail || "Erro"); }
  };

  const createTrack = async () => {
    if (!tr.role.trim() || !tr.steps.trim()) return toast.error("Informe cargo e etapas");
    const steps = tr.steps.split("\n").map((l) => l.trim()).filter(Boolean).map((l) => {
      const [title, comps, desc] = l.split("::").map((x) => (x || "").trim());
      return { title: title || l, competencies: comps ? listFromCsv(comps) : [], description: desc || "" };
    });
    try {
      await api.post("/career-tracks", { role: tr.role, steps });
      toast.success("Trilha de carreira criada");
      setTr({ role: "", steps: "" });
      load();
    } catch (e) { toast.error("Erro"); }
  };

  return (
    <div className="grid gap-5 lg:grid-cols-2" data-testid="development-tab">
      <Card>
        <h3 className="font-display font-bold text-[#173B67] mb-3 flex items-center gap-2"><Star className="h-5 w-5 text-[#7257C7]" /> Nova Avaliação 360</h3>
        <div className="grid gap-3">
          <select data-testid="eval-employee" className="rounded-xl border border-slate-200 px-3 py-2.5 text-sm" value={ev.employee_id} onChange={(e) => setEv({ ...ev, employee_id: e.target.value })}>
            <option value="">Colaborador avaliado</option>
            {emps.map((e2) => <option key={e2.id} value={e2.id}>{e2.name}</option>)}
          </select>
          <Input data-testid="eval-competencies" placeholder="Competências (vírgula): Comunicação, Liderança, Técnico" value={ev.competencies} onChange={(e) => setEv({ ...ev, competencies: e.target.value })} />
          <div>
            <p className="text-xs text-[#667085] mb-1">Avaliadores (pares/gestor)</p>
            <div className="flex flex-wrap gap-1.5 max-h-28 overflow-auto">
              {emps.map((e2) => (
                <button key={e2.id} onClick={() => toggleEvaluator(e2.id)} className={`rounded-full px-2.5 py-1 text-xs border ${ev.evaluator_ids.includes(e2.id) ? "bg-[#7257C7] text-white border-transparent" : "border-slate-200 text-[#667085]"}`}>{e2.name}</button>
              ))}
            </div>
          </div>
          <label className="text-sm text-[#263238] flex items-center gap-2"><input type="checkbox" checked={ev.include_self} onChange={(e) => setEv({ ...ev, include_self: e.target.checked })} /> Incluir autoavaliação</label>
          <Btn data-testid="eval-create" onClick={createEval} variant="purple">Criar ciclo</Btn>
        </div>
        <div className="mt-4 space-y-3">
          {cycles.map((c) => (
            <div key={c.id} className="rounded-xl border border-slate-200 p-3">
              <div className="flex justify-between"><span className="font-semibold text-[#173B67] text-sm">{c.employee_name}</span><span className="text-xs text-[#667085]">{c.result?.progress}</span></div>
              <div className="mt-1 flex flex-wrap gap-2 text-xs">
                {Object.entries(c.result?.averages || {}).map(([k, v]) => (
                  <span key={k} className="rounded bg-slate-100 px-2 py-0.5">{k}: <b>{v ?? "—"}</b></span>
                ))}
              </div>
              {c.result?.comments?.map((cm) => <p key={`${cm.by}-${cm.comment}`} className="mt-1 text-xs text-[#667085]">"{cm.comment}" — {cm.by} ({cm.relation})</p>)}
            </div>
          ))}
        </div>
      </Card>

      <Card>
        <h3 className="font-display font-bold text-[#173B67] mb-3 flex items-center gap-2"><Target className="h-5 w-5 text-[#20B486]" /> Trilha de Carreira</h3>
        <div className="grid gap-3">
          <Input data-testid="track-role" placeholder="Cargo (ex: Desenvolvedor)" value={tr.role} onChange={(e) => setTr({ ...tr, role: e.target.value })} />
          <Textarea data-testid="track-steps" rows={4} placeholder={"Uma etapa por linha:\nJúnior :: Git, Lógica :: Fundamentos\nPleno :: APIs, Testes :: Autonomia\nSênior :: Arquitetura, Mentoria :: Liderança técnica"} value={tr.steps} onChange={(e) => setTr({ ...tr, steps: e.target.value })} />
          <Btn data-testid="track-create" onClick={createTrack} variant="accent">Criar trilha</Btn>
        </div>
        <div className="mt-4 space-y-3">
          {tracks.map((t) => (
            <div key={t.id} className="rounded-xl border border-slate-200 p-3">
              <p className="font-semibold text-[#173B67] text-sm mb-2">{t.role}</p>
              <div className="space-y-1.5">
                {t.steps.map((s, i) => (
                  <div key={`${t.id}-${s.title}`} className="flex items-start gap-2 text-sm">
                    <span className="mt-0.5 h-5 w-5 shrink-0 rounded-full bg-[#20B486]/10 text-[#20B486] text-xs flex items-center justify-center font-bold">{i + 1}</span>
                    <div><span className="font-semibold text-[#263238]">{s.title}</span>{s.competencies?.length > 0 && <span className="text-xs text-[#667085]"> · {s.competencies.join(", ")}</span>}</div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}

function ManagementTab() {
  const [depts, setDepts] = useState([]);
  const [analytics, setAnalytics] = useState(null);
  const [alerts, setAlerts] = useState([]);
  const [birthdays, setBirthdays] = useState({ today: [], month: [] });
  const [vacations, setVacations] = useState([]);
  const [vacReqs, setVacReqs] = useState([]);
  const [form, setForm] = useState({ name: "", vacancy_budget: "" });
  const [deptFilter, setDeptFilter] = useState("");
  const [periodFilter, setPeriodFilter] = useState("0");

  const loadAnalytics = useCallback(() => {
    const params = {};
    if (deptFilter) params.department_id = deptFilter;
    if (periodFilter !== "0") params.period_days = periodFilter;
    api.get("/company/analytics", { params }).then((r) => setAnalytics(r.data));
  }, [deptFilter, periodFilter]);
  const load = useCallback(() => {
    api.get("/departments").then((r) => setDepts(r.data.departments));
    api.get("/company/experience-alerts").then((r) => setAlerts(r.data.alerts));
    api.get("/company/birthdays").then((r) => setBirthdays(r.data));
    api.get("/company/vacation-alerts").then((r) => setVacations(r.data.alerts));
    api.get("/company/vacations").then((r) => setVacReqs(r.data.vacations));
  }, []);
  useEffect(() => { load(); }, [load]);
  useEffect(() => { loadAnalytics(); /* refetch on filter change */ }, [loadAnalytics]);

  const decideVac = async (id, decision) => {
    try {
      await api.post(`/company/vacation/${id}/decision`, { decision });
      toast.success(`Férias ${decision}`);
      api.get("/company/vacations").then((r) => setVacReqs(r.data.vacations));
      api.get("/company/vacation-alerts").then((r) => setVacations(r.data.alerts));
    } catch (e) { toast.error("Erro"); }
  };

  const exportCsv = async () => {
    const params = { responseType: "blob", params: {} };
    if (deptFilter) params.params.department_id = deptFilter;
    if (periodFilter !== "0") params.params.period_days = periodFilter;
    const res = await api.get("/company/analytics/export", params);
    const url = URL.createObjectURL(new Blob([res.data]));
    const a = document.createElement("a");
    a.href = url; a.download = "nexo_dp_relatorio.csv"; a.click();
    URL.revokeObjectURL(url);
    toast.success("Relatório exportado (CSV)");
  };

  const addDept = async () => {
    if (!form.name) return toast.error("Nome do setor obrigatório");
    try {
      await api.post("/departments", { name: form.name, vacancy_budget: parseInt(form.vacancy_budget || 0) });
      toast.success("Setor criado");
      setForm({ name: "", vacancy_budget: "" });
      load();
    } catch (e) { toast.error("Erro"); }
  };

  const rows = analytics?.departments?.filter((r) => r.name !== "Sem setor") || [];
  const budgetData = rows.map((r) => ({ name: r.name, Usado: r.budget_used, Budget: r.budget }));
  const turnData = rows.map((r) => ({ name: r.name, turnover: r.turnover_rate }));

  return (
    <div className="grid gap-5" data-testid="management-tab">
      <div className="flex flex-wrap gap-3 items-center no-print">
        <span className="text-sm font-semibold text-[#173B67]">Filtros:</span>
        <select data-testid="filter-dept" className="rounded-xl border border-slate-200 px-3 py-2 text-sm bg-white" value={deptFilter} onChange={(e) => setDeptFilter(e.target.value)}>
          <option value="">Todos os setores</option>
          {depts.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
        </select>
        <select data-testid="filter-period" className="rounded-xl border border-slate-200 px-3 py-2 text-sm bg-white" value={periodFilter} onChange={(e) => setPeriodFilter(e.target.value)}>
          <option value="0">Todo o período</option>
          <option value="30">Últimos 30 dias</option>
          <option value="90">Últimos 90 dias</option>
          <option value="180">Últimos 180 dias</option>
          <option value="365">Últimos 12 meses</option>
        </select>
        <Btn data-testid="export-csv" onClick={exportCsv} variant="ghost" className="ml-auto"><FileText className="h-4 w-4" /> Exportar CSV</Btn>
        <Btn data-testid="export-pdf" onClick={() => window.print()} variant="ghost"><FileText className="h-4 w-4" /> Exportar PDF</Btn>
      </div>

      <div className="grid gap-4 md:grid-cols-4">
        <Card><p className="text-xs text-[#667085]">Colaboradores ativos</p><p className="font-display text-2xl font-extrabold text-[#173B67]">{analytics?.totals?.active_employees ?? "—"}</p></Card>
        <Card><p className="text-xs text-[#667085]">Vagas abertas</p><p className="font-display text-2xl font-extrabold text-[#2C75B9]">{analytics?.totals?.open_jobs ?? "—"}</p></Card>
        <Card><p className="text-xs text-[#667085]">Desligamentos</p><p className="font-display text-2xl font-extrabold text-[#E9826E]">{analytics?.totals?.terminations ?? "—"}</p></Card>
        <Card><p className="text-xs text-[#667085]">Turnover geral</p><p className="font-display text-2xl font-extrabold text-[#7257C7]">{analytics?.totals?.turnover_rate ?? 0}%</p></Card>
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <Card>
          <h3 className="font-display font-bold text-[#173B67] mb-2 flex items-center gap-2"><Target className="h-5 w-5" /> Budget de vagas por setor</h3>
          {budgetData.length === 0 ? <p className="text-sm text-[#667085]">Crie setores para ver o budget.</p> : (
            <ResponsiveContainer width="100%" height={220}>
              <BarChart data={budgetData}><XAxis dataKey="name" fontSize={11} /><YAxis fontSize={11} /><Tooltip />
                <Bar dataKey="Budget" fill="#E2E8F0" radius={[4,4,0,0]} /><Bar dataKey="Usado" fill="#2C75B9" radius={[4,4,0,0]} />
              </BarChart>
            </ResponsiveContainer>
          )}
        </Card>
        <Card>
          <h3 className="font-display font-bold text-[#173B67] mb-2 flex items-center gap-2"><TrendingDown className="h-5 w-5" /> Turnover por setor</h3>
          {turnData.length === 0 ? <p className="text-sm text-[#667085]">Sem dados ainda.</p> : (
            <ResponsiveContainer width="100%" height={220}>
              <BarChart data={turnData}><XAxis dataKey="name" fontSize={11} /><YAxis fontSize={11} /><Tooltip formatter={(v)=>`${v}%`} />
                <Bar dataKey="turnover" radius={[4,4,0,0]}>{turnData.map((d, i) => <Cell key={d.name} fill={DEPT_COLORS[i % DEPT_COLORS.length]} />)}</Bar>
              </BarChart>
            </ResponsiveContainer>
          )}
        </Card>
      </div>

      <div className="grid gap-5 lg:grid-cols-3">
        <Card>
          <h3 className="font-display font-bold text-[#173B67] mb-3 flex items-center gap-2"><Building2 className="h-5 w-5" /> Novo setor</h3>
          <div className="grid gap-3">
            <Input data-testid="dept-name" placeholder="Nome do setor" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
            <Input data-testid="dept-budget" type="number" placeholder="Budget de vagas" value={form.vacancy_budget} onChange={(e) => setForm({ ...form, vacancy_budget: e.target.value })} />
            <Btn data-testid="dept-add" onClick={addDept} variant="accent">Criar setor</Btn>
          </div>
          <div className="mt-4 space-y-1.5">
            {depts.map((d) => {
              const r = rows.find((x) => x.department_id === d.id);
              return <div key={d.id} className="flex justify-between text-sm"><span className="text-[#263238]">{d.name}</span><span className="text-[#667085]">{r ? `${r.budget_used}/${d.vacancy_budget}` : `0/${d.vacancy_budget}`}</span></div>;
            })}
          </div>
        </Card>
        <Card>
          <h3 className="font-display font-bold text-[#173B67] mb-2">Destaques</h3>
          <p className="text-sm text-[#263238]">Setor que mais contrata: <b className="text-[#20B486]">{analytics?.top_hiring?.name || "—"}</b> ({analytics?.top_hiring?.hires || 0})</p>
          <p className="text-sm text-[#263238] mt-2">Setor que mais desliga: <b className="text-[#E9826E]">{analytics?.top_firing?.name || "—"}</b> ({analytics?.top_firing?.terminations || 0})</p>
        </Card>
        <Card>
          <h3 className="font-display font-bold text-[#173B67] mb-2 flex items-center gap-2"><AlertTriangle className="h-5 w-5 text-[#E9826E]" /> Fim de experiência</h3>
          {alerts.length === 0 ? <p className="text-sm text-[#667085]">Nenhum aviso nos próximos 15 dias.</p> : (
            <div className="space-y-1.5">
              {alerts.map((a) => (
                <div key={a.id || a.name} className="text-sm flex justify-between">
                  <span className="text-[#263238]">{a.name}</span>
                  <span className={`font-semibold ${a.days_left < 0 ? "text-[#E9826E]" : "text-[#7257C7]"}`}>{a.days_left < 0 ? "vencido" : `${a.days_left}d`}</span>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <Card data-testid="birthdays-card">
          <h3 className="font-display font-bold text-[#173B67] mb-2 flex items-center gap-2"><Cake className="h-5 w-5 text-[#7257C7]" /> Aniversariantes</h3>
          {birthdays.today.length > 0 && (
            <div className="mb-3 rounded-xl bg-[#7257C7]/5 border border-[#7257C7]/20 p-3">
              <p className="text-xs font-semibold text-[#7257C7] mb-1">🎉 Hoje</p>
              {birthdays.today.map((b) => (
                <p key={b.id || b.name} className="text-sm text-[#263238]">{b.name} <span className="text-[#667085]">· {b.department_name || "sem setor"}</span></p>
              ))}
            </div>
          )}
          <p className="text-xs font-semibold text-[#667085] mb-1">Do mês</p>
          {birthdays.month.length === 0 ? <p className="text-sm text-[#667085]">Nenhum aniversariante neste mês.</p> : (
            <div className="space-y-1">
              {birthdays.month.map((b) => (
                <div key={b.id || `${b.name}-${b.day}`} className="text-sm flex justify-between">
                  <span className="text-[#263238]">{b.name}</span>
                  <span className="text-[#667085]">dia {String(b.day).padStart(2, "0")}</span>
                </div>
              ))}
            </div>
          )}
        </Card>

        <Card data-testid="vacation-card">
          <h3 className="font-display font-bold text-[#173B67] mb-2 flex items-center gap-2"><Plane className="h-5 w-5 text-[#2C75B9]" /> Férias próximas do vencimento</h3>
          {vacations.length === 0 ? <p className="text-sm text-[#667085]">Nenhuma férias próxima do vencimento.</p> : (
            <div className="space-y-1.5">
              {vacations.map((v) => (
                <div key={v.id || v.name} className="text-sm flex justify-between">
                  <span className="text-[#263238]">{v.name} <span className="text-[#667085]">· {v.department_name || "sem setor"}</span></span>
                  <span className={`font-semibold ${v.days_left < 0 ? "text-[#E9826E]" : v.days_left <= 30 ? "text-[#E9826E]" : "text-[#2C75B9]"}`}>
                    {v.days_left < 0 ? "vencida" : `${v.days_left}d`}
                  </span>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>

      <Card data-testid="vacation-requests-card">
        <h3 className="font-display font-bold text-[#173B67] mb-3 flex items-center gap-2"><Plane className="h-5 w-5 text-[#20B486]" /> Solicitações de férias</h3>
        {vacReqs.length === 0 ? <p className="text-sm text-[#667085]">Nenhuma solicitação.</p> : (
          <div className="space-y-2">
            {vacReqs.map((v, i) => (
              <div key={v.id} className="flex items-center justify-between rounded-xl border border-slate-200 px-3 py-2">
                <div className="text-sm">
                  <span className="font-semibold text-[#173B67]">{v.employee_name}</span>
                  <span className="text-[#667085]"> · {v.start_date} → {v.end_date} ({v.days} dias)</span>
                </div>
                {v.status === "pendente" ? (
                  <div className="flex gap-2">
                    <button data-testid={`vac-approve-${i}`} onClick={() => decideVac(v.id, "aprovado")} className="text-xs inline-flex items-center gap-1 text-[#20B486] font-semibold hover:underline"><Check className="h-3.5 w-3.5" /> Aprovar</button>
                    <button data-testid={`vac-reject-${i}`} onClick={() => decideVac(v.id, "rejeitado")} className="text-xs inline-flex items-center gap-1 text-[#E9826E] font-semibold hover:underline"><X className="h-3.5 w-3.5" /> Rejeitar</button>
                  </div>
                ) : (
                  <span className="text-xs rounded-full px-2 py-0.5 font-semibold" style={{ backgroundColor: v.status === "aprovado" ? "#20B48620" : "#E9826E20", color: v.status === "aprovado" ? "#20B486" : "#E9826E" }}>{v.status}</span>
                )}
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}

function AtestadosTab() {
  const [ats, setAts] = useState([]);
  const load = useCallback(() => api.get("/company/atestados").then((r) => setAts(r.data.atestados)), []);
  useEffect(() => { load(); }, [load]);

  const decide = async (id, decision, hours) => {
    try {
      await api.post(`/company/atestados/${id}/decision`, { decision, abono_hours: hours });
      toast.success(decision === "abonado" ? `Abonado ${hours || 0}h` : "Atestado rejeitado");
      load();
    } catch (e) { toast.error("Erro ao decidir"); }
  };

  return (
    <div className="space-y-3 max-w-3xl" data-testid="company-atestados-tab">
      {ats.length === 0 && <p className="text-sm text-[#667085]">Nenhum atestado recebido.</p>}
      {ats.map((a, i) => {
        const ai = a.ai_analysis || {};
        const suggested = ai.suggested_abono_hours || 0;
        return (
          <Card key={a.id} data-testid={`company-atestado-${i}`}>
            <div className="flex items-start justify-between gap-4">
              <div className="flex-1">
                <p className="font-semibold text-[#173B67]">{a.employee_name}</p>
                <p className="text-sm text-[#667085]">{a.start_date || "?"} → {a.end_date || "?"} · {a.reason || "—"}</p>
                {a.note && <p className="text-sm text-[#263238] mt-1">{a.note}</p>}
                {ai && !ai.error && (ai.days || ai.suggested_abono_hours || ai.recommendation) && (
                  <div className="mt-2 rounded-xl bg-[#7257C7]/5 border border-[#7257C7]/20 p-3">
                    <p className="text-xs font-semibold text-[#7257C7] flex items-center gap-1.5"><Sparkles className="h-3.5 w-3.5" /> Leitura da IA</p>
                    <p className="text-sm text-[#263238] mt-0.5">
                      {ai.days ? `${ai.days} dia(s)` : ""} · abono sugerido <b>{suggested}h</b>
                      {ai.confidence != null && <span className="text-[#667085]"> · confiança {ai.confidence}%</span>}
                    </p>
                    {ai.recommendation && <p className="text-sm text-[#263238] mt-0.5">{ai.recommendation}</p>}
                  </div>
                )}
              </div>
              <span className="text-xs rounded-full px-2 py-1 font-semibold whitespace-nowrap"
                style={{ backgroundColor: a.status === "abonado" ? "#20B48620" : a.status === "rejeitado" ? "#E9826E20" : "#7257C720",
                         color: a.status === "abonado" ? "#20B486" : a.status === "rejeitado" ? "#E9826E" : "#7257C7" }}>
                {a.status}{a.abono_hours ? ` · ${a.abono_hours}h` : ""}
              </span>
            </div>
            {a.status === "em_analise" && (
              <div className="mt-3 flex gap-2">
                <Btn data-testid={`atestado-approve-${i}`} onClick={() => decide(a.id, "abonado", suggested)} variant="accent">
                  <Check className="h-4 w-4" /> Abonar {suggested ? `${suggested}h` : ""}
                </Btn>
                <Btn data-testid={`atestado-reject-${i}`} onClick={() => decide(a.id, "rejeitado")} variant="ghost">
                  <X className="h-4 w-4" /> Rejeitar
                </Btn>
              </div>
            )}
          </Card>
        );
      })}
    </div>
  );
}

const PLAN_META = { basico: "Básico", intermediario: "Intermediário", avancado: "Avançado" };

function BenefitsTab() {
  const [providers, setProviders] = useState([]);
  const [emps, setEmps] = useState([]);
  const [cards, setCards] = useState([]);
  const [orders, setOrders] = useState([]);
  const [apiKey, setApiKey] = useState("");
  const [f, setF] = useState({ employee_id: "", provider: "caju", cats: {}, copart: "" });
  const [loading, setLoading] = useState(false);

  const load = useCallback(() => {
    api.get("/benefits/company").then((r) => setCards(r.data.cards));
    api.get("/benefits/orders").then((r) => setOrders(r.data.orders));
  }, []);
  useEffect(() => {
    api.get("/benefits/providers").then((r) => setProviders(r.data.providers));
    api.get("/company/employees").then((r) => setEmps(r.data.employees));
    load();
  }, [load]);

  const selProvider = providers.find((p) => p.id === f.provider);

  const assign = async () => {
    if (!f.employee_id) return toast.error("Selecione o funcionário");
    const categories = Object.fromEntries(Object.entries(f.cats).filter(([, v]) => Number(v) > 0).map(([k, v]) => [k, Number(v)]));
    if (!Object.keys(categories).length) return toast.error("Informe ao menos um valor");
    try {
      await api.post("/benefits/assign", { employee_id: f.employee_id, provider: f.provider, categories, coparticipation_pct: Number(f.copart || 0) });
      toast.success("Benefício atribuído");
      setF({ ...f, cats: {}, copart: "" });
      load();
    } catch (e) { toast.error(e.response?.data?.detail || "Erro"); }
  };

  const recharge = async () => {
    setLoading(true);
    try {
      const { data } = await api.post("/benefits/recharge", {});
      toast.success(`${data.message} · Total R$ ${data.total}`);
      load();
    } catch (e) { toast.error(e.response?.data?.detail || "Erro"); }
    finally { setLoading(false); }
  };

  const genKey = async () => {
    const { data } = await api.post("/benefits/api-key");
    setApiKey(data.api_key);
    toast.success("Chave de API gerada");
  };

  return (
    <div className="grid gap-5 lg:grid-cols-2" data-testid="benefits-tab">
      <Card>
        <h3 className="font-display font-bold text-[#173B67] mb-3 flex items-center gap-2"><CreditCard className="h-5 w-5" /> Atribuir benefício</h3>
        <div className="grid gap-3">
          <select data-testid="benefit-employee" className="rounded-xl border border-slate-200 px-3 py-2.5 text-sm" value={f.employee_id} onChange={(e) => setF({ ...f, employee_id: e.target.value })}>
            <option value="">Selecione o funcionário</option>
            {emps.map((e2) => <option key={e2.id} value={e2.id}>{e2.name}</option>)}
          </select>
          <div className="flex flex-wrap gap-2" data-testid="benefit-provider-selector">
            {providers.map((p) => (
              <button key={p.id} data-testid={`provider-${p.id}`} onClick={() => setF({ ...f, provider: p.id, cats: {} })}
                className={`rounded-full px-3 py-1.5 text-sm font-medium border ${f.provider === p.id ? "text-white border-transparent" : "text-[#667085] border-slate-200"}`}
                style={f.provider === p.id ? { backgroundColor: p.color } : {}}>
                {p.name} <span className="text-[10px] opacity-80">{p.mode === "live" ? "live" : "sandbox"}</span>
              </button>
            ))}
          </div>
          <div className="grid grid-cols-2 gap-2">
            {(selProvider?.categories || []).map((c) => (
              <div key={c}>
                <label className="text-xs text-[#667085]">{c} (R$/mês)</label>
                <Input data-testid={`benefit-cat-${c}`} type="number" value={f.cats[c] || ""} onChange={(e) => setF({ ...f, cats: { ...f.cats, [c]: e.target.value } })} />
              </div>
            ))}
          </div>
          <div>
            <label className="text-xs text-[#667085]">Coparticipação do funcionário (%) — descontada na folha mensal (não incide sobre VT)</label>
            <Input data-testid="benefit-copart" type="number" placeholder="0" value={f.copart} onChange={(e) => setF({ ...f, copart: e.target.value })} />
          </div>
          <Btn data-testid="benefit-assign" onClick={assign} variant="accent">Atribuir cartão</Btn>
        </div>

        <div className="mt-5 border-t border-slate-100 pt-4">
          <h4 className="font-semibold text-[#173B67] text-sm mb-2">API para sistemas externos (contábil)</h4>
          <Btn data-testid="benefit-apikey" onClick={genKey} variant="ghost">Gerar chave de API</Btn>
          {apiKey && (
            <div className="mt-2 text-xs bg-slate-50 rounded-lg p-2 break-all font-mono" data-testid="benefit-apikey-value">
              {apiKey}
              <p className="mt-1 font-sans text-[#667085]">GET /api/partner/benefits?employee_email=... · header X-API-Key</p>
            </div>
          )}
        </div>
      </Card>

      <Card>
        <div className="flex items-center justify-between mb-3">
          <h3 className="font-display font-bold text-[#173B67]">Cartões ({cards.length})</h3>
          <Btn data-testid="benefit-recharge-all" onClick={recharge} disabled={loading || !cards.length} variant="purple">
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <CreditCard className="h-4 w-4" />} Recarregar todos
          </Btn>
        </div>
        {cards.length === 0 && <p className="text-sm text-[#667085]">Nenhum cartão atribuído.</p>}
        <div className="space-y-2">
          {cards.map((c) => {
            const p = providers.find((x) => x.id === c.provider) || {};
            return (
              <div key={c.id || c.card_number_masked} className="rounded-xl border border-slate-200 p-3">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-[#173B67] text-sm">{c.employee_name}</span>
                  <span className="text-xs font-semibold px-2 py-0.5 rounded-full text-white" style={{ backgroundColor: p.color || "#173B67" }}>{p.name || c.provider}</span>
                </div>
                <p className="text-xs text-[#667085] font-mono mt-0.5">{c.card_number_masked}</p>
                <div className="mt-1 flex flex-wrap gap-2 text-xs">
                  {Object.entries(c.balances || {}).map(([k, v]) => (
                    <span key={k} className="rounded bg-slate-100 px-2 py-0.5">{k}: <b>R$ {Number(v).toFixed(2)}</b></span>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
        {orders.length > 0 && (
          <p className="mt-3 text-xs text-[#667085]">{orders.length} recarga(s) · última R$ {orders[0].total}</p>
        )}
      </Card>
    </div>
  );
}

const ASO_LABELS = { admissional: "Admissional", periodico: "Periódico", demissional: "Demissional", retorno: "Retorno ao trabalho", mudanca_funcao: "Mudança de função" };

function ASOAdminTab() {
  const [exams, setExams] = useState([]);
  const load = useCallback(() => api.get("/company/aso").then((r) => setExams(r.data.exams)).catch(() => {}), []);
  useEffect(() => { load(); }, [load]);

  const setResult = async (id, result) => {
    try {
      await api.post(`/company/aso/${id}/result`, { status: "realizado", result });
      toast.success(`Resultado registrado: ${result.replace("_", " ")}`);
      load();
    } catch (e) { toast.error("Erro ao registrar resultado"); }
  };
  const cancelExam = async (id) => {
    try {
      await api.post(`/company/aso/${id}/result`, { status: "cancelado", result: "" });
      toast.success("Exame cancelado");
      load();
    } catch (e) { toast.error("Erro ao cancelar"); }
  };
  const baixar = async (id) => {
    try { await downloadFile(`/aso/${id}/pdf`, `guia_aso_${id.slice(0, 8)}.pdf`); }
    catch (e) { toast.error("Erro ao baixar a guia"); }
  };

  const fmtDate = (iso) => { try { return new Date(iso).toLocaleString("pt-BR"); } catch { return iso; } };
  const stColor = (s) => (s === "realizado" ? "#20B486" : s === "cancelado" ? "#E9826E" : "#7257C7");

  return (
    <div className="max-w-4xl space-y-3" data-testid="aso-admin-tab">
      <p className="text-sm text-[#667085]">Exames ocupacionais (ASO) agendados. Registre o resultado quando o colaborador realizar o exame. Agende novos exames no painel de candidaturas (aba Vagas &amp; IA).</p>
      {exams.length === 0 && <p className="text-sm text-[#667085]">Nenhum exame ASO agendado ainda.</p>}
      {exams.map((e) => (
        <Card key={e.id} data-testid={`aso-admin-${e.id}`}>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h3 className="font-display font-bold text-[#173B67] flex items-center gap-2"><Stethoscope className="h-5 w-5 text-[#7257C7]" /> {e.person_name} — ASO {ASO_LABELS[e.exam_type] || e.exam_type}</h3>
              <p className="text-sm text-[#263238] mt-1 flex items-center gap-1.5"><CalendarClock className="h-4 w-4 text-[#2C75B9]" /> {fmtDate(e.scheduled_at)}</p>
              <p className="text-sm text-[#667085]">{e.clinic_name}{e.clinic_address ? ` · ${e.clinic_address}` : ""}</p>
              {e.result && <p className="text-sm mt-1 font-semibold" style={{ color: stColor(e.status) }}>Resultado: {e.result.replace("_", " ")}</p>}
            </div>
            <span className="text-xs rounded-full px-2 py-0.5 font-semibold whitespace-nowrap" style={{ backgroundColor: `${stColor(e.status)}20`, color: stColor(e.status) }}>{e.status}</span>
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <Btn data-testid={`aso-guia-${e.id}`} onClick={() => baixar(e.id)} variant="ghost" className="!py-1.5"><Download className="h-4 w-4" /> Guia</Btn>
            {e.status === "agendado" && (
              <>
                <button data-testid={`aso-apto-${e.id}`} onClick={() => setResult(e.id, "apto")} className="text-xs inline-flex items-center gap-1 text-[#20B486] font-semibold hover:underline"><Check className="h-3.5 w-3.5" /> Apto</button>
                <button data-testid={`aso-restricao-${e.id}`} onClick={() => setResult(e.id, "apto_com_restricao")} className="text-xs inline-flex items-center gap-1 text-[#2C75B9] font-semibold hover:underline">Apto c/ restrição</button>
                <button data-testid={`aso-inapto-${e.id}`} onClick={() => setResult(e.id, "inapto")} className="text-xs inline-flex items-center gap-1 text-[#E9826E] font-semibold hover:underline"><X className="h-3.5 w-3.5" /> Inapto</button>
                <button data-testid={`aso-cancel-${e.id}`} onClick={() => cancelExam(e.id)} className="text-xs inline-flex items-center gap-1 text-[#667085] font-semibold hover:underline">Cancelar</button>
              </>
            )}
          </div>
        </Card>
      ))}
    </div>
  );
}

export default function CompanyModule() {
  const [tab, setTab] = useState("jobs");
  const { user } = useAuth();
  const active = user?.plan_status === "active";
  const badge = (
    <span data-testid="plan-badge" className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ${
      active ? "bg-[#20B486]/10 text-[#20B486]" : "bg-slate-100 text-[#667085]"}`}>
      <Crown className="h-3.5 w-3.5" /> {active ? `Plano ${PLAN_META[user.plan] || user.plan}` : "Sem plano ativo"}
    </span>
  );
  return (
    <ModuleShell title="Painel da Empresa" tabs={TABS} active={tab} onTab={setTab} right={badge}>
      {tab === "jobs" && <JobsTab />}
      {tab === "pool" && <PoolTab />}
      {tab === "employees" && <EmployeesTab />}
      {tab === "gestao" && <ManagementTab />}
      {tab === "dev" && <DevelopmentTab />}
      {tab === "benefits" && <BenefitsTab />}
      {tab === "atestados" && <AtestadosTab />}
      {tab === "exames" && <ASOAdminTab />}
      {tab === "feed" && <Feed canPost={true} />}
    </ModuleShell>
  );
}
