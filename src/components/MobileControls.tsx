import React, { useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Car,
  Footprints,
  Hand,
  LogOut,
  Volume2,
} from 'lucide-react';
import { ControlInputs, MobileSteerMode } from '../game/types';

interface MobileControlsProps {
  isDriving: boolean;
  steerMode: MobileSteerMode;
  canEnterVehicle: boolean;
  nearbyVehicleName?: string;
  canInteract: boolean;
  interactLabel?: string;
  isRunning: boolean;
  onInputsChange: (partial: Partial<ControlInputs>) => void;
  onLookDelta: (dx: number, dy: number) => void;
  onEnterExit: () => void;
  onInteract: () => void;
  onToggleRun: () => void;
}

export const MobileControls: React.FC<MobileControlsProps> = ({
  isDriving,
  steerMode,
  canEnterVehicle,
  nearbyVehicleName,
  canInteract,
  interactLabel,
  isRunning,
  onInputsChange,
  onLookDelta,
  onEnterExit,
  onInteract,
  onToggleRun,
}) => {
  const [knob, setKnob] = useState({ x: 0, y: 0 });
  const joyTouchId = useRef<number | null>(null);
  const joyMouseDown = useRef(false);
  const joyCenter = useRef<{ x: number; y: number }>({ x: 0, y: 0 });

  const lookTouchId = useRef<number | null>(null);
  const lookPrev = useRef<{ x: number; y: number }>({ x: 0, y: 0 });

  const maxRadius = 42;

  const updateJoy = (cx: number, cy: number) => {
    const dx = cx - joyCenter.current.x;
    const dy = cy - joyCenter.current.y;
    const dist = Math.hypot(dx, dy);
    const clamped = Math.min(maxRadius, dist);
    const angle = Math.atan2(dy, dx);
    const kx = Math.cos(angle) * clamped;
    const ky = Math.sin(angle) * clamped;
    setKnob({ x: kx, y: ky });

    const nx = kx / maxRadius;
    const ny = -ky / maxRadius; // Up is +1 forward
    onInputsChange({
      moveX: nx,
      moveY: ny,
      steer: -nx,
    });
  };

  const resetJoy = () => {
    joyTouchId.current = null;
    joyMouseDown.current = false;
    setKnob({ x: 0, y: 0 });
    onInputsChange({ moveX: 0, moveY: 0, steer: 0 });
  };

  const handleJoyStart = (e: React.TouchEvent<HTMLDivElement>) => {
    e.stopPropagation();
    const touch = e.changedTouches[0];
    if (!touch) return;
    const rect = e.currentTarget.getBoundingClientRect();
    joyTouchId.current = touch.identifier;
    joyCenter.current = { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
    updateJoy(touch.clientX, touch.clientY);
  };

  const handleJoyMove = (e: React.TouchEvent<HTMLDivElement>) => {
    e.stopPropagation();
    for (let i = 0; i < e.changedTouches.length; i++) {
      const t = e.changedTouches[i];
      if (t.identifier === joyTouchId.current) {
        updateJoy(t.clientX, t.clientY);
        break;
      }
    }
  };

  const handleJoyEnd = (e: React.TouchEvent<HTMLDivElement>) => {
    e.stopPropagation();
    for (let i = 0; i < e.changedTouches.length; i++) {
      if (e.changedTouches[i].identifier === joyTouchId.current) {
        resetJoy();
        break;
      }
    }
  };

  const handleJoyMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    e.stopPropagation();
    const rect = e.currentTarget.getBoundingClientRect();
    joyMouseDown.current = true;
    joyCenter.current = { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
    updateJoy(e.clientX, e.clientY);
  };

  const handleJoyMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!joyMouseDown.current) return;
    e.stopPropagation();
    updateJoy(e.clientX, e.clientY);
  };

  const handleLookStart = (e: React.TouchEvent<HTMLDivElement>) => {
    const t = e.changedTouches[0];
    if (!t) return;
    lookTouchId.current = t.identifier;
    lookPrev.current = { x: t.clientX, y: t.clientY };
  };

  const handleLookMove = (e: React.TouchEvent<HTMLDivElement>) => {
    for (let i = 0; i < e.changedTouches.length; i++) {
      const t = e.changedTouches[i];
      if (t.identifier === lookTouchId.current) {
        const dx = t.clientX - lookPrev.current.x;
        const dy = t.clientY - lookPrev.current.y;
        lookPrev.current = { x: t.clientX, y: t.clientY };
        onLookDelta(dx * 1.45, dy * 1.25);
        break;
      }
    }
  };

  const handleLookEnd = (e: React.TouchEvent<HTMLDivElement>) => {
    for (let i = 0; i < e.changedTouches.length; i++) {
      if (e.changedTouches[i].identifier === lookTouchId.current) {
        lookTouchId.current = null;
        break;
      }
    }
  };

  const showSteerButtons = isDriving && steerMode === 'buttons';

  return (
    <div className="pointer-events-none fixed inset-0 z-20 select-none">
      {/* Right-Side Touch Camera Rotation Pad */}
      <div
        className="pointer-events-auto absolute right-0 top-14 bottom-44 w-1/2"
        onTouchStart={handleLookStart}
        onTouchMove={handleLookMove}
        onTouchEnd={handleLookEnd}
        onTouchCancel={handleLookEnd}
        aria-label="Camera Look Area"
      />

      {/* Left-Side Movement Joystick or Left/Right Steering Buttons */}
      <div className="pointer-events-auto absolute left-4 bottom-4 sm:left-6 sm:bottom-5 flex flex-col items-center gap-1.5">
        {showSteerButtons ? (
          <div className="flex items-center gap-3">
            <button
              type="button"
              onTouchStart={(e) => {
                e.preventDefault();
                onInputsChange({ steer: 1, moveX: -1 });
              }}
              onTouchEnd={() => onInputsChange({ steer: 0, moveX: 0 })}
              onMouseDown={() => onInputsChange({ steer: 1, moveX: -1 })}
              onMouseUp={() => onInputsChange({ steer: 0, moveX: 0 })}
              onMouseLeave={() => onInputsChange({ steer: 0, moveX: 0 })}
              className="w-16 h-16 rounded-2xl bg-stone-900/90 border-2 border-white/25 text-white flex items-center justify-center active:scale-95 active:bg-amber-500 active:text-stone-950 shadow-xl"
              aria-label="Steer Left"
            >
              <ArrowLeft className="w-7 h-7" />
            </button>
            <button
              type="button"
              onTouchStart={(e) => {
                e.preventDefault();
                onInputsChange({ steer: -1, moveX: 1 });
              }}
              onTouchEnd={() => onInputsChange({ steer: 0, moveX: 0 })}
              onMouseDown={() => onInputsChange({ steer: -1, moveX: 1 })}
              onMouseUp={() => onInputsChange({ steer: 0, moveX: 0 })}
              onMouseLeave={() => onInputsChange({ steer: 0, moveX: 0 })}
              className="w-16 h-16 rounded-2xl bg-stone-900/90 border-2 border-white/25 text-white flex items-center justify-center active:scale-95 active:bg-amber-500 active:text-stone-950 shadow-xl"
              aria-label="Steer Right"
            >
              <ArrowRight className="w-7 h-7" />
            </button>
          </div>
        ) : (
          <div
            onTouchStart={handleJoyStart}
            onTouchMove={handleJoyMove}
            onTouchEnd={handleJoyEnd}
            onTouchCancel={handleJoyEnd}
            onMouseDown={handleJoyMouseDown}
            onMouseMove={handleJoyMouseMove}
            onMouseUp={resetJoy}
            onMouseLeave={resetJoy}
            className="relative flex items-center justify-center w-28 h-28 rounded-full border-2 border-white/25 bg-stone-950/70 shadow-xl touch-none"
          >
            <div className="w-10 h-10 rounded-full border border-white/15" />
            <div
              className="absolute w-12 h-12 rounded-full bg-amber-400 border-2 border-stone-950 shadow-md pointer-events-none"
              style={{
                transform: `translate(${knob.x}px, ${knob.y}px)`,
              }}
            />
          </div>
        )}
        <span className="text-[11px] font-medium text-stone-300 tracking-wide">
          {isDriving ? 'Steer' : 'Move'}
        </span>
      </div>

      {/* Right-Side Action & Driving Controls */}
      <div className="pointer-events-auto absolute right-4 bottom-4 sm:right-6 sm:bottom-5 flex flex-col items-end gap-2.5">
        {/* Context Action Buttons */}
        <div className="flex items-center gap-2">
          {canInteract && (
            <button
              type="button"
              onClick={onInteract}
              className="flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-amber-500 text-stone-950 font-semibold text-xs shadow-lg active:scale-95 transition-transform"
            >
              <Hand className="w-4 h-4" />
              <span>{interactLabel || 'Interact'}</span>
            </button>
          )}

          {!isDriving && canEnterVehicle && (
            <button
              type="button"
              onClick={onEnterExit}
              className="flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-emerald-500 text-stone-950 font-semibold text-xs shadow-lg active:scale-95 transition-transform"
            >
              <Car className="w-4 h-4" />
              <span>Enter {nearbyVehicleName?.split(' ')[0] || 'Vehicle'}</span>
            </button>
          )}

          {isDriving && (
            <button
              type="button"
              onClick={onEnterExit}
              className="flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-rose-600 text-white font-semibold text-xs shadow-lg active:scale-95 transition-transform"
            >
              <LogOut className="w-4 h-4" />
              <span>Exit</span>
            </button>
          )}
        </div>

        {/* Driving Pedals vs On-Foot Jump/Run */}
        {isDriving ? (
          <div className="flex items-end gap-2.5">
            <button
              type="button"
              onTouchStart={(e) => {
                e.preventDefault();
                onInputsChange({ horn: true });
              }}
              onTouchEnd={() => onInputsChange({ horn: false })}
              onMouseDown={() => onInputsChange({ horn: true })}
              onMouseUp={() => onInputsChange({ horn: false })}
              onMouseLeave={() => onInputsChange({ horn: false })}
              className="w-13 h-13 rounded-2xl bg-stone-900/90 border border-white/25 text-amber-300 flex flex-col items-center justify-center active:scale-95"
              aria-label="Horn"
            >
              <Volume2 className="w-5 h-5" />
              <span className="text-[10px] font-semibold mt-0.5">Horn</span>
            </button>

            <button
              type="button"
              onTouchStart={(e) => {
                e.preventDefault();
                onInputsChange({ brake: true });
              }}
              onTouchEnd={() => onInputsChange({ brake: false })}
              onMouseDown={() => onInputsChange({ brake: true })}
              onMouseUp={() => onInputsChange({ brake: false })}
              onMouseLeave={() => onInputsChange({ brake: false })}
              className="w-16 h-16 rounded-2xl bg-rose-600/90 border border-rose-300/40 text-white flex flex-col items-center justify-center active:scale-95 shadow-lg"
              aria-label="Brake or Reverse"
            >
              <ArrowDown className="w-6 h-6" />
              <span className="text-[11px] font-bold">Brake</span>
            </button>

            <button
              type="button"
              onTouchStart={(e) => {
                e.preventDefault();
                onInputsChange({ accelerate: true });
              }}
              onTouchEnd={() => onInputsChange({ accelerate: false })}
              onMouseDown={() => onInputsChange({ accelerate: true })}
              onMouseUp={() => onInputsChange({ accelerate: false })}
              onMouseLeave={() => onInputsChange({ accelerate: false })}
              className="w-16 h-20 rounded-2xl bg-emerald-500/90 border border-emerald-200/50 text-stone-950 flex flex-col items-center justify-center active:scale-95 shadow-lg"
              aria-label="Accelerate"
            >
              <ArrowUp className="w-7 h-7" />
              <span className="text-[11px] font-bold">Gas</span>
            </button>
          </div>
        ) : (
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onToggleRun}
              className={`w-16 h-16 rounded-2xl border flex flex-col items-center justify-center active:scale-95 transition-colors shadow-lg ${
                isRunning
                  ? 'bg-amber-500 border-amber-200 text-stone-950'
                  : 'bg-stone-900/90 border-white/25 text-white'
              }`}
              aria-label="Toggle Sprint"
            >
              <Footprints className="w-6 h-6" />
              <span className="text-[11px] font-bold mt-0.5">{isRunning ? 'Running' : 'Run'}</span>
            </button>

            <button
              type="button"
              onTouchStart={(e) => {
                e.preventDefault();
                onInputsChange({ jump: true });
              }}
              onTouchEnd={() => onInputsChange({ jump: false })}
              onMouseDown={() => onInputsChange({ jump: true })}
              onMouseUp={() => onInputsChange({ jump: false })}
              onMouseLeave={() => onInputsChange({ jump: false })}
              className="w-16 h-16 rounded-2xl bg-stone-900/90 border border-white/25 text-white flex flex-col items-center justify-center active:scale-95 shadow-lg"
              aria-label="Jump"
            >
              <ArrowUp className="w-6 h-6" />
              <span className="text-[11px] font-bold mt-0.5">Jump</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
