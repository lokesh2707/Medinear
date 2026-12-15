import { useEffect, useRef, useState } from 'react';
import { Camera, ScanBarcode, X, Search } from 'lucide-react';
import { apiRequest } from '../lib/api';

interface BarcodeScannerModalProps {
  open: boolean;
  onClose: () => void;
  onDetected: (medicineId: string, barcode: string) => void;
}

const SAMPLE_BARCODES = [
  { label: 'LipiGuard 20mg', code: '8901058000012' },
  { label: 'AugmaShield 625', code: '8901148200045' },
  { label: 'GlucoNorm XR 500', code: '8901440100202' },
  { label: 'AeroVant HFA Inhaler', code: '8901559000308' },
  { label: 'FeverEase 650', code: '8901234500101' },
];

export function BarcodeScannerModal({ open, onClose, onDetected }: BarcodeScannerModalProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraMessage, setCameraMessage] = useState(
    'Use device camera or enter an EAN-13 / NDC barcode below.'
  );
  const [manualCode, setManualCode] = useState('');
  const [lookupError, setLookupError] = useState('');
  const [loading, setLoading] = useState(false);

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
  };

  useEffect(() => {
    if (!open) {
      stopCamera();
      setLookupError('');
      setManualCode('');
    }
    return () => stopCamera();
  }, [open]);

  const lookupBarcode = async (code: string) => {
    const cleaned = code.trim();
    if (!cleaned) return;
    setLoading(true);
    setLookupError('');
    try {
      const data = await apiRequest(`/api/medicines/barcode/${encodeURIComponent(cleaned)}`);
      if (data?.medicine?.id) {
        stopCamera();
        onDetected(data.medicine.id, cleaned);
        onClose();
      }
    } catch (err) {
      setLookupError(err instanceof Error ? err.message : 'Barcode not found in Medicine Master.');
    } finally {
      setLoading(false);
    }
  };

  const startCameraScan = async () => {
    setLookupError('');
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraMessage(
        'Camera access is not available in this browser. Use manual entry or a sample pack barcode.'
      );
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' },
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      setCameraActive(true);

      const BarcodeDetectorCtor = (window as unknown as { BarcodeDetector?: any }).BarcodeDetector;
      if (!BarcodeDetectorCtor) {
        setCameraMessage(
          'Live camera preview active. Automatic frame decoding is unavailable in this browser—type the printed barcode below.'
        );
        return;
      }

      setCameraMessage('Align medicine pack barcode inside the frame…');
      const detector = new BarcodeDetectorCtor({
        formats: ['ean_13', 'ean_8', 'code_128', 'upc_a'],
      });
      const scanFrame = async () => {
        if (!streamRef.current || !videoRef.current) return;
        try {
          const detected = await detector.detect(videoRef.current);
          if (detected && detected.length > 0 && detected[0].rawValue) {
            await lookupBarcode(detected[0].rawValue);
            return;
          }
        } catch {
          // ignore transient frame read errors
        }
        if (streamRef.current) {
          window.setTimeout(scanFrame, 500);
        }
      };
      window.setTimeout(scanFrame, 400);
    } catch {
      setCameraMessage(
        'Camera permission denied or unavailable. Enter a barcode manually or test a sample pack below.'
      );
      setCameraActive(false);
    }
  };

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 bg-[#111827]/55 flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div
        className="bg-white border-0 sm:border border-[rgba(17,24,39,0.08)] rounded-t-[20px] sm:rounded-[16px] w-full max-w-lg max-h-[92dvh] sm:max-h-[90vh] flex flex-col overflow-hidden shadow-[0_16px_48px_rgba(0,0,0,0.18)]"
        role="dialog"
        aria-modal="true"
        aria-labelledby="barcode-scanner-title"
      >
        <div className="flex items-center justify-between gap-3 px-4 sm:px-5 py-4 border-b border-[rgba(17,24,39,0.08)] shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <ScanBarcode className="w-5 h-5 text-[#0f766e] shrink-0" strokeWidth={1.5} />
            <h2
              id="barcode-scanner-title"
              className="text-base font-medium text-[#111827] truncate"
            >
              Medicine Barcode Scanner
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 -mr-1 text-[#6b7487] hover:text-[#111827] rounded-[8px] hover:bg-[#eceff4] shrink-0"
            aria-label="Close barcode scanner"
          >
            <X className="w-5 h-5" strokeWidth={1.5} />
          </button>
        </div>

        <div className="p-4 sm:p-5 space-y-4 overflow-y-auto mn-scroll-hide flex-1 min-h-0">
          <div className="relative bg-[#111827] rounded-[12px] overflow-hidden aspect-[16/10] sm:aspect-video flex items-center justify-center">
            <video
              ref={videoRef}
              className={`absolute inset-0 w-full h-full object-cover ${
                cameraActive ? 'block' : 'hidden'
              }`}
              muted
              playsInline
            />
            {!cameraActive && (
              <div className="relative z-10 text-center px-5 py-6 space-y-3">
                <Camera className="w-8 h-8 text-white/45 mx-auto" strokeWidth={1.5} />
                <p className="text-sm text-white/70 max-w-[260px] mx-auto leading-relaxed">
                  {cameraMessage}
                </p>
                <button
                  type="button"
                  onClick={startCameraScan}
                  className="inline-flex items-center justify-center gap-2 h-10 px-4 text-sm font-medium bg-[#0f766e] text-white rounded-[10px] hover:bg-[#0b5f59]"
                >
                  <Camera className="w-4 h-4" strokeWidth={1.5} />
                  Enable Camera Scanner
                </button>
              </div>
            )}
            {cameraActive && (
              <>
                <div className="absolute inset-0 pointer-events-none flex items-center justify-center">
                  <div className="w-[78%] max-w-sm h-20 sm:h-24 border-2 border-teal-300/90 rounded-[10px]" />
                </div>
                <div className="absolute bottom-3 left-3 right-3 text-center text-[11px] text-white/80 bg-black/35 rounded-[8px] px-2 py-1.5">
                  {cameraMessage}
                </div>
              </>
            )}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void lookupBarcode(manualCode);
            }}
            className="flex flex-col sm:flex-row gap-2"
          >
            <div className="relative flex-1 min-w-0">
              <Search
                className="w-4 h-4 text-[#6b7487] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                strokeWidth={1.5}
              />
              <input
                type="text"
                inputMode="numeric"
                value={manualCode}
                onChange={(e) => setManualCode(e.target.value)}
                placeholder="EAN-13 / NDC barcode"
                aria-label="Barcode"
                className="w-full h-11 pl-9 pr-3 text-sm font-mono border border-[rgba(17,24,39,0.12)] rounded-[10px] bg-white focus:outline-none focus:ring-2 focus:ring-[#0f766e]/30"
              />
            </div>
            <button
              type="submit"
              disabled={loading || !manualCode.trim()}
              className="h-11 px-5 text-sm font-medium bg-[#0f766e] text-white rounded-[10px] hover:bg-[#0b5f59] disabled:opacity-50 shrink-0 sm:min-w-[108px]"
            >
              {loading ? 'Searching…' : 'Lookup'}
            </button>
          </form>

          {lookupError && (
            <p className="text-xs text-[#dc2626] bg-red-50 border border-red-100 rounded-[10px] px-3 py-2.5">
              {lookupError}
            </p>
          )}

          <div className="pt-3 border-t border-[rgba(17,24,39,0.08)] space-y-2.5">
            <p className="text-xs text-[#6b7487]">
              Quick test barcodes from MediNear Medicine Master
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {SAMPLE_BARCODES.map((sample) => (
                <button
                  key={sample.code}
                  type="button"
                  onClick={() => void lookupBarcode(sample.code)}
                  className="text-left px-3.5 py-3 border border-[rgba(17,24,39,0.08)] rounded-[10px] hover:border-[#0f766e]/40 hover:bg-[#f5f7fa] transition-colors"
                >
                  <div className="text-xs font-medium text-[#111827] truncate">{sample.label}</div>
                  <div className="text-[11px] font-mono text-[#6b7487] tabular-nums mt-0.5">
                    {sample.code}
                  </div>
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
