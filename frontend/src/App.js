import "@/App.css";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { AuthProvider, useAuth } from "@/context/AuthContext";
import { Toaster } from "sonner";
import { Loader2 } from "lucide-react";
import Pricing from "@/pages/Pricing";
import Landing from "@/pages/Landing";
import PaymentSuccess from "@/pages/PaymentSuccess";
import PaymentCancel from "@/pages/PaymentCancel";
import { Login, Register } from "@/pages/Auth";
import CandidateModule from "@/pages/CandidateModule";
import CompanyModule from "@/pages/CompanyModule";
import EmployeeModule from "@/pages/EmployeeModule";

function Home() {
  const { user } = useAuth();
  if (user === null)
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-[#2C75B9]" />
      </div>
    );
  if (user === false) return <Navigate to="/login" replace />;
  if (user.role === "company" || user.role === "admin") return <CompanyModule />;
  if (user.role === "employee") return <EmployeeModule />;
  return <CandidateModule />;
}

function App() {
  return (
    <div className="App">
      <AuthProvider>
        <Toaster position="top-right" richColors />
        <BrowserRouter>
          <Routes>
            <Route path="/" element={<Landing />} />
            <Route path="/pricing" element={<Pricing />} />
            <Route path="/app" element={<Home />} />
            <Route path="/dashboard" element={<Navigate to="/app" replace />} />
            <Route path="/login" element={<Login />} />
            <Route path="/register" element={<Register />} />
            <Route path="/payment/success" element={<PaymentSuccess />} />
            <Route path="/payment/cancel" element={<PaymentCancel />} />
          </Routes>
        </BrowserRouter>
      </AuthProvider>
    </div>
  );
}

export default App;
