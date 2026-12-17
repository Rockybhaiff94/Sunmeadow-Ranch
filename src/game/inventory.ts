import { CONFIG, type CropId, type ItemId, type ItemStack } from './config';
import { ITEMS, isSeedItem } from './items';

export type ContainerKind = 'inventory' | 'chest' | 'shipping' | 'trailer';

/**
 * Reusable stackable slot container used for Player Inventory (9 hotbar + 27 backpack = 36),
 * Storage Chest (18 slots), and Shipping Box (18 slots).
 */
export class SlotContainer {
  public readonly slots: (ItemStack | null)[];

  constructor(slotCount: number) {
    this.slots = Array.from({ length: slotCount }, () => null);
  }

  public get length(): number {
    return this.slots.length;
  }

  public getSlot(index: number): ItemStack | null {
    return this.slots[index] ?? null;
  }

  public setSlot(index: number, stack: ItemStack | null): void {
    if (index < 0 || index >= this.slots.length) return;
    this.slots[index] = stack && stack.count > 0 ? { itemId: stack.itemId, count: stack.count } : null;
  }

  /**
   * Adds `count` of `itemId`, merging into existing stacks first, then empty slots.
   * Returns `{ addedCount, remainder, firstSlotIndex }`.
   */
  public addItem(
    itemId: ItemId,
    count = 1,
    preferredSlot?: number
  ): { addedCount: number; remainder: number; firstSlotIndex: number } {
    const def = ITEMS[itemId];
    if (!def || count <= 0) {
      return { addedCount: 0, remainder: Math.max(0, count), firstSlotIndex: -1 };
    }

    let remaining = count;
    let firstSlotIndex = -1;

    // 1. Merge into existing non-full stacks of the same item
    if (def.stackSize > 1) {
      for (let i = 0; i < this.slots.length && remaining > 0; i++) {
        const s = this.slots[i];
        if (s && s.itemId === itemId && s.count < def.stackSize) {
          const space = def.stackSize - s.count;
          const take = Math.min(space, remaining);
          s.count += take;
          remaining -= take;
          if (firstSlotIndex === -1) firstSlotIndex = i;
        }
      }
    }

    // 2. Try preferred empty slot if provided
    if (
      remaining > 0 &&
      preferredSlot !== undefined &&
      preferredSlot >= 0 &&
      preferredSlot < this.slots.length &&
      this.slots[preferredSlot] === null
    ) {
      const take = Math.min(def.stackSize, remaining);
      this.slots[preferredSlot] = { itemId, count: take };
      remaining -= take;
      if (firstSlotIndex === -1) firstSlotIndex = preferredSlot;
    }

    // 3. Fill remaining empty slots in order
    for (let i = 0; i < this.slots.length && remaining > 0; i++) {
      if (this.slots[i] === null) {
        const take = Math.min(def.stackSize, remaining);
        this.slots[i] = { itemId, count: take };
        remaining -= take;
        if (firstSlotIndex === -1) firstSlotIndex = i;
      }
    }

    return {
      addedCount: count - remaining,
      remainder: remaining,
      firstSlotIndex,
    };
  }

  public removeAt(index: number, count = 1): ItemStack | null {
    const s = this.slots[index];
    if (!s || count <= 0) return null;
    const take = Math.min(s.count, count);
    s.count -= take;
    if (s.count <= 0) {
      this.slots[index] = null;
    }
    return { itemId: s.itemId, count: take };
  }

  public removeItem(itemId: ItemId, count = 1): number {
    let remaining = count;
    for (let i = this.slots.length - 1; i >= 0 && remaining > 0; i--) {
      const s = this.slots[i];
      if (s && s.itemId === itemId) {
        const take = Math.min(s.count, remaining);
        s.count -= take;
        remaining -= take;
        if (s.count <= 0) {
          this.slots[i] = null;
        }
      }
    }
    return count - remaining;
  }

  public countOf(itemId: ItemId): number {
    let total = 0;
    for (const s of this.slots) {
      if (s && s.itemId === itemId) total += s.count;
    }
    return total;
  }

  public clear(): void {
    for (let i = 0; i < this.slots.length; i++) {
      this.slots[i] = null;
    }
  }

  public cloneSlots(): (ItemStack | null)[] {
    return this.slots.map((s) => (s ? { itemId: s.itemId, count: s.count } : null));
  }

  public loadSlots(saved: readonly (ItemStack | null)[]): void {
    for (let i = 0; i < this.slots.length; i++) {
      const entry = saved[i];
      if (entry && ITEMS[entry.itemId] && entry.count > 0) {
        this.slots[i] = {
          itemId: entry.itemId,
          count: Math.min(ITEMS[entry.itemId].stackSize, Math.floor(entry.count)),
        };
      } else {
        this.slots[i] = null;
      }
    }
  }
}

/**
 * Drag-and-drop swap or stack-merge between any two slots across inventory, chest, or shipping box.
 */
