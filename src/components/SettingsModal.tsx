import { X, Smartphone } from 'lucide-react';
import {
  GRAPHICS_PRESET_DEFAULTS,
  type FpsCap,
  type GraphicsPreset,
  type GraphicsSettings,
} from '../shared/types';

interface SettingsModalProps {
  settings: GraphicsSettings;
  onChange: (next: GraphicsSettings) => void;
  onOpenControlEditor: () => void;
  onClose: () => void;
}

const PRESETS: GraphicsPreset[] = ['low', 'medium', 'high', 'ultra'];
const FPS_OPTIONS: FpsCap[] = [30, 60, 90, 120];

export function SettingsModal({
  settings,
  onChange,
  onOpenControlEditor,
  onClose,
}: SettingsModalProps) {
  const applyPreset = (preset: GraphicsPreset) => {
    onChange({
      ...settings,
      preset,
      ...GRAPHICS_PRESET_DEFAULTS[preset],
    });
  };

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/68 p-4">
      <div className="liquid-glass flex w-full max-w-2xl max-h-[90vh] flex-col overflow-hidden rounded-[30px] text-[#e6eaee]">
        <div className="flex items-center justify-between border-b border-white/10 px-5 py-3.5">
          <div>
            <h2 className="font-display text-2xl font-bold tracking-wide text-white leading-none">
              Graphics, FPS & Controls
            </h2>
            <p className="mt-1 text-xs text-[#8e9ca6]">
              UE5-style cinematic PBR rendering, volumetric dust, dynamic shadows & smooth mobile FPS scaling
            </p>
          </div>
          <button
            onClick={onClose}
            aria-label="Close settings"
            className="flex h-9 w-9 items-center justify-center rounded-md border border-white/12 text-[#b0bec6] hover:border-white/30 hover:text-white cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="modal-scroll flex-1 overflow-y-auto p-4 sm:p-5 space-y-5">
          {/* Graphics Quality Presets */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-medium text-[#b4c2cb]">Graphics Quality</span>
              <span className="text-xs text-[#7f8f99] capitalize">{settings.preset}</span>
            </div>
            <div className="grid grid-cols-4 gap-2">
              {PRESETS.map((p) => (
                <button
                  key={p}
                  onClick={() => applyPreset(p)}
                  className={`h-10 rounded-md border text-xs font-semibold capitalize transition-colors cursor-pointer ${
                    settings.preset === p
                      ? 'border-[#e04c50] bg-[#c93438] text-white'
                      : 'border-white/12 bg-[#121921] text-[#b4c2cb] hover:border-white/30 hover:text-white'
                  }`}
                >
                  {p}
                </button>
              ))}
            </div>
          </div>

          {/* Target Frame Rate */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-medium text-[#b4c2cb]">Frame Rate Target</span>
              <span className="font-mono-tabular text-xs text-[#7f8f99]">{settings.fpsCap} FPS</span>
            </div>
            <div className="grid grid-cols-4 gap-2">
              {FPS_OPTIONS.map((fps) => (
                <button
                  key={fps}
                  onClick={() => onChange({ ...settings, fpsCap: fps })}
                  className={`h-10 rounded-md border font-mono-tabular text-xs font-semibold transition-colors cursor-pointer ${
                    settings.fpsCap === fps
                      ? 'border-[#e04c50] bg-[#c93438] text-white'
                      : 'border-white/12 bg-[#121921] text-[#b4c2cb] hover:border-white/30 hover:text-white'
                  }`}
                >
                  {fps} FPS
                </button>
              ))}
            </div>
          </div>

          {/* Render Scale & Sensitivity Sliders */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="block">
              <div className="flex justify-between text-xs mb-1.5">
                <span className="text-[#b4c2cb]">Resolution Scale</span>
                <span className="font-mono-tabular text-white">
                  {Math.round(settings.renderScale * 100)}%
                </span>
              </div>
              <input
                type="range"
                min={0.5}
                max={1.25}
                step={0.05}
                value={settings.renderScale}
                onChange={(e) => onChange({ ...settings, renderScale: Number(e.target.value) })}
                className="w-full accent-[#c93438]"
              />
            </label>

            <label className="block">
              <div className="flex justify-between text-xs mb-1.5">
                <span className="text-[#b4c2cb]">Look Sensitivity</span>
                <span className="font-mono-tabular text-white">
                  {settings.sensitivity.toFixed(1)}x
                </span>
              </div>
              <input
                type="range"
                min={0.4}
                max={2.4}
                step={0.1}
                value={settings.sensitivity}
                onChange={(e) => onChange({ ...settings, sensitivity: Number(e.target.value) })}
                className="w-full accent-[#c93438]"
              />
            </label>

            <label className="block">
              <div className="flex justify-between text-xs mb-1.5">
                <span className="text-[#b4c2cb]">Master Volume</span>
                <span className="font-mono-tabular text-white">
                  {Math.round(settings.masterVolume * 100)}%
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={settings.masterVolume}
                onChange={(e) => onChange({ ...settings, masterVolume: Number(e.target.value) })}
                className="w-full accent-[#c93438]"
              />
            </label>

            <div>
              <div className="text-xs text-[#b4c2cb] mb-1.5">Touch Controls</div>
              <div className="grid grid-cols-3 gap-1.5">
                {(['auto', 'always', 'off'] as const).map((mode) => (
                  <button
                    key={mode}
                    onClick={() => onChange({ ...settings, autoMobileControls: mode })}
                    className={`h-8 rounded border text-[11px] font-medium capitalize cursor-pointer ${
                      settings.autoMobileControls === mode
                        ? 'border-[#e04c50] bg-[#c93438]/90 text-white'
                        : 'border-white/12 bg-[#121921] text-[#9aa8b2]'
                    }`}
                  >
                    {mode}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Toggles */}
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 border-t border-white/10 pt-4">
            {[
              { key: 'dynamicResolution', label: 'Auto FPS Scale' },
              { key: 'shadows', label: 'Real Shadows' },
              { key: 'filmGrain', label: 'Film Grain' },
              { key: 'showFps', label: 'Show FPS' },
              { key: 'pushToTalk', label: 'Push to Talk' },
            ].map(({ key, label }) => {
              const checked = Boolean(settings[key as keyof GraphicsSettings]);
              return (
                <button
                  key={key}
                  onClick={() =>
                    onChange({
                      ...settings,
                      [key]: !checked,
                    } as GraphicsSettings)
                  }
                  className={`flex h-10 items-center justify-between rounded-md border px-3 text-xs cursor-pointer ${
                    checked
                      ? 'border-emerald-500/45 bg-emerald-950/35 text-emerald-200'
                      : 'border-white/12 bg-[#121921] text-[#98a6b0]'
                  }`}
                >
                  <span className="truncate">{label}</span>
                  <span className="font-mono-tabular text-[11px] ml-2">
                    {checked ? 'ON' : 'OFF'}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Mobile Control Layout Customizer CTA */}
          <div className="border-t border-white/10 pt-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <div className="text-sm font-medium text-white">Custom Mobile Controls</div>
              <div className="text-xs text-[#8a98a2]">
                Drag-reposition joystick and buttons, scale size, and adjust opacity.
              </div>
            </div>
            <button
              onClick={onOpenControlEditor}
              className="flex h-10 items-center justify-center gap-2 rounded-md border border-white/25 bg-[#16202a] px-4 text-xs font-semibold text-white hover:bg-[#1e2c39] whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Smartphone className="h-3.5 w-3.5" />
              <span>Customize Layout</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
