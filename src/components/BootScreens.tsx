import React, { useEffect, useRef, useState } from 'react';
import { CheckCircle2, Download, Loader2, SkipForward } from 'lucide-react';
import { MapId } from '../game/types';

const ART_THAR = '/src/assets/images/loading_dhayari_thar_1796983852666.jpg';
const ART_CRUISER = '/src/assets/images/loading_monsoon_cruiser_1796983854157.jpg';

interface DownloadingScreenProps {
  areaName: string;
  city: string;
  mapId: MapId;
  graphicsQuality: 'low' | 'medium' | 'high';
  shadowsEnabled: boolean;
  onComplete: () => void;
}

export const DownloadingScreen: React.FC<DownloadingScreenProps> = ({
  areaName,
  city,
  mapId,
  graphicsQuality,
  shadowsEnabled,
  onComplete,
}) => {
  const [progress, setProgress] = useState(0);
  const [imgFailed, setImgFailed] = useState(false);
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;

  const totalSizeMb = graphicsQuality === 'high' ? 300.0 : graphicsQuality === 'medium' ? 165.0 : 85.0;

  useEffect(() => {
    let raf = 0;
    let doneTimer = 0;
    let finished = false;
    const start = performance.now();
    const durationMs = 2500;

    const finishOnce = () => {
      if (finished) return;
      finished = true;
      onCompleteRef.current();
    };

    const step = (now: number) => {
      const elapsed = now - start;
      const t = Math.min(1, elapsed / durationMs);
      const eased = t < 0.85 ? (t / 0.85) * 0.92 : 0.92 + ((t - 0.85) / 0.15) * 0.08;
      setProgress(Math.min(100, eased * 100));

      if (t < 1) {
        raf = requestAnimationFrame(step);
      } else {
        doneTimer = window.setTimeout(finishOnce, 240);
      }
    };

    raf = requestAnimationFrame(step);
    return () => {
      finished = true;
      cancelAnimationFrame(raf);
      window.clearTimeout(doneTimer);
    };
  }, []);

  const downloadedMb = (progress / 100) * totalSizeMb;
  const speedMbps = progress >= 99 ? 0 : (graphicsQuality === 'high' ? 88.4 : 54.2) + Math.sin(progress * 0.35) * 12.6;

  const currentPackLabel =
    progress < 30
      ? graphicsQuality === 'high'
        ? 'Baking 1024px PBR Asphalt, Brick & Foliage Textures'
        : `Downloading ${mapId === 'pune_dhayari' ? 'Pune Dhayari 300m' : areaName} Map Data`
      : progress < 60
        ? shadowsEnabled
          ? 'Compiling 2048px Soft Real-Time Shadow & Sun Shaders'
          : 'Downloading Sherpa 4x4, Toofan 350 & Auto Pack'
        : progress < 86
          ? `Loading ${mapId === 'pune_dhayari' ? 'Pune Dhayari 300m & Mutha Canal' : areaName} Geometry`
          : progress < 100
            ? 'Verifying Vehicles, Traffic & Monsoon Audio'
            : 'High Graphics Pack Ready';

  return (
    <div className="fixed inset-0 z-40 flex flex-col justify-between bg-stone-950 text-stone-100 overflow-hidden">
      {/* Backdrop Illustration with CSS Gradient Fallback */}
      <div className="absolute inset-0 bg-gradient-to-br from-stone-950 via-amber-950/35 to-stone-950">
        {!imgFailed && (
          <img
            src={ART_THAR}
            alt="Nagar Five Indian neighborhood street with red 4x4 SUV at sunset"
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            className="w-full h-full object-cover opacity-55 scale-105"
          />
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-stone-950 via-stone-950/65 to-stone-950/80" />
      </div>

      {/* Top Header */}
      <div className="relative z-10 flex items-center justify-between px-5 py-4 sm:px-10 sm:py-7">
        <div>
          <p className="text-xs font-semibold tracking-widest text-amber-400 uppercase">
            Open World India · {city}
          </p>
          <h1 className="font-display text-3xl sm:text-5xl font-bold tracking-tight text-white mt-0.5">
            NAGAR FIVE
          </h1>
        </div>

        <button
          type="button"
          onClick={() => onCompleteRef.current()}
          className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-stone-900/90 hover:bg-stone-800 border border-stone-700 text-stone-200 text-xs font-semibold transition-colors whitespace-nowrap shrink-0"
        >
          <span>Skip</span>
          <SkipForward className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Bottom Download Progress Panel */}
      <div className="relative z-10 w-full max-w-3xl mx-auto px-5 pb-8 sm:px-10 sm:pb-12">
        <div className="rounded-2xl border border-stone-800 bg-stone-950/92 p-5 sm:p-6 shadow-2xl space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              {progress >= 100 ? (
                <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
              ) : (
                <Download className="w-5 h-5 text-amber-400 shrink-0" />
              )}
              <div className="min-w-0">
                <h2 className="font-display text-base sm:text-lg font-bold text-white truncate">
                  {progress >= 100
                    ? 'High Graphics Pack Ready'
                    : graphicsQuality === 'high'
                      ? 'Downloading 300 MB High Graphics Pack'
                      : 'Downloading Game Resources'}
                </h2>
                <p className="text-xs text-stone-300 truncate">{currentPackLabel}</p>
              </div>
            </div>

            <div className="flex items-center gap-3 text-xs font-mono-num text-stone-300 shrink-0">
              <span>
                {downloadedMb.toFixed(1)} / {totalSizeMb.toFixed(1)} MB
              </span>
              {progress < 99 && (
                <span className="text-amber-400 font-semibold">{speedMbps.toFixed(1)} MB/s</span>
              )}
              <span className="text-white font-bold text-sm">{Math.round(progress)}%</span>
            </div>
          </div>

          {/* Progress Bar */}
          <div className="w-full h-3 rounded-full bg-stone-800 overflow-hidden border border-stone-700/70">
            <div
              className="h-full bg-gradient-to-r from-amber-500 via-amber-400 to-emerald-400 transition-all duration-100"
              style={{ width: `${progress}%` }}
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-stone-400">
            <span>
              {mapId === 'pune_dhayari' ? 'Pune Dhayari 300m Map' : areaName} ·{' '}
              {graphicsQuality === 'high' ? '1024px PBR Textures' : 'Standard Textures'}
            </span>
            <span>
              {shadowsEnabled ? '2048px Real-Time Shadows ON' : 'Shadows OFF'}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};

