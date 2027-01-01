import { useEffect, useState } from 'react';

export const CREATOR_PHOTO_URL = '/assets/aistudio/SAVE_20261230_014436_6e136532.jpg';

interface SplashScreenProps {
  onComplete: () => void;
}

export function SplashScreen({ onComplete }: SplashScreenProps) {
  const [progress, setProgress] = useState(0);
  const [fading, setFading] = useState(false);

  useEffect(() => {
    const start = performance.now();
    const duration = 3400;
    let raf = 0;
    let doneTimer = 0;

    const tick = (now: number) => {
      const pct = Math.min(100, ((now - start) / duration) * 100);
      setProgress(pct);
      if (pct < 100) {
        raf = requestAnimationFrame(tick);
      } else {
        setFading(true);
        doneTimer = window.setTimeout(onComplete, 520);
      }
    };

    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      window.clearTimeout(doneTimer);
    };
  }, [onComplete]);

  const handleSkip = () => {
    if (fading) return;
    setFading(true);
    window.setTimeout(onComplete, 320);
  };

  return (
    <div
      onClick={handleSkip}
      className={`fixed inset-0 z-50 flex flex-col items-center justify-center p-6 transition-opacity duration-500 cursor-pointer ${
        fading ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
      style={{
        background:
          'radial-gradient(circle at 25% 20%, rgba(160, 42, 48, 0.24), transparent 46%), radial-gradient(circle at 78% 76%, rgba(56, 128, 138, 0.22), transparent 50%), rgba(5, 8, 12, 0.92)',
      }}
    >
      {/* iOS Liquid Glass Intro Card */}
      <div className="liquid-glass glass-sheen splash-rise relative flex w-full max-w-sm flex-col items-center rounded-[36px] px-8 py-9 text-center">
        {/* Soft specular glow behind portrait */}
        <div
          className="relative mb-5 h-32 w-32 rounded-full p-[3px]"
          style={{
            background:
              'linear-gradient(145deg, rgba(255,255,255,0.68), rgba(255,255,255,0.12) 55%, rgba(217,59,63,0.45))',
            boxShadow: '0 14px 36px rgba(0, 0, 0, 0.52)',
          }}
        >
          <div className="h-full w-full overflow-hidden rounded-full bg-[#10161d]">
            <img
              src={CREATOR_PHOTO_URL}
              alt="VAMSI G"
              referrerPolicy="no-referrer"
              className="h-full w-full object-cover object-top"
            />
          </div>
        </div>

        <p className="text-[11px] font-medium tracking-[0.26em] text-[#b8c6d1]/90 uppercase">
          Created by
        </p>
        <h1 className="font-display mt-1 text-4xl font-bold tracking-[0.14em] text-white leading-none">
          VAMSI G
        </h1>

        <div className="my-5 h-px w-24 bg-gradient-to-r from-transparent via-white/30 to-transparent" />

        <div className="font-display text-lg font-semibold tracking-[0.3em] text-[#e5ecf2]/90">
          NIGHTWARD
        </div>
        <p className="mt-1 text-xs text-[#9fb0bc]">
          Co-op Survival Horror
        </p>

        {/* Liquid Glass Progress Track */}
        <div className="mt-6 h-1.5 w-full overflow-hidden rounded-full bg-white/12 p-[1px]">
          <div
            className="h-full rounded-full transition-[width] duration-75"
            style={{
              width: `${progress}%`,
              background:
                'linear-gradient(90deg, rgba(255,255,255,0.65), rgba(235,88,92,0.95))',
            }}
          />
        </div>

        <span className="mt-3 text-[11px] text-[#9aaab6]">
          Tap anywhere to continue
        </span>
      </div>
    </div>
  );
}