export function transferOrSwapSlots(
  from: SlotContainer,
  fromIdx: number,
  to: SlotContainer,
  toIdx: number
): boolean {
  if (from === to && fromIdx === toIdx) return false;
  if (fromIdx < 0 || fromIdx >= from.length || toIdx < 0 || toIdx >= to.length) return false;

  const src = from.getSlot(fromIdx);
  if (!src) return false;
  const dst = to.getSlot(toIdx);

  if (!dst) {
    to.setSlot(toIdx, src);
    from.setSlot(fromIdx, null);
    return true;
  }

  // Merge same stackable item types
  const def = ITEMS[src.itemId];
  if (dst.itemId === src.itemId && def && def.stackSize > 1 && dst.count < def.stackSize) {
    const space = def.stackSize - dst.count;
    const move = Math.min(space, src.count);
    dst.count += move;
    src.count -= move;
    if (src.count <= 0) {
      from.setSlot(fromIdx, null);
    }
    return true;
  }

  // Otherwise swap
  const tmp: ItemStack = { itemId: dst.itemId, count: dst.count };
  to.setSlot(toIdx, src);
  from.setSlot(fromIdx, tmp);
  return true;
}

/**
 * Full 36-slot Player Inventory (slots 0..8 = Hotbar, slots 9..35 = Backpack)
 * with active hotbar selection, active seed selector, and starter kit setup.
 */
export class InventorySystem extends SlotContainer {
  public readonly hotbarSize: number;
  public selectedSlot = 0;
  public selectedSeedId: CropId = 'wheat';

  constructor(
    totalSlots: number = CONFIG.economy.totalInventorySlots,
    hotbarSize: number = CONFIG.economy.hotbarSlots
  ) {
    super(totalSlots);
    this.hotbarSize = Math.min(hotbarSize, totalSlots);
  }

  public initStarterLoadout(): void {
    this.clear();
    this.setSlot(0, { itemId: 'hoe', count: 1 });
    this.setSlot(1, { itemId: 'watering_can', count: 1 });
    this.setSlot(2, { itemId: 'sickle', count: 1 });
    this.setSlot(3, { itemId: 'seed_wheat', count: 10 });
    this.setSlot(4, { itemId: 'axe', count: 1 });
    this.setSlot(5, { itemId: 'pickaxe', count: 1 });
    this.setSlot(6, { itemId: 'shovel', count: 1 });
    this.selectedSlot = 0;
    this.selectedSeedId = 'wheat';
  }

  public getSelectedStack(): ItemStack | null {
    return this.slots[this.selectedSlot] ?? null;
  }

  public selectSlot(index: number): boolean {
    if (index < 0 || index >= this.hotbarSize) return false;
    this.selectedSlot = index;
    const stack = this.slots[index];
    if (stack && isSeedItem(stack.itemId)) {
      const cropId = ITEMS[stack.itemId].cropId;
      if (cropId) this.selectedSeedId = cropId;
    }
    return true;
  }

  public cycleHotbarSlot(delta: number): void {
    const step = delta > 0 ? 1 : -1;
    const next = (this.selectedSlot + step + this.hotbarSize) % this.hotbarSize;
    this.selectSlot(next);
  }

  /**
   * Selects a preferred seed crop type. If that seed is in the hotbar, selects its slot;
   * if it's in the backpack and the current slot holds another seed (or is empty), swaps it into the hotbar.
   */
  public selectSeedCrop(cropId: CropId): boolean {
    this.selectedSeedId = cropId;
    const seedItemId = `seed_${cropId}` as ItemId;
    // Check hotbar first
    for (let i = 0; i < this.hotbarSize; i++) {
      if (this.slots[i]?.itemId === seedItemId) {
        this.selectedSlot = i;
        return true;
      }
    }
    // Check backpack
    for (let i = this.hotbarSize; i < this.slots.length; i++) {
      if (this.slots[i]?.itemId === seedItemId) {
        const cur = this.slots[this.selectedSlot];
        if (!cur || isSeedItem(cur.itemId)) {
          transferOrSwapSlots(this, i, this, this.selectedSlot);
        } else {
          // Put into first empty hotbar slot if available
          const emptyHotbar = this.slots.slice(0, this.hotbarSize).findIndex((s) => s === null);
          if (emptyHotbar !== -1) {
            transferOrSwapSlots(this, i, this, emptyHotbar);
            this.selectedSlot = emptyHotbar;
          }
        }
        return true;
      }
    }
    return false;
  }

  public dropSelectedOne(): ItemStack | null {
    const stack = this.slots[this.selectedSlot];
    if (!stack) return null;
    // Prevent accidentally tossing core farming tools out of the world
    if (ITEMS[stack.itemId].type === 'tool') return null;
    return this.removeAt(this.selectedSlot, 1);
  }
}
export type SortOrder = 'name'|'category'|'quantity'|'value';
export type SlotRef = {kind:ContainerKind,index:number};
export type BagCommand =
  | {action:'sort',kind:ContainerKind,order:SortOrder}
  | {action:'move'|'half'|'quick',from:SlotRef,expected:ItemStack,to:SlotRef};
