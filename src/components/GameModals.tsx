import { FARM_JOBS, type FarmJob } from '../game/farmHands';
import React, { useEffect, useState } from 'react';
import {
  BookOpen,
  Compass,
  Edit3,
  Fuel,
  Hammer,
  Heart,
  Lock,
  Package,
  ShoppingBag,
  Sprout,
  Sun,
  Trees,
  Truck,
  Warehouse,
  Wrench,
  X,
} from 'lucide-react';
import { CONFIG, type CropId, type HudSnapshot, type ItemId, type ItemStack } from '../game/config';
import {
  ANIMAL_IDS,
  ANIMALS,
  ANIMAL_STRUCTURES,
  STRUCTURE_IDS,
  type AnimalId,
  type StructureTypeId,
} from '../game/animalLogic';
import type { ContainerKind } from '../game/inventory';
import { CROP_IDS, CROPS } from '../game/crops';
import { ITEMS } from '../game/items';
import {
  ATTACHMENTS,
  ATTACHMENT_IDS,
  VEHICLES,
  VEHICLE_IDS,
  type AttachmentId,
  type VehicleId,
} from '../game/vehiclePhysics';
import { BUILDING_SUPPLY_STOCK, CRAFTING_RECIPES } from '../game/buildLogic';
import { AnimalIcon, CashIcon, ItemIcon, VehicleSilhouetteIcon } from './Icons';

const ANIMAL_SUPPLY_IDS: readonly ItemId[] = [
  'hay',
  'grain',
  'chicken_feed',
  'veg_scraps',
  'water_bucket',
  'animal_medicine',
];

const choices:Partial<Record<AnimalId,string[]>>={
  dog:['Golden cream','Tricolor','Red white','Slate white'],
  goat:['Honey doe','Walnut doe','Pied doe','Honey buck','Walnut buck','Pied buck'],
  chicken:['White hen','Red hen','Black hen','White rooster','Red rooster','Black rooster'],
  duck:['Pekin duck','Mallard duck','Cayuga duck','Pekin drake','Mallard drake','Cayuga drake']
};

interface GameModalsProps {
  hud: HudSnapshot;
  onClose: () => void;
  onHireFarmHand: (id: FarmJob) => void;
  onMoveSlot: (fromKind: ContainerKind, fromIdx: number, toKind: ContainerKind, toIdx: number) => void;
  onQuickTransfer: (fromKind: ContainerKind, fromIdx: number, toKind: ContainerKind) => void;
  onSelectSeedCrop: (cropId: CropId) => void;
  onBuySeed: (cropId: CropId, quantity: number) => void;
  onConfirmLandBuy: () => void;
  onBuyVehicle: (vehicleId: VehicleId) => void;
  onSellVehicle: (instanceId: string) => void;
  onBuyAttachment: (attachmentId: AttachmentId) => void;
  onBuyJerryCan: () => void;
  onBuildGarage: () => void;
  onBuyAnimal: (species: AnimalId,variant?:number) => void;
  onSellAnimal: (instanceId: string) => void;
  onStartStructurePlacement: (type: StructureTypeId) => void;
  onBuyAnimalSupply: (itemId: ItemId, qty?: number) => void;
  onOpenRenameAnimal: (instanceId: string) => void;
  onRenameAnimal: (instanceId: string, newName: string) => void;
  onToggleDogStay: (instanceId: string) => void;
  onTrackAnimal: (instanceId: string) => void;
  onBuyBuildingSupply: (itemId: ItemId, qty?: number) => void;
  onCraftRecipe: (recipeId: string) => void;
}

interface DragPayload {
  kind: ContainerKind;
  index: number;
}

interface SlotCellProps {
  kind: ContainerKind;
  index: number;
  stack: ItemStack | null;
  badgeText?: string;
  highlighted?: boolean;
  onHoverStack: (stack: ItemStack | null) => void;
  onDragStartSlot: (payload: DragPayload) => void;
  onDropOnSlot: (targetKind: ContainerKind, targetIndex: number) => void;
  onQuickAction?: () => void;
}

const SlotCell: React.FC<SlotCellProps> = ({
  kind,
  index,
  stack,
  badgeText,
  highlighted = false,
  onHoverStack,
  onDragStartSlot,
  onDropOnSlot,
  onQuickAction,
}) => {
  const [dragOver, setDragOver] = useState(false);
  const def = stack ? ITEMS[stack.itemId] : null;

  return (
    <button
      type="button"
      data-ui-interactive="true"
      data-testid={`slot-${kind}-${index}`}
      draggable={Boolean(stack)}
      onDragStart={(e) => {
        if (!stack) return;
        e.dataTransfer.effectAllowed = 'move';
        e.dataTransfer.setData('text/plain', `${kind}:${index}`);
        onDragStartSlot({ kind, index });
      }}
      onDragOver={(e) => {
        e.preventDefault();
        e.dataTransfer.dropEffect = 'move';
        if (!dragOver) setDragOver(true);
      }}
      onDragLeave={() => setDragOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setDragOver(false);
        onDropOnSlot(kind, index);
      }}
      onMouseEnter={() => onHoverStack(stack)}
      onFocus={() => onHoverStack(stack)}
      onClick={(e) => {
        e.currentTarget.blur();
        if (onQuickAction && stack) {
          onQuickAction();
        }
      }}
      aria-label={def && stack ? `${def.name} x${stack.count}` : `Empty ${kind} slot ${index + 1}`}
      title={def && stack ? `${def.name} (${stack.count}) — ${def.description}` : 'Empty slot'}
      className={`relative w-[54px] h-[54px] rounded-xl border-2 flex items-center justify-center transition-colors cursor-pointer ${
        dragOver
          ? 'border-[#7ee081] bg-[#466335]'
          : highlighted
            ? 'border-[#f7c948] bg-[#523721]'
            : 'border-[#7a583a] bg-[#3a2618] hover:bg-[#49301e]'
      }`}
    >
      {badgeText && (
        <span className="absolute top-0.5 left-1.5 text-[10px] font-extrabold text-[#e6c484]/75 leading-none tabular-nums">
          {badgeText}
        </span>
      )}
      {stack && <ItemIcon kind={stack.itemId} className="w-8 h-8" />}
      {stack && stack.count > 1 && (
        <span className="absolute bottom-0.5 right-1 px-1 rounded bg-[#1d120a]/90 text-[#fff6df] text-[10px] font-extrabold leading-tight tabular-nums">
          {stack.count}
        </span>
      )}
    </button>
  );
};

