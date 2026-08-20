import { useEffect, useState, useCallback } from "react";
import { api, brl, fileToBase64, downloadFile } from "@/lib/api";
import ModuleShell, { Card, Btn, Input, Textarea } from "@/components/ModuleShell";
import Feed from "@/components/Feed";
import CameraCapture from "@/components/CameraCapture";
import { toast } from "sonner";
import { MapPin, Clock, LogIn, LogOut, Coffee, FileText, Stethoscope, Loader2, ScanFace, Sparkles, ShieldCheck, CreditCard, Plane, Star, Target, Send, Download, RefreshCw, PenLine } from "lucide-react";

const TABS = [
  { id: "ponto", label: "Ponto" },
  { id: "holerite", label: "Holerite" },
  { id: "benefits", label: "Benefícios" },
  { id: "ferias", label: "Férias" },
  { id: "dev", label: "Desenvolvimento" },
  { id: "atestado", label: "Atestado" },
  { id: "feed", label: "Feed" },
];

function FeriasTab() {
  const [vacs, setVacs] = useState([]);
  const [f, setF] = useState({ start_date: "", end_date: "", days: "" });
  const load = useCallback(() => api.get("/vacation/me").then((r) => setVacs(r.data.vacations)), []);
  useEffect(() => { load(); }, [load]);
  const submit = async () => {
    if (!f.start_date || !f.end_date) return toast.error("Informe as datas");
    try {
      await api.post("/vacation/request", { start_date: f.start_date, end_date: f.end_date, days: parseInt(f.days || 0) });
      toast.success("Solicitação de férias enviada ao RH");
      setF({ start_date: "", end_date: "", days: "" });
      load();
    } catch (e) { toast.error("Erro ao solicitar"); }
  };
  return (
    <div className="max-w-2xl grid gap-5" data-testid="ferias-tab">
      <Card>
        <h3 className="font-display font-bold text-[#173B67] mb-3 flex items-center gap-2"><Plane className="h-5 w-5" /> Solicitar férias</h3>
        <div className="grid grid-cols-3 gap-3">
          <div><label className="text-xs text-[#667085]">Início</label><Input data-testid="vac-start" type="date" value={f.start_date} onChange={(e) => setF({ ...f, start_date: e.target.value })} /></div>
          <div><label className="text-xs text-[#667085]">Fim</label><Input data-testid="vac-end" type="date" value={f.end_date} onChange={(e) => setF({ ...f, end_date: e.target.value })} /></div>
          <div><label className="text-xs text-[#667085]">Dias</label><Input data-testid="vac-days" type="number" value={f.days} onChange={(e) => setF({ ...f, days: e.target.value })} /></div>
        </div>
        <div className="mt-3"><Btn data-testid="vac-submit" onClick={submit} variant="accent">Solicitar</Btn></div>
      </Card>
      <Card>
        <h3 className="font-display font-bold text-[#173B67] mb-3">Minhas solicitações</h3>
        {vacs.length === 0 && <p className="text-sm text-[#667085]">Nenhuma solicitação.</p>}
        <div className="space-y-2">
          {vacs.map((v) => (
            <div key={v.id} className="flex items-center justify-between rounded-xl border border-slate-200 px-3 py-2 text-sm">
              <span>{v.start_date} → {v.end_date} ({v.days} dias)</span>
              <span className="text-xs rounded-full px-2 py-0.5 font-semibold" style={{ backgroundColor: v.status === "aprovado" ? "#20B48620" : v.status === "rejeitado" ? "#E9826E20" : "#7257C720", color: v.status === "aprovado" ? "#20B486" : v.status === "rejeitado" ? "#E9826E" : "#7257C7" }}>{v.status}</span>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}

function EmpDevTab() {
  const [evals, setEvals] = useState([]);
  const [tracks, setTracks] = useState([]);
  const [myRole, setMyRole] = useState("");
  const [contracts, setContracts] = useState([]);
  const [active, setActive] = useState(null);
  const [scores, setScores] = useState({});
  const [comment, setComment] = useState("");
  const load = useCallback(() => {
    api.get("/evaluations/me").then((r) => setEvals(r.data.evaluations));
    api.get("/career-tracks").then((r) => { setTracks(r.data.tracks); setMyRole(r.data.my_role || ""); });
    api.get("/contracts/me").then((r) => setContracts(r.data.contracts));
  }, []);
  useEffect(() => { load(); }, [load]);

  const signContract = async (id) => {
    try {
      await api.post(`/contracts/${id}/sign`);
      toast.success("Contrato assinado eletronicamente");
      api.get("/contracts/me").then((r) => setContracts(r.data.contracts));
    } catch (e) { toast.error(e.response?.data?.detail || "Erro ao assinar"); }
  };

  const refreshContract = async (id) => {
    try {
      const r = await api.get(`/contracts/${id}/refresh`);
      const c = r.data.contract;
      if (c.status === "assinado") toast.success("Contrato assinado com validade jurídica!");
      else toast.info("Ainda aguardando a assinatura na ZapSign.");
      api.get("/contracts/me").then((r) => setContracts(r.data.contracts));
    } catch (e) { toast.error(e.response?.data?.detail || "Erro ao atualizar"); }
  };

  const submit = async () => {
    try {
      await api.post(`/evaluations/${active.id}/submit`, { scores, comment });
      toast.success("Avaliação enviada");
      setActive(null); setScores({}); setComment("");
      load();
    } catch (e) { toast.error("Erro ao enviar"); }
  };

  return (
    <div data-testid="emp-dev-tab" className="grid gap-5">
      <div className="grid gap-5 lg:grid-cols-2">
      <Card>
        <h3 className="font-display font-bold text-[#173B67] mb-3 flex items-center gap-2"><Star className="h-5 w-5 text-[#7257C7]" /> Avaliações 360</h3>
        {evals.length === 0 && <p className="text-sm text-[#667085]">Nenhuma avaliação para você.</p>}
        {!active && (
          <div className="space-y-2">
            {evals.map((c) => (
              <div key={c.id} className="flex items-center justify-between rounded-xl border border-slate-200 px-3 py-2 text-sm">
                <span>{c.relation === "auto" ? "Autoavaliação" : `Avaliar ${c.employee_name}`}</span>
                {c.status === "concluido" ? <span className="text-xs text-[#20B486] font-semibold">concluída</span> :
                  <Btn data-testid={`eval-open-${c.id}`} onClick={() => { setActive(c); setScores({}); }} variant="purple" className="!py-1.5">Responder</Btn>}
              </div>
            ))}
          </div>
        )}
        {active && (
          <div className="space-y-3" data-testid="eval-form">
            <p className="text-sm font-semibold text-[#173B67]">{active.relation === "auto" ? "Autoavaliação" : active.employee_name}</p>
            {active.competencies.map((c) => (
              <div key={c}>
                <div className="flex justify-between text-sm"><span>{c}</span><span className="text-[#667085]">{scores[c] || 0}/5</span></div>
                <div className="flex gap-1 mt-1">
                  {[1, 2, 3, 4, 5].map((n) => (
                    <button key={n} data-testid={`score-${c}-${n}`} onClick={() => setScores({ ...scores, [c]: n })}
                      className={`h-8 w-8 rounded-lg text-sm font-semibold ${scores[c] >= n ? "bg-[#7257C7] text-white" : "bg-slate-100 text-[#667085]"}`}>{n}</button>
                  ))}
                </div>
              </div>
            ))}
            <Textarea rows={2} placeholder="Comentário" value={comment} onChange={(e) => setComment(e.target.value)} />
            <div className="flex gap-2">
              <Btn data-testid="eval-submit" onClick={submit} variant="accent"><Send className="h-4 w-4" /> Enviar</Btn>
              <Btn onClick={() => setActive(null)} variant="ghost">Cancelar</Btn>
            </div>
          </div>
        )}
      </Card>

      <Card>
        <h3 className="font-display font-bold text-[#173B67] mb-3 flex items-center gap-2"><Target className="h-5 w-5 text-[#20B486]" /> Trilha de Carreira</h3>
        {tracks.length === 0 && <p className="text-sm text-[#667085]">Nenhuma trilha definida ainda.</p>}
        <div className="space-y-3">
          {tracks.map((t) => (
            <div key={t.id} className={`rounded-xl border p-3 ${myRole && t.role.toLowerCase() === myRole.toLowerCase() ? "border-[#20B486] bg-[#20B486]/5" : "border-slate-200"}`}>
              <p className="font-semibold text-[#173B67] text-sm mb-2">{t.role} {myRole && t.role.toLowerCase() === myRole.toLowerCase() && <span className="text-xs text-[#20B486]">· seu cargo</span>}</p>
              <div className="space-y-1.5">
                {t.steps.map((s, i) => (
                  <div key={`${t.id}-${s.title}`} className="flex items-start gap-2 text-sm">
                    <span className="mt-0.5 h-5 w-5 shrink-0 rounded-full bg-[#2C75B9]/10 text-[#2C75B9] text-xs flex items-center justify-center font-bold">{i + 1}</span>
                    <div><span className="font-semibold text-[#263238]">{s.title}</span>{s.competencies?.length > 0 && <span className="text-xs text-[#667085]"> · {s.competencies.join(", ")}</span>}{s.description && <p className="text-xs text-[#667085]">{s.description}</p>}</div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </Card>
      </div>

      <Card data-testid="emp-contracts-card">
        <h3 className="font-display font-bold text-[#173B67] mb-3 flex items-center gap-2"><FileText className="h-5 w-5 text-[#2C75B9]" /> Meus contratos</h3>
        {contracts.length === 0 && <p className="text-sm text-[#667085]">Nenhum contrato disponível.</p>}
        <div className="space-y-3">
          {contracts.map((c) => (
            <div key={c.id} className="rounded-xl border border-slate-200 p-3">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-[#173B67] text-sm">{c.title}</span>
                <span className="text-xs rounded-full px-2 py-0.5 font-semibold" style={{ backgroundColor: c.status === "assinado" ? "#20B48620" : "#7257C720", color: c.status === "assinado" ? "#20B486" : "#7257C7" }}>{c.status === "assinado" ? "assinado" : (c.certified ? "assinatura certificada" : "aguardando assinatura")}</span>
              </div>
              <pre className="mt-2 text-xs text-[#263238] whitespace-pre-wrap font-sans bg-slate-50 rounded-lg p-3 max-h-40 overflow-auto">{c.body}</pre>
              {c.status === "assinado" ? (
                <p className="mt-2 text-xs text-[#20B486]">
                  {c.signature?.provider === "zapsign"
                    ? <>Assinado com validade jurídica (ZapSign) por {c.signature?.signed_by} em {c.signature?.signed_at ? new Date(c.signature.signed_at).toLocaleString("pt-BR") : "-"} · <ShieldCheck className="inline h-3 w-3" /> certificado</>
                    : <>Assinado por {c.signature?.signed_by} em {c.signature?.signed_at ? new Date(c.signature.signed_at).toLocaleString("pt-BR") : "-"} · hash {c.signature?.hash?.slice(0,10)}</>}
                </p>
              ) : c.certified && c.sign_url ? (
                <div className="mt-2 flex flex-wrap gap-2">
                  <Btn data-testid={`certified-sign-${c.id}`} onClick={() => window.open(c.sign_url, "_blank")} variant="accent"><PenLine className="h-4 w-4" /> Assinar com validade jurídica (ZapSign)</Btn>
                  <Btn data-testid={`refresh-contract-${c.id}`} onClick={() => refreshContract(c.id)} variant="ghost"><RefreshCw className="h-4 w-4" /> Atualizar status</Btn>
                </div>
              ) : (
                <Btn data-testid={`sign-contract-${c.id}`} onClick={() => signContract(c.id)} variant="accent" className="mt-2"><Send className="h-4 w-4" /> Assinar eletronicamente</Btn>
              )}
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}

function BenefitsTab() {
  const [cards, setCards] = useState([]);
  const [txs, setTxs] = useState([]);
  useEffect(() => {
    api.get("/benefits/me").then((r) => { setCards(r.data.cards); setTxs(r.data.transactions); });
  }, []);
  return (
    <div className="max-w-2xl grid gap-4" data-testid="employee-benefits-tab">
      {cards.length === 0 && <p className="text-sm text-[#667085]">Nenhum cartão de benefício ainda.</p>}
      {cards.map((c, i) => {
        const meta = c.provider_meta || {};
        return (
          <div key={c.id || c.card_number_masked} data-testid={`benefit-card-${i}`} className="rounded-2xl p-5 text-white shadow-lg"
            style={{ background: `linear-gradient(135deg, ${meta.color || "#173B67"}, #263238)` }}>
            <div className="flex items-center justify-between">
              <span className="font-display font-bold text-lg">{meta.name || c.provider}</span>
              <CreditCard className="h-6 w-6 opacity-80" />
            </div>
            <p className="mt-4 font-mono tracking-widest">{c.card_number_masked}</p>
            <div className="mt-3 flex flex-wrap gap-3">
              {Object.entries(c.balances || {}).map(([k, v]) => (
                <div key={k}>
                  <p className="text-xs opacity-70">{k}</p>
                  <p className="font-display font-bold">{brl(v)}</p>
                </div>
              ))}
            </div>
          </div>
        );
      })}
      {txs.length > 0 && (
        <Card>
          <h3 className="font-display font-bold text-[#173B67] mb-2">Extrato</h3>
          <div className="space-y-1.5">
            {txs.map((t) => (
              <div key={t.id || `${t.type}-${t.provider}-${t.total}`} className="flex items-center justify-between text-sm">
                <span className="capitalize text-[#263238]">{t.type} · {t.provider}</span>
                <span className="text-[#20B486] font-semibold">+ {brl(t.total)}</span>
              </div>
            ))}
          </div>
        </Card>
      )}
    </div>
  );
}

function PontoTab() {
  const [records, setRecords] = useState([]);
  const [loading, setLoading] = useState(false);
  const [enrolled, setEnrolled] = useState(null);
  const [camMode, setCamMode] = useState(null); // 'enroll' | ponto-type
  const load = useCallback(() => api.get("/ponto/me").then((r) => setRecords(r.data.records)), []);
  const loadFace = useCallback(() => api.get("/ponto/face-status").then((r) => setEnrolled(r.data.enrolled)), []);
  useEffect(() => { load(); loadFace(); }, [load, loadFace]);

  const doEnroll = async (b64) => {
    setCamMode(null);
    setLoading(true);
    try {
      await api.post("/ponto/enroll-face", { image_base64: b64 });
      toast.success("Rosto cadastrado! Agora seu ponto usa reconhecimento facial.");
      loadFace();
    } catch (e) {
      toast.error(e.response?.data?.detail || "Falha ao cadastrar rosto");
    } finally { setLoading(false); }
  };

  const sendPonto = (type, selfie) => {
    const post = (lat, lng) => {
      api.post("/ponto", { type, lat, lng, address: lat ? "GPS capturado" : "", selfie_base64: selfie || "" })
        .then((r) => {
          const fc = r.data.face_check;
          toast.success(`Ponto (${type}) registrado${fc?.confidence ? ` · face ${fc.confidence}%` : ""}`);
          load();
        })
        .catch((e) => toast.error(e.response?.data?.detail || "Erro ao registrar"))
        .finally(() => setLoading(false));
    };
    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (pos) => post(pos.coords.latitude, pos.coords.longitude),
        () => { toast.warning("Sem GPS — registrando sem localização"); post(null, null); },
        { timeout: 8000 }
      );
    } else post(null, null);
  };

  const onPontoClick = (type) => {
    if (enrolled) { setCamMode(type); return; }  // capture selfie
    setLoading(true);
    sendPonto(type, "");
  };

  const onSelfieCaptured = (b64) => {
    const type = camMode;
    setCamMode(null);
    setLoading(true);
    sendPonto(type, b64);
  };

  const ACTIONS = [
    { type: "entrada", label: "Entrada", icon: LogIn, variant: "accent" },
    { type: "intervalo", label: "Intervalo", icon: Coffee, variant: "ghost" },
    { type: "saida", label: "Saída", icon: LogOut, variant: "primary" },
  ];

  return (
    <div className="max-w-2xl" data-testid="ponto-tab">
      {camMode === "enroll" && (
        <CameraCapture title="Cadastrar rosto" instruction="Centralize seu rosto, boa iluminação, sem óculos escuros."
          onCapture={doEnroll} onClose={() => setCamMode(null)} />
      )}
      {camMode && camMode !== "enroll" && (
        <CameraCapture title="Reconhecimento facial" instruction="Olhe para a câmera para validar sua identidade e prova de vida."
          onCapture={onSelfieCaptured} onClose={() => setCamMode(null)} />
      )}

      <Card className="mb-5">
        <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3 mb-4">
          <div>
            <h3 className="font-display font-bold text-[#173B67]">Registrar ponto</h3>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-[#667085] mt-1.5">
              <span className="inline-flex items-center gap-1"><MapPin className="h-4 w-4" /> GPS ativo</span>
              {enrolled ? (
                <span className="inline-flex items-center gap-1 text-[#20B486] font-semibold"><ShieldCheck className="h-4 w-4" /> Facial ativo</span>
              ) : (
                <span className="inline-flex items-center gap-1 text-[#E9826E]">Facial não cadastrado</span>
              )}
            </div>
          </div>
          {!enrolled && (
            <Btn data-testid="enroll-face-btn" onClick={() => setCamMode("enroll")} variant="purple" className="w-full sm:w-auto shrink-0">
              <ScanFace className="h-4 w-4" /> Cadastrar rosto
            </Btn>
          )}
        </div>
        <div className="grid grid-cols-3 gap-3">
          {ACTIONS.map((a) => (
            <Btn key={a.type} data-testid={`ponto-${a.type}`} onClick={() => onPontoClick(a.type)} disabled={loading} variant={a.variant}>
              {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <a.icon className="h-4 w-4" />} {a.label}
            </Btn>
          ))}
        </div>
        {enrolled && <p className="mt-3 text-xs text-[#667085]">Ao registrar, a IA compara sua selfie com o rosto cadastrado e valida a prova de vida.</p>}
      </Card>

      <Card>
        <h3 className="font-display font-bold text-[#173B67] mb-3">Meus registros</h3>
        {records.length === 0 && <p className="text-sm text-[#667085]">Nenhum registro ainda.</p>}
        <div className="space-y-2">
          {records.map((r) => (
            <div key={r.id || r.timestamp} className="flex items-center justify-between rounded-xl border border-slate-200 px-3 py-2 text-sm">
              <span className="inline-flex items-center gap-2 font-semibold text-[#173B67] capitalize">
                <Clock className="h-4 w-4 text-[#2C75B9]" /> {r.type}
                {r.face_verified && <ShieldCheck className="h-4 w-4 text-[#20B486]" title={`Face ${r.face_confidence || ""}%`} />}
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
  const baixar = async (h) => {
    try {
      await downloadFile(`/holerite/${h.id}/pdf`, `recibo_${(h.reference || "").replace(/\W+/g, "_")}.pdf`);
    } catch (e) { toast.error("Erro ao gerar PDF"); }
  };
  return (
    <div className="max-w-2xl space-y-3" data-testid="holerite-tab">
      {hols.length === 0 && <p className="text-sm text-[#667085]">Nenhum holerite disponível.</p>}
      {hols.map((h) => (
        <Card key={h.id}>
          <div className="flex items-center justify-between">
            <h3 className="font-display font-bold text-[#173B67] flex items-center gap-2"><FileText className="h-5 w-5" /> {h.type === "decimo" ? "13º Salário" : h.type === "ferias" ? "Férias" : "Holerite"} {h.reference}</h3>
            <span className="font-display font-extrabold text-[#20B486]">{brl(h.net)}</span>
          </div>
          <div className="mt-2 grid grid-cols-3 text-sm">
            <div><span className="text-[#667085]">Bruto</span><p className="font-semibold">{brl(h.gross)}</p></div>
            <div><span className="text-[#667085]">Descontos</span><p className="font-semibold text-[#E9826E]">-{brl(h.deductions)}</p></div>
            <div><span className="text-[#667085]">Líquido</span><p className="font-semibold text-[#20B486]">{brl(h.net)}</p></div>
          </div>
          {h.items && h.items.length > 0 && (
            <div className="mt-3 border-t border-slate-100 pt-2 space-y-1">
              {h.items.map((it) => (
                <div key={it.label} className="flex justify-between text-sm">
                  <span className="text-[#263238]">{it.label}</span>
                  <span className={it.type === "desconto" ? "text-[#E9826E]" : "text-[#20B486]"}>
                    {it.type === "desconto" ? "-" : "+"} {brl(it.value)}
                  </span>
                </div>
              ))}
            </div>
          )}
          <div className="mt-3 flex justify-end">
            <Btn data-testid={`download-holerite-${h.id}`} onClick={() => baixar(h)} variant="ghost"><Download className="h-4 w-4" /> Baixar PDF</Btn>
          </div>
        </Card>
      ))}
    </div>
  );
}

function AtestadoTab() {
  const [ats, setAts] = useState([]);
  const [f, setF] = useState({ start_date: "", end_date: "", reason: "", note: "" });
  const [image, setImage] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [lastAI, setLastAI] = useState(null);
  const load = useCallback(() => api.get("/atestado/me").then((r) => setAts(r.data.atestados)), []);
  useEffect(() => { load(); }, [load]);

  const pickImage = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImage(await fileToBase64(file));
  };

  const submit = async () => {
    setSubmitting(true);
    setLastAI(null);
    try {
      const { data } = await api.post("/atestado", { ...f, image_base64: image });
      toast.success("Atestado enviado ao RH");
      setLastAI(data.atestado?.ai_analysis || null);
      setF({ start_date: "", end_date: "", reason: "", note: "" });
      setImage("");
      load();
    } catch (e) { toast.error("Erro ao enviar"); }
    finally { setSubmitting(false); }
  };

  return (
    <div className="max-w-2xl grid gap-5" data-testid="atestado-tab">
      <Card>
        <h3 className="font-display font-bold text-[#173B67] mb-3 flex items-center gap-2"><Stethoscope className="h-5 w-5" /> Enviar atestado</h3>
        <div className="grid gap-3">
          <div>
            <label className="text-sm font-semibold text-[#263238] block mb-1">Foto do atestado</label>
            <input data-testid="atestado-image" type="file" accept="image/*" capture="environment" onChange={pickImage}
              className="block w-full text-sm text-[#667085] file:mr-3 file:rounded-lg file:border-0 file:bg-[#173B67] file:px-3 file:py-2 file:text-white file:text-sm" />
            {image && <img src={image} alt="atestado" className="mt-2 rounded-xl max-h-48 object-contain border border-slate-200" />}
            <p className="mt-1 text-xs text-[#7257C7] inline-flex items-center gap-1"><Sparkles className="h-3.5 w-3.5" /> A IA lê a foto e sugere o abono das horas ao RH.</p>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div><label className="text-sm text-[#667085]">Início</label><Input data-testid="atestado-start" type="date" value={f.start_date} onChange={(e) => setF({ ...f, start_date: e.target.value })} /></div>
            <div><label className="text-sm text-[#667085]">Fim</label><Input data-testid="atestado-end" type="date" value={f.end_date} onChange={(e) => setF({ ...f, end_date: e.target.value })} /></div>
          </div>
          <Input placeholder="Motivo (opcional)" value={f.reason} onChange={(e) => setF({ ...f, reason: e.target.value })} />
          <Textarea rows={2} placeholder="Observações" value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} />
          <Btn data-testid="atestado-submit" onClick={submit} disabled={submitting} variant="accent">
            {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Stethoscope className="h-4 w-4" />} Enviar atestado
          </Btn>
        </div>
        {lastAI && !lastAI.error && (
          <div className="mt-4 rounded-xl bg-[#7257C7]/5 border border-[#7257C7]/20 p-4" data-testid="atestado-ai-result">
            <p className="text-sm font-semibold text-[#7257C7] flex items-center gap-1.5"><Sparkles className="h-4 w-4" /> Leitura da IA</p>
            <p className="text-sm text-[#263238] mt-1">
              {lastAI.days ? `${lastAI.days} dia(s)` : "—"} · abono sugerido: <b>{lastAI.suggested_abono_hours || 0}h</b>
              {lastAI.confidence != null && <span className="text-[#667085]"> · confiança {lastAI.confidence}%</span>}
            </p>
            {lastAI.recommendation && <p className="text-sm text-[#263238] mt-1">{lastAI.recommendation}</p>}
          </div>
        )}
      </Card>
      <Card>
        <h3 className="font-display font-bold text-[#173B67] mb-3">Meus atestados</h3>
        {ats.length === 0 && <p className="text-sm text-[#667085]">Nenhum atestado enviado.</p>}
        <div className="space-y-2">
          {ats.map((a) => (
            <div key={a.id} className="flex items-center justify-between rounded-xl border border-slate-200 px-3 py-2 text-sm">
              <span>{a.start_date || "?"} → {a.end_date || "?"} · {a.reason || (a.ai_analysis?.days ? `${a.ai_analysis.days} dia(s)` : "")}</span>
              <span className="text-xs rounded-full px-2 py-0.5 font-semibold"
                style={{ backgroundColor: a.status === "abonado" ? "#20B48620" : a.status === "rejeitado" ? "#E9826E20" : "#7257C720",
                         color: a.status === "abonado" ? "#20B486" : a.status === "rejeitado" ? "#E9826E" : "#7257C7" }}>
                {a.status}{a.abono_hours ? ` · ${a.abono_hours}h` : ""}
              </span>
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
      {tab === "benefits" && <BenefitsTab />}
      {tab === "ferias" && <FeriasTab />}
      {tab === "dev" && <EmpDevTab />}
      {tab === "atestado" && <AtestadoTab />}
      {tab === "feed" && <Feed canPost={false} />}
    </ModuleShell>
  );
}
