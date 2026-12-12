import React, { useEffect, useRef, useState } from 'react';
import { Shield, Eye, EyeOff, Eraser, Upload } from 'lucide-react';
import type { Language } from '../types.ts';

export interface MaskRegionDraft {
  x: number;
  y: number;
  width: number;
  height: number;
  mode: 'blur' | 'solid';
  label: string;
}

interface PrivacyShieldEditorProps {
  lang: Language;
  onChange: (payload: {
    publicImageDataUrl: string;
    originalImageDataUrl: string;
    regions: MaskRegionDraft[];
  }) => void;
}

export const PrivacyShieldEditor: React.FC<PrivacyShieldEditorProps> = ({ lang, onChange }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [originalImg, setOriginalImg] = useState<HTMLImageElement | null>(null);
  const [originalDataUrl, setOriginalDataUrl] = useState('');
  const [regions, setRegions] = useState<MaskRegionDraft[]>([]);
  const [mode, setMode] = useState<'blur' | 'solid'>('blur');
  const [drawing, setDrawing] = useState<{ startX: number; startY: number; curX: number; curY: number } | null>(null);
  const [showOriginal, setShowOriginal] = useState(false);
  const [error, setError] = useState('');

  const handleFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    setError('');
    const file = e.target.files?.[0];
    if (!file) return;
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      setError('Only PNG, JPEG, or WebP images are supported.');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setError('Please choose an image smaller than 5 MB.');
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || '');
      const img = new Image();
      img.onload = () => {
        setOriginalImg(img);
        setOriginalDataUrl(result);
        setRegions([]);
      };
      img.src = result;
    };
    reader.readAsDataURL(file);
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !originalImg) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const maxW = 640;
    const scale = Math.min(1, maxW / originalImg.width);
    canvas.width = Math.round(originalImg.width * scale);
    canvas.height = Math.round(originalImg.height * scale);

    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(originalImg, 0, 0, canvas.width, canvas.height);

    if (!showOriginal) {
      for (const r of regions) {
        if (r.mode === 'solid') {
          ctx.fillStyle = '#172033';
          ctx.fillRect(r.x, r.y, r.width, r.height);
          ctx.strokeStyle = '#00C9A7';
          ctx.lineWidth = 1.5;
          ctx.strokeRect(r.x, r.y, r.width, r.height);
        } else {
          ctx.save();
          ctx.beginPath();
          ctx.rect(r.x, r.y, r.width, r.height);
          ctx.clip();
          ctx.filter = 'blur(12px)';
          ctx.drawImage(originalImg, 0, 0, canvas.width, canvas.height);
          ctx.restore();
          ctx.fillStyle = 'rgba(23, 32, 51, 0.18)';
          ctx.fillRect(r.x, r.y, r.width, r.height);
          ctx.strokeStyle = '#6C5CE7';
          ctx.lineWidth = 1.5;
          ctx.strokeRect(r.x, r.y, r.width, r.height);
        }
      }
    }

    if (drawing) {
      const rx = Math.min(drawing.startX, drawing.curX);
      const ry = Math.min(drawing.startY, drawing.curY);
      const rw = Math.abs(drawing.curX - drawing.startX);
      const rh = Math.abs(drawing.curY - drawing.startY);
      ctx.strokeStyle = '#4F8CFF';
      ctx.lineWidth = 2;
      ctx.setLineDash([4, 4]);
      ctx.strokeRect(rx, ry, rw, rh);
      ctx.setLineDash([]);
    }

    const protectedUrl = canvas.toDataURL('image/png');
    onChange({
      publicImageDataUrl: protectedUrl,
      originalImageDataUrl: originalDataUrl,
      regions,
    });
  }, [originalImg, originalDataUrl, regions, drawing, showOriginal]);

  const getCoords = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    return {
      x: (e.clientX - rect.left) * scaleX,
      y: (e.clientY - rect.top) * scaleY,
    };
  };

  return (
    <div className="bg-white border border-[#E5E7F2] rounded-xl p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <Shield className="w-5 h-5 text-[#6C5CE7]" />
          <div>
            <h3 className="text-sm font-semibold text-[#172033]">
              {lang === 'ta' ? 'தனியுரிமை பாதுகாப்பு படம் (Privacy Shield)' : 'Privacy Shield Image Protection'}
            </h3>
            <p className="text-xs text-[#4F5D75]">
              {lang === 'ta'
                ? 'அடையாள எண், தொலைபேசி அல்லது முகவரி பகுதிகளை தேர்ந்தெடுத்து மறைக்கவும்.'
                : 'Drag across sensitive areas (ID numbers, phone numbers, addresses) to mask before publishing.'}
            </p>
          </div>
        </div>
        <label className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-medium bg-[#F7F7FF] text-[#172033] border border-[#D8DCF0] hover:border-[#6C5CE7] cursor-pointer transition-colors whitespace-nowrap shrink-0">
          <Upload className="w-4 h-4 text-[#6C5CE7]" />
          <span>{lang === 'ta' ? 'படம் பதிவேற்று' : 'Upload Photo'}</span>
          <input type="file" accept="image/png,image/jpeg,image/webp" onChange={handleFile} className="hidden" />
        </label>
      </div>

      {error && <p className="text-xs text-red-600 font-medium">{error}</p>}

      {originalImg ? (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[#EEF0FA]">
            <div className="flex items-center gap-1 p-1 bg-[#F7F7FF] rounded-lg border border-[#E5E7F2]">
              <button
                type="button"
                onClick={() => setMode('blur')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  mode === 'blur' ? 'bg-white text-[#6C5CE7] shadow-sm' : 'text-[#4F5D75]'
                }`}
              >
                {lang === 'ta' ? 'மங்கலாக்கு (Blur)' : 'Blur Region'}
              </button>
              <button
                type="button"
                onClick={() => setMode('solid')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  mode === 'solid' ? 'bg-white text-[#172033] shadow-sm' : 'text-[#4F5D75]'
                }`}
              >
                {lang === 'ta' ? 'திட மறைப்பு (Redact)' : 'Solid Redact'}
              </button>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setShowOriginal((v) => !v)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#4F5D75] hover:text-[#172033] border border-[#E5E7F2] rounded-lg whitespace-nowrap shrink-0"
              >
                {showOriginal ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                <span>{showOriginal ? 'Preview Protected' : 'Preview Original'}</span>
              </button>
              <button
                type="button"
                onClick={() => setRegions((prev) => prev.slice(0, -1))}
                disabled={regions.length === 0}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#4F5D75] hover:text-red-600 border border-[#E5E7F2] rounded-lg disabled:opacity-40 whitespace-nowrap shrink-0"
              >
                <Eraser className="w-3.5 h-3.5" />
                <span>Undo Mask ({regions.length})</span>
              </button>
            </div>
          </div>

          <div className="relative rounded-lg overflow-hidden border border-[#E5E7F2] bg-[#F7F7FF] flex justify-center">
            <canvas
              ref={canvasRef}
              onMouseDown={(e) => {
                const pt = getCoords(e);
                setDrawing({ startX: pt.x, startY: pt.y, curX: pt.x, curY: pt.y });
              }}
              onMouseMove={(e) => {
                if (!drawing) return;
                const pt = getCoords(e);
                setDrawing({ ...drawing, curX: pt.x, curY: pt.y });
              }}
              onMouseUp={(e) => {
                if (!drawing) return;
                const pt = getCoords(e);
                const x = Math.min(drawing.startX, pt.x);
                const y = Math.min(drawing.startY, pt.y);
                const width = Math.abs(pt.x - drawing.startX);
                const height = Math.abs(pt.y - drawing.startY);
                setDrawing(null);
                if (width > 12 && height > 12) {
                  setRegions((prev) => [
                    ...prev,
                    { x: Math.round(x), y: Math.round(y), width: Math.round(width), height: Math.round(height), mode, label: 'Sensitive Region' },
                  ]);
                }
              }}
              onMouseLeave={() => setDrawing(null)}
              className="max-w-full h-auto cursor-crosshair"
            />
          </div>
          <p className="text-xs text-[#4F5D75]">
            Protected version will be shown publicly ({regions.length} masked area{regions.length === 1 ? '' : 's'}). Original remains restricted to you and authorized staff.
          </p>
        </div>
      ) : (
        <div className="border border-dashed border-[#D8DCF0] rounded-lg p-6 text-center text-xs text-[#4F5D75]">
          {lang === 'ta'
            ? 'புகைப்படம் விருப்பமானது. பதிவேற்றிய பின் உணர்திறன் தகவல்களை மறைக்கலாம்.'
            : 'Optional photo upload. After uploading, drag boxes over any student ID, phone number, or personal mark to protect privacy.'}
        </div>
      )}
    </div>
  );
};
