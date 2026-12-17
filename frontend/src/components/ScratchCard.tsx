import { useEffect, useRef, useState } from 'react';
import { Sparkles } from 'lucide-react';

interface ScratchCardProps {
  assignedName: string | null;
  alreadyRevealed: boolean;
  onScratchComplete: () => Promise<void>;
}

export function ScratchCard({
  assignedName,
  alreadyRevealed,
  onScratchComplete,
}: ScratchCardProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const isDrawingRef = useRef(false);
  const revealedRef = useRef(alreadyRevealed);
  const [scratchedPercent, setScratchedPercent] = useState(alreadyRevealed ? 100 : 0);
  const [isRevealed, setIsRevealed] = useState(alreadyRevealed);

  useEffect(() => {
    revealedRef.current = alreadyRevealed;
    setIsRevealed(alreadyRevealed);
    if (alreadyRevealed) {
      setScratchedPercent(100);
    }
  }, [alreadyRevealed]);

  useEffect(() => {
    if (isRevealed) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const width = canvas.width;
    const height = canvas.height;

    // Gold foil gradient
    const grad = ctx.createLinearGradient(0, 0, width, height);
    grad.addColorStop(0, '#d97706');
    grad.addColorStop(0.5, '#fbbf24');
    grad.addColorStop(1, '#b45309');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);

    // Subtle festive pattern
    ctx.fillStyle = 'rgba(255,255,255,0.18)';
    ctx.font = 'bold 18px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('✨ SCRATCH HERE TO REVEAL ✨', width / 2, height / 2 - 6);
    ctx.font = '13px sans-serif';
    ctx.fillText('🎄 Secret Santa 2026 🎁', width / 2, height / 2 + 20);
  }, [isRevealed]);

  const calculateScratchedPercent = (canvas: HTMLCanvasElement) => {
    const ctx = canvas.getContext('2d');
    if (!ctx) return 0;
    const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const pixels = imageData.data;
    let transparent = 0;
    const total = pixels.length / 4;
    // Sample every 4th pixel for fast calculation
    for (let i = 3; i < pixels.length; i += 16) {
      if (pixels[i] < 128) transparent++;
    }
    return Math.round((transparent / (total / 4)) * 100);
  };

  const scratchAt = (clientX: number, clientY: number) => {
    const canvas = canvasRef.current;
    if (!canvas || revealedRef.current) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    const x = (clientX - rect.left) * scaleX;
    const y = (clientY - rect.top) * scaleY;

    ctx.globalCompositeOperation = 'destination-out';
    ctx.beginPath();
    ctx.arc(x, y, 22, 0, Math.PI * 2);
    ctx.fill();

    const pct = calculateScratchedPercent(canvas);
    setScratchedPercent(pct);

    if (pct >= 45 && !revealedRef.current) {
      revealedRef.current = true;
      setIsRevealed(true);
      onScratchComplete();
    }
  };

  return (
    <div className="relative w-full max-w-sm mx-auto rounded-2xl overflow-hidden shadow-xl border-2 border-amber-400 bg-gradient-to-br from-red-800 via-red-700 to-emerald-900 text-white">
      {/* Underlying Revealed Card */}
      <div className="p-8 text-center min-h-[210px] flex flex-col items-center justify-center">
        <div className="inline-flex items-center gap-1.5 text-amber-300 text-xs font-bold uppercase tracking-widest mb-2">
          <Sparkles className="w-4 h-4" />
          Secret Santa 2026
          <Sparkles className="w-4 h-4" />
        </div>
        <p className="text-sm text-red-100">Your assigned person is...</p>
        <div className="mt-2 text-2xl sm:text-3xl font-extrabold text-amber-300 tracking-wide">
          {assignedName || '...'}
        </div>
        <p className="mt-3 text-xs text-emerald-200">Happy Gifting! 🎁</p>
      </div>

      {/* Gold Foil Scratch Canvas */}
      {!isRevealed && (
        <canvas
          ref={canvasRef}
          width={360}
          height={210}
          onPointerDown={(e) => {
            isDrawingRef.current = true;
            e.currentTarget.setPointerCapture(e.pointerId);
            scratchAt(e.clientX, e.clientY);
          }}
          onPointerMove={(e) => {
            if (!isDrawingRef.current) return;
            scratchAt(e.clientX, e.clientY);
          }}
          onPointerUp={() => {
            isDrawingRef.current = false;
          }}
          onPointerCancel={() => {
            isDrawingRef.current = false;
          }}
          className="absolute inset-0 w-full h-full touch-none cursor-crosshair"
        />
      )}

      {!isRevealed && (
        <div className="bg-black/30 text-center py-1.5 text-xs text-amber-200">
          Scratched: {scratchedPercent}% (reveal at 45%)
        </div>
      )}
    </div>
  );
}
