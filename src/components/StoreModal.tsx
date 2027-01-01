import { useState } from 'react';
import { X, Lock, Check, ShoppingBag, Pencil } from 'lucide-react';
import { OUTFITS, xpForNextLevel, type OutfitDefinition, type OutfitId } from '../shared/outfits';

interface StoreModalProps {
  playerName: string;
  onPlayerNameChange: (name: string) => void;
  level: number;
  xp: number;
  credits: number;
  ownedOutfits: OutfitId[];
  equippedOutfit: OutfitId;
  onBuyOutfit: (outfit: OutfitDefinition) => void;
  onEquipOutfit: (outfitId: OutfitId) => void;
  onClose: () => void;
}

function OutfitPreviewSvg({ outfit }: { outfit: OutfitDefinition }) {
  return (
    <svg viewBox="0 0 180 124" className="h-28 w-full" aria-hidden="true">
      <defs>
        <linearGradient id={`bg-${outfit.id}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor={outfit.accentColor} stopOpacity="0.22" />
          <stop offset="100%" stopColor="#090d11" stopOpacity="0.92" />
        </linearGradient>
      </defs>
      <rect width="180" height="124" rx="14" fill={`url(#bg-${outfit.id})`} />
      {/* Full character silhouette (left) */}
      <g transform="translate(52, 18)">
        <circle cx="0" cy="14" r="10" fill={outfit.skinColor} />
        <path d="M-10,12 Q0,-2 10,12" fill="#14181e" />
        <rect x="-13" y="25" width="26" height="32" rx="5" fill={outfit.jacketColor} />
        <rect x="-8" y="25" width="16" height="5" rx="2" fill={outfit.accentColor} />
        <rect x="-21" y="27" width="8" height="24" rx="3" fill={outfit.sleeveColor} />
        <rect x="13" y="27" width="8" height="24" rx="3" fill={outfit.sleeveColor} />
        <circle cx="-17" cy="54" r="4" fill={outfit.gloveColor} />
        <circle cx="17" cy="54" r="4" fill={outfit.gloveColor} />
        <rect x="-11" y="57" width="9" height="30" rx="3" fill={outfit.pantsColor} />
        <rect x="2" y="57" width="9" height="30" rx="3" fill={outfit.pantsColor} />
      </g>
      {/* Matching FPP Forearm & Glove preview (right) */}
      <g transform="translate(116, 48) rotate(-18)">
        <rect x="-8" y="10" width="20" height="44" rx="6" fill={outfit.sleeveColor} />
        <rect x="-9" y="6" width="22" height="7" rx="2" fill={outfit.accentColor} />
        <rect x="-6" y="-2" width="16" height="10" rx="3" fill={outfit.skinColor} />
        <rect x="-7" y="-15" width="18" height="15" rx="5" fill={outfit.gloveColor} />
        {/* Flashlight */}
        <rect x="4" y="-32" width="8" height="22" rx="2" fill="#3a424b" />
        <rect x="2" y="-36" width="12" height="5" rx="1" fill="#b4bec7" />
        <circle cx="8" cy="-37" r="4" fill="#fff6d6" opacity="0.85" />
      </g>
      <text
        x="128"
        y="112"
        fill="rgba(255,255,255,0.62)"
        fontSize="8.5"
        textAnchor="middle"
        fontFamily="DM Sans, sans-serif"
      >
        FPP HANDS MATCH
      </text>
    </svg>
  );
}

export function StoreModal({
  playerName,
  onPlayerNameChange,
  level,
  xp,
  credits,
  ownedOutfits,
  equippedOutfit,
  onBuyOutfit,
  onEquipOutfit,
  onClose,
}: StoreModalProps) {
  const needed = xpForNextLevel(level);
  const xpPct = Math.min(100, Math.round((xp / needed) * 100));
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(playerName);

  const commit = () => {
    const clean = draft.trim().slice(0, 18);
    if (clean) onPlayerNameChange(clean);
    else setDraft(playerName);
    setEditing(false);
  };

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/68 p-4">
      <div className="liquid-glass flex w-full max-w-4xl max-h-[90vh] flex-col overflow-hidden rounded-[30px] text-[#e6eaee]">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 px-6 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-white/10 border border-white/20">
              <ShoppingBag className="h-5 w-5 text-white" />
            </div>
            <div>
              <h2 className="font-display text-2xl font-bold tracking-wide text-white leading-none">
                Outfit Store
              </h2>
              <p className="mt-1 text-xs text-[#9fb0bc]">
                Equipped outfits sync to both your 3D first-person hands and multiplayer character
              </p>
            </div>
          </div>

          <div className="flex items-center gap-4">
            <div className="text-right">
              {editing ? (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    commit();
                  }}
                  className="flex items-center justify-end gap-1"
                >
                  <input
                    type="text"
                    autoFocus
                    maxLength={18}
                    value={draft}
                    onChange={(e) => setDraft(e.target.value)}
                    onBlur={commit}
                    className="w-28 rounded-md border border-white/25 bg-black/40 px-2 py-0.5 text-xs font-semibold text-white outline-none"
                  />
                  <button
                    type="submit"
                    onMouseDown={(e) => e.preventDefault()}
                    aria-label="Save name"
                    className="flex h-5 w-5 items-center justify-center rounded bg-emerald-500/80 text-white cursor-pointer"
                  >
                    <Check className="h-3 w-3" />
                  </button>
                </form>
              ) : (
                <button
                  onClick={() => {
                    setDraft(playerName);
                    setEditing(true);
                  }}
                  className="group inline-flex items-center gap-1.5 text-xs font-semibold text-white hover:text-[#f5c86b] cursor-pointer"
                >
                  <span>{playerName}</span>
                  <Pencil className="h-3 w-3 text-[#9fb0bc] group-hover:text-[#f5c86b]" />
                  <span className="text-[#f5c86b]">· LV {level}</span>
                </button>
              )}
              <div className="mt-1 flex items-center justify-end gap-2">
                <div className="h-1.5 w-20 overflow-hidden rounded-full bg-white/15">
                  <div
                    className="h-full rounded-full bg-[#69c6b0]"
                    style={{ width: `${xpPct}%` }}
                  />
                </div>
                <span className="font-mono-tabular text-[11px] text-[#f5c86b]">
                  {credits} CR
                </span>
              </div>
            </div>
            <button
              onClick={onClose}
              aria-label="Close store"
              className="liquid-glass-btn flex h-9 w-9 items-center justify-center rounded-full text-[#e2ecf2] cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Outfit Grid */}
        <div className="modal-scroll flex-1 overflow-y-auto p-4 sm:p-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
            {OUTFITS.map((outfit) => {
              const owned = ownedOutfits.includes(outfit.id);
              const equipped = equippedOutfit === outfit.id;
              const levelLocked = level < outfit.requiredLevel;
              const canAfford = credits >= outfit.price;

              return (
                <div
                  key={outfit.id}
                  className={`flex flex-col rounded-2xl border p-3 transition-colors ${
                    equipped
                      ? 'border-emerald-400/65 bg-emerald-950/28'
                      : 'border-white/14 bg-[#0d131a]/65'
                  }`}
                >
                  <OutfitPreviewSvg outfit={outfit} />

                  <div className="mt-2.5 flex items-start justify-between gap-2">
                    <div>
                      <div className="text-sm font-semibold text-white leading-tight">
                        {outfit.name}
                      </div>
                      <div className="mt-0.5 text-[11px] text-[#94a6b3] leading-snug">
                        {outfit.tagline}
                      </div>
                    </div>
                  </div>

                  <div className="mt-3 flex items-center justify-between pt-2 border-t border-white/10">
                    <span className="font-mono-tabular text-[11px] text-[#b4c3cd]">
                      {owned
                        ? 'Owned'
                        : levelLocked
                          ? `Requires LV ${outfit.requiredLevel}`
                          : `${outfit.price} CR`}
                    </span>

                    {equipped ? (
                      <span className="flex h-8 items-center gap-1 rounded-full bg-emerald-500/20 border border-emerald-400/45 px-3 text-xs font-semibold text-emerald-200">
                        <Check className="h-3.5 w-3.5" />
                        Equipped
                      </span>
                    ) : owned ? (
                      <button
                        onClick={() => onEquipOutfit(outfit.id)}
                        className="liquid-glass-btn h-8 rounded-full px-4 text-xs font-semibold text-white cursor-pointer"
                      >
                        Equip
                      </button>
                    ) : levelLocked ? (
                      <span className="flex h-8 items-center gap-1 rounded-full bg-white/5 border border-white/12 px-3 text-[11px] text-[#8495a1]">
                        <Lock className="h-3 w-3" />
                        LV {outfit.requiredLevel}
                      </span>
                    ) : (
                      <button
                        disabled={!canAfford}
                        onClick={() => onBuyOutfit(outfit)}
                        className={`h-8 rounded-full px-4 text-xs font-semibold transition-colors ${
                          canAfford
                            ? 'liquid-glass-primary text-white cursor-pointer'
                            : 'bg-white/8 border border-white/10 text-[#6e7e8a] cursor-not-allowed'
                        }`}
                      >
                        Buy {outfit.price} CR
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
