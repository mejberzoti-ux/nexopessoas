import { useEffect, useRef, useState } from "react";
import { Camera, X, RefreshCw, Check } from "lucide-react";
import { Btn } from "@/components/ModuleShell";

export default function CameraCapture({ title = "Capturar foto", instruction, onCapture, onClose }) {
  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const streamRef = useRef(null);
  const [shot, setShot] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    navigator.mediaDevices
      .getUserMedia({ video: { facingMode: "user", width: 640, height: 480 } })
      .then((stream) => {
        if (!active) { stream.getTracks().forEach((t) => t.stop()); return; }
        streamRef.current = stream;
        if (videoRef.current) videoRef.current.srcObject = stream;
      })
      .catch(() => setError("Não foi possível acessar a câmera. Verifique as permissões."));
    return () => {
      active = false;
      streamRef.current?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  const capture = () => {
    const v = videoRef.current;
    const c = canvasRef.current;
    c.width = v.videoWidth || 640;
    c.height = v.videoHeight || 480;
    c.getContext("2d").drawImage(v, 0, 0, c.width, c.height);
    setShot(c.toDataURL("image/jpeg", 0.85));
  };

  const confirm = () => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    onCapture(shot);
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4" data-testid="camera-modal">
      <div className="bg-white rounded-2xl p-5 w-full max-w-md">
        <div className="flex items-center justify-between mb-3">
          <h3 className="font-display font-bold text-[#173B67]">{title}</h3>
          <button data-testid="camera-close" onClick={onClose} className="text-[#667085] hover:text-[#173B67]"><X className="h-5 w-5" /></button>
        </div>
        {instruction && <p className="text-sm text-[#667085] mb-3">{instruction}</p>}
        {error ? (
          <p className="text-sm text-red-600 py-6 text-center">{error}</p>
        ) : (
          <div className="rounded-xl overflow-hidden bg-black aspect-[4/3] flex items-center justify-center">
            {!shot ? (
              <video ref={videoRef} autoPlay playsInline className="w-full h-full object-cover" />
            ) : (
              <img src={shot} alt="captura" className="w-full h-full object-cover" />
            )}
          </div>
        )}
        <canvas ref={canvasRef} className="hidden" />
        <div className="mt-4 flex justify-center gap-3">
          {!shot ? (
            <Btn data-testid="camera-capture" onClick={capture} disabled={!!error} variant="purple">
              <Camera className="h-4 w-4" /> Capturar
            </Btn>
          ) : (
            <>
              <Btn data-testid="camera-retake" onClick={() => setShot(null)} variant="ghost">
                <RefreshCw className="h-4 w-4" /> Refazer
              </Btn>
              <Btn data-testid="camera-confirm" onClick={confirm} variant="accent">
                <Check className="h-4 w-4" /> Usar foto
              </Btn>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
