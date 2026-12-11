import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Car,
  Compass,
  Flag,
  Gauge,
  Hand,
  MapPin,
  Maximize2,
  Minimize2,
  Monitor,
  Pause,
  Play,
  Power,
  RotateCcw,
  Settings,
  Smartphone,
  Volume2,
  X,
} from 'lucide-react';
import { DownloadingScreen, LoadingScreen } from './components/BootScreens';
import { MobileControls } from './components/MobileControls';
import { Minimap } from './components/Minimap';
import { OfflineIndicator, PWAInstallButton } from './components/PWAInstallButton';
import { SettingsModal, SettingsTab } from './components/SettingsModal';
import { GameEngine } from './game/GameEngine';
import {
  ControlInputs,
  DEFAULT_SETTINGS,
  GameHudState,
  GameSettings,
  LOCAL_AREA_PRESETS,
  MissionDef,
  ScreenMode,
  TargetFps,
} from './game/types';

const STORAGE_KEY = 'nagar_five_settings_v4';

const AVAILABLE_MISSIONS: MissionDef[] = [
  {
    id: 'chai_express',
    title: 'Chai & Kirana Express',
    subtitle: 'Deliver hot chai & groceries to 3 homes across the neighborhood.',
    giver: 'Sharma Ji',
    reward: 850,
    timeLimitSec: 95,
    steps: [],
  },
  {
    id: 'thar_trial',
    title: 'Thar Sherpa Chowk Run',
    subtitle: 'Take the Sherpa 4x4 SUV through all neighborhood speed checkpoints!',
    giver: 'Raju Mechanic',
    reward: 1500,
    timeLimitSec: 75,
    requiredVehicle: 'thar',
    steps: [],
  },
  {
    id: 'auto_shuttle',
    title: 'Auto-Rickshaw Rush Hour',
    subtitle: 'Pick up passengers from Mandir Chowk and drop them at Bharat Garage.',
    giver: 'Pappu Auto',
    reward: 1100,
    timeLimitSec: 80,
    steps: [],
  },
  {
    id: 'night_patrol',
    title: 'Mohalla Perimeter Patrol',
    subtitle: 'Cruise around all four corner junctions to secure the neighborhood.',
    giver: 'Chowkidar Singh',
    reward: 1300,
    timeLimitSec: 90,
    steps: [],
  },
];

const INITIAL_HUD: GameHudState = {
  playerX: -10,
  playerZ: -7.8,
  playerHeading: 0,
  cameraHeading: 0,
  health: 100,
  stamina: 100,
  cash: 500,
  missionsCompleted: 0,
  inVehicle: null,
  nearbyVehicle: null,
  nearbyBuilding: null,
  activeMission: null,
  missionBanner: null,
  timeOfDayLabel: '11:00 AM',
  timeNormalized: 0.46,
  fps: 60,
  minimapEntities: [],
  isRunning: false,
  worldBound: 150,
};

