import { useEffect, useState } from 'react';
import QRCode from 'qrcode';

interface QrCodeViewProps {
  value: string;
  size?: number;
  label?: string;
}

export function QrCodeView({ value, size = 148, label }: QrCodeViewProps) {
  const [dataUrl, setDataUrl] = useState<string>('');

  useEffect(() => {
    let active = true;
    QRCode.toDataURL(value, {
      width: size * 2,
      margin: 1,
      color: {
        dark: '#0F172A',
        light: '#FFFFFF',
      },
      errorCorrectionLevel: 'M',
    })
      .then((url) => {
        if (active) setDataUrl(url);
      })
      .catch(() => {
        if (active) setDataUrl('');
      });

    return () => {
      active = false;
    };
  }, [value, size]);

  return (
    <div className="inline-flex flex-col items-center gap-1.5">
      <div
        className="bg-white border border-slate-200 rounded-lg p-2 flex items-center justify-center"
        style={{ width: size + 16, height: size + 16 }}
      >
        {dataUrl ? (
          <img
            src={dataUrl}
            alt={label ? `QR code for ${label}` : 'Reservation verification QR code'}
            width={size}
            height={size}
            className="block rounded-sm"
          />
        ) : (
          <div className="text-xs text-slate-400 font-mono">Generating QR...</div>
        )}
      </div>
      {label && (
        <span className="text-xs font-mono tabular-nums text-slate-600">{label}</span>
      )}
    </div>
  );
}