interface LoadingScreenProps {
  destination: 'menu' | 'playing';
  areaName: string;
  city: string;
  mapId: MapId;
  onComplete: () => void;
}

const GAMEPLAY_TIPS = [
  'Visit Sharma Kirana or Patil Corner Shop for hot chai to restore health.',
  'Switch between Analog Joystick and Left / Right steering buttons in Settings.',
  'Adjust target frame rate between 30, 45, and 60 FPS anytime from the HUD or Graphics menu.',
  'Take the Sherpa 4x4 Thar or Toofan 350 cruiser across the Mutha Canal Bridge in Dhayari Phata.',
];

export const LoadingScreen: React.FC<LoadingScreenProps> = ({
  destination,
  areaName,
  city,
  mapId,
  onComplete,
}) => {
  const [progress, setProgress] = useState(0);
  const [slideIndex, setSlideIndex] = useState(0);
  const [failedSlides, setFailedSlides] = useState<Record<number, boolean>>({});
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;

  useEffect(() => {
    setProgress(0);
    setSlideIndex(0);
    let raf = 0;
    let doneTimer = 0;
    let finished = false;
    const start = performance.now();
    const durationMs = destination === 'menu' ? 2300 : 1450;

    const finishOnce = () => {
      if (finished) return;
      finished = true;
      onCompleteRef.current();
    };

    const slideTimer = window.setInterval(() => {
      setSlideIndex((prev) => (prev + 1) % 2);
    }, 1150);

    const step = (now: number) => {
      const t = Math.min(1, (now - start) / durationMs);
      setProgress(t * 100);

      if (t < 1) {
        raf = requestAnimationFrame(step);
      } else {
        doneTimer = window.setTimeout(finishOnce, 180);
      }
    };

    raf = requestAnimationFrame(step);
    return () => {
      finished = true;
      cancelAnimationFrame(raf);
      window.clearInterval(doneTimer);
      window.clearInterval(slideTimer);
    };
  }, [destination]);

  const slides = [
    {
      src: ART_CRUISER,
      alt: 'Cruiser motorcycle and Indian neighborhood shops along wet road at dusk',
      caption: mapId === 'pune_dhayari' ? 'Sinhagad Road · Mutha Canal' : `${areaName} · Market Street`,
    },
    {
      src: ART_THAR,
      alt: 'Red 4x4 SUV parked by roadside chai stall in Indian neighborhood',
      caption: `${areaName} · ${city}`,
    },
  ];

  const activeSlide = slides[slideIndex];
  const tip = GAMEPLAY_TIPS[(slideIndex + (destination === 'playing' ? 2 : 0)) % GAMEPLAY_TIPS.length];

  const statusText =
    progress < 30
      ? 'Initializing 3D World Geometry...'
      : progress < 65
        ? `Loading ${mapId === 'pune_dhayari' ? 'Dhayari Phata' : areaName} Traffic & Pedestrians...`
        : progress < 95
          ? 'Preparing Day-Night Lighting & Vehicle Physics...'
          : destination === 'playing'
            ? `Entering ${areaName}...`
            : 'Opening Main Menu...';

  return (
    <div className="fixed inset-0 z-40 flex flex-col justify-between bg-stone-950 text-stone-100 overflow-hidden">
      {/* Rotating Artwork Backdrop */}
      <div className="absolute inset-0 bg-gradient-to-tr from-stone-950 via-stone-900 to-amber-950/40">
        {!failedSlides[slideIndex] && (
          <img
            key={activeSlide.src}
            src={activeSlide.src}
            alt={activeSlide.alt}
            referrerPolicy="no-referrer"
            onError={() => setFailedSlides((prev) => ({ ...prev, [slideIndex]: true }))}
            className="w-full h-full object-cover opacity-80 transition-transform duration-1000 scale-105"
          />
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-stone-950 via-stone-950/40 to-stone-950/75" />
      </div>

      {/* Top Brand & Location */}
      <div className="relative z-10 flex items-center justify-between px-5 py-4 sm:px-10 sm:py-7">
        <div>
          <p className="text-xs font-semibold tracking-widest text-amber-400 uppercase">
            {activeSlide.caption}
          </p>
          <h1 className="font-display text-3xl sm:text-5xl font-bold tracking-tight text-white mt-0.5">
            NAGAR FIVE
          </h1>
        </div>

        <button
          type="button"
          onClick={() => onCompleteRef.current()}
          className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-stone-950/85 hover:bg-stone-800 border border-stone-700 text-stone-200 text-xs font-semibold transition-colors whitespace-nowrap shrink-0"
        >
          <span>Skip</span>
          <SkipForward className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Bottom Tip & Loading Progress */}
      <div className="relative z-10 w-full px-5 pb-6 sm:px-10 sm:pb-10 space-y-3">
        <div className="max-w-2xl">
          <p className="text-[11px] font-bold tracking-widest text-amber-400 uppercase">
            Neighborhood Tip
          </p>
          <p className="text-sm sm:text-base font-medium text-stone-100 mt-1">
            {tip}
          </p>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 pt-2 border-t border-stone-800/90">
          <div className="flex items-center gap-2.5 text-xs sm:text-sm font-semibold text-white">
            <Loader2 className="w-4 h-4 text-amber-400 animate-spin shrink-0" />
            <span>{statusText}</span>
          </div>

          <div className="flex items-center gap-3 w-full sm:w-72">
            <div className="flex-1 h-2 rounded-full bg-stone-800 overflow-hidden">
              <div
                className="h-full bg-amber-400 transition-all duration-75"
                style={{ width: `${progress}%` }}
              />
            </div>
            <span className="font-mono-num text-xs font-bold text-amber-300 w-10 text-right">
              {Math.round(progress)}%
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};