function loadInitialSettings(): GameSettings {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    return { ...DEFAULT_SETTINGS, ...JSON.parse(raw) };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<GameEngine | null>(null);

  const [settings, setSettings] = useState<GameSettings>(loadInitialSettings);
  const [screen, setScreen] = useState<ScreenMode>('downloading');
  const [loadingTarget, setLoadingTarget] = useState<'menu' | 'playing'>('menu');
  const [hud, setHud] = useState<GameHudState>(INITIAL_HUD);
  const [settingsTab, setSettingsTab] = useState<SettingsTab | null>(null);
  const [showMissions, setShowMissions] = useState(false);
  const [contextLost, setContextLost] = useState(false);
  const [mobileRunToggle, setMobileRunToggle] = useState(false);
  const [isMobileViewport, setIsMobileViewport] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth <= 900 : false
  );
  const [isFullscreen, setIsFullscreen] = useState(false);

  const keysDown = useRef<Set<string>>(new Set());
  const isMouseDragging = useRef(false);
  const prevMouse = useRef({ x: 0, y: 0 });
  const screenRef = useRef<ScreenMode>('downloading');
  screenRef.current = screen;

  const isTouchDevice = useMemo(() => {
    if (typeof window === 'undefined') return false;
    return 'ontouchstart' in window || navigator.maxTouchPoints > 0;
  }, []);

  useEffect(() => {
    const onResize = () => setIsMobileViewport(window.innerWidth <= 900);
    const onFullscreen = () => setIsFullscreen(Boolean(document.fullscreenElement));
    window.addEventListener('resize', onResize);
    document.addEventListener('fullscreenchange', onFullscreen);
    return () => {
      window.removeEventListener('resize', onResize);
      document.removeEventListener('fullscreenchange', onFullscreen);
    };
  }, []);

  const showMobileControls =
    settings.touchControls === 'on' ||
    (settings.touchControls === 'auto' && (isTouchDevice || isMobileViewport));

  // Initialize Three.js GameEngine once
  useEffect(() => {
    const el = mountRef.current;
    if (!el) return;
    const engine = new GameEngine(
      el,
      settings,
      (nextHud) => setHud(nextHud),
      (lost) => setContextLost(lost)
    );
    engineRef.current = engine;

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Sync settings to engine and localStorage
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
    } catch {
      // ignore storage errors
    }
    engineRef.current?.applySettings(settings);
  }, [settings]);

  // Sync screen mode to engine
  useEffect(() => {
    engineRef.current?.setScreenMode(screen);
  }, [screen]);

  // Keyboard Controls
  useEffect(() => {
    const syncKeyboardInputs = () => {
      const k = keysDown.current;
      const forward = (k.has('KeyW') || k.has('ArrowUp') ? 1 : 0) - (k.has('KeyS') || k.has('ArrowDown') ? 1 : 0);
      const strafe = (k.has('KeyD') || k.has('ArrowRight') ? 1 : 0) - (k.has('KeyA') || k.has('ArrowLeft') ? 1 : 0);

      engineRef.current?.setInputs({
        moveX: strafe,
        moveY: forward,
        steer: -strafe,
        accelerate: forward > 0,
        brake: forward < 0,
        sprint: k.has('ShiftLeft') || k.has('ShiftRight'),
        jump: k.has('Space'),
        horn: k.has('KeyH'),
      });
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;

      if (e.code === 'Escape') {
        if (settingsTab) {
          setSettingsTab(null);
          return;
        }
        if (showMissions) {
          setShowMissions(false);
          return;
        }
        if (screenRef.current === 'playing') {
          setScreen('paused');
        } else if (screenRef.current === 'paused') {
          setScreen('playing');
        }
        return;
      }

      if (screenRef.current !== 'playing') return;

      if (e.code === 'KeyF' && !e.repeat) {
        engineRef.current?.triggerEnterExitVehicle();
      } else if (e.code === 'KeyE' && !e.repeat) {
        engineRef.current?.triggerInteract();
      } else if (e.code === 'KeyM' && !e.repeat) {
        setShowMissions((prev) => !prev);
      }

      keysDown.current.add(e.code);
      syncKeyboardInputs();
    };

    const onKeyUp = (e: KeyboardEvent) => {
      keysDown.current.delete(e.code);
      syncKeyboardInputs();
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [settingsTab, showMissions]);

  const handleCanvasMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    if (screen !== 'playing') return;
    isMouseDragging.current = true;
    prevMouse.current = { x: e.clientX, y: e.clientY };
    engineRef.current?.audio.unlock();
  };

  const handleCanvasMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!isMouseDragging.current || screen !== 'playing') return;
    const dx = e.clientX - prevMouse.current.x;
    const dy = e.clientY - prevMouse.current.y;
    prevMouse.current = { x: e.clientX, y: e.clientY };
    engineRef.current?.addLookDelta(dx, dy);
  };

  const handleCanvasMouseUp = () => {
    isMouseDragging.current = false;
  };

  const handleMobileInputs = (partial: Partial<ControlInputs>) => {
    engineRef.current?.setInputs(partial);
  };

  const toggleMobileRun = () => {
    const next = !mobileRunToggle;
    setMobileRunToggle(next);
    engineRef.current?.setInputs({ sprint: next });
  };

  const startGame = () => {
    engineRef.current?.audio.unlock();
    setSettingsTab(null);
    setShowMissions(false);
    setLoadingTarget('playing');
    setScreen('loading');
  };

  const startMission = (id: string) => {
    setShowMissions(false);
    setScreen('playing');
    engineRef.current?.startMissionById(id);
  };

  const cycleTargetFps = () => {
    const order: TargetFps[] = [30, 45, 60];
    const next = order[(order.indexOf(settings.targetFps) + 1) % order.length] || 45;
    setSettings({ ...settings, targetFps: next });
  };

  const toggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen?.();
      } else {
        await document.exitFullscreen?.();
      }
    } catch {
      // Ignore fullscreen denial in restricted iframes
    }
  };

  return (
    <div className="relative w-full h-full overflow-hidden bg-stone-950">
      {/* Dedicated WebGL Viewport Container */}
      <div
        ref={mountRef}
        onMouseDown={handleCanvasMouseDown}
        onMouseMove={handleCanvasMouseMove}
        onMouseUp={handleCanvasMouseUp}
        onMouseLeave={handleCanvasMouseUp}
        className="fixed inset-0 w-full h-full cursor-grab active:cursor-grabbing"
      />

      {/* WebGL Context Lost Banner */}
      {contextLost && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-stone-950/95 p-6 text-center">
          <div className="max-w-md rounded-2xl border border-stone-700 bg-stone-900 p-6">
            <h2 className="font-display text-xl font-bold text-amber-400">3D Graphics Paused</h2>
            <p className="mt-2 text-sm text-stone-300">
              Your device temporarily paused WebGL graphics. Tap reload if it does not resume automatically.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-4 px-5 py-2 rounded-lg bg-amber-500 text-stone-950 text-xs font-bold"
            >
              Reload Game
            </button>
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* STARTING DOWNLOADING & NEXT LOADING SCREENS                         */}
      {/* =================================================================== */}
      {screen === 'downloading' && (
        <DownloadingScreen
          areaName={settings.areaName}
          city={settings.city}
          mapId={settings.mapId}
          graphicsQuality={settings.graphicsQuality}
          shadowsEnabled={settings.shadowsEnabled}
          onComplete={() => {
            setLoadingTarget('menu');
            setScreen('loading');
          }}
        />
      )}

      {screen === 'loading' && (
        <LoadingScreen
          destination={loadingTarget}
          areaName={settings.areaName}
          city={settings.city}
          mapId={settings.mapId}
          onComplete={() => setScreen(loadingTarget)}
        />
      )}

      {/* =================================================================== */}
      {/* MAIN MENU OVERLAY                                                   */}
      {/* =================================================================== */}
      {screen === 'menu' && (
        <div className="pointer-events-none fixed inset-0 z-30 flex items-center justify-start p-4 sm:p-10 bg-gradient-to-r from-stone-950/90 via-stone-950/55 to-transparent">
          <div className="pointer-events-auto w-full max-w-md max-h-[92vh] overflow-y-auto pr-1 space-y-5">
            <div>
              <p className="text-xs font-semibold tracking-widest text-amber-400 uppercase">
                Open World India · {settings.city}
              </p>
              <h1 className="font-display text-4xl sm:text-5xl font-bold tracking-tight text-white mt-1">
                NAGAR FIVE
              </h1>
              <p className="text-sm text-stone-300 mt-1.5">
                Explore {settings.areaName} — drive the Sherpa 4x4 Thar, cruise on a Toofan 350, or run neighborhood missions.
              </p>
            </div>

            {/* Quick Local Area & Map Selector */}
            <div className="rounded-xl border border-stone-800 bg-stone-950/85 p-3.5">
              <div className="flex items-center justify-between text-xs text-stone-400 mb-2">
                <span className="font-semibold text-stone-200">Map & Local Area</span>
                <span className="font-mono-num text-amber-400">
                  {settings.mapId === 'pune_dhayari' ? 'Pune Dhayari · ' : ''}
                  {settings.platePrefix}
                </span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {LOCAL_AREA_PRESETS.map((p) => {
                  const active = settings.areaName === p.name && settings.city === p.city;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() =>
                        setSettings({
                          ...settings,
                          mapId: p.mapId,
                          areaName: p.name,
                          city: p.city,
                          platePrefix: p.platePrefix,
                        })
                      }
                      className={`px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                        active
                          ? 'bg-amber-500 text-stone-950 font-semibold'
                          : 'bg-stone-900 text-stone-300 border border-stone-800 hover:border-stone-600'
                      }`}
                    >
                      {p.id === 'pune_dhayari' ? 'Pune Dhayari' : p.name}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 5 Requested Main Menu Buttons */}
            <div className="flex flex-col gap-2.5">
              <button
                type="button"
                onClick={startGame}
                className="flex items-center justify-between px-5 py-3.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-stone-950 font-display text-lg font-bold tracking-wide transition-colors shadow-lg"
              >
                <span>START GAME</span>
                <Play className="w-5 h-5 fill-current" />
              </button>

              <button
                type="button"
                onClick={() => setSettingsTab('settings')}
                className="flex items-center justify-between px-5 py-3 rounded-xl bg-stone-900/95 hover:bg-stone-800 border border-stone-700/80 text-stone-100 font-display text-base font-semibold tracking-wide transition-colors"
              >
                <span>SETTINGS</span>
                <Settings className="w-4 h-4 text-stone-400" />
              </button>

              <button
                type="button"
                onClick={() => setSettingsTab('graphics')}
                className="flex items-center justify-between px-5 py-3 rounded-xl bg-stone-900/95 hover:bg-stone-800 border border-stone-700/80 text-stone-100 font-display text-base font-semibold tracking-wide transition-colors"
              >
                <span>GRAPHICS</span>
                <Monitor className="w-4 h-4 text-stone-400" />
              </button>

              <button
                type="button"
                onClick={() => setSettingsTab('sound')}
                className="flex items-center justify-between px-5 py-3 rounded-xl bg-stone-900/95 hover:bg-stone-800 border border-stone-700/80 text-stone-100 font-display text-base font-semibold tracking-wide transition-colors"
              >
                <span>SOUND</span>
                <Volume2 className="w-4 h-4 text-stone-400" />
              </button>

              <PWAInstallButton variant="menu" />

              <button
                type="button"
                onClick={() => setScreen('exited')}
                className="flex items-center justify-between px-5 py-3 rounded-xl bg-stone-950/90 hover:bg-rose-950/70 border border-stone-800 hover:border-rose-700/60 text-stone-300 hover:text-rose-200 font-display text-base font-semibold tracking-wide transition-colors"
              >
                <span>EXIT GAME</span>
                <Power className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* IN-GAME HUD                                                         */}
      {/* =================================================================== */}
      {screen === 'playing' && (
        <div className="pointer-events-none fixed inset-0 z-10">
          {/* Top-Left Player Status & Quick Actions */}
          <div className="pointer-events-auto absolute top-3 left-3 sm:top-4 sm:left-4 flex flex-col gap-2 max-w-[260px]">
            <div className="rounded-xl border border-stone-700/80 bg-stone-950/88 px-3.5 py-2.5 shadow-lg">
              <div className="flex items-center justify-between gap-4 text-xs">
                <span className="font-semibold text-amber-400 truncate">
                  {settings.areaName}
                </span>
                <span className="font-mono-num text-stone-300 shrink-0">
                  {hud.timeOfDayLabel}
                </span>
              </div>

              {/* Health & Stamina Bars */}
              <div className="mt-2 space-y-1.5">
                <div className="flex items-center gap-2">
                  <span className="text-[10px] font-bold text-emerald-400 w-7">HP</span>
                  <div className="flex-1 h-2 rounded-full bg-stone-800 overflow-hidden">
                    <div
                      className="h-full bg-emerald-500 transition-all duration-150"
                      style={{ width: `${Math.max(0, Math.min(100, hud.health))}%` }}
                    />
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-[10px] font-bold text-sky-400 w-7">STM</span>
                  <div className="flex-1 h-1.5 rounded-full bg-stone-800 overflow-hidden">
                    <div
                      className="h-full bg-sky-400 transition-all duration-150"
                      style={{ width: `${Math.max(0, Math.min(100, hud.stamina))}%` }}
                    />
                  </div>
                </div>
              </div>

              <div className="mt-2 flex items-center justify-between text-xs border-t border-stone-800 pt-1.5">
                <span className="font-mono-num font-bold text-emerald-400">
                  ₹{hud.cash.toLocaleString('en-IN')}
                </span>
                <span className="text-stone-400">
                  Missions: <strong className="text-stone-200 font-mono-num">{hud.missionsCompleted}</strong>
                </span>
              </div>
            </div>

            {/* Pause, Missions, Mobile Touch, FPS & Fullscreen Controls */}
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setScreen('paused')}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-stone-950/90 border border-stone-700 text-stone-100 text-xs font-semibold hover:bg-stone-800"
              >
                <Pause className="w-3.5 h-3.5" />
                <span>Pause</span>
              </button>
              <button
                type="button"
                onClick={() => setShowMissions(true)}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-stone-950/90 border border-stone-700 text-amber-300 text-xs font-semibold hover:bg-stone-800"
              >
                <Flag className="w-3.5 h-3.5" />
                <span>Missions</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  setSettings({
                    ...settings,
                    touchControls: showMobileControls ? 'off' : 'on',
                  })
                }
                title="Toggle On-Screen Mobile Controls"
                className={`p-1.5 rounded-lg border text-xs transition-colors ${
                  showMobileControls
                    ? 'bg-amber-500 border-amber-400 text-stone-950'
                    : 'bg-stone-950/90 border-stone-700 text-stone-300 hover:bg-stone-800'
                }`}
              >
                <Smartphone className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={cycleTargetFps}
                title="Cycle Frame Rate Limit (30 / 45 / 60 FPS)"
                className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-stone-950/90 border border-stone-700 text-emerald-400 text-xs font-mono-num font-bold hover:bg-stone-800"
              >
                <Gauge className="w-3.5 h-3.5" />
                <span>{hud.fps}/{settings.targetFps}</span>
              </button>
              <button
                type="button"
                onClick={toggleFullscreen}
                title="Toggle Fullscreen"
                className="p-1.5 rounded-lg bg-stone-950/90 border border-stone-700 text-stone-300 hover:bg-stone-800"
              >
                {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
              </button>
            </div>
          </div>

          {/* Top-Right: Active Mission & Vehicle Speedometer */}
          <div className="pointer-events-auto absolute top-3 right-3 sm:top-4 sm:right-4 flex flex-col items-end gap-2 max-w-[270px]">
            {hud.activeMission && (
              <div className="w-full rounded-xl border border-emerald-500/50 bg-stone-950/90 px-3.5 py-2.5 shadow-lg">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-emerald-400 truncate">
                    {hud.activeMission.mission.title}
                  </span>
                  <span className="font-mono-num text-xs font-bold text-amber-300 shrink-0">
                    {Math.ceil(hud.activeMission.timeRemaining)}s
                  </span>
                </div>
                <p className="text-xs text-stone-200 mt-1">
                  {hud.activeMission.mission.steps[hud.activeMission.stepIndex]?.label}
                </p>
                <div className="mt-1.5 flex items-center justify-between text-[11px] text-stone-400">
                  <span>
                    Step {hud.activeMission.stepIndex + 1}/{hud.activeMission.mission.steps.length}
                  </span>
                  <button
                    type="button"
                    onClick={() => engineRef.current?.abandonMission()}
                    className="text-rose-400 hover:text-rose-300 font-semibold"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            )}

            {hud.inVehicle && (
              <div className="rounded-xl border border-stone-700/80 bg-stone-950/90 px-4 py-2.5 shadow-lg min-w-[180px]">
                <div className="text-[11px] font-semibold text-amber-400 truncate">
                  {hud.inVehicle.name}
                </div>
                <div className="mt-1 flex items-baseline justify-between gap-3">
                  <div className="flex items-baseline gap-1">
                    <span className="font-display font-mono-num text-3xl font-bold text-white">
                      {hud.inVehicle.speedKmh}
                    </span>
                    <span className="text-[11px] text-stone-400">KM/H</span>
                  </div>
                  <div className="px-2 py-0.5 rounded bg-stone-800 font-mono-num text-xs font-bold text-amber-300">
                    {hud.inVehicle.gear}
                  </div>
                </div>
                <div className="mt-1.5 h-1.5 rounded-full bg-stone-800 overflow-hidden">
                  <div
                    className="h-full bg-amber-500 transition-all duration-75"
                    style={{ width: `${Math.round(hud.inVehicle.rpmRatio * 100)}%` }}
                  />
                </div>
              </div>
            )}
          </div>

          {/* Center-Top Mission / Action Notification Banner */}
          {hud.missionBanner && (
            <div className="absolute top-16 left-1/2 -translate-x-1/2 z-20 pointer-events-none">
              <div
                className={`px-5 py-2.5 rounded-xl border shadow-2xl text-center ${
                  hud.missionBanner.kind === 'complete'
                    ? 'bg-emerald-950/95 border-emerald-500 text-emerald-100'
                    : hud.missionBanner.kind === 'fail'
                      ? 'bg-rose-950/95 border-rose-500 text-rose-100'
                      : 'bg-stone-950/95 border-amber-500 text-amber-100'
                }`}
              >
                <div className="font-display text-base font-bold tracking-wide">
                  {hud.missionBanner.title}
                </div>
                <div className="text-xs opacity-90 mt-0.5">{hud.missionBanner.subtitle}</div>
              </div>
            </div>
          )}

          {/* Mini-map Radar (elevated cleanly above joystick when touch controls are shown) */}
          <div
            className={`pointer-events-auto absolute left-4 transition-all ${
              showMobileControls ? 'bottom-40' : 'bottom-4'
            }`}
          >
            <Minimap hud={hud} mapId={settings.mapId} compact={showMobileControls} />
          </div>

          {/* Desktop Context Action Prompts & Controls Hint */}
          {!showMobileControls && (
            <div className="absolute bottom-4 left-1/2 -translate-x-1/2 flex flex-col items-center gap-2 pointer-events-auto">
              {hud.nearbyBuilding && (
                <button
                  type="button"
                  onClick={() => engineRef.current?.triggerInteract()}
                  className="flex items-center gap-2 px-4 py-2 rounded-xl bg-amber-500 text-stone-950 text-xs font-bold shadow-lg hover:bg-amber-400"
                >
                  <Hand className="w-4 h-4" />
                  <span>
                    [E] {hud.nearbyBuilding.name}: {hud.nearbyBuilding.actionLabel}
                  </span>
                </button>
              )}

              {!hud.inVehicle && hud.nearbyVehicle && (
                <button
                  type="button"
                  onClick={() => engineRef.current?.triggerEnterExitVehicle()}
                  className="flex items-center gap-2 px-4 py-2 rounded-xl bg-emerald-500 text-stone-950 text-xs font-bold shadow-lg hover:bg-emerald-400"
                >
                  <Car className="w-4 h-4" />
                  <span>[F] Enter {hud.nearbyVehicle.name}</span>
                </button>
              )}

              <div className="px-3.5 py-1.5 rounded-lg bg-stone-950/85 border border-stone-800 text-[11px] text-stone-300 whitespace-nowrap">
                {hud.inVehicle
                  ? 'WASD Drive · Drag Mouse Camera · H Horn · F Exit · M Missions · Esc Pause'
                  : 'WASD Move · Shift Run · Space Jump · Drag Mouse Look · F Drive · E Interact · M Missions'}
              </div>
            </div>
          )}
        </div>
      )}

      {/* =================================================================== */}
      {/* MOBILE TOUCH CONTROLS                                               */}
      {/* =================================================================== */}
      {screen === 'playing' && showMobileControls && (
        <MobileControls
          isDriving={Boolean(hud.inVehicle)}
          steerMode={settings.mobileSteerMode}
          canEnterVehicle={Boolean(hud.nearbyVehicle)}
          nearbyVehicleName={hud.nearbyVehicle?.name}
          canInteract={Boolean(hud.nearbyBuilding)}
          interactLabel={hud.nearbyBuilding?.actionLabel.split(' ')[0]}
          isRunning={mobileRunToggle}
          onInputsChange={handleMobileInputs}
          onLookDelta={(dx, dy) => engineRef.current?.addLookDelta(dx, dy)}
          onEnterExit={() => engineRef.current?.triggerEnterExitVehicle()}
          onInteract={() => engineRef.current?.triggerInteract()}
          onToggleRun={toggleMobileRun}
        />
      )}

      {/* =================================================================== */}
      {/* PAUSE MENU                                                          */}
      {/* =================================================================== */}
      {screen === 'paused' && !settingsTab && !showMissions && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/75 p-4">
          <div className="w-full max-w-sm rounded-2xl border border-stone-700 bg-stone-950 p-6 shadow-2xl space-y-3">
            <div className="text-center mb-4">
              <p className="text-xs font-semibold text-amber-400">{settings.areaName}</p>
              <h2 className="font-display text-2xl font-bold text-white">GAME PAUSED</h2>
            </div>

            <button
              type="button"
              onClick={() => setScreen('playing')}
              className="w-full py-3 rounded-xl bg-amber-500 hover:bg-amber-400 text-stone-950 font-display font-bold tracking-wide"
            >
              RESUME GAME
            </button>

            <button
              type="button"
              onClick={() => setShowMissions(true)}
              className="w-full py-2.5 rounded-xl bg-stone-900 hover:bg-stone-800 border border-stone-700 text-stone-100 text-sm font-semibold"
            >
              Missions & Jobs
            </button>

            <PWAInstallButton variant="compact" />

            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => setSettingsTab('settings')}
                className="py-2.5 rounded-xl bg-stone-900 hover:bg-stone-800 border border-stone-800 text-stone-200 text-xs font-semibold"
              >
                Settings
              </button>
              <button
                type="button"
                onClick={() => setSettingsTab('graphics')}
                className="py-2.5 rounded-xl bg-stone-900 hover:bg-stone-800 border border-stone-800 text-stone-200 text-xs font-semibold"
              >
                Graphics
              </button>
              <button
                type="button"
                onClick={() => setSettingsTab('sound')}
                className="py-2.5 rounded-xl bg-stone-900 hover:bg-stone-800 border border-stone-800 text-stone-200 text-xs font-semibold"
              >
                Sound
              </button>
            </div>

            <button
              type="button"
              onClick={() => {
                engineRef.current?.resetPlayerPosition();
                setScreen('playing');
              }}
              className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl bg-stone-900 hover:bg-stone-800 border border-stone-800 text-stone-300 text-xs font-semibold"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Respawn at Main Chowk</span>
            </button>

            <button
              type="button"
              onClick={() => setScreen('menu')}
              className="w-full py-2.5 rounded-xl bg-rose-950/60 hover:bg-rose-900/70 border border-rose-800/60 text-rose-200 text-xs font-semibold"
            >
              Main Menu
            </button>
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* MISSIONS PICKER MODAL                                               */}
      {/* =================================================================== */}
      {showMissions && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
          <div className="w-full max-w-lg rounded-2xl border border-stone-700 bg-stone-950 text-stone-100 shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between px-6 py-4 border-b border-stone-800">
              <div className="flex items-center gap-2">
                <Compass className="w-5 h-5 text-amber-400" />
                <h2 className="font-display text-lg font-bold">
                  {settings.mapId === 'pune_dhayari' ? 'PUNE DHAYARI MISSIONS' : 'MOHALLA MISSIONS'}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setShowMissions(false)}
                className="p-1.5 rounded-lg text-stone-400 hover:text-white hover:bg-stone-800"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 space-y-3 max-h-[70vh] overflow-y-auto">
              {(engineRef.current?.getMissions() || AVAILABLE_MISSIONS).map((m) => (
                <div
                  key={m.id}
                  className="flex items-center justify-between gap-4 p-4 rounded-xl border border-stone-800 bg-stone-900/90"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <MapPin className="w-4 h-4 text-amber-400 shrink-0" />
                      <h3 className="font-semibold text-sm text-white truncate">{m.title}</h3>
                    </div>
                    <p className="text-xs text-stone-400 mt-1">{m.subtitle}</p>
                    <div className="mt-2 flex items-center gap-3 text-[11px] text-stone-400">
                      <span>Giver: {m.giver}</span>
                      <span>·</span>
                      <span className="text-emerald-400 font-semibold font-mono-num">
                        Reward ₹{m.reward}
                      </span>
                      <span>·</span>
                      <span className="font-mono-num">{m.timeLimitSec}s</span>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => startMission(m.id)}
                    className="px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-stone-950 text-xs font-bold whitespace-nowrap shrink-0"
                  >
                    Start
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* SETTINGS / GRAPHICS / SOUND MODAL                                   */}
      {/* =================================================================== */}
      {settingsTab && (
        <SettingsModal
          tab={settingsTab}
          settings={settings}
          onChangeTab={setSettingsTab}
          onUpdate={setSettings}
          onClose={() => setSettingsTab(null)}
        />
      )}

      {/* =================================================================== */}
      {/* EXIT GAME SCREEN                                                    */}
      {/* =================================================================== */}
      {screen === 'exited' && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-stone-950/95 p-6">
          <div className="w-full max-w-md rounded-2xl border border-stone-800 bg-stone-900 p-7 text-center shadow-2xl">
            <h2 className="font-display text-2xl font-bold text-white">Thanks for Playing</h2>
            <p className="mt-2 text-sm text-stone-400">
              Session ended in {settings.areaName}, {settings.city}.
            </p>
            <div className="mt-5 grid grid-cols-2 gap-3 rounded-xl bg-stone-950 p-4 border border-stone-800">
              <div>
                <div className="text-xs text-stone-400">Cash Earned</div>
                <div className="font-mono-num text-lg font-bold text-emerald-400">
                  ₹{hud.cash.toLocaleString('en-IN')}
                </div>
              </div>
              <div>
                <div className="text-xs text-stone-400">Missions Done</div>
                <div className="font-mono-num text-lg font-bold text-amber-400">
                  {hud.missionsCompleted}
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setScreen('menu')}
              className="mt-6 w-full py-3 rounded-xl bg-amber-500 hover:bg-amber-400 text-stone-950 font-display font-bold tracking-wide"
            >
              RETURN TO MAIN MENU
            </button>
          </div>
        </div>
      )}
      <OfflineIndicator />
    </div>
  );
}
