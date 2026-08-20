import { Link } from "react-router-dom";
import { ArrowLeft, ShoppingCart } from "lucide-react";

export default function PaymentCancel() {
  return (
    <div className="min-h-screen flex items-center justify-center px-6" data-testid="payment-cancel-page">
      <div className="max-w-md w-full bg-white rounded-3xl border border-slate-200 shadow-sm p-10 text-center">
        <ShoppingCart className="h-14 w-14 text-[#667085] mx-auto" />
        <h1 className="font-display mt-5 text-2xl font-bold text-[#173B67]">Pagamento cancelado</h1>
        <p className="mt-2 text-[#667085] text-sm">
          Nenhuma cobrança foi feita. Você pode escolher um plano quando quiser.
        </p>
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
