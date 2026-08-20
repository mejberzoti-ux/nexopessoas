import { useAuth } from "@/context/AuthContext";
import { useNavigate } from "react-router-dom";
import { Zap, LogOut } from "lucide-react";
import NotificationBell from "@/components/NotificationBell";

const ROLE_LABEL = { candidate: "Candidato", company: "Empresa", employee: "Funcionário", admin: "Admin" };

export default function ModuleShell({ title, tabs, active, onTab, children, right }) {
  const { user, logout } = useAuth();
  const nav = useNavigate();
  return (
    <div className="min-h-screen bg-[#F5F8FB]">
      <header className="border-b border-slate-200 bg-white sticky top-0 z-20 no-print">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-3 flex items-center gap-3">
          <div className="h-9 w-9 shrink-0 rounded-xl bg-gradient-to-br from-[#173B67] to-[#2C75B9] flex items-center justify-center">
            <Zap className="h-5 w-5 text-white" />
          </div>
          <div className="leading-tight min-w-0">
            <div className="font-display font-extrabold text-[#173B67] truncate">Nexo Pessoas</div>
            <div className="text-xs text-[#667085] truncate">
              {ROLE_LABEL[user?.role]} · {user?.name}
            </div>
          </div>
          <div className="ml-auto flex items-center gap-2 sm:gap-3 shrink-0">
            {right}
            <NotificationBell />
            <button
              data-testid="logout-btn"
              onClick={async () => { await logout(); nav("/login"); }}
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#667085] hover:text-[#173B67]"
            >
              <LogOut className="h-4 w-4" /> <span className="hidden sm:inline">Sair</span>
            </button>
          </div>
        </div>
        {tabs && (
          <div className="max-w-6xl mx-auto px-4 sm:px-6 flex gap-1 overflow-x-auto no-scrollbar">
            {tabs.map((t) => (
              <button
                key={t.id}
                data-testid={`tab-${t.id}`}
                onClick={() => onTab(t.id)}
                className={`px-3 sm:px-4 py-2.5 text-sm font-semibold border-b-2 whitespace-nowrap transition-colors ${
                  active === t.id
                    ? "border-[#173B67] text-[#173B67]"
                    : "border-transparent text-[#667085] hover:text-[#173B67]"
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        )}
      </header>
      <main className="max-w-6xl mx-auto px-4 sm:px-6 py-6 sm:py-8">
        {title && <h1 className="font-display text-xl sm:text-2xl font-extrabold text-[#173B67] mb-5 sm:mb-6">{title}</h1>}
        {children}
      </main>
    </div>
  );
}

export const Card = ({ children, className = "", ...rest }) => (
  <div className={`rounded-2xl bg-white border border-slate-200 p-5 ${className}`} {...rest}>{children}</div>
);

export const Input = (props) => (
  <input
    {...props}
    className={`w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#2C75B9] ${props.className || ""}`}
  />
);

export const Textarea = (props) => (
  <textarea
    {...props}
    className={`w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#2C75B9] ${props.className || ""}`}
  />
);

export const Btn = ({ children, variant = "primary", ...props }) => {
  const styles = {
    primary: "bg-[#173B67] text-white hover:bg-[#0f2b4d]",
    accent: "bg-[#20B486] text-white hover:bg-[#1a986f]",
    purple: "bg-[#7257C7] text-white hover:bg-[#5f47ad]",
    ghost: "bg-slate-100 text-[#263238] hover:bg-slate-200",
  }[variant];
  return (
    <button
      {...props}
      className={`inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition-colors disabled:opacity-60 ${styles} ${props.className || ""}`}
    >
      {children}
    </button>
  );
};
