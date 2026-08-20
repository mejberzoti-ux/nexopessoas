import { useEffect, useState } from "react";
import { api, listFromCsv, linesToList } from "@/lib/api";
import ModuleShell, { Card, Btn, Input, Textarea } from "@/components/ModuleShell";
import { toast } from "sonner";
import { Save, MapPin, Briefcase, Check, Loader2, Sparkles } from "lucide-react";

const TABS = [
  { id: "resume", label: "Meu Currículo" },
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
      {tab === "resume" ? <ResumeTab /> : <JobsTab />}
    </ModuleShell>
  );
}
