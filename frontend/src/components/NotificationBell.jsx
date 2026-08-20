import { useEffect, useRef, useState, useCallback } from "react";
import { api } from "@/lib/api";
import { Bell, BellRing, Check, CheckCheck, X, Loader2, Settings } from "lucide-react";
import { toast } from "sonner";

function urlBase64ToUint8Array(value) {
  const padding = "=".repeat((4 - (value.length % 4)) % 4);
  const base64 = (value + padding).replace(/-/g, "+").replace(/_/g, "/");
  const raw = atob(base64);
  const out = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

const timeAgo = (iso) => {
  const s = Math.floor((Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 60) return "agora";
  if (s < 3600) return `${Math.floor(s / 60)} min`;
  if (s < 86400) return `${Math.floor(s / 3600)} h`;
  return `${Math.floor(s / 86400)} d`;
};

export default function NotificationBell() {
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState([]);
  const [unread, setUnread] = useState(0);
  const [pushState, setPushState] = useState("idle"); // idle | subscribing | on | unavailable
  const [showPrefs, setShowPrefs] = useState(false);
  const [prefs, setPrefs] = useState(null);
  const ref = useRef(null);

  const load = useCallback(() => {
    api.get("/notifications").then((r) => {
      setItems(r.data.notifications);
      setUnread(r.data.unread);
    }).catch(() => {});
  }, []);

  useEffect(() => {
    load();
    const iv = setInterval(load, 30000);
    const onFocus = () => load();
    window.addEventListener("focus", onFocus);
    return () => { clearInterval(iv); window.removeEventListener("focus", onFocus); };
  }, [load]);

  useEffect(() => {
    const onClick = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
    document.addEventListener("mousedown", onClick);
    return () => document.removeEventListener("mousedown", onClick);
  }, []);

  useEffect(() => {
    // reflect existing subscription
    (async () => {
      if (!("serviceWorker" in navigator) || !("PushManager" in window)) { setPushState("unavailable"); return; }
      try {
        const reg = await navigator.serviceWorker.ready;
        const sub = await reg.pushManager.getSubscription();
        if (sub) setPushState("on");
      } catch (e) { console.warn("push subscription check failed", e); }
    })();
  }, []);

  const markRead = async (id) => {
    setItems((prev) => prev.map((n) => (n.id === id ? { ...n, read: true } : n)));
    setUnread((u) => Math.max(0, u - 1));
    api.post(`/notifications/${id}/read`).catch(() => {});
  };
  const markAll = async () => {
    setItems((prev) => prev.map((n) => ({ ...n, read: true })));
    setUnread(0);
    api.post("/notifications/read-all").catch(() => {});
  };

  const openPrefs = () => {
    setShowPrefs((s) => !s);
    if (!prefs) api.get("/notifications/preferences").then((r) => setPrefs(r.data.preferences)).catch(() => {});
  };
  const togglePref = (key) => {
    const next = { ...prefs, [key]: !prefs[key] };
    setPrefs(next);
    api.put("/notifications/preferences", next).catch(() => toast.error("Erro ao salvar preferência"));
  };

  const enablePush = async () => {
    if (!("serviceWorker" in navigator) || !("PushManager" in window)) {
      toast.info("Seu dispositivo usa a central de notificações do app.");
      return;
    }
    const standalone = window.matchMedia("(display-mode: standalone)").matches || window.navigator.standalone === true;
    const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent);
    if (isIOS && !standalone) {
      toast.info('No iPhone: toque em Compartilhar → "Adicionar à Tela de Início" e abra pelo ícone para ativar as notificações.', { duration: 8000 });
      return;
    }
    setPushState("subscribing");
    try {
      const perm = await Notification.requestPermission();
      if (perm !== "granted") { toast.error("Permissão de notificações negada."); setPushState("idle"); return; }
      const { data } = await api.get("/push/config");
      if (!data.enabled) { toast.error("Push indisponível no servidor."); setPushState("idle"); return; }
      const reg = await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(data.vapidPublicKey),
      });
      await api.post("/push/web-subscriptions", sub.toJSON());
      setPushState("on");
      toast.success("Notificações ativadas neste dispositivo!");
    } catch (e) {
      console.error(e);
      toast.error("Não foi possível ativar o push. A central in-app continua funcionando.");
      setPushState("idle");
    }
  };

  return (
    <div className="relative" ref={ref}>
      <button
        data-testid="notif-bell"
        onClick={() => { setOpen((o) => !o); if (!open) load(); }}
        className="relative p-2 rounded-full hover:bg-slate-100 text-[#667085] hover:text-[#173B67]"
        aria-label="Notificações"
      >
        {unread > 0 ? <BellRing className="h-5 w-5 text-[#173B67]" /> : <Bell className="h-5 w-5" />}
        {unread > 0 && (
          <span data-testid="notif-badge" className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-[#E9826E] text-white text-[10px] font-bold flex items-center justify-center">
            {unread > 9 ? "9+" : unread}
          </span>
        )}
      </button>

      {open && (
        <div data-testid="notif-panel" className="absolute right-0 mt-2 w-[320px] max-w-[92vw] rounded-2xl bg-white border border-slate-200 shadow-xl z-50 overflow-hidden">
          <div className="flex items-center justify-between px-4 py-3 border-b border-slate-100">
            <span className="font-display font-bold text-[#173B67]">Notificações</span>
            <div className="flex items-center gap-2">
              {unread > 0 && (
                <button data-testid="notif-mark-all" onClick={markAll} className="text-xs font-semibold text-[#20B486] inline-flex items-center gap-1 hover:underline">
                  <CheckCheck className="h-3.5 w-3.5" /> Marcar todas
                </button>
              )}
              <button data-testid="notif-prefs-toggle" onClick={openPrefs} className={`p-1 rounded-md ${showPrefs ? "text-[#173B67] bg-slate-100" : "text-[#667085] hover:text-[#173B67]"}`} aria-label="Preferências">
                <Settings className="h-4 w-4" />
              </button>
              <button onClick={() => setOpen(false)} className="text-[#667085] hover:text-[#173B67]"><X className="h-4 w-4" /></button>
            </div>
          </div>

          {showPrefs && (
            <div data-testid="notif-prefs" className="px-4 py-3 border-b border-slate-100 bg-slate-50/60">
              <p className="text-xs font-semibold text-[#667085] mb-2">Quais avisos você quer receber</p>
              {prefs ? (
                [["holerite", "Holerite / folha"], ["contrato", "Contratos"], ["ponto", "Ponto"]].map(([k, label]) => (
                  <label key={k} data-testid={`pref-${k}`} className="flex items-center justify-between py-1.5 cursor-pointer">
                    <span className="text-sm text-[#263238]">{label}</span>
                    <button
                      type="button"
                      data-testid={`pref-toggle-${k}`}
                      onClick={() => togglePref(k)}
                      className={`relative h-5 w-9 rounded-full transition-colors ${prefs[k] ? "bg-[#20B486]" : "bg-slate-300"}`}
                    >
                      <span className={`absolute top-0.5 h-4 w-4 rounded-full bg-white transition-all ${prefs[k] ? "left-[18px]" : "left-0.5"}`} />
                    </button>
                  </label>
                ))
              ) : (
                <Loader2 className="h-4 w-4 animate-spin text-[#667085]" />
              )}
            </div>
          )}

          {pushState !== "on" && pushState !== "unavailable" && (
            <button data-testid="notif-enable-push" onClick={enablePush} disabled={pushState === "subscribing"} className="w-full flex items-center gap-2 px-4 py-2.5 bg-[#173B67]/5 text-[#173B67] text-xs font-semibold hover:bg-[#173B67]/10 disabled:opacity-60">
              {pushState === "subscribing" ? <Loader2 className="h-4 w-4 animate-spin" /> : <BellRing className="h-4 w-4 text-[#20B486]" />}
              Ativar notificações neste dispositivo
            </button>
          )}
          {pushState === "on" && (
            <div className="flex items-center gap-2 px-4 py-2 bg-[#20B486]/10 text-[#20B486] text-xs font-semibold">
              <Check className="h-3.5 w-3.5" /> Notificações ativas neste dispositivo
            </div>
          )}

          <div className="max-h-[360px] overflow-y-auto">
            {items.length === 0 && <p className="px-4 py-8 text-center text-sm text-[#667085]">Nenhuma notificação ainda.</p>}
            {items.map((n) => (
              <button
                key={n.id}
                data-testid={`notif-item-${n.id}`}
                onClick={() => markRead(n.id)}
                className={`w-full text-left px-4 py-3 border-b border-slate-50 hover:bg-slate-50 transition-colors ${n.read ? "opacity-70" : ""}`}
              >
                <div className="flex items-start gap-2">
                  {!n.read && <span className="mt-1.5 h-2 w-2 rounded-full bg-[#E9826E] shrink-0" />}
                  <div className={n.read ? "" : "-ml-0"}>
                    <p className="text-sm font-semibold text-[#173B67]">{n.title}</p>
                    <p className="text-xs text-[#667085] mt-0.5">{n.body}</p>
                    <p className="text-[10px] text-[#98a2b3] mt-1">{timeAgo(n.created_at)}</p>
                  </div>
                </div>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