export const categories:Record<string,string>={
  tool:'Tools',seed:'Seeds',crop:'Crops',product:'Animal products',material:'Materials',
  resource:'Resources',feed:'Feed',fuel:'Fuel',medicine:'Medicine',attachment:'Attachments'
};
const productGroups:Partial<Record<ItemId,string>>={
  cheese:'Food', bacon:'Food', crate:'Supplies', bucket:'Supplies',
  birds_nest:'Finds', old_bottle:'Finds', fossil:'Finds'
};
export const categoryOf=(id:ItemId)=>productGroups[id]??categories[ITEMS[id].type]??ITEMS[id].type;

// Compact a copy first. Never reorder the player's shortcut keys.
export function sortStorage(container:SlotContainer,start:number,order:SortOrder){
  const packed=new SlotContainer(container.length-start);
  for(const stack of container.slots.slice(start)){
    if(stack && packed.addItem(stack.itemId,stack.count).remainder)return false;
  }
  packed.slots.sort((a,b)=>{
    if(!a||!b)return Number(!a)-Number(!b);
    const first=ITEMS[a.itemId],second=ITEMS[b.itemId];
    const diff=order==='quantity'?b.count-a.count:order==='value'?second.sellPrice-first.sellPrice:
      order==='category'?categoryOf(a.itemId).localeCompare(categoryOf(b.itemId)):0;
    return diff||first.name.localeCompare(second.name)||b.count-a.count;
  });
  packed.slots.forEach((s,i)=>container.setSlot(i+start,s));
  return true;
}

// Commands resolve against live containers. The UI never removes an item on pointer down.
export function applyBagCommand(bag:InventorySystem,open:ContainerKind,other:SlotContainer,cmd:BagCommand){
  const resolve=(kind:ContainerKind)=>kind==='inventory'?bag:kind===open?other:null;
  if(cmd.action==='sort'){
    const container=resolve(cmd.kind);
    return container&&sortStorage(container,container===bag?bag.hotbarSize:0,cmd.order)?'Sorted & stacked':'Cannot sort';
  }
  const src=resolve(cmd.from.kind),dst=resolve(cmd.to.kind);
  const i=cmd.from.index,j=cmd.to.index;
  if(!src||!dst||!Number.isInteger(i))return 'Move cancelled';
  const stack=src.getSlot(i);
  if(!stack||stack.itemId!==cmd.expected.itemId||stack.count!==cmd.expected.count)return 'Selection changed';
  if(cmd.to.kind==='shipping'&&ITEMS[stack.itemId].type==='tool')return 'Tools cannot be shipped';
  if(cmd.action==='quick'){
    if(src===dst && src!==bag)return 'Move cancelled';
    const start=src===dst&&i<bag.hotbarSize?bag.hotbarSize:0;
    const end=src===dst&&i>=bag.hotbarSize?bag.hotbarSize:dst.length;
    let remaining=stack.count;
    for(const fillEmpty of [false,true]){
      for(let k=start;k<end&&remaining;k++){
        const target=dst.getSlot(k);
        if(fillEmpty?!!target:target?.itemId!==stack.itemId)continue;
        const n=Math.min(remaining,ITEMS[stack.itemId].stackSize-(target?.count??0));
        if(n>0){dst.setSlot(k,{...stack,count:(target?.count??0)+n});remaining-=n}
      }
    }
    const moved=stack.count-remaining;
    if(!moved)return 'No room in destination';
    src.removeAt(i,moved);
    return remaining?'Moved '+moved+' · destination full':'Moved '+moved;
  }
  if(!Number.isInteger(j)||j<0||j>=dst.length||(src===dst&&i===j))return 'Move cancelled';
  const target=dst.getSlot(j);
  if(cmd.from.kind==='shipping'&&target&&ITEMS[target.itemId].type==='tool')return 'Tools cannot be shipped';
  if(cmd.action==='half'){
    if(stack.count<2||(target&&target.itemId!==stack.itemId))return 'Choose an empty or matching slot';
    const n=Math.min(Math.floor(stack.count/2),ITEMS[stack.itemId].stackSize-(target?.count??0));
    if(!n)return 'Stack full';
    dst.setSlot(j,{...stack,count:(target?.count??0)+n});
    src.removeAt(i,n);
    return 'Split off '+n;
  }
  if(target?.itemId===stack.itemId&&target.count>=ITEMS[stack.itemId].stackSize)return 'Stack full';
  return transferOrSwapSlots(src,i,dst,j)?!target?'Moved':target.itemId===stack.itemId?'Stacked':'Swapped':'Move cancelled';
}
