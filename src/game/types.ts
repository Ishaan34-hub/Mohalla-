export type ScreenMode = 'downloading' | 'loading' | 'menu' | 'playing' | 'paused' | 'exited';

export type GraphicsQuality = 'low' | 'medium' | 'high';
export type WeatherMode = 'clear' | 'rain' | 'haze';
export type TimePreset = 'cycle' | 'dawn' | 'noon' | 'golden' | 'night';
export type TouchControlsMode = 'auto' | 'on' | 'off';
export type TargetFps = 30 | 45 | 60;
export type MobileSteerMode = 'joystick' | 'buttons';

export type MapId = 'pune_dhayari' | 'mohalla';

export interface LocalAreaPreset {
  id: string;
  name: string;
  city: string;
  platePrefix: string;
  tintColor: string;
  mapId: MapId;
}

export const LOCAL_AREA_PRESETS: LocalAreaPreset[] = [
  { id: 'pune_dhayari', name: 'Dhayari Phata', city: 'Pune', platePrefix: 'MH 12', tintColor: '#EA580C', mapId: 'pune_dhayari' },
  { id: 'pune', name: 'Kothrud Lane', city: 'Pune', platePrefix: 'MH 12', tintColor: '#D97706', mapId: 'mohalla' },
  { id: 'delhi', name: 'Rajouri Block', city: 'New Delhi', platePrefix: 'DL 04', tintColor: '#E11D48', mapId: 'mohalla' },
  { id: 'jaipur', name: 'Bapu Bazaar', city: 'Jaipur', platePrefix: 'RJ 14', tintColor: '#EA580C', mapId: 'mohalla' },
  { id: 'bangalore', name: 'Indiranagar 12th', city: 'Bengaluru', platePrefix: 'KA 03', tintColor: '#059669', mapId: 'mohalla' },
  { id: 'kochi', name: 'Fort Chowk', city: 'Kochi', platePrefix: 'KL 07', tintColor: '#0284C7', mapId: 'mohalla' },
];

export interface GameSettings {
  mapId: MapId;
  areaName: string;
  city: string;
  platePrefix: string;
  cameraSensitivity: number;
  touchControls: TouchControlsMode;
  mobileSteerMode: MobileSteerMode;
  targetFps: TargetFps;
  dayCycleSpeed: number;
  timePreset: TimePreset;
  graphicsQuality: GraphicsQuality;
  shadowsEnabled: boolean;
  weather: WeatherMode;
  masterVolume: number;
  sfxVolume: number;
  ambientVolume: number;
  muted: boolean;
}

export const DEFAULT_SETTINGS: GameSettings = {
  mapId: 'pune_dhayari',
  areaName: 'Dhayari Phata',
  city: 'Pune',
  platePrefix: 'MH 12',
  cameraSensitivity: 1.0,
  touchControls: 'auto',
  mobileSteerMode: 'joystick',
  targetFps: 45,
  dayCycleSpeed: 1.0,
  timePreset: 'cycle',
  graphicsQuality: 'high',
  shadowsEnabled: true,
  weather: 'clear',
  masterVolume: 0.75,
  sfxVolume: 0.85,
  ambientVolume: 0.65,
  muted: false,
};

export type VehicleType = 'thar' | 'hatch' | 'auto' | 'bike';

export interface VehicleStateInfo {
  id: string;
  name: string;
  type: VehicleType;
  speedKmh: number;
  gear: string;
  rpmRatio: number;
  headlightsOn: boolean;
  health: number;
}

export interface MissionStep {
  label: string;
  x: number;
  z: number;
  radius: number;
}

export interface MissionDef {
  id: string;
  title: string;
  subtitle: string;
  giver: string;
  reward: number;
  timeLimitSec: number;
  requiredVehicle?: VehicleType;
  steps: MissionStep[];
}

export interface ActiveMissionState {
  mission: MissionDef;
  stepIndex: number;
  timeRemaining: number;
}

export interface InteractiveBuildingInfo {
  id: string;
  name: string;
  category: string;
  description: string;
  x: number;
  z: number;
  actionLabel: string;
  actionType: 'heal_chai' | 'repair_vehicle' | 'start_mission';
  missionId?: string;
}

export interface MinimapEntity {
  x: number;
  z: number;
  type: 'vehicle' | 'traffic' | 'building' | 'npc' | 'mission';
  color: string;
  label?: string;
}

export interface GameHudState {
  playerX: number;
  playerZ: number;
  playerHeading: number;
  cameraHeading: number;
  health: number;
  stamina: number;
  cash: number;
  missionsCompleted: number;
  inVehicle: VehicleStateInfo | null;
  nearbyVehicle: { id: string; name: string; type: VehicleType } | null;
  nearbyBuilding: InteractiveBuildingInfo | null;
  activeMission: ActiveMissionState | null;
  missionBanner: { title: string; subtitle: string; kind: 'start' | 'complete' | 'fail' } | null;
  timeOfDayLabel: string;
  timeNormalized: number; // 0..1 (0 = midnight, 0.25 = dawn, 0.5 = noon, 0.75 = dusk)
  fps: number;
  minimapEntities: MinimapEntity[];
  isRunning: boolean;
  worldBound: number;
}

export interface ControlInputs {
  moveX: number; // -1..1
  moveY: number; // -1..1 (+1 forward)
  sprint: boolean;
  jump: boolean;
  accelerate: boolean;
  brake: boolean;
  steer: number; // -1..1
  horn: boolean;
  lookDeltaX: number;
  lookDeltaY: number;
}
