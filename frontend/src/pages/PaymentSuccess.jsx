import { useEffect, useState } from "react";
import axios from "axios";
import { CheckCircle2, Loader2, XCircle, ArrowLeft } from "lucide-react";
import { Link } from "react-router-dom";

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;
const MAX_POLLS = 8;

export default function PaymentSuccess() {
  const [state, setState] = useState("checking"); // checking | paid | error | expired

  useEffect(() => {
    const sessionId = new URLSearchParams(window.location.search).get("session_id");
    if (!sessionId) return setState("error");

    let attempts = 0;
    const poll = async () => {
      if (attempts >= MAX_POLLS) return setState("expired");
      attempts += 1;
      try {
        const { data } = await axios.get(`${API}/payments/status/${sessionId}`);
        if (data.payment_status === "paid") return setState("paid");
        if (["failed", "expired"].includes(data.payment_status)) return setState("error");
        setTimeout(poll, 2000);
      } catch {
        setState("error");
      }
    };
    poll();
  }, []);

  return (
    <div className="min-h-screen flex items-center justify-center px-6" data-testid="payment-success-page">
      <div className="max-w-md w-full bg-white rounded-3xl border border-slate-200 shadow-sm p-10 text-center">
        {state === "checking" && (
          <>
            <Loader2 className="h-12 w-12 text-[#2C75B9] animate-spin mx-auto" />
            <h1 className="font-display mt-5 text-2xl font-bold text-[#173B67]">Confirmando pagamento...</h1>
            <p className="mt-2 text-[#667085] text-sm">Aguarde alguns instantes.</p>
          </>
        )}
        {state === "paid" && (
          <>
            <CheckCircle2 className="h-14 w-14 text-[#20B486] mx-auto" data-testid="payment-paid-icon" />
            <h1 className="font-display mt-5 text-2xl font-bold text-[#173B67]">Assinatura confirmada!</h1>
            <p className="mt-2 text-[#667085] text-sm">
              Bem-vindo à Nexo Pessoas. Sua empresa já pode publicar vagas e recrutar com IA.
            </p>
          </>
        )}
        {(state === "error" || state === "expired") && (
          <>
            <XCircle className="h-14 w-14 text-[#E9826E] mx-auto" />
            <h1 className="font-display mt-5 text-2xl font-bold text-[#173B67]">
              {state === "expired" ? "Ainda processando" : "Não foi possível confirmar"}
            </h1>
            <p className="mt-2 text-[#667085] text-sm">
              {state === "expired"
                ? "O pagamento pode levar mais alguns instantes. Verifique novamente em breve."
                : "Houve um problema ao confirmar o pagamento."}
            </p>
          </>
        )}
        <Link
          to="/pricing"
          data-testid="back-to-plans"
          className="mt-7 inline-flex items-center gap-2 text-sm font-semibold text-[#173B67] hover:underline"
        >
          <ArrowLeft className="h-4 w-4" /> Voltar aos planos
        </Link>
      </div>
    </div>
  );
}