export const GameModals: React.FC<GameModalsProps> = ({
  onHireFarmHand,
  hud,
  onClose,
  onMoveSlot,
  onQuickTransfer,
  onSelectSeedCrop,
  onBuySeed,
  onConfirmLandBuy,
  onBuyVehicle,
  onSellVehicle,
  onBuyAttachment,
  onBuyJerryCan,
  onBuildGarage,
  onBuyAnimal,
  onSellAnimal,
  onStartStructurePlacement,
  onBuyAnimalSupply,
  onOpenRenameAnimal,
  onRenameAnimal,
  onToggleDogStay,
  onTrackAnimal,
  onBuyBuildingSupply,
  onCraftRecipe,
}) => {
  const [dragging, setDragging] = useState<DragPayload | null>(null);
  const [inspected, setInspected] = useState<ItemStack | null>(null);
  const [dealerTab, setDealerTab] = useState<'vehicles' | 'attachments' | 'fleet'>('vehicles');
  const [selection,setSelection]=useState<Record<string,number>>({});
  const [pig,setPig]=useState(0);
  const [sheep,setSheep]=useState(0);
  const [cattle,setCattle]=useState(0);
  const [animalTab, setAnimalTab] = useState<'livestock' | 'buildings' | 'supplies'>('livestock');
  const [craftTab, setCraftTab] = useState<'all' | 'sawmill' | 'stonecutter'>('all');
  const [renameDraft, setRenameDraft] = useState('');

  useEffect(() => {
    setDragging(null);
    setInspected(null);
    if (hud.activeModal === 'rename_animal') {
      setRenameDraft(hud.activeRenameAnimalName);
    } else if (hud.activeModal === 'crafting') {
      setCraftTab(hud.craftingStationKind);
    }
  }, [hud.activeModal, hud.activeRenameAnimalId, hud.activeRenameAnimalName, hud.craftingStationKind]);

  if (hud.mode !== 'playing' || !hud.activeModal) return null;
  if (hud.activeModal === 'cottage') return (
    <div className="fixed right-2 top-2 z-40 flex gap-2">
      <span className="storybook-panel rounded-xl px-3 py-1.5 text-xs font-bold text-[#553821]">Interact by stairs to change floors</span>
      <button data-ui-interactive="true" title="Walk with WASD or arrows. Interact at the door to leave."
        className="storybook-panel rounded-xl px-3 py-1.5 text-xs font-bold text-[#553821] hover:brightness-110" onClick={onClose}>Exit · Esc</button>
    </div>
  );

  const handleDrop = (targetKind: ContainerKind, targetIndex: number) => {
    if (!dragging) return;
    onMoveSlot(dragging.kind, dragging.index, targetKind, targetIndex);
    setDragging(null);
  };

  // Compute owned seed counts for the seed selector
  const ownedSeeds: { cropId: CropId; count: number }[] = [];
  for (const cropId of CROP_IDS) {
    const seedId = CROPS[cropId].seedItemId;
    let total = 0;
    for (const s of hud.slots) {
      if (s && s.itemId === seedId) total += s.count;
    }
    if (total > 0) ownedSeeds.push({ cropId, count: total });
  }

  // Compute pending value in Shipping Box
  let pendingShipValue = 0;
  for (const s of hud.shippingSlots) {
    if (s) pendingShipValue += ITEMS[s.itemId].sellPrice * s.count;
  }

  const inspectedDef = inspected ? ITEMS[inspected.itemId] : null;

  return (
    <div
      role="dialog"
      aria-label={hud.activeModal === "inventory" ? "Ranch Backpack" : undefined}
      aria-modal="true"
      data-ui-interactive="true"
      data-testid={`modal-${hud.activeModal}`}
      className="fixed inset-0 z-30 flex items-center justify-center bg-[#181008]/68 p-4 select-none"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      {hud.activeModal === 'farm_jobs' && (
        <section className="storybook-panel rounded-3xl p-5 max-w-md space-y-3">
          <p className="text-xs font-extrabold uppercase tracking-widest text-[#915329]">Bellwater Town Hall · ${hud.coins}</p>
          <h2 className="font-storybook text-2xl font-bold">Hire farm workers</h2>
          <p className="text-sm">Pay once. Workers tend all your planted fields during daylight while you explore.</p>
          {FARM_JOBS.map(j => {
            const hired = hud.farmJobs.includes(j.id);
            return <div className="storybook-card rounded-2xl p-3" key={j.id}>
              <button disabled={hired || hud.coins < j.fee} onClick={()=>onHireFarmHand(j.id)}
                className="float-right rounded-xl bg-[#ae5024] text-white font-bold px-3 py-2 disabled:bg-[#75634c]">
                {hired ? 'Hired' : 'Hire · $' + j.fee}
              </button>
              <strong>{j.name} · {j.job}</strong>
              <p className="text-sm mt-1">{j.detail}</p>
            </div>;
          })}
          <button className="font-bold py-2 w-full rounded-xl bg-[#754f30] text-white" onClick={onClose}>Done</button>
        </section>
      )}
      {/* 1. INVENTORY MODAL (9 Hotbar + 27 Backpack = 36 slots) */}
      {hud.activeModal === 'inventory' && (
        <div onDragEnd={() => setDragging(null)} className="ranch-pack w-full max-w-[530px] max-h-[calc(100dvh-2rem)] overflow-y-auto rounded-3xl border-2 border-[#e6c484] bg-[#2d1e13] text-[#fff6e5] p-5 shadow-[0_22px_54px_rgba(12,6,2,0.72)]">
          <div className="flex items-center justify-between mb-3 pb-2.5 border-b border-[#e6c484]/25">
            <div className="flex items-center gap-2.5">
              <Package className="w-5 h-5 text-[#f7c948]" />
              <h2 className="font-['Fredoka'] text-2xl font-bold text-[#fff5df]">
                Ranch Backpack
              </h2>
              <span className="hidden sm:inline text-xs font-bold text-[#d7ba8c]">Drag & drop to organize</span>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Inventory"
              className="w-9 h-9 rounded-xl border border-[#e6c484]/40 bg-[#462f1e] hover:bg-[#5c3e27] flex items-center justify-center text-[#fff5df] cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Seed Selector Strip */}
          {ownedSeeds.length > 0 && (
            <div className="mb-3 p-2.5 rounded-2xl bg-[#24170e] border border-[#e6c484]/25 flex items-center justify-between gap-2 flex-wrap">
              <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#e6c484]">
                Active Seed Type
              </span>
              <div className="flex items-center gap-1.5 flex-wrap">
                {ownedSeeds.map(({ cropId, count }) => {
                  const active = hud.selectedSeedId === cropId;
                  return (
                    <button
                      key={cropId}
                      type="button"
                      onClick={() => onSelectSeedCrop(cropId)}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl border text-xs font-bold transition-colors cursor-pointer ${
                        active
                          ? 'border-[#f7c948] bg-[#5a3d22] text-[#fff6df]'
                          : 'border-[#7a583a] bg-[#382517] hover:bg-[#49301e] text-[#e8d5b5]'
                      }`}
                    >
                      <ItemIcon kind={CROPS[cropId].seedItemId} className="w-4 h-4" />
                      <span>{CROPS[cropId].name}</span>
                      <span className="text-[#f7c948] tabular-nums">x{count}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Backpack (27 slots: indices 9..35) */}
          <div className="mb-3">
            <div className="text-[11px] font-extrabold uppercase tracking-[0.14em] text-[#e6c484] mb-1.5">
              Backpack (27 Slots)
            </div>
            <div className="grid grid-cols-9 gap-1.5">
              {hud.slots.slice(9, 36).map((stack, offset) => (
                <SlotCell
                  key={offset + 9}
                  kind="inventory"
                  index={offset + 9}
                  stack={stack}
                  onHoverStack={setInspected}
                  onDragStartSlot={setDragging}
                  onDropOnSlot={handleDrop}
                />
              ))}
            </div>
          </div>

          {/* Hotbar (9 slots: indices 0..8) */}
          <div className="mb-3">
            <div className="text-[11px] font-extrabold uppercase tracking-[0.14em] text-[#f7c948] mb-1.5">
              Hotbar (Keys 1–9)
            </div>
            <div className="grid grid-cols-9 gap-1.5">
              {hud.slots.slice(0, 9).map((stack, idx) => (
                <SlotCell
                  key={idx}
                  kind="inventory"
                  index={idx}
                  stack={stack}
                  badgeText={String(idx + 1)}
                  highlighted={idx === hud.selectedSlot}
                  onHoverStack={setInspected}
                  onDragStartSlot={setDragging}
                  onDropOnSlot={handleDrop}
                />
              ))}
            </div>
          </div>

          {/* Item Inspector Footer */}
          <div className="h-[66px] overflow-auto px-3.5 py-2 rounded-xl bg-[#22160d] border border-[#e6c484]/25 flex items-center justify-between gap-3">
            {inspectedDef && inspected ? (
              <>
                <div className="flex items-center gap-2.5">
                  <ItemIcon kind={inspected.itemId} className="w-7 h-7 shrink-0" />
                  <div>
                    <div className="text-sm font-bold text-[#fff6df] leading-tight">
                      {inspectedDef.name}{' '}
                      <span className="text-xs font-semibold text-[#d7ba8c]">x{inspected.count}</span>
                    </div>
                    <div className="text-xs text-[#cbb593]">{inspectedDef.description}</div>
                  </div>
                </div>
                {inspectedDef.sellPrice > 0 && (
                  <div className="flex items-center gap-1.5 text-xs font-extrabold text-[#f7c948] shrink-0">
                    <CashIcon className="w-4 h-4 text-[10px]" />
                    <span>{inspectedDef.sellPrice} each</span>
                  </div>
                )}
              </>
            ) : (
              <span className="text-xs text-[#bfa783]">
                Hover any item to inspect · Drag between slots to rearrange · Press I or Esc to close
              </span>
            )}
          </div>
        </div>
      )}

      {/* 2. STORAGE CHEST MODAL (18 Chest + 36 Player) */}
      {hud.activeModal === 'chest' && (
        <div className="w-full max-w-[600px] rounded-3xl border-2 border-[#e6c484] bg-[#2d1e13] text-[#fff6e5] p-5 shadow-[0_22px_54px_rgba(12,6,2,0.72)]">
          <div className="flex items-center justify-between mb-3 pb-2.5 border-b border-[#e6c484]/25">
            <div className="flex items-center gap-2.5">
              <Package className="w-5 h-5 text-[#f7c948]" />
              <h2 className="font-['Fredoka'] text-2xl font-bold text-[#fff5df]">
                Storage Chest
              </h2>
              <span className="text-xs font-bold text-[#d7ba8c]">Click or drag to transfer</span>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Storage Chest"
              className="w-9 h-9 rounded-xl border border-[#e6c484]/40 bg-[#462f1e] hover:bg-[#5c3e27] flex items-center justify-center text-[#fff5df] cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="mb-3">
            <div className="text-[11px] font-extrabold uppercase tracking-[0.14em] text-[#f7c948] mb-1.5">
              Chest Storage (18 Slots)
            </div>
            <div className="grid grid-cols-9 gap-1.5">
              {hud.chestSlots.map((stack, idx) => (
                <SlotCell
                  key={idx}
                  kind="chest"
                  index={idx}
                  stack={stack}
                  onHoverStack={setInspected}
                  onDragStartSlot={setDragging}
                  onDropOnSlot={handleDrop}
                  onQuickAction={() => onQuickTransfer('chest', idx, 'inventory')}
                />
              ))}
            </div>
          </div>

          <div className="mb-2">
            <div className="text-[11px] font-extrabold uppercase tracking-[0.14em] text-[#e6c484] mb-1.5">
              Your Inventory (Click item to store)
            </div>
            <div className="grid grid-cols-9 gap-1.5 mb-2">
              {hud.slots.slice(0, 9).map((stack, idx) => (
                <SlotCell
                  key={idx}
                  kind="inventory"
                  index={idx}
                  stack={stack}
                  badgeText={String(idx + 1)}
                  highlighted={idx === hud.selectedSlot}
                  onHoverStack={setInspected}
                  onDragStartSlot={setDragging}
                  onDropOnSlot={handleDrop}
                  onQuickAction={() => onQuickTransfer('inventory', idx, 'chest')}
                />
              ))}
            </div>
            <div className="grid grid-cols-9 gap-1.5">
              {hud.slots.slice(9, 36).map((stack, offset) => (
                <SlotCell
                  key={offset + 9}
                  kind="inventory"
                  index={offset + 9}
                  stack={stack}
                  onHoverStack={setInspected}
                  onDragStartSlot={setDragging}
                  onDropOnSlot={handleDrop}
                  onQuickAction={() => onQuickTransfer('inventory', offset + 9, 'chest')}
                />
              ))}
            </div>
          </div>
        </div>
      )}

      {/* 3. SHIPPING BOX MODAL (18 Shipping + 36 Player) */}
      {hud.activeModal === 'shipping' && (
        <div className="w-full max-w-[600px] rounded-3xl border-2 border-[#e6c484] bg-[#2d1e13] text-[#fff6e5] p-5 shadow-[0_22px_54px_rgba(12,6,2,0.72)]">
          <div className="flex items-center justify-between mb-3 pb-2.5 border-b border-[#e6c484]/25">
            <div>
              <h2 className="font-['Fredoka'] text-2xl font-bold text-[#fff5df] leading-tight">
                Wooden Shipping Box
              </h2>
              <p className="text-xs text-[#d7ba8c] font-semibold">
                Items inside are sold automatically every morning at 6:00 AM.
              </p>
            </div>
            <div className="flex items-center gap-3">
              <div className="px-3 py-1.5 rounded-xl bg-[#22160d] border border-[#f7c948]/55 flex items-center gap-1.5">
                <CashIcon className="w-5 h-5 text-[11px]" />
                <div className="leading-none">
                  <div className="text-[9px] font-extrabold uppercase tracking-wider text-[#e6c484]">
                    Pending
                  </div>
                  <div
                    data-testid="shipping-pending-total"
                    className="font-['Fredoka'] text-base font-bold text-[#ffe38e] tabular-nums"
                  >
                    {pendingShipValue}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close Shipping Box"
                className="w-9 h-9 rounded-xl border border-[#e6c484]/40 bg-[#462f1e] hover:bg-[#5c3e27] flex items-center justify-center text-[#fff5df] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          <div className="mb-3">
            <div className="text-[11px] font-extrabold uppercase tracking-[0.14em] text-[#f7c948] mb-1.5">
              Queued for Morning Sale (Click to take back)
            </div>
            <div className="grid grid-cols-9 gap-1.5">
              {hud.shippingSlots.map((stack, idx) => (
                <SlotCell
                  key={idx}
                  kind="shipping"
                  index={idx}
                  stack={stack}
                  onHoverStack={setInspected}
                  onDragStartSlot={setDragging}
                  onDropOnSlot={handleDrop}
                  onQuickAction={() => onQuickTransfer('shipping', idx, 'inventory')}
                />
              ))}
            </div>
          </div>

          <div>
            <div className="text-[11px] font-extrabold uppercase tracking-[0.14em] text-[#e6c484] mb-1.5">
              Your Inventory (Click crops or drag up to ship)
            </div>
            <div className="grid grid-cols-9 gap-1.5 mb-2">
              {hud.slots.slice(0, 9).map((stack, idx) => (
                <SlotCell
                  key={idx}
                  kind="inventory"
                  index={idx}
                  stack={stack}
                  badgeText={String(idx + 1)}
                  highlighted={idx === hud.selectedSlot}
                  onHoverStack={setInspected}
                  onDragStartSlot={setDragging}
                  onDropOnSlot={handleDrop}
                  onQuickAction={() => onQuickTransfer('inventory', idx, 'shipping')}
                />
              ))}
            </div>
            <div className="grid grid-cols-9 gap-1.5">
              {hud.slots.slice(9, 36).map((stack, offset) => (
                <SlotCell
                  key={offset + 9}
                  kind="inventory"
                  index={offset + 9}
                  stack={stack}
                  onHoverStack={setInspected}
                  onDragStartSlot={setDragging}
                  onDropOnSlot={handleDrop}
                  onQuickAction={() => onQuickTransfer('inventory', offset + 9, 'shipping')}
                />
              ))}
            </div>
          </div>
        </div>
      )}

      {/* 4. SEED SHOP MODAL */}
      {hud.activeModal === 'shop' && (
        <div className="w-full max-w-[660px] rounded-3xl border-2 border-[#e6c484] bg-[#2d1e13] text-[#fff6e5] p-5 shadow-[0_22px_54px_rgba(12,6,2,0.72)]">
          <div className="flex items-center justify-between mb-3.5 pb-2.5 border-b border-[#e6c484]/25">
            <div className="flex items-center gap-2.5">
              <ShoppingBag className="w-5 h-5 text-[#f7c948]" />
              <div>
                <h2 className="font-['Fredoka'] text-2xl font-bold text-[#fff5df] leading-none">
                  Ranch Seed Stall
                </h2>
                <p className="text-xs text-[#d7ba8c] font-semibold mt-0.5">
                  Level {hud.level} Farmer · Buy seeds for your fields
                </p>
              </div>
            </div>
            <div className="flex items-center gap-3">
              <div className="px-3 py-1.5 rounded-xl bg-[#22160d] border border-[#e6c484]/45 flex items-center gap-1.5">
                <CashIcon className="w-5 h-5 text-[11px]" />
                <span className="font-['Fredoka'] text-lg font-bold text-[#fff6df] tabular-nums">
                  {Math.round(hud.coins)}
                </span>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close Seed Shop"
                className="w-9 h-9 rounded-xl border border-[#e6c484]/40 bg-[#462f1e] hover:bg-[#5c3e27] flex items-center justify-center text-[#fff5df] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-h-[65vh] overflow-y-auto pr-1">
            {CROP_IDS.map((cropId) => {
              const crop = CROPS[cropId];
              const unlocked = hud.unlockedCrops.includes(cropId);
              const canBuy1 = unlocked && hud.coins >= crop.seedPrice;
              const canBuy5 = unlocked && hud.coins >= crop.seedPrice * 5;

              return (
                <div
                  key={cropId}
                  data-testid={`shop-card-${cropId}`}
                  className={`p-3 rounded-2xl border-2 flex flex-col justify-between gap-2.5 ${
                    unlocked
                      ? 'border-[#7a583a] bg-[#3a2618]'
                      : 'border-[#543c29] bg-[#261a11] opacity-80'
                  }`}
                >
                  <div className="flex items-start gap-3">
                    <div className="w-12 h-12 rounded-xl border border-[#e6c484]/35 bg-[#2a1c11] flex items-center justify-center shrink-0">
                      <ItemIcon kind={crop.seedItemId} className="w-9 h-9" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-1">
                        <span className="font-['Fredoka'] text-base font-bold text-[#fff6df]">
                          {crop.name} Seeds
                        </span>
                        {!unlocked && (
                          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[#4a2f22] text-[#f0a875] text-[10px] font-extrabold uppercase">
                            <Lock className="w-3 h-3" /> Lv.{crop.unlockLevel}
                          </span>
                        )}
                      </div>
                      <div className="text-[11.5px] text-[#d5bd95] mt-0.5 leading-snug">
                        Sells for <strong className="text-[#ffe38e]">${crop.sellPrice}</strong> · Yields{' '}
                        {crop.harvestYield}
                        {crop.regrowStage !== null ? ' · Multi-harvest!' : ''}
                      </div>
                      <div className="text-[11px] text-[#b49c79] mt-0.5">
                        +{crop.xpOnHarvest} XP on harvest
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#e6c484]/15">
                    <div className="flex items-center gap-1 text-sm font-extrabold text-[#f7c948] tabular-nums">
                      <CashIcon className="w-4 h-4 text-[10px]" />
                      <span>{crop.seedPrice}</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={!canBuy1}
                        data-testid={`buy-${cropId}-1`}
                        onClick={() => onBuySeed(cropId, 1)}
                        className={`px-3 py-1 rounded-xl text-xs font-extrabold transition-colors ${
                          canBuy1
                            ? 'bg-[#469b4b] hover:bg-[#52ad57] text-[#fffdf5] cursor-pointer'
                            : 'bg-[#423225] text-[#8f7c66] cursor-not-allowed'
                        }`}
                      >
                        Buy 1
                      </button>
                      <button
                        type="button"
                        disabled={!canBuy5}
                        data-testid={`buy-${cropId}-5`}
                        onClick={() => onBuySeed(cropId, 5)}
                        className={`px-3 py-1 rounded-xl text-xs font-extrabold transition-colors ${
                          canBuy5
                            ? 'bg-[#d95b2b] hover:bg-[#e56838] text-[#fffdf5] cursor-pointer'
                            : 'bg-[#423225] text-[#8f7c66] cursor-not-allowed'
                        }`}
                      >
                        Buy 5 (${crop.seedPrice * 5})
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* 5. 6:00 AM DAILY SHIPPING SUMMARY MODAL */}
      {hud.activeModal === 'summary' && hud.dailySummary && (
        <div className="w-full max-w-[440px] rounded-3xl border-2 border-[#f7c948] bg-[#2d1e13] text-[#fff6e5] p-6 shadow-[0_24px_56px_rgba(12,6,2,0.75)]">
          <div className="flex flex-col items-center text-center mb-4">
            <div className="w-12 h-12 rounded-2xl bg-[#4d351b] border-2 border-[#f7c948] flex items-center justify-center mb-2">
              <Sun className="w-7 h-7 text-[#ffd24d]" />
            </div>
            <h2 className="font-['Fredoka'] text-2xl font-bold text-[#fff6df]">
              Morning Harvest Payout
            </h2>
            <p className="text-xs font-bold uppercase tracking-[0.14em] text-[#e6c484]">
              Day {hud.dailySummary.day} · 6:00 AM Shipping Summary
            </p>
          </div>

          <div className="rounded-2xl bg-[#22160d] border border-[#e6c484]/25 divide-y divide-[#e6c484]/15 mb-4 max-h-[220px] overflow-y-auto">
            {hud.dailySummary.entries.map((entry) => (
              <div key={entry.itemId} className="flex items-center justify-between px-3.5 py-2.5">
                <div className="flex items-center gap-2.5">
                  <ItemIcon kind={entry.itemId} className="w-7 h-7" />
                  <div>
                    <div className="text-sm font-bold text-[#fff6df]">{entry.name}</div>
                    <div className="text-[11px] text-[#c7b08a] tabular-nums">
                      {entry.count} × ${entry.unitPrice}
                    </div>
                  </div>
                </div>
                <span className="font-['Fredoka'] text-base font-bold text-[#ffe38e] tabular-nums">
                  +{entry.totalPrice}
                </span>
              </div>
            ))}
          </div>

          <div className="flex items-center justify-between px-4 py-3 rounded-2xl bg-[#3c2817] border border-[#f7c948]/55 mb-4">
            <span className="text-sm font-extrabold uppercase tracking-wider text-[#f7d88b]">
              Total Earned
            </span>
            <div className="flex items-center gap-2">
              <CashIcon className="w-6 h-6 text-[13px]" />
              <span
                data-testid="daily-summary-total"
                className="font-['Fredoka'] text-2xl font-bold text-[#fff6df] tabular-nums"
              >
                +{hud.dailySummary.totalEarned}
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="w-full py-3 rounded-2xl border-2 border-[#fff0bd] bg-[#469b4b] hover:bg-[#52ad57] text-[#fffdf5] font-['Fredoka'] text-lg font-bold shadow-[0_4px_0_#245928] transition-colors cursor-pointer"
          >
            Start Day {hud.dailySummary.day}
          </button>
        </div>
      )}

      {/* 6. LAND EXPANSION PURCHASE CONFIRMATION MODAL */}
      {hud.activeModal === 'land_buy' && (
        <div className="w-full max-w-[430px] rounded-3xl border-2 border-[#e6c484] bg-[#2d1e13] text-[#fff6e5] p-6 shadow-[0_24px_56px_rgba(12,6,2,0.75)]">
          <div className="flex flex-col items-center text-center mb-4">
            <div className="w-12 h-12 rounded-2xl bg-[#34542b] border-2 border-[#94db78] flex items-center justify-center mb-2.5">
              <Trees className="w-7 h-7 text-[#c9f7b5]" />
            </div>
            <h2 className="font-['Fredoka'] text-2xl font-bold text-[#fff6df]">
              Expand to Meadow Ring
            </h2>
            <p className="text-sm text-[#e0cba8] mt-1 leading-relaxed">
              Clear the starter fence barrier and expand your playable ranch from 25m to 38m radius for future fields, coops, and barns.
            </p>
          </div>

          <div className="rounded-2xl bg-[#22160d] border border-[#e6c484]/25 p-3.5 mb-5 flex items-center justify-between">
            <div>
              <div className="text-[11px] font-extrabold uppercase tracking-wider text-[#d7ba8c]">
                Expansion Price
              </div>
              <div className="flex items-center gap-1.5 mt-0.5">
                <CashIcon className="w-5 h-5 text-[11px]" />
                <span className="font-['Fredoka'] text-xl font-bold text-[#ffe38e] tabular-nums">
                  ${hud.landExpansionPrice}
                </span>
              </div>
            </div>
            <div className="text-right">
              <div className="text-[11px] font-extrabold uppercase tracking-wider text-[#d7ba8c]">
                Your Balance
              </div>
              <div
                className={`font-['Fredoka'] text-xl font-bold tabular-nums mt-0.5 ${
                  hud.coins >= hud.landExpansionPrice ? 'text-[#89e08a]' : 'text-[#f08b7d]'
                }`}
              >
                ${Math.round(hud.coins)}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 py-2.5 rounded-2xl border-2 border-[#e6c484]/45 bg-[#3c2818] hover:bg-[#4e3420] text-[#f0dec0] font-['Fredoka'] text-base font-bold cursor-pointer"
            >
              Not Yet
            </button>
            <button
              type="button"
              disabled={hud.coins < hud.landExpansionPrice}
              data-testid="confirm-land-buy"
              onClick={onConfirmLandBuy}
              className={`flex-1 py-2.5 rounded-2xl border-2 font-['Fredoka'] text-base font-bold inline-flex items-center justify-center gap-1.5 transition-colors ${
                hud.coins >= hud.landExpansionPrice
                  ? 'border-[#fff0bd] bg-[#469b4b] hover:bg-[#52ad57] text-[#fffdf5] shadow-[0_4px_0_#245928] cursor-pointer'
                  : 'border-[#5c4836] bg-[#3b2d21] text-[#8d7a64] cursor-not-allowed'
              }`}
            >
              <Sprout className="w-4 h-4" />
              Buy Land
            </button>
          </div>
        </div>
      )}

      {/* 7. VEHICLE DEALER MODAL (Vehicles, Attachments & Fuel, My Fleet & Garage) */}
      {hud.activeModal === 'dealer' && (
        <div className="w-full max-w-[740px] rounded-3xl border-2 border-[#e6c484] bg-[#2d1e13] text-[#fff6e5] p-5 shadow-[0_22px_54px_rgba(12,6,2,0.75)]">
          <div className="flex items-center justify-between mb-3 pb-2.5 border-b border-[#e6c484]/25">
            <div className="flex items-center gap-2.5">
              <Truck className="w-6 h-6 text-[#f7c948]" />
              <div>
                <h2 className="font-['Fredoka'] text-2xl font-bold text-[#fff5df] leading-none">
                  Ranch Vehicle Dealer
                </h2>
                <p className="text-xs text-[#d7ba8c] font-semibold mt-0.5">
                  Level {hud.level} Farmer · Delivered right to your ranch yard
                </p>
              </div>
            </div>
            <div className="flex items-center gap-3">
              <div className="px-3 py-1.5 rounded-xl bg-[#22160d] border border-[#e6c484]/45 flex items-center gap-1.5">
                <CashIcon className="w-5 h-5 text-[11px]" />
                <span className="font-['Fredoka'] text-lg font-bold text-[#fff6df] tabular-nums">
                  {Math.round(hud.coins)}
                </span>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close Vehicle Dealer"
                className="w-9 h-9 rounded-xl border border-[#e6c484]/40 bg-[#462f1e] hover:bg-[#5c3e27] flex items-center justify-center text-[#fff5df] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          {/* Dealer Navigation Tabs */}
          <div className="flex items-center gap-2 mb-3.5">
            {[
              { id: 'vehicles' as const, label: 'Vehicles (7)' },
              { id: 'attachments' as const, label: 'Attachments & Fuel' },
              { id: 'fleet' as const, label: `My Fleet (${hud.ownedVehicles.length}) & Garage` },
            ].map((t) => (
              <button
                key={t.id}
                type="button"
                data-testid={`dealer-tab-${t.id}`}
                onClick={() => setDealerTab(t.id)}
                className={`px-3.5 py-1.5 rounded-xl border-2 text-xs font-extrabold transition-colors cursor-pointer ${
                  dealerTab === t.id
                    ? 'border-[#f7c948] bg-[#553921] text-[#fff6df]'
                    : 'border-[#6b4d34] bg-[#382517] hover:bg-[#49301e] text-[#d9c29e]'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          {/* TAB 1: VEHICLES */}
          {dealerTab === 'vehicles' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-h-[60vh] overflow-y-auto pr-1">
              {VEHICLE_IDS.map((vid) => {
                const spec = VEHICLES[vid];
                const unlocked = hud.allVehiclesUnlocked || hud.level >= spec.unlockLevel;
                const canBuy = unlocked && hud.coins >= spec.price;
                const speedPct = Math.min(100, Math.round((spec.maxSpeed / 16) * 100));

                return (
                  <div
                    key={vid}
                    data-testid={`dealer-vehicle-${vid}`}
                    className={`p-3 rounded-2xl border-2 flex flex-col justify-between gap-2 ${
                      unlocked
                        ? 'border-[#7a583a] bg-[#3a2618]'
                        : 'border-[#543c29] bg-[#261a11] opacity-85'
                    }`}
                  >
                    <div className="flex items-start gap-3">
                      <div className="w-16 h-12 rounded-xl border border-[#e6c484]/35 bg-[#2a1c11] flex items-center justify-center shrink-0">
                        <VehicleSilhouetteIcon vehicleId={vid} className="w-14 h-10" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-1">
                          <span className="font-['Fredoka'] text-base font-bold text-[#fff6df] truncate">
                            {spec.name}
                          </span>
                          {!unlocked && (
                            <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-[#4a2f22] text-[#f0a875] text-[10px] font-extrabold shrink-0">
                              <Lock className="w-3 h-3" /> Lv.{spec.unlockLevel}
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-[#d5bd95] leading-snug mt-0.5">{spec.shortDesc}</p>
                        <div className="mt-1.5 flex items-center gap-2 text-[10px] font-bold text-[#e6cca1]">
                          <span>Speed</span>
                          <div className="w-16 h-1.5 rounded-full bg-[#1a110a] overflow-hidden">
                            <div style={{ width: `${speedPct}%` }} className="h-full bg-[#f7c948]" />
                          </div>
                          <span>
                            {spec.isHorseDrawn
                              ? '0 Fuel'
                              : `${spec.fuelTankSize}L Tank`}
                          </span>
                          {spec.cargoSlots > 0 && <span>· {spec.cargoSlots} Cargo</span>}
                          {spec.combineTankCapacity > 0 && <span>· {spec.combineTankCapacity} Grain</span>}
                          {spec.attachmentSlot !== 'none' && <span>· Hitch</span>}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center justify-between pt-2 border-t border-[#e6c484]/15">
                      <div className="flex items-center gap-1 text-sm font-extrabold text-[#f7c948] tabular-nums">
                        <CashIcon className="w-4 h-4 text-[10px]" />
                        <span>{spec.price}</span>
                      </div>
                      <button
                        type="button"
                        disabled={!canBuy}
                        data-testid={`buy-vehicle-${vid}`}
                        onClick={() => onBuyVehicle(vid)}
                        className={`px-3.5 py-1 rounded-xl text-xs font-extrabold transition-colors ${
                          canBuy
                            ? 'bg-[#469b4b] hover:bg-[#52ad57] text-[#fffdf5] cursor-pointer'
                            : 'bg-[#423225] text-[#8f7c66] cursor-not-allowed'
                        }`}
                      >
                        {unlocked ? 'Buy Vehicle' : `Unlock Lv.${spec.unlockLevel}`}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* TAB 2: ATTACHMENTS & FUEL */}
          {dealerTab === 'attachments' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-h-[60vh] overflow-y-auto pr-1">
              {ATTACHMENT_IDS.map((attId) => {
                const att = ATTACHMENTS[attId];
                const unlocked = hud.allVehiclesUnlocked || hud.level >= att.unlockLevel;
                const canBuy = unlocked && hud.coins >= att.price;
                return (
                  <div
                    key={attId}
                    className={`p-3 rounded-2xl border-2 flex flex-col justify-between gap-2 ${
                      unlocked
                        ? 'border-[#7a583a] bg-[#3a2618]'
                        : 'border-[#543c29] bg-[#261a11] opacity-85'
                    }`}
                  >
                    <div className="flex items-start gap-3">
                      <div className="w-12 h-12 rounded-xl border border-[#e6c484]/35 bg-[#2a1c11] flex items-center justify-center shrink-0">
                        <ItemIcon kind={att.itemId} className="w-9 h-9" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-1">
                          <span className="font-['Fredoka'] text-base font-bold text-[#fff6df]">
                            {att.name}
                          </span>
                          {!unlocked && (
                            <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-[#4a2f22] text-[#f0a875] text-[10px] font-extrabold">
                              <Lock className="w-3 h-3" /> Lv.{att.unlockLevel}
                            </span>
                          )}
                        </div>
                        <p className="text-[11.5px] text-[#d5bd95] mt-0.5 leading-snug">
                          {att.description}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center justify-between pt-2 border-t border-[#e6c484]/15">
                      <div className="flex items-center gap-1 text-sm font-extrabold text-[#f7c948] tabular-nums">
                        <CashIcon className="w-4 h-4 text-[10px]" />
                        <span>{att.price}</span>
                      </div>
                      <button
                        type="button"
                        disabled={!canBuy}
                        data-testid={`buy-attachment-${attId}`}
                        onClick={() => onBuyAttachment(attId)}
                        className={`px-3.5 py-1 rounded-xl text-xs font-extrabold inline-flex items-center gap-1 transition-colors ${
                          canBuy
                            ? 'bg-[#469b4b] hover:bg-[#52ad57] text-[#fffdf5] cursor-pointer'
                            : 'bg-[#423225] text-[#8f7c66] cursor-not-allowed'
                        }`}
                      >
                        <Wrench className="w-3.5 h-3.5" />
                        Buy
                      </button>
                    </div>
                  </div>
                );
              })}

              {/* Portable Fuel Jerry Can */}
              <div className="p-3 rounded-2xl border-2 border-[#7a583a] bg-[#3a2618] flex flex-col justify-between gap-2">
                <div className="flex items-start gap-3">
                  <div className="w-12 h-12 rounded-xl border border-[#e6c484]/35 bg-[#2a1c11] flex items-center justify-center shrink-0">
                    <ItemIcon kind="jerry_can" className="w-9 h-9" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <span className="font-['Fredoka'] text-base font-bold text-[#fff6df]">
                      Fuel Jerry Can (+{CONFIG.vehicles.jerryCanLiters}L)
                    </span>
                    <p className="text-[11.5px] text-[#d5bd95] mt-0.5 leading-snug">
                      Carry emergency fuel in your backpack. Equip and left-click next to a stranded vehicle.
                    </p>
                  </div>
                </div>
                <div className="flex items-center justify-between pt-2 border-t border-[#e6c484]/15">
                  <div className="flex items-center gap-1 text-sm font-extrabold text-[#f7c948] tabular-nums">
                    <CashIcon className="w-4 h-4 text-[10px]" />
                    <span>{CONFIG.vehicles.jerryCanPrice}</span>
                  </div>
                  <button
                    type="button"
                    disabled={hud.coins < CONFIG.vehicles.jerryCanPrice}
                    data-testid="buy-jerry-can"
                    onClick={onBuyJerryCan}
                    className={`px-3.5 py-1 rounded-xl text-xs font-extrabold inline-flex items-center gap-1 transition-colors ${
                      hud.coins >= CONFIG.vehicles.jerryCanPrice
                        ? 'bg-[#d95b2b] hover:bg-[#e56838] text-[#fffdf5] cursor-pointer'
                        : 'bg-[#423225] text-[#8f7c66] cursor-not-allowed'
                    }`}
                  >
                    <Fuel className="w-3.5 h-3.5" />
                    Buy Can
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* TAB 3: MY FLEET & GARAGE */}
          {dealerTab === 'fleet' && (
            <div className="space-y-3 max-h-[60vh] overflow-y-auto pr-1">
              {/* Ranch Garage Shed Card */}
              <div className="p-3.5 rounded-2xl border-2 border-[#e6c484]/65 bg-[#362315] flex items-center justify-between gap-3 flex-wrap">
                <div className="flex items-center gap-3">
                  <div className="w-12 h-12 rounded-xl bg-[#4c2e1c] border border-[#f7c948]/55 flex items-center justify-center shrink-0">
                    <Warehouse className="w-6 h-6 text-[#ffd24d]" />
                  </div>
                  <div>
                    <div className="font-['Fredoka'] text-lg font-bold text-[#fff6df] leading-tight">
                      Drive-In Ranch Garage Shed
                    </div>
                    <div className="text-xs text-[#d7ba8c]">
                      Open-front sheltered parking west of your farmhouse with painted bays & roof protection.
                    </div>
                  </div>
                </div>
                {hud.garageBuilt ? (
                  <span
                    data-testid="garage-built-badge"
                    className="px-3 py-1.5 rounded-xl bg-[#264a28] border border-[#84db88]/70 text-[#b7f7ba] text-xs font-extrabold uppercase tracking-wider"
                  >
                    Built on Ranch
                  </span>
                ) : (
                  <button
                    type="button"
                    data-testid="btn-build-garage"
                    disabled={
                      (!hud.allVehiclesUnlocked && hud.level < CONFIG.vehicles.garageUnlockLevel) ||
                      hud.coins < CONFIG.vehicles.garagePrice
                    }
                    onClick={onBuildGarage}
                    className={`px-4 py-2 rounded-xl text-xs font-extrabold transition-colors ${
                      (hud.allVehiclesUnlocked || hud.level >= CONFIG.vehicles.garageUnlockLevel) &&
                      hud.coins >= CONFIG.vehicles.garagePrice
                        ? 'bg-[#469b4b] hover:bg-[#52ad57] text-[#fffdf5] cursor-pointer'
                        : 'bg-[#423225] text-[#8f7c66] cursor-not-allowed'
                    }`}
                  >
                    Build Garage (${CONFIG.vehicles.garagePrice})
                  </button>
                )}
              </div>

              {/* Owned Vehicles List */}
              {hud.ownedVehicles.length === 0 ? (
                <div className="p-6 rounded-2xl bg-[#22160d] border border-[#e6c484]/25 text-center text-sm text-[#c7b08a]">
                  You do not own any vehicles yet. Pick a Horse &amp; Wagon or Tractor in the Vehicles tab!
                </div>
              ) : (
                <div className="space-y-2">
                  {hud.ownedVehicles.map((v) => (
                    <div
                      key={v.instanceId}
                      className="px-3.5 py-2.5 rounded-2xl border border-[#7a583a] bg-[#3a2618] flex items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <VehicleSilhouetteIcon vehicleId={v.vehicleId} className="w-12 h-9 shrink-0" />
                        <div className="min-w-0">
                          <div className="font-['Fredoka'] text-base font-bold text-[#fff6df] truncate">
                            {v.name}
                          </div>
                          <div className="text-[11px] text-[#d5bd95] flex items-center gap-2 flex-wrap">
                            <span>{v.isHorseDrawn ? 'Horse-Drawn' : `Fuel: ${v.fuelPct}%`}</span>
                            {v.attachmentName && <span>· {v.attachmentName}</span>}
                            {v.parkedInGarage && (
                              <span className="text-[#9cf29e] font-bold">· In Garage</span>
                            )}
                          </div>
                        </div>
                      </div>
                      <button
                        type="button"
                        data-testid={`sell-vehicle-${v.instanceId}`}
                        onClick={() => onSellVehicle(v.instanceId)}
                        className="px-3 py-1.5 rounded-xl bg-[#7d2f22] hover:bg-[#96392a] text-[#fff3e8] text-xs font-extrabold shrink-0 cursor-pointer"
                      >
                        Sell (+${v.sellPrice})
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* 8. VEHICLE / TRAILER CARGO INVENTORY MODAL */}
      {hud.activeModal === 'trailer' && (
        <div className="w-full max-w-[600px] rounded-3xl border-2 border-[#e6c484] bg-[#2d1e13] text-[#fff6e5] p-5 shadow-[0_22px_54px_rgba(12,6,2,0.72)]">
          <div className="flex items-center justify-between mb-3 pb-2.5 border-b border-[#e6c484]/25">
            <div className="flex items-center gap-2.5">
              <Truck className="w-5 h-5 text-[#f7c948]" />
              <div>
                <h2 className="font-['Fredoka'] text-2xl font-bold text-[#fff5df] leading-none">
                  {hud.trailerModalTitle}
                </h2>
                <span className="text-xs font-bold text-[#d7ba8c]">
                  Click or drag crops and supplies to load/unload
                </span>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Vehicle Cargo"
              className="w-9 h-9 rounded-xl border border-[#e6c484]/40 bg-[#462f1e] hover:bg-[#5c3e27] flex items-center justify-center text-[#fff5df] cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="mb-3">
            <div className="text-[11px] font-extrabold uppercase tracking-[0.14em] text-[#f7c948] mb-1.5">
              Vehicle Cargo ({hud.trailerSlots.length} Slots — Click to take)
            </div>
            <div className="grid grid-cols-9 gap-1.5">
              {hud.trailerSlots.map((stack, idx) => (
                <SlotCell
                  key={idx}
                  kind="trailer"
                  index={idx}
                  stack={stack}
                  onHoverStack={setInspected}
                  onDragStartSlot={setDragging}
                  onDropOnSlot={handleDrop}
                  onQuickAction={() => onQuickTransfer('trailer', idx, 'inventory')}
                />
              ))}
            </div>
          </div>

          <div>
            <div className="text-[11px] font-extrabold uppercase tracking-[0.14em] text-[#e6c484] mb-1.5">
              Your Inventory (Click item to load)
            </div>
            <div className="grid grid-cols-9 gap-1.5 mb-2">
              {hud.slots.slice(0, 9).map((stack, idx) => (
                <SlotCell
                  key={idx}
                  kind="inventory"
                  index={idx}
                  stack={stack}
                  badgeText={String(idx + 1)}
                  highlighted={idx === hud.selectedSlot}
                  onHoverStack={setInspected}
                  onDragStartSlot={setDragging}
                  onDropOnSlot={handleDrop}
                  onQuickAction={() => onQuickTransfer('inventory', idx, 'trailer')}
                />
              ))}
            </div>
            <div className="grid grid-cols-9 gap-1.5">
              {hud.slots.slice(9, 36).map((stack, offset) => (
                <SlotCell
                  key={offset + 9}
                  kind="inventory"
                  index={offset + 9}
                  stack={stack}
                  onHoverStack={setInspected}
                  onDragStartSlot={setDragging}
                  onDropOnSlot={handleDrop}
                  onQuickAction={() => onQuickTransfer('inventory', offset + 9, 'trailer')}
                />
              ))}
            </div>
          </div>
        </div>
      )}

      {/* 9. STAGE 5: ANIMAL MARKET MODAL (Livestock, Buildings & Pens, Feed & Care) */}
      {hud.activeModal === 'animals' && (
        <div className="w-full max-w-[760px] rounded-3xl border-2 border-[#e6c484] bg-[#2d1e13] text-[#fff6e5] p-5 shadow-[0_22px_54px_rgba(12,6,2,0.75)]">
          <div className="flex items-center justify-between mb-3 pb-2.5 border-b border-[#e6c484]/25">
            <div className="flex items-center gap-2.5">
              <Heart className="w-6 h-6 text-[#f7c948]" />
              <div>
                <h2 className="font-['Fredoka'] text-2xl font-bold text-[#fff5df] leading-none">
                  Sunmeadow Animal Market
                </h2>
                <p className="text-xs text-[#d7ba8c] font-semibold mt-0.5">
                  Level {hud.level} Rancher · Livestock, Shelters, Pens &amp; Feed
                </p>
              </div>
            </div>
            <div className="flex items-center gap-3">
              <div className="px-3 py-1.5 rounded-xl bg-[#22160d] border border-[#e6c484]/45 flex items-center gap-1.5">
                <CashIcon className="w-5 h-5 text-[11px]" />
                <span className="font-['Fredoka'] text-lg font-bold text-[#fff6df] tabular-nums">
                  {Math.round(hud.coins)}
                </span>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close Animal Market"
                className="w-9 h-9 rounded-xl border border-[#e6c484]/40 bg-[#462f1e] hover:bg-[#5c3e27] flex items-center justify-center text-[#fff5df] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          {/* Animal Market Navigation Tabs */}
          <div className="flex items-center gap-2 mb-3.5 flex-wrap">
            {[
              { id: 'livestock' as const, label: `Livestock (${ANIMAL_IDS.length})` },
              { id: 'buildings' as const, label: 'Buildings & Pens' },
              { id: 'supplies' as const, label: 'Feed & Care' },
            ].map((t) => (
              <button
                key={t.id}
                type="button"
                data-testid={`animals-tab-${t.id}`}
                onClick={() => setAnimalTab(t.id)}
                className={`px-3.5 py-1.5 rounded-xl border-2 text-xs font-extrabold transition-colors cursor-pointer ${
                  animalTab === t.id
                    ? 'border-[#f7c948] bg-[#553921] text-[#fff6df]'
                    : 'border-[#6b4d34] bg-[#382517] hover:bg-[#49301e] text-[#d9c29e]'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          {/* TAB 1: LIVESTOCK */}
          {animalTab === 'livestock' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-h-[60vh] overflow-y-auto pr-1">
              {ANIMAL_IDS.map((species) => {
                const spec = ANIMALS[species];
                const chosen=selection[species]??0;
                const male=chosen>=3&&species!=='dog';
                const detail=male?(species==='goat'?'Large-horned buck. Pair with a doe for kids.':species==='duck'?'Drake with curled tail feathers. Pair with a female duck.':'Rooster with a large red comb and long tail. Pair with a hen.'):spec.description;
                const unlocked = hud.allAnimalsUnlocked || hud.level >= spec.unlockLevel;
                const canBuy = unlocked && hud.coins >= spec.buyPrice;
                const ownedCount = hud.animals.filter((a) => a.species === species).length;
                const shelterCap =
                  spec.shelterType !== 'none' ? hud.shelterCapacities[spec.shelterType] ?? 0 : null;
                const favName = ITEMS[spec.favouriteFood[0]]?.name ?? 'Hay';

                return (
                  <div
                    key={species}
                    data-testid={`market-animal-${species}`}
                    className={`p-3 rounded-2xl border-2 flex flex-col justify-between gap-2 ${
                      unlocked
                        ? 'border-[#7a583a] bg-[#3a2618]'
                        : 'border-[#543c29] bg-[#261a11] opacity-85'
                    }`}
                  >
                    <div className="flex items-start gap-3">
                      <div className="w-13 h-13 rounded-xl border border-[#e6c484]/35 bg-[#2a1c11] flex items-center justify-center shrink-0">
                        <AnimalIcon species={species} className="w-11 h-11" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-1">
                          <span className="font-['Fredoka'] text-base font-bold text-[#fff6df] truncate">
                            {spec.name}
                          </span>
                          {!unlocked ? (
                            <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-[#4a2f22] text-[#f0a875] text-[10px] font-extrabold shrink-0">
                              <Lock className="w-3 h-3" /> Lv.{spec.unlockLevel}
                            </span>
                          ) : (
                            <span className="px-1.5 py-0.5 rounded bg-[#2a1d12] text-[#e6c484] text-[10px] font-extrabold tabular-nums shrink-0">
                              Owned: {ownedCount}
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-[#d5bd95] leading-snug mt-0.5">
                          {species==='cow'&&cattle>=2?'Large-horned breeding bull. Does not produce milk.':detail}
                        </p>
                        {choices[species]&&<select className="rounded bg-[#422c20] text-xs text-[#fff3ce] p-1" aria-label={spec.name+' variant'} value={chosen} onChange={e=>setSelection({...selection,[species]:Number(e.target.value)})}>
                          {choices[species]?.map((label,i)=><option key={label} value={i}>{label}</option>)}
                        </select>}
                        {species==='pig'&&<select className="rounded bg-[#422c20] text-xs text-[#fff3ce] p-1" aria-label="Pig coat" value={pig} onChange={e=>setPig(Number(e.target.value))}>
                          {['Blossom pink','Dusty rose','Black saddleback','Cinnamon belt','Ink spotted','Ginger spotted'].map((coat,i)=><option key={coat} value={i}>{coat}</option>)}
                        </select>}
                        {species==='sheep'&&<select className="rounded bg-[#422c20] text-xs text-[#fff3ce] p-1" aria-label="Sheep sex and fleece" value={sheep} onChange={e=>setSheep(Number(e.target.value))}>
                          {['Ewe · Cream','Ewe · Warm ivory','Ram · Cream','Ram · Warm ivory'].map((name,i)=><option key={name} value={i}>{name}</option>)}
                        </select>}
                        {species==='cow'&&<select className="rounded bg-[#422c20] text-xs text-[#fff3ce] p-1" aria-label="Cattle sex and coat" value={cattle} onChange={e=>setCattle(Number(e.target.value))}>
                          {['Cow · Black and white','Cow · Brown and white','Bull · Black and white','Bull · Brown and white'].map((name,i)=><option key={name} value={i}>{name}</option>)}
                        </select>}
                        <div className="mt-1.5 flex items-center gap-2 flex-wrap text-[10.5px] font-bold text-[#e6cca1]">
                          <span>Fav: {favName}</span>
                          {spec.productItem && !male && !(species==='cow'&&cattle>=2) && (
                            <span className="text-[#ffe38e]">· Makes {spec.productItem}</span>
                          )}
                          {shelterCap !== null && (
                            <span className={shelterCap > 0 ? 'text-[#9cf29e]' : 'text-[#f2a885]'}>
                              · Shelter Cap: {shelterCap}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center justify-between pt-2 border-t border-[#e6c484]/15">
                      <div className="flex items-center gap-1 text-sm font-extrabold text-[#f7c948] tabular-nums">
                        <CashIcon className="w-4 h-4 text-[10px]" />
                        <span>{spec.buyPrice}</span>
                      </div>
                      <button
                        type="button"
                        disabled={!canBuy}
                        data-testid={`buy-animal-${species}`}
                        onClick={() => onBuyAnimal(species,species==='cow'?cattle:species==='sheep'?sheep:species==='pig'?pig:chosen)}
                        className={`px-3.5 py-1 rounded-xl text-xs font-extrabold transition-colors ${
                          canBuy
                            ? 'bg-[#469b4b] hover:bg-[#52ad57] text-[#fffdf5] cursor-pointer'
                            : 'bg-[#423225] text-[#8f7c66] cursor-not-allowed'
                        }`}
                      >
                        {unlocked ? 'Buy Animal' : `Unlock Lv.${spec.unlockLevel}`}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* TAB 2: BUILDINGS & PENS (Enters Mouse Placement Mode) */}
          {animalTab === 'buildings' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-h-[60vh] overflow-y-auto pr-1">
              {STRUCTURE_IDS.map((structId) => {
                const spec = ANIMAL_STRUCTURES[structId];
                const unlocked = hud.allAnimalsUnlocked || hud.level >= spec.unlockLevel;
                const canPlace = unlocked && hud.coins >= spec.price;
                const builtCount = hud.shelterCounts[structId] ?? 0;
                const catLabel =
                  spec.category === 'shelter'
                    ? 'Shelter'
                    : spec.category === 'trough'
                      ? 'Feeder / Trough'
                      : 'Fence / Gate';

                return (
                  <div
                    key={structId}
                    data-testid={`market-structure-${structId}`}
                    className={`p-3 rounded-2xl border-2 flex flex-col justify-between gap-2 ${
                      unlocked
                        ? 'border-[#7a583a] bg-[#3a2618]'
                        : 'border-[#543c29] bg-[#261a11] opacity-85'
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between gap-1.5">
                        <span className="font-['Fredoka'] text-base font-bold text-[#fff6df] truncate">
                          {spec.name}
                        </span>
                        <div className="flex items-center gap-1 shrink-0">
                          <span className="px-1.5 py-0.5 rounded bg-[#281b11] text-[#d5bd95] text-[9.5px] font-extrabold uppercase">
                            {catLabel}
                          </span>
                          {!unlocked && (
                            <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-[#4a2f22] text-[#f0a875] text-[10px] font-extrabold">
                              <Lock className="w-3 h-3" /> Lv.{spec.unlockLevel}
                            </span>
                          )}
                        </div>
                      </div>
                      <p className="text-[11px] text-[#d5bd95] mt-1 leading-snug">{spec.description}</p>
                      <div className="mt-1.5 flex items-center gap-2 text-[10.5px] font-bold text-[#e6cca1]">
                        <span>Built: {builtCount}</span>
                        {spec.capacity > 0 && (
                          <span className="text-[#9cf29e]">· Capacity +{spec.capacity}</span>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center justify-between pt-2 border-t border-[#e6c484]/15">
                      <div className="flex items-center gap-1 text-sm font-extrabold text-[#f7c948] tabular-nums">
                        <CashIcon className="w-4 h-4 text-[10px]" />
                        <span>{spec.price}</span>
                      </div>
                      <button
                        type="button"
                        disabled={!canPlace}
                        data-testid={`buy-structure-${structId}`}
                        onClick={() => onStartStructurePlacement(structId)}
                        className={`px-3.5 py-1 rounded-xl text-xs font-extrabold inline-flex items-center gap-1.5 transition-colors ${
                          canPlace
                            ? 'bg-[#d95b2b] hover:bg-[#e56838] text-[#fffdf5] cursor-pointer'
                            : 'bg-[#423225] text-[#8f7c66] cursor-not-allowed'
                        }`}
                      >
                        <Hammer className="w-3.5 h-3.5" />
                        {unlocked ? 'Place on Ranch' : `Unlock Lv.${spec.unlockLevel}`}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* TAB 3: FEED & CARE SUPPLIES */}
          {animalTab === 'supplies' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-h-[60vh] overflow-y-auto pr-1">
              {ANIMAL_SUPPLY_IDS.map((itemId) => {
                const def = ITEMS[itemId];
                const price = def.buyPrice ?? 15;
                const canBuy1 = hud.coins >= price;
                const canBuy5 = hud.coins >= price * 5;
                return (
                  <div
                    key={itemId}
                    className="p-3 rounded-2xl border-2 border-[#7a583a] bg-[#3a2618] flex flex-col justify-between gap-2"
                  >
                    <div className="flex items-start gap-3">
                      <div className="w-12 h-12 rounded-xl border border-[#e6c484]/35 bg-[#2a1c11] flex items-center justify-center shrink-0">
                        <ItemIcon kind={itemId} className="w-9 h-9" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <span className="font-['Fredoka'] text-base font-bold text-[#fff6df]">
                          {def.name}
                        </span>
                        <p className="text-[11px] text-[#d5bd95] mt-0.5 leading-snug">
                          {def.description}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center justify-between pt-2 border-t border-[#e6c484]/15">
                      <div className="flex items-center gap-1 text-sm font-extrabold text-[#f7c948] tabular-nums">
                        <CashIcon className="w-4 h-4 text-[10px]" />
                        <span>{price}</span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={!canBuy1}
                          data-testid={`buy-supply-${itemId}`}
                          onClick={() => onBuyAnimalSupply(itemId, 1)}
                          className={`px-3 py-1 rounded-xl text-xs font-extrabold transition-colors ${
                            canBuy1
                              ? 'bg-[#469b4b] hover:bg-[#52ad57] text-[#fffdf5] cursor-pointer'
                              : 'bg-[#423225] text-[#8f7c66] cursor-not-allowed'
                          }`}
                        >
                          Buy 1
                        </button>
                        <button
                          type="button"
                          disabled={!canBuy5}
                          data-testid={`buy-supply-${itemId}-5`}
                          onClick={() => onBuyAnimalSupply(itemId, 5)}
                          className={`px-3 py-1 rounded-xl text-xs font-extrabold transition-colors ${
                            canBuy5
                              ? 'bg-[#d95b2b] hover:bg-[#e56838] text-[#fffdf5] cursor-pointer'
                              : 'bg-[#423225] text-[#8f7c66] cursor-not-allowed'
                          }`}
                        >
                          Buy 5 (${price * 5})
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* 10. STAGE 5: RANCH BOOK MODAL (Key K — All Animals, Stats, Rename, Find, Dog Stay, Sell) */}
      {hud.activeModal === 'ranch_book' && (
        <div className="w-full max-w-[740px] rounded-3xl border-2 border-[#e6c484] bg-[#2d1e13] text-[#fff6e5] p-5 shadow-[0_22px_54px_rgba(12,6,2,0.75)]">
          <div className="flex items-center justify-between mb-3.5 pb-2.5 border-b border-[#e6c484]/25">
            <div className="flex items-center gap-2.5">
              <BookOpen className="w-6 h-6 text-[#f7c948]" />
              <div>
                <h2 className="font-['Fredoka'] text-2xl font-bold text-[#fff5df] leading-none">
                  Ranch Animal Book
                </h2>
                <p className="text-xs text-[#d7ba8c] font-semibold mt-0.5">
                  {hud.animals.length} animal{hud.animals.length === 1 ? '' : 's'} on Sunmeadow Ranch · Press K to toggle
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Ranch Book"
              className="w-9 h-9 rounded-xl border border-[#e6c484]/40 bg-[#462f1e] hover:bg-[#5c3e27] flex items-center justify-center text-[#fff5df] cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {hud.animals.length === 0 ? (
            <div className="p-8 rounded-2xl bg-[#22160d] border border-[#e6c484]/25 text-center">
              <div className="font-['Fredoka'] text-lg font-bold text-[#ffe699] mb-1">
                No Animals on the Ranch Yet
              </div>
              <p className="text-sm text-[#d5bd95]">
                Visit the blue-and-white <strong>Animal Market Stall</strong> west of the farmhouse to buy livestock, shelters, fences, and feed!
              </p>
            </div>
          ) : (
            <div className="space-y-2.5 max-h-[64vh] overflow-y-auto pr-1">
              {hud.animals.map((a) => {
                const hpPct = Math.round((a.health / Math.max(1, a.maxHealth)) * 100);
                return (
                  <div
                    key={a.instanceId}
                    data-testid={`ranch-book-animal-${a.instanceId}`}
                    className="p-3 rounded-2xl border-2 border-[#7a583a] bg-[#3a2618] flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="flex items-start gap-3 min-w-0 flex-1">
                      <div className="w-12 h-12 rounded-xl border border-[#e6c484]/35 bg-[#2a1c11] flex items-center justify-center shrink-0">
                        <AnimalIcon species={a.species} className="w-10 h-10" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-['Fredoka'] text-base font-bold text-[#fff6df] truncate">
                            {a.name}
                          </span>
                          <span className="px-1.5 py-0.5 rounded bg-[#4c3420] text-[#ffe18c] text-[10px] font-extrabold uppercase">
                            {a.speciesName} · {a.ageStage} ({a.ageDays}d)
                          </span>
                          <span className="text-[11px] font-bold text-[#d5bd95]">{a.stateLabel}</span>
                          {a.sick && (
                            <span className="px-1.5 py-0.5 rounded bg-[#6b2019] text-[#ffd4cf] text-[10px] font-extrabold uppercase">
                              Sick
                            </span>
                          )}
                          {a.unenclosed && (
                            <span className="px-1.5 py-0.5 rounded bg-[#5e3d14] text-[#ffe19c] text-[10px] font-extrabold uppercase">
                              Unenclosed
                            </span>
                          )}
                        </div>

                        <div className="mt-2 grid grid-cols-4 gap-2 max-w-[380px]">
                          {[
                            { lbl: 'Food', v: a.hunger, cls: a.hunger < 30 ? 'bg-[#e34b3b]' : 'bg-[#63c754]' },
                            { lbl: 'Water', v: a.thirst, cls: a.thirst < 30 ? 'bg-[#e34b3b]' : 'bg-[#4fc3f7]' },
                            { lbl: 'Happy', v: a.happiness, cls: 'bg-[#f7c948]' },
                            { lbl: 'HP', v: hpPct, cls: 'bg-[#e86d78]' },
                          ].map((bar) => (
                            <div key={bar.lbl}>
                              <div className="flex justify-between text-[9.5px] font-extrabold text-[#dec79f]">
                                <span>{bar.lbl}</span>
                                <span className="tabular-nums">{bar.v}%</span>
                              </div>
                              <div className="h-1.5 rounded-full bg-[#1a110a] overflow-hidden">
                                <div style={{ width: `${bar.v}%` }} className={`h-full ${bar.cls}`} />
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 flex-wrap shrink-0">
                      <button
                        type="button"
                        data-testid={`find-animal-${a.instanceId}`}
                        onClick={() => onTrackAnimal(a.instanceId)}
                        className="px-2.5 py-1.5 rounded-xl bg-[#2a5473] hover:bg-[#35688f] text-[#e8f6ff] text-xs font-extrabold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Compass className="w-3.5 h-3.5" />
                        Find
                      </button>
                      <button
                        type="button"
                        data-testid={`rename-animal-${a.instanceId}`}
                        onClick={() => onOpenRenameAnimal(a.instanceId)}
                        className="px-2.5 py-1.5 rounded-xl bg-[#4f3622] hover:bg-[#66462c] text-[#fff2d6] text-xs font-extrabold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                        Rename
                      </button>
                      {a.species === 'dog' && (
                        <button
                          type="button"
                          data-testid={`dog-stay-${a.instanceId}`}
                          onClick={() => onToggleDogStay(a.instanceId)}
                          className={`px-2.5 py-1.5 rounded-xl text-xs font-extrabold cursor-pointer ${
                            a.dogStaying
                              ? 'bg-[#469b4b] hover:bg-[#52ad57] text-[#fffdf5]'
                              : 'bg-[#5c4223] hover:bg-[#73522c] text-[#ffe8b3]'
                          }`}
                        >
                          {a.dogStaying ? 'Call Follow' : 'Tell Stay'}
                        </button>
                      )}
                      <button
                        type="button"
                        data-testid={`sell-animal-${a.instanceId}`}
                        onClick={() => onSellAnimal(a.instanceId)}
                        className="px-2.5 py-1.5 rounded-xl bg-[#7d2f22] hover:bg-[#96392a] text-[#fff3e8] text-xs font-extrabold cursor-pointer"
                      >
                        Sell (+${a.sellPrice})
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* 11. STAGE 5: RENAME ANIMAL MODAL (Triggered from Ranch Book or Double-E Pet) */}
      {hud.activeModal === 'rename_animal' && hud.activeRenameAnimalId && (
        <div className="w-full max-w-[400px] rounded-3xl border-2 border-[#f7c948] bg-[#2d1e13] text-[#fff6e5] p-6 shadow-[0_24px_56px_rgba(12,6,2,0.75)]">
          <div className="flex items-center justify-between mb-3 pb-2 border-b border-[#e6c484]/25">
            <h2 className="font-['Fredoka'] text-xl font-bold text-[#fff6df]">Rename Animal</h2>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Rename Modal"
              className="w-8 h-8 rounded-xl border border-[#e6c484]/40 bg-[#462f1e] hover:bg-[#5c3e27] flex items-center justify-center text-[#fff5df] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (hud.activeRenameAnimalId && renameDraft.trim()) {
                onRenameAnimal(hud.activeRenameAnimalId, renameDraft.trim());
              }
            }}
            className="space-y-4"
          >
            <div>
              <label
                htmlFor="rename-animal-input"
                className="block text-xs font-extrabold uppercase tracking-wider text-[#e6c484] mb-1.5"
              >
                New Name
              </label>
              <input
                id="rename-animal-input"
                data-testid="rename-animal-input"
                type="text"
                maxLength={20}
                autoFocus
                value={renameDraft}
                onChange={(e) => setRenameDraft(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#20140c] border-2 border-[#e6c484]/55 focus:border-[#f7c948] text-[#fff6df] font-['Fredoka'] text-base font-bold focus:outline-none"
              />
            </div>

            {hud.activeRenameAnimalIsDog && (
              <button
                type="button"
                data-testid="rename-modal-dog-stay"
                onClick={() => {
                  if (hud.activeRenameAnimalId) {
                    onToggleDogStay(hud.activeRenameAnimalId);
                  }
                }}
                className="w-full py-2 rounded-xl border border-[#e6c484]/45 bg-[#3c2919] hover:bg-[#4f3622] text-[#ffe5a3] text-xs font-extrabold cursor-pointer"
              >
                Dog Command: Currently {hud.activeRenameAnimalStaying ? 'Staying — Click to Follow' : 'Following — Click to Stay'}
              </button>
            )}

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="flex-1 py-2.5 rounded-2xl border-2 border-[#e6c484]/45 bg-[#3c2818] hover:bg-[#4e3420] text-[#f0dec0] font-['Fredoka'] text-base font-bold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                data-testid="confirm-rename-animal"
                className="flex-1 py-2.5 rounded-2xl border-2 border-[#fff0bd] bg-[#469b4b] hover:bg-[#52ad57] text-[#fffdf5] font-['Fredoka'] text-base font-bold shadow-[0_4px_0_#245928] cursor-pointer"
              >
                Save Name
              </button>
            </div>
          </form>
        </div>
      )}

      {/* 12. STAGE 6: BUILDING SUPPLY STALL MODAL */}
      {hud.activeModal === 'building_supply' && (
        <div className="w-full max-w-[760px] max-h-[86vh] flex flex-col rounded-3xl border-2 border-[#e6c484] bg-[#2d1e13] text-[#fff6e5] p-5 shadow-[0_24px_56px_rgba(12,6,2,0.75)]">
          <div className="flex items-center justify-between mb-3 pb-2.5 border-b border-[#e6c484]/25">
            <div className="flex items-center gap-2.5">
              <Hammer className="w-5 h-5 text-[#f7c948]" />
              <div>
                <h2 className="font-['Fredoka'] text-2xl font-bold text-[#fff5df] leading-none">
                  Building Supply Stall
                </h2>
                <p className="text-xs font-bold text-[#d7ba8c] mt-0.5">
                  Buy timber, masonry, hardware, and paint for construction projects.
                </p>
              </div>
            </div>
            <div className="flex items-center gap-3">
              <div className="flex items-center gap-1.5 px-3 py-1 rounded-xl bg-[#20140c] border border-[#e6c484]/40">
                <CashIcon className="w-5 h-5 text-[11px]" />
                <span className="font-['Fredoka'] text-base font-bold tabular-nums text-[#ffe394]">
                  {Math.round(hud.coins)}
                </span>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close Building Supply Stall"
                className="w-9 h-9 rounded-xl border border-[#e6c484]/40 bg-[#462f1e] hover:bg-[#5c3e27] flex items-center justify-center text-[#fff5df] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 overflow-y-auto pr-1">
            {BUILDING_SUPPLY_STOCK.map((itemId) => {
              const def = ITEMS[itemId];
              const price = def.buyPrice ?? 10;
              const owned = hud.availableMaterials[itemId] ?? 0;
              return (
                <div
                  key={itemId}
                  className="flex items-center justify-between gap-2.5 p-2.5 rounded-2xl border border-[#e6c484]/35 bg-[#382517]"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-10 h-10 rounded-xl bg-[#271a10] border border-[#e6c484]/35 flex items-center justify-center shrink-0">
                      <ItemIcon kind={itemId} className="w-7 h-7" />
                    </div>
                    <div className="min-w-0">
                      <div className="font-['Fredoka'] text-sm font-bold text-[#fff5df] truncate">
                        {def.name}
                      </div>
                      <div className="text-[11px] font-bold text-[#d5bd95] flex items-center gap-2">
                        <span className="text-[#f7c948] tabular-nums">${price} each</span>
                        <span className="tabular-nums">Owned: {owned}</span>
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    {[1, 5, 20].map((qty) => {
                      const canAfford = hud.coins >= price * qty;
                      return (
                        <button
                          key={qty}
                          type="button"
                          disabled={!canAfford}
                          data-testid={`buy-supply-${itemId}-${qty}`}
                          onClick={() => onBuyBuildingSupply(itemId, qty)}
                          className={`px-2 py-1.5 rounded-lg text-[11px] font-extrabold tabular-nums transition-colors ${
                            canAfford
                              ? 'bg-[#469b4b] hover:bg-[#52ad57] text-[#fffdf5] cursor-pointer'
                              : 'bg-[#2a1f16] text-[#7c6a57] cursor-not-allowed'
                          }`}
                        >
                          +{qty}
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* 13. STAGE 6: SAWMILL & STONECUTTER CRAFTING MODAL */}
      {hud.activeModal === 'crafting' && (
        <div className="w-full max-w-[680px] max-h-[86vh] flex flex-col rounded-3xl border-2 border-[#e6c484] bg-[#2d1e13] text-[#fff6e5] p-5 shadow-[0_24px_56px_rgba(12,6,2,0.75)]">
          <div className="flex items-center justify-between mb-3 pb-2.5 border-b border-[#e6c484]/25">
            <div className="flex items-center gap-2.5">
              <Wrench className="w-5 h-5 text-[#f7c948]" />
              <div>
                <h2 className="font-['Fredoka'] text-2xl font-bold text-[#fff5df] leading-none">
                  Ranch Workbench
                </h2>
                <p className="text-xs font-bold text-[#d7ba8c] mt-0.5">
                  Refine raw logs and field stone into planks, shingles, bricks, gravel, cement, and asphalt.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Workbench"
              className="w-9 h-9 rounded-xl border border-[#e6c484]/40 bg-[#462f1e] hover:bg-[#5c3e27] flex items-center justify-center text-[#fff5df] cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="flex items-center gap-1.5 mb-3">
            {(
              [
                { id: 'all', label: 'All Recipes' },
                { id: 'sawmill', label: 'Sawmill' },
                { id: 'stonecutter', label: 'Stonecutter' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setCraftTab(tab.id)}
                className={`px-3 py-1.5 rounded-xl text-xs font-extrabold transition-colors cursor-pointer ${
                  craftTab === tab.id
                    ? 'bg-[#f7c948] text-[#2b1a0c]'
                    : 'bg-[#3d2819] text-[#e6d1ab] hover:bg-[#4e3421]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="space-y-2.5 overflow-y-auto pr-1">
            {CRAFTING_RECIPES.filter((r) => craftTab === 'all' || r.station === craftTab).map((r) => {
              const outDef = ITEMS[r.outputItem];
              const canCraft = r.inputs.every(
                (inp) => (hud.availableMaterials[inp.itemId] ?? 0) >= inp.count
              );
              return (
                <div
                  key={r.id}
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3 rounded-2xl border border-[#e6c484]/35 bg-[#382517]"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-11 h-11 rounded-xl bg-[#271a10] border border-[#e6c484]/40 flex items-center justify-center shrink-0">
                      <ItemIcon kind={r.outputItem} className="w-8 h-8" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-['Fredoka'] text-base font-bold text-[#fff5df]">
                          {outDef.name} ×{r.outputCount}
                        </span>
                        <span className="px-1.5 py-0.5 rounded bg-[#4c331f] text-[10px] font-extrabold uppercase text-[#f7c948]">
                          {r.station}
                        </span>
                      </div>
                      <p className="text-[11px] font-bold text-[#d5bd95]">{r.description}</p>
                      <div className="flex items-center gap-1.5 flex-wrap mt-1">
                        {r.inputs.map((inp) => {
                          const have = hud.availableMaterials[inp.itemId] ?? 0;
                          const ok = have >= inp.count;
                          return (
                            <span
                              key={inp.itemId}
                              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10.5px] font-extrabold tabular-nums ${
                                ok ? 'bg-[#234525] text-[#a6f5ab]' : 'bg-[#63221a] text-[#ffc4bc]'
                              }`}
                            >
                              {ITEMS[inp.itemId].name}: {have}/{inp.count}
                            </span>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={!canCraft}
                    data-testid={`craft-recipe-${r.id}`}
                    onClick={() => onCraftRecipe(r.id)}
                    className={`px-4 py-2 rounded-xl font-['Fredoka'] text-sm font-bold shrink-0 transition-colors ${
                      canCraft
                        ? 'bg-[#469b4b] hover:bg-[#52ad57] text-[#fffdf5] shadow-[0_3px_0_#245928] cursor-pointer'
                        : 'bg-[#2a1f16] text-[#7c6a57] cursor-not-allowed'
                    }`}
                  >
                    Craft
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
