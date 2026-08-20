import { useEffect, useState } from "react";
import { api, brl } from "@/lib/api";
import ModuleShell, { Card, Btn, Input, Textarea } from "@/components/ModuleShell";
import Feed from "@/components/Feed";
import { toast } from "sonner";
import { MapPin, Clock, LogIn, LogOut, Coffee, FileText, Stethoscope, Loader2 } from "lucide-react";

const TABS = [
  { id: "ponto", label: "Ponto" },
  { id: "holerite", label: "Holerite" },
  { id: "atestado", label: "Atestado" },
  { id: "feed", label: "Feed" },
];

function PontoTab() {
  const [records, setRecords] = useState([]);
  const [loading, setLoading] = useState(false);
  const load = () => api.get("/ponto/me").then((r) => setRecords(r.data.records));
  useEffect(() => { load(); }, []);

  const register = (type) => {
    setLoading(true);
    const send = (lat, lng, address) => {
      api.post("/ponto", { type, lat, lng, address })
        .then(() => { toast.success(`Ponto (${type}) registrado`); load(); })
        .catch(() => toast.error("Erro ao registrar"))
        .finally(() => setLoading(false));
    };
    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (pos) => send(pos.coords.latitude, pos.coords.longitude, "Localização capturada"),
        () => { toast.warning("Sem permissão de localização — registrando sem GPS"); send(null, null, ""); },
        { timeout: 8000 }
      );
    } else send(null, null, "");
  };

  const ACTIONS = [
    { type: "entrada", label: "Entrada", icon: LogIn, variant: "accent" },
    { type: "intervalo", label: "Intervalo", icon: Coffee, variant: "ghost" },
    { type: "saida", label: "Saída", icon: LogOut, variant: "primary" },
  ];

  return (
    <div className="max-w-2xl" data-testid="ponto-tab">
      <Card className="mb-5">
        <div className="flex items-center gap-2 mb-1 text-[#667085] text-sm">
          <MapPin className="h-4 w-4" /> Reconhecimento facial chega no próximo módulo · GPS ativo
        </div>
        <h3 className="font-display font-bold text-[#173B67] mb-4">Registrar ponto</h3>
        <div className="grid grid-cols-3 gap-3">
          {ACTIONS.map((a) => (
            <Btn key={a.type} data-testid={`ponto-${a.type}`} onClick={() => register(a.type)} disabled={loading} variant={a.variant}>
              {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <a.icon className="h-4 w-4" />} {a.label}
            </Btn>
          ))}
        </div>
      </Card>

      <Card>
        <h3 className="font-display font-bold text-[#173B67] mb-3">Meus registros</h3>
        {records.length === 0 && <p className="text-sm text-[#667085]">Nenhum registro ainda.</p>}
        <div className="space-y-2">
          {records.map((r, i) => (
            <div key={i} className="flex items-center justify-between rounded-xl border border-slate-200 px-3 py-2 text-sm">
              <span className="inline-flex items-center gap-2 font-semibold text-[#173B67] capitalize">
                <Clock className="h-4 w-4 text-[#2C75B9]" /> {r.type}
              </span>
              <span className="text-[#667085]">{new Date(r.timestamp).toLocaleString("pt-BR")}</span>
              <span className="text-xs text-[#667085]">{r.lat ? `${r.lat.toFixed(3)}, ${r.lng.toFixed(3)}` : "sem GPS"}</span>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}

function HoleriteTab() {
  const [hols, setHols] = useState([]);
  useEffect(() => { api.get("/holerite/me").then((r) => setHols(r.data.holerites)); }, []);
  return (
    <div className="max-w-2xl space-y-3" data-testid="holerite-tab">
      {hols.length === 0 && <p className="text-sm text-[#667085]">Nenhum holerite disponível.</p>}
      {hols.map((h, i) => (
        <Card key={i}>
          <div className="flex items-center justify-between">
            <h3 className="font-display font-bold text-[#173B67] flex items-center gap-2"><FileText className="h-5 w-5" /> Holerite {h.reference}</h3>
            <span className="font-display font-extrabold text-[#20B486]">{brl(h.net)}</span>
          </div>
          <div className="mt-2 grid grid-cols-3 text-sm">
            <div><span className="text-[#667085]">Bruto</span><p className="font-semibold">{brl(h.gross)}</p></div>
            <div><span className="text-[#667085]">Descontos</span><p className="font-semibold text-[#E9826E]">-{brl(h.deductions)}</p></div>
            <div><span className="text-[#667085]">Líquido</span><p className="font-semibold text-[#20B486]">{brl(h.net)}</p></div>
          </div>
        </Card>
      ))}
    </div>
  );
}

function AtestadoTab() {
  const [ats, setAts] = useState([]);
  const [f, setF] = useState({ start_date: "", end_date: "", reason: "", note: "", image_url: "" });
  const load = () => api.get("/atestado/me").then((r) => setAts(r.data.atestados));
  useEffect(() => { load(); }, []);
  const submit = async () => {
    if (!f.start_date || !f.end_date) return toast.error("Informe as datas");
    try {
      await api.post("/atestado", f);
      toast.success("Atestado enviado para o RH");
      setF({ start_date: "", end_date: "", reason: "", note: "", image_url: "" });
      load();
    } catch (e) { toast.error("Erro ao enviar"); }
  };
  return (
    <div className="max-w-2xl grid gap-5" data-testid="atestado-tab">
      <Card>
        <h3 className="font-display font-bold text-[#173B67] mb-3 flex items-center gap-2"><Stethoscope className="h-5 w-5" /> Enviar atestado</h3>
        <div className="grid gap-3">
          <div className="grid grid-cols-2 gap-3">
            <div><label className="text-sm text-[#667085]">Início</label><Input data-testid="atestado-start" type="date" value={f.start_date} onChange={(e) => setF({ ...f, start_date: e.target.value })} /></div>
            <div><label className="text-sm text-[#667085]">Fim</label><Input data-testid="atestado-end" type="date" value={f.end_date} onChange={(e) => setF({ ...f, end_date: e.target.value })} /></div>
          </div>
          <Input placeholder="Motivo (ex: consulta médica)" value={f.reason} onChange={(e) => setF({ ...f, reason: e.target.value })} />
          <Textarea rows={2} placeholder="Observações" value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} />
          <Input placeholder="URL da foto do atestado (opcional)" value={f.image_url} onChange={(e) => setF({ ...f, image_url: e.target.value })} />
          <p className="text-xs text-[#667085]">A validação do atestado por IA para abono automático de horas chega em uma próxima etapa.</p>
          <Btn data-testid="atestado-submit" onClick={submit} variant="accent">Enviar atestado</Btn>
        </div>
      </Card>
      <Card>
        <h3 className="font-display font-bold text-[#173B67] mb-3">Meus atestados</h3>
        {ats.length === 0 && <p className="text-sm text-[#667085]">Nenhum atestado enviado.</p>}
        <div className="space-y-2">
          {ats.map((a, i) => (
            <div key={i} className="flex items-center justify-between rounded-xl border border-slate-200 px-3 py-2 text-sm">
              <span>{a.start_date} → {a.end_date} · {a.reason}</span>
              <span className="text-xs rounded-full bg-[#7257C7]/10 text-[#7257C7] px-2 py-0.5 font-semibold">{a.status}</span>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}

export default function EmployeeModule() {
  const [tab, setTab] = useState("ponto");
  return (
    <ModuleShell title="Área do Funcionário" tabs={TABS} active={tab} onTab={setTab}>
      {tab === "ponto" && <PontoTab />}
      {tab === "holerite" && <HoleriteTab />}
      {tab === "atestado" && <AtestadoTab />}
      {tab === "feed" && <Feed canPost={false} />}
    </ModuleShell>
  );
}
