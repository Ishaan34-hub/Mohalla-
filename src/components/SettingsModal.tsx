import React from 'react';
import { Monitor, Sliders, Volume2, VolumeX, X } from 'lucide-react';
import {
  GameSettings,
  GraphicsQuality,
  LOCAL_AREA_PRESETS,
  MobileSteerMode,
  TargetFps,
  TimePreset,
  TouchControlsMode,
  WeatherMode,
} from '../game/types';

export type SettingsTab = 'settings' | 'graphics' | 'sound';

interface SettingsModalProps {
  tab: SettingsTab;
  settings: GameSettings;
  onChangeTab: (tab: SettingsTab) => void;
  onUpdate: (next: GameSettings) => void;
  onClose: () => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  tab,
  settings,
  onChangeTab,
  onUpdate,
  onClose,
}) => {
  const update = (patch: Partial<GameSettings>) => {
    onUpdate({ ...settings, ...patch });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
      <div className="w-full max-w-xl rounded-2xl border border-stone-700 bg-stone-950 text-stone-100 shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-stone-800">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onChangeTab('settings')}
              className={`flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                tab === 'settings' ? 'bg-amber-500 text-stone-950' : 'text-stone-300 hover:bg-stone-800'
              }`}
            >
              <Sliders className="w-3.5 h-3.5" />
              <span>Settings</span>
            </button>
            <button
              type="button"
              onClick={() => onChangeTab('graphics')}
              className={`flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                tab === 'graphics' ? 'bg-amber-500 text-stone-950' : 'text-stone-300 hover:bg-stone-800'
              }`}
            >
              <Monitor className="w-3.5 h-3.5" />
              <span>Graphics</span>
            </button>
            <button
              type="button"
              onClick={() => onChangeTab('sound')}
              className={`flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                tab === 'sound' ? 'bg-amber-500 text-stone-950' : 'text-stone-300 hover:bg-stone-800'
              }`}
            >
              <Volume2 className="w-3.5 h-3.5" />
              <span>Sound</span>
            </button>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg text-stone-400 hover:text-white hover:bg-stone-800 transition-colors"
            aria-label="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 space-y-5 max-h-[75vh] overflow-y-auto">
          {tab === 'settings' && (
            <>
              <div>
                <label className="block text-xs font-semibold text-stone-300 mb-2">
                  3D Neighborhood Map
                </label>
                <div className="grid grid-cols-2 gap-2 mb-4">
                  <button
                    type="button"
                    onClick={() =>
                      update({
                        mapId: 'pune_dhayari',
                        areaName: 'Dhayari Phata',
                        city: 'Pune',
                        platePrefix: 'MH 12',
                      })
                    }
                    className={`p-3 rounded-xl text-left border transition-colors ${
                      settings.mapId === 'pune_dhayari'
                        ? 'border-amber-500 bg-amber-500/15 text-amber-300'
                        : 'border-stone-800 bg-stone-900 text-stone-300 hover:border-stone-600'
                    }`}
                  >
                    <div className="text-xs font-bold">Pune Dhayari Map</div>
                    <div className="text-[11px] text-stone-400 mt-0.5">
                      Sinhagad Rd · Mutha Canal · PMPML Stop
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      update({
                        mapId: 'mohalla',
                        areaName: 'Kothrud Lane',
                        city: 'Pune',
                        platePrefix: 'MH 12',
                      })
                    }
                    className={`p-3 rounded-xl text-left border transition-colors ${
                      settings.mapId === 'mohalla'
                        ? 'border-amber-500 bg-amber-500/15 text-amber-300'
                        : 'border-stone-800 bg-stone-900 text-stone-300 hover:border-stone-600'
                    }`}
                  >
                    <div className="text-xs font-bold">Classic Mohalla Map</div>
                    <div className="text-[11px] text-stone-400 mt-0.5">
                      Sharma Kirana · Bharat Garage · Chowk
                    </div>
                  </button>
                </div>

                <label className="block text-xs font-semibold text-stone-300 mb-2">
                  Local Indian Neighborhood Area
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 mb-3">
                  {LOCAL_AREA_PRESETS.map((preset) => {
                    const active = settings.areaName === preset.name && settings.city === preset.city;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() =>
                          update({
                            mapId: preset.mapId,
                            areaName: preset.name,
                            city: preset.city,
                            platePrefix: preset.platePrefix,
                          })
                        }
                        className={`px-3 py-2 rounded-lg text-left border text-xs transition-colors ${
                          active
                            ? 'border-amber-500 bg-amber-500/15 text-amber-300'
                            : 'border-stone-800 bg-stone-900 text-stone-300 hover:border-stone-600'
                        }`}
                      >
                        <div className="font-semibold truncate">{preset.name}</div>
                        <div className="text-[11px] text-stone-400 truncate">
                          {preset.city} · {preset.platePrefix}
                        </div>
                      </button>
                    );
                  })}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <input
                    type="text"
                    value={settings.areaName}
                    onChange={(e) => update({ areaName: e.target.value || 'Local Mohalla' })}
                    placeholder="Neighborhood name"
                    className="sm:col-span-2 px-3 py-2 rounded-lg bg-stone-900 border border-stone-700 text-sm text-white focus:outline-none focus:border-amber-500"
                  />
                  <input
                    type="text"
                    value={settings.city}
                    onChange={(e) => update({ city: e.target.value || 'India' })}
                    placeholder="City"
                    className="px-3 py-2 rounded-lg bg-stone-900 border border-stone-700 text-sm text-white focus:outline-none focus:border-amber-500"
                  />
                </div>
              </div>

              <div>
                <div className="flex justify-between text-xs font-semibold text-stone-300 mb-1.5">
                  <span>Camera Rotation Sensitivity</span>
                  <span className="font-mono-num text-amber-400">{settings.cameraSensitivity.toFixed(1)}x</span>
                </div>
                <input
                  type="range"
                  min={0.4}
                  max={2.0}
                  step={0.1}
                  value={settings.cameraSensitivity}
                  onChange={(e) => update({ cameraSensitivity: parseFloat(e.target.value) })}
                  className="w-full accent-amber-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-stone-300 mb-2">
                  Mobile Touch Controls (Joystick & Pedals)
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {(['auto', 'on', 'off'] as TouchControlsMode[]).map((mode) => (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => update({ touchControls: mode })}
                      className={`py-2 px-3 rounded-lg text-xs font-semibold capitalize border transition-colors ${
                        settings.touchControls === mode
                          ? 'bg-amber-500 text-stone-950 border-amber-400'
                          : 'bg-stone-900 text-stone-300 border-stone-800 hover:border-stone-600'
                      }`}
                    >
                      {mode === 'auto' ? 'Auto Detect' : mode === 'on' ? 'Always Show' : 'Hidden'}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-stone-300 mb-2">
                  Mobile Driving Steering
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {(
                    [
                      { id: 'joystick', label: 'Analog Joystick' },
                      { id: 'buttons', label: 'Left / Right Buttons' },
                    ] as { id: MobileSteerMode; label: string }[]
                  ).map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => update({ mobileSteerMode: m.id })}
                      className={`py-2 px-3 rounded-lg text-xs font-semibold border transition-colors ${
                        settings.mobileSteerMode === m.id
                          ? 'bg-amber-500 text-stone-950 border-amber-400'
                          : 'bg-stone-900 text-stone-300 border-stone-800 hover:border-stone-600'
                      }`}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>
              </div>
            </>
          )}

          {tab === 'graphics' && (
            <>
              <div>
                <label className="block text-xs font-semibold text-stone-300 mb-2">
                  Frame Rate Limit (FPS)
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {(
                    [
                      { fps: 30, desc: 'Battery Saver' },
                      { fps: 45, desc: 'Mobile Balanced' },
                      { fps: 60, desc: 'Max Smoothness' },
                    ] as { fps: TargetFps; desc: string }[]
                  ).map((item) => (
                    <button
                      key={item.fps}
                      type="button"
                      onClick={() => update({ targetFps: item.fps })}
                      className={`p-3 rounded-xl text-left border transition-colors ${
                        settings.targetFps === item.fps
                          ? 'bg-amber-500/15 border-amber-500 text-amber-300'
                          : 'bg-stone-900 border-stone-800 text-stone-300 hover:border-stone-600'
                      }`}
                    >
                      <div className="font-mono-num text-sm font-bold">{item.fps} FPS</div>
                      <div className="text-[11px] text-stone-400 mt-0.5">{item.desc}</div>
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-stone-300 mb-2">
                  Performance & Graphics Quality
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {(
                    [
                      { id: 'low', label: 'Android Smooth', desc: '512px · Max FPS' },
                      { id: 'medium', label: 'Balanced HD', desc: '1024px Shadows' },
                      { id: 'high', label: 'Ultra HD (300 MB)', desc: '1024px PBR + 2048px' },
                    ] as { id: GraphicsQuality; label: string; desc: string }[]
                  ).map((q) => (
                    <button
                      key={q.id}
                      type="button"
                      onClick={() => update({ graphicsQuality: q.id })}
                      className={`p-3 rounded-xl text-left border transition-colors ${
                        settings.graphicsQuality === q.id
                          ? 'bg-amber-500/15 border-amber-500 text-amber-300'
                          : 'bg-stone-900 border-stone-800 text-stone-300 hover:border-stone-600'
                      }`}
                    >
                      <div className="text-xs font-bold">{q.label}</div>
                      <div className="text-[11px] text-stone-400 mt-0.5">{q.desc}</div>
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex items-center justify-between p-3.5 rounded-xl bg-stone-900 border border-stone-800">
                <div>
                  <div className="text-sm font-semibold text-white">Real-Time Soft Shadows</div>
                  <div className="text-xs text-stone-400">
                    2048px dynamic player-tracked shadows on Ultra HD
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => update({ shadowsEnabled: !settings.shadowsEnabled })}
                  className={`px-4 py-1.5 rounded-lg text-xs font-bold transition-colors ${
                    settings.shadowsEnabled ? 'bg-emerald-500 text-stone-950' : 'bg-stone-700 text-stone-200'
                  }`}
                >
                  {settings.shadowsEnabled ? 'ON' : 'OFF'}
                </button>
              </div>

              <div>
                <label className="block text-xs font-semibold text-stone-300 mb-2">
                  Weather Conditions
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {(
                    [
                      { id: 'clear', label: 'Clear Sky' },
                      { id: 'rain', label: 'Monsoon Rain' },
                      { id: 'haze', label: 'Golden Haze' },
                    ] as { id: WeatherMode; label: string }[]
                  ).map((w) => (
                    <button
                      key={w.id}
                      type="button"
                      onClick={() => update({ weather: w.id })}
                      className={`py-2.5 px-3 rounded-lg text-xs font-semibold border transition-colors ${
                        settings.weather === w.id
                          ? 'bg-amber-500 text-stone-950 border-amber-400'
                          : 'bg-stone-900 text-stone-300 border-stone-800 hover:border-stone-600'
                      }`}
                    >
                      {w.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-stone-300 mb-2">
                  Time of Day & Day-Night Cycle
                </label>
                <div className="grid grid-cols-5 gap-1.5">
                  {(
                    [
                      { id: 'cycle', label: 'Auto' },
                      { id: 'dawn', label: 'Dawn' },
                      { id: 'noon', label: 'Noon' },
                      { id: 'golden', label: 'Sunset' },
                      { id: 'night', label: 'Night' },
                    ] as { id: TimePreset; label: string }[]
                  ).map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => update({ timePreset: t.id })}
                      className={`py-2 px-2 rounded-lg text-xs font-semibold border transition-colors ${
                        settings.timePreset === t.id
                          ? 'bg-amber-500 text-stone-950 border-amber-400'
                          : 'bg-stone-900 text-stone-300 border-stone-800 hover:border-stone-600'
                      }`}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>
              </div>
            </>
          )}

          {tab === 'sound' && (
            <>
              <div className="flex items-center justify-between p-3.5 rounded-xl bg-stone-900 border border-stone-800">
                <div className="flex items-center gap-3">
                  {settings.muted ? (
                    <VolumeX className="w-5 h-5 text-rose-400" />
                  ) : (
                    <Volume2 className="w-5 h-5 text-amber-400" />
                  )}
                  <div>
                    <div className="text-sm font-semibold text-white">Game Audio</div>
                    <div className="text-xs text-stone-400">Procedural engines, horns, footsteps, and rain</div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => update({ muted: !settings.muted })}
                  className={`px-4 py-1.5 rounded-lg text-xs font-bold transition-colors ${
                    !settings.muted ? 'bg-emerald-500 text-stone-950' : 'bg-rose-600 text-white'
                  }`}
                >
                  {settings.muted ? 'MUTED' : 'ACTIVE'}
                </button>
              </div>

              <div>
                <div className="flex justify-between text-xs font-semibold text-stone-300 mb-1.5">
                  <span>Master Volume</span>
                  <span className="font-mono-num text-amber-400">{Math.round(settings.masterVolume * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={settings.masterVolume}
                  onChange={(e) => update({ masterVolume: parseFloat(e.target.value) })}
                  className="w-full accent-amber-500"
                />
              </div>

              <div>
                <div className="flex justify-between text-xs font-semibold text-stone-300 mb-1.5">
                  <span>Vehicles, Horns & Footsteps</span>
                  <span className="font-mono-num text-amber-400">{Math.round(settings.sfxVolume * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={settings.sfxVolume}
                  onChange={(e) => update({ sfxVolume: parseFloat(e.target.value) })}
                  className="w-full accent-amber-500"
                />
              </div>

              <div>
                <div className="flex justify-between text-xs font-semibold text-stone-300 mb-1.5">
                  <span>Monsoon & Street Ambience</span>
                  <span className="font-mono-num text-amber-400">{Math.round(settings.ambientVolume * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={settings.ambientVolume}
                  onChange={(e) => update({ ambientVolume: parseFloat(e.target.value) })}
                  className="w-full accent-amber-500"
                />
              </div>
            </>
          )}
        </div>

        {/* Footer */}
        <div className="flex justify-end px-6 py-4 border-t border-stone-800 bg-stone-900/60">
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2 rounded-lg bg-amber-500 text-stone-950 text-xs font-bold hover:bg-amber-400 transition-colors"
          >
            Apply & Close
          </button>
        </div>
      </div>
    </div>
  );
};
