import React, { useRef, useState } from 'react';
import {
  Flashlight,
  Hand,
  Mic,
  MicOff,
  RotateCcw,
  Sun,
  Zap,
  ArrowDownToLine,
  Footprints,
  Check,
} from 'lucide-react';
import { DEFAULT_MOBILE_LAYOUT, type MobileControlLayout } from '../shared/types';

interface MobileControlsProps {
  layout: MobileControlLayout;
  editing: boolean;
  onLayoutChange: (next: MobileControlLayout) => void;
  onCloseEditor: () => void;
  flashlightOn: boolean;
  crouched: boolean;
  hiding: boolean;
  voiceActive: boolean;
  pttHeld: boolean;
  canInteract: boolean;
  interactLabel: string | null;
  uvReady: boolean;
  onMove: (x: number, y: number) => void;
  onLookDelta: (dx: number, dy: number) => void;
  onSprintChange: (held: boolean) => void;
  onCrouchToggle: () => void;
  onFlashlightToggle: () => void;
  onInteract: () => void;
  onUvFlash: () => void;
  onPttChange: (held: boolean) => void;
}

type ControlKey = keyof MobileControlLayout['offsets'];

export function MobileControls({
  layout,
  editing,
  onLayoutChange,
  onCloseEditor,
  flashlightOn,
  crouched,
  hiding,
  voiceActive,
  pttHeld,
  canInteract,
  interactLabel,
  uvReady,
  onMove,
  onLookDelta,
  onSprintChange,
  onCrouchToggle,
  onFlashlightToggle,
  onInteract,
  onUvFlash,
  onPttChange,
}: MobileControlsProps) {
  const [knob, setKnob] = useState({ x: 0, y: 0 });
  const joyPointerId = useRef<number | null>(null);
  const joyOrigin = useRef({ x: 0, y: 0 });
  const lookPointerId = useRef<number | null>(null);
  const lookLast = useRef({ x: 0, y: 0 });

  // Editor drag state
  const dragKey = useRef<ControlKey | null>(null);
  const dragStart = useRef({ px: 0, py: 0, ox: 0, oy: 0 });

  const startDrag = (key: ControlKey, e: React.PointerEvent) => {
    if (!editing) return;
    e.stopPropagation();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    dragKey.current = key;
    dragStart.current = {
      px: e.clientX,
      py: e.clientY,
      ox: layout.offsets[key].x,
      oy: layout.offsets[key].y,
    };
  };

  const moveDrag = (key: ControlKey, e: React.PointerEvent) => {
    if (!editing || dragKey.current !== key) return;
    e.stopPropagation();
    const dx = e.clientX - dragStart.current.px;
    const dy = e.clientY - dragStart.current.py;
    onLayoutChange({
      ...layout,
      offsets: {
        ...layout.offsets,
        [key]: {
          x: Math.round(Math.max(-220, Math.min(220, dragStart.current.ox + dx))),
          y: Math.round(Math.max(-220, Math.min(220, dragStart.current.oy + dy))),
        },
      },
    });
  };

  const endDrag = () => {
    dragKey.current = null;
  };

  const onJoyDown = (e: React.PointerEvent) => {
    if (editing) {
      startDrag('joystick', e);
      return;
    }
    e.stopPropagation();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    joyPointerId.current = e.pointerId;
    const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
    joyOrigin.current = { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
    updateJoy(e.clientX, e.clientY);
  };

  const updateJoy = (cx: number, cy: number) => {
    const maxR = layout.joystickSize * 0.42;
    let dx = cx - joyOrigin.current.x;
    let dy = cy - joyOrigin.current.y;
    const dist = Math.hypot(dx, dy);
    if (dist > maxR) {
      dx = (dx / dist) * maxR;
      dy = (dy / dist) * maxR;
    }
    setKnob({ x: dx, y: dy });
    onMove(dx / maxR, dy / maxR);
  };

  const onJoyMove = (e: React.PointerEvent) => {
    if (editing) {
      moveDrag('joystick', e);
      return;
    }
    if (joyPointerId.current !== e.pointerId) return;
    e.stopPropagation();
    updateJoy(e.clientX, e.clientY);
  };

  const onJoyUp = (e: React.PointerEvent) => {
    if (editing) {
      endDrag();
      return;
    }
    if (joyPointerId.current !== e.pointerId) return;
    joyPointerId.current = null;
    setKnob({ x: 0, y: 0 });
    onMove(0, 0);
  };

  // Full right-side camera drag pad
  const onLookDown = (e: React.PointerEvent) => {
    if (editing || lookPointerId.current !== null) return;
    lookPointerId.current = e.pointerId;
    lookLast.current = { x: e.clientX, y: e.clientY };
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  };

  const onLookMove = (e: React.PointerEvent) => {
    if (editing || lookPointerId.current !== e.pointerId) return;
    const dx = e.clientX - lookLast.current.x;
    const dy = e.clientY - lookLast.current.y;
    lookLast.current = { x: e.clientX, y: e.clientY };
    onLookDelta(dx, dy);
  };

  const onLookUp = (e: React.PointerEvent) => {
    if (lookPointerId.current === e.pointerId) {
      lookPointerId.current = null;
    }
  };

  const btnStyle = (key: ControlKey): React.CSSProperties => ({
    transform: `translate(${layout.offsets[key].x}px, ${layout.offsets[key].y}px) scale(${layout.buttonScale})`,
    opacity: editing ? 1 : layout.opacity,
  });

  const btnBase =
    'flex items-center justify-center rounded-full border text-[#f3f8fc] transition-colors active:scale-95 select-none touch-none shadow-[inset_0_1px_0_rgba(255,255,255,0.36),0_8px_20px_rgba(0,0,0,0.4)]';

  return (
    <div className="fixed inset-0 z-20 pointer-events-none">
      {/* Right-half look drag surface (active only in play mode) */}
      {!editing && (
        <div
          className="absolute inset-y-0 right-0 w-3/5 pointer-events-auto touch-none"
          onPointerDown={onLookDown}
          onPointerMove={onLookMove}
          onPointerUp={onLookUp}
          onPointerCancel={onLookUp}
        />
      )}

      {/* Layout Customizer Top Bar */}
      {editing && (
        <div className="fixed top-4 left-1/2 -translate-x-1/2 z-50 flex flex-wrap items-center gap-3 rounded-lg border border-white/25 bg-[#0b0f14]/95 px-4 py-2.5 pointer-events-auto shadow-xl">
          <span className="text-xs font-semibold text-white whitespace-nowrap">
            Drag controls to reposition
          </span>
          <label className="flex items-center gap-1.5 text-[11px] text-[#b4c2cb]">
            Size
            <input
              type="range"
              min={0.75}
              max={1.3}
              step={0.05}
              value={layout.buttonScale}
              onChange={(e) => onLayoutChange({ ...layout, buttonScale: Number(e.target.value) })}
              className="w-16 accent-[#c93438]"
            />
          </label>
          <label className="flex items-center gap-1.5 text-[11px] text-[#b4c2cb]">
            Opacity
            <input
              type="range"
              min={0.35}
              max={1.0}
              step={0.05}
              value={layout.opacity}
              onChange={(e) => onLayoutChange({ ...layout, opacity: Number(e.target.value) })}
              className="w-16 accent-[#c93438]"
            />
          </label>
          <button
            onClick={() => onLayoutChange(DEFAULT_MOBILE_LAYOUT)}
            className="flex h-8 items-center gap-1 rounded border border-white/20 px-2.5 text-[11px] text-[#dce5eb] cursor-pointer"
          >
            <RotateCcw className="h-3 w-3" />
            Reset
          </button>
          <button
            onClick={onCloseEditor}
            className="flex h-8 items-center gap-1 rounded bg-[#c93438] px-3 text-[11px] font-semibold text-white cursor-pointer"
          >
            <Check className="h-3 w-3" />
            Done
          </button>
        </div>
      )}

      {/* Left Virtual Joystick */}
      <div
        onPointerDown={onJoyDown}
        onPointerMove={onJoyMove}
        onPointerUp={onJoyUp}
        onPointerCancel={onJoyUp}
        style={{
          width: layout.joystickSize,
          height: layout.joystickSize,
          transform: `translate(${layout.offsets.joystick.x}px, ${layout.offsets.joystick.y}px)`,
          opacity: editing ? 1 : layout.opacity,
        }}
        className={`fixed bottom-5 left-5 flex items-center justify-center rounded-full border pointer-events-auto touch-none ${
          editing
            ? 'border-amber-400 bg-black/50'
            : 'liquid-glass-hud border-white/30'
        }`}
      >
        <div
          style={{ transform: `translate(${knob.x}px, ${knob.y}px)` }}
          className="h-13 w-13 rounded-full border border-white/60 bg-white/30 shadow-[inset_0_1px_0_rgba(255,255,255,0.65),0_4px_12px_rgba(0,0,0,0.4)]"
        />
      </div>

      {/* Right Action Cluster */}
      {/* Interact (big primary thumb button) */}
      <button
        style={btnStyle('interact')}
        onPointerDown={(e) => {
          if (editing) startDrag('interact', e);
          else {
            e.stopPropagation();
            onInteract();
          }
        }}
        onPointerMove={(e) => moveDrag('interact', e)}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        aria-label="Interact"
        className={`${btnBase} fixed bottom-22 right-6 h-17 w-17 pointer-events-auto ${
          editing
            ? 'border-amber-400 bg-[#18222a]'
            : canInteract || hiding
              ? 'border-emerald-400 bg-emerald-600/85 text-white'
              : 'liquid-glass-btn border-white/25'
        }`}
      >
        <div className="flex flex-col items-center">
          <Hand className="h-5 w-5" />
          <span className="text-[9px] font-semibold leading-none mt-0.5 truncate max-w-[54px]">
            {hiding ? 'Exit' : interactLabel ? 'Use' : 'Act'}
          </span>
        </div>
      </button>

      {/* Sprint */}
      <button
        style={btnStyle('sprint')}
        onPointerDown={(e) => {
          if (editing) startDrag('sprint', e);
          else {
            e.stopPropagation();
            onSprintChange(true);
          }
        }}
        onPointerMove={(e) => moveDrag('sprint', e)}
        onPointerUp={() => (editing ? endDrag() : onSprintChange(false))}
        onPointerCancel={() => onSprintChange(false)}
        aria-label="Sprint"
        className={`${btnBase} fixed bottom-5 right-27 h-14 w-14 pointer-events-auto liquid-glass-btn ${
          editing ? 'border-amber-400' : 'border-white/28'
        }`}
      >
        <div className="flex flex-col items-center">
          <Footprints className="h-4.5 w-4.5" />
          <span className="text-[8.5px] font-semibold leading-none mt-0.5">Run</span>
        </div>
      </button>

      {/* Crouch */}
      <button
        style={btnStyle('crouch')}
        onPointerDown={(e) => {
          if (editing) startDrag('crouch', e);
          else {
            e.stopPropagation();
            onCrouchToggle();
          }
        }}
        onPointerMove={(e) => moveDrag('crouch', e)}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        aria-label="Crouch"
        className={`${btnBase} fixed bottom-5 right-8 h-14 w-14 pointer-events-auto ${
          editing
            ? 'border-amber-400 bg-[#18222a]'
            : crouched
              ? 'border-amber-400 bg-amber-600/80 text-white'
              : 'liquid-glass-btn border-white/28'
        }`}
      >
        <div className="flex flex-col items-center">
          <ArrowDownToLine className="h-4.5 w-4.5" />
          <span className="text-[8.5px] font-semibold leading-none mt-0.5">Low</span>
        </div>
      </button>

      {/* Flashlight */}
      <button
        style={btnStyle('flashlight')}
        onPointerDown={(e) => {
          if (editing) startDrag('flashlight', e);
          else {
            e.stopPropagation();
            onFlashlightToggle();
          }
        }}
        onPointerMove={(e) => moveDrag('flashlight', e)}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        aria-label="Flashlight"
        className={`${btnBase} fixed bottom-42 right-6 h-13 w-13 pointer-events-auto ${
          editing
            ? 'border-amber-400 bg-[#18222a]'
            : flashlightOn
              ? 'border-amber-300 bg-amber-500/50 text-amber-100'
              : 'liquid-glass-btn border-white/28'
        }`}
      >
        <div className="flex flex-col items-center">
          {flashlightOn ? <Sun className="h-4.5 w-4.5" /> : <Flashlight className="h-4.5 w-4.5" />}
          <span className="text-[8px] font-semibold leading-none mt-0.5">Light</span>
        </div>
      </button>

      {/* UV Flash Stun */}
      <button
        style={btnStyle('uv')}
        onPointerDown={(e) => {
          if (editing) startDrag('uv', e);
          else {
            e.stopPropagation();
            onUvFlash();
          }
        }}
        onPointerMove={(e) => moveDrag('uv', e)}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        aria-label="UV Stun Flash"
        className={`${btnBase} fixed bottom-36 right-24 h-13 w-13 pointer-events-auto ${
          editing
            ? 'border-amber-400 bg-[#18222a]'
            : uvReady
              ? 'border-sky-400 bg-sky-600/72 text-white'
              : 'border-white/15 bg-[#0b1014]/50 opacity-55'
        }`}
      >
        <div className="flex flex-col items-center">
          <Zap className="h-4.5 w-4.5" />
          <span className="text-[8px] font-semibold leading-none mt-0.5">UV</span>
        </div>
      </button>

      {/* Voice PTT */}
      <button
        style={btnStyle('voice')}
        onPointerDown={(e) => {
          if (editing) startDrag('voice', e);
          else {
            e.stopPropagation();
            onPttChange(true);
          }
        }}
        onPointerMove={(e) => moveDrag('voice', e)}
        onPointerUp={() => (editing ? endDrag() : onPttChange(false))}
        onPointerCancel={() => onPttChange(false)}
        aria-label="Voice chat push to talk"
        className={`${btnBase} fixed bottom-44 left-6 h-13 w-13 pointer-events-auto ${
          editing
            ? 'border-amber-400 bg-[#18222a]'
            : pttHeld && voiceActive
              ? 'border-emerald-400 bg-emerald-600/80 text-white'
              : voiceActive
                ? 'liquid-glass-btn border-white/35'
                : 'border-white/18 bg-[#0b1014]/60 text-[#8897a1]'
        }`}
      >
        <div className="flex flex-col items-center">
          {voiceActive ? <Mic className="h-4.5 w-4.5" /> : <MicOff className="h-4.5 w-4.5" />}
          <span className="text-[8px] font-semibold leading-none mt-0.5">Mic</span>
        </div>
      </button>
    </div>
  );
}
