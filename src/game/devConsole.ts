import type { ItemId } from './config';
import { ITEM_IDS } from './items';

export type DevCommandAction =
  | { type: 'spawn'; catalogId: string }
  | { type: 'unlock'; zoneId?: string }
  | { type: 'unlockvehicles' }
  | { type: 'unlockanimals' }
  | { type: 'fuel_full' }
  | { type: 'hungry' }
  | { type: 'feedall' }
  | { type: 'money'; amount: number }
  | { type: 'xp'; amount: number }
  | { type: 'grow' }
  | { type: 'rain'; strength?:number }
  | { type: 'water' }
  | { type: 'nextday' }
  | { type: 'give'; itemId: ItemId; count: number }
  | { type: 'build'; buildId: string }
  | { type: 'materials' }
  | { type: 'instantbuild' }
  | { type: 'unlockbuild' }
  | { type: 'dig'; depth?: number }
  | { type: 'fill' }
  | { type: 'chop' }
  | { type: 'fell' }
  | { type: 'clear' }
  | { type: 'help' }
  | { type: 'error'; message: string };

const SPAWN_ALIASES: Record<string, string> = {
  red_barn: 'barn',
  redbarn: 'barn',
  coop: 'chicken_coop',
  chickencoop: 'chicken_coop',
  horse_stable: 'stable',
  pigpen: 'pig_pen',
  trough: 'feeding_trough',
  feed_trough: 'feeding_trough',
  watertrough: 'water_trough',
  hayrack: 'hay_rack',
  feeder: 'chicken_feeder',
  chickenfeeder: 'chicken_feeder',
  gate: 'fence_gate',
  fencegate: 'fence_gate',
  puppy: 'dog',
  farm_dog: 'dog',
  stall: 'market_stall',
  market: 'market_stall',
  plot: 'farm_plot',
  field: 'farm_field_3x3',
  fence: 'wooden_fence',
  wood_fence: 'wooden_fence',
  stone: 'stone_fence',
  tractor: 'small_tractor',
  smalltractor: 'small_tractor',
  largetractor: 'large_tractor',
  big_tractor: 'large_tractor',
  combine: 'combine_harvester',
  harvester: 'combine_harvester',
  truck: 'farm_truck',
  farmtruck: 'farm_truck',
  pickup_truck: 'pickup',
  quad: 'quad_bike',
  atv: 'quad_bike',
  cart: 'horse_cart',
  wagon: 'horse_cart',
  horsecart: 'horse_cart',
  cabin: 'small_cabin',
  house: 'farmhouse',
  manor: 'two_storey_house',
  cottage: 'porch_cottage',
  bunkhouse: 'worker_bunkhouse',
  road: 'paved_road',
  path: 'dirt_path',
  bridge: 'road_bridge',
  shed: 'tool_shed',
  pole: 'electric_pole',
  chest: 'storage_chest',
  bench: 'garden_bench',
  lamp: 'lamp_post',
  statue: 'ranch_statue',
};

/**
 * Pure parser for the developer test console (opened via Backtick key).
 * Supported: spawn, unlock, unlockvehicles, unlockanimals, fuel full, hungry, feedall, money, xp, grow, rain, water, nextday, give, clear, help/list.
 */
export function parseDevCommand(rawInput: string, validCatalogIds: readonly string[]): DevCommandAction {
  const trimmed = rawInput.trim();
  if (!trimmed) {
    return {
      type: 'error',
      message: 'Enter a command (try: spawn cow, spawn chicken, hungry, feedall, grow, money 5000)',
    };
  }

  const parts = trimmed.toLowerCase().split(/\s+/);
  const cmd = parts[0];

  if (cmd === 'help' || cmd === 'list') {
    return { type: 'help' };
  }

  if (cmd === 'clear') {
    return { type: 'clear' };
  }

  if (cmd === 'grow') {
    return { type: 'grow' };
  }

  if (cmd === 'rain') {
    if(!parts[1])return { type:'rain' };
    const strength=({light:.25,moderate:.58,heavy:1,off:0} as Record<string,number>)[parts[1]];
    if(typeof strength==='number')return {type:'rain',strength};
    return {type:'error',message:'Use rain light, moderate, heavy or off'};
  }

  if (cmd === 'water') {
    return { type: 'water' };
  }

  if (cmd === 'nextday' || cmd === 'morning' || cmd === 'sleep') {
    return { type: 'nextday' };
  }

  if (cmd === 'hungry') {
    return { type: 'hungry' };
  }

  if (cmd === 'feedall' || (cmd === 'feed' && parts[1] === 'all')) {
    return { type: 'feedall' };
  }

  if (cmd === 'unlockvehicles' || (cmd === 'unlock' && parts[1] === 'vehicles')) {
    return { type: 'unlockvehicles' };
  }

  if (cmd === 'unlockanimals' || (cmd === 'unlock' && parts[1] === 'animals')) {
    return { type: 'unlockanimals' };
  }

  if (cmd === 'unlockbuild' || (cmd === 'unlock' && parts[1] === 'build')) {
    return { type: 'unlockbuild' };
  }

  if (cmd === 'materials' || cmd === 'mats') {
    return { type: 'materials' };
  }

  if (cmd === 'instantbuild' || (cmd === 'instant' && parts[1] === 'build')) {
    return { type: 'instantbuild' };
  }

  if (cmd === 'build') {
    const rawTarget = parts.slice(1).join('_');
    if (!rawTarget) {
      return {
        type: 'error',
        message: 'Usage: build <id> (e.g. build barn, build small_cabin, build paved_road, build windmill)',
      };
    }
    const resolved = SPAWN_ALIASES[rawTarget] ?? rawTarget;
    return { type: 'build', buildId: resolved };
  }

  if (cmd === 'dig') {
    const depth = parts[1] ? Math.max(1, Math.min(3, Math.round(Number(parts[1])))) : undefined;
    return { type: 'dig', depth: Number.isFinite(depth) ? depth : undefined };
  }

  if (cmd === 'fill') {
    return { type: 'fill' };
  }

  if (cmd === 'chop') {
    return { type: 'chop' };
  }

  if (cmd === 'fell') {
    return { type: 'fell' };
  }

  if (cmd === 'fuel' && (parts[1] === 'full' || !parts[1])) {
    return { type: 'fuel_full' };
  }

  if (cmd === 'unlock') {
    return { type: 'unlock', zoneId: parts[1] };
  }

  if (cmd === 'money') {
    const val = Number(parts[1]);
    if (!Number.isFinite(val) || val < 0) {
      return { type: 'error', message: 'Usage: money <non-negative number> (e.g. money 1000)' };
    }
    return { type: 'money', amount: Math.round(val) };
  }

  if (cmd === 'xp') {
    const val = Number(parts[1]);
    if (!Number.isFinite(val) || val <= 0) {
      return { type: 'error', message: 'Usage: xp <positive number> (e.g. xp 500)' };
    }
    return { type: 'xp', amount: Math.round(val) };
  }

  if (cmd === 'give') {
    const rawId = parts[1] as ItemId | undefined;
    const count = parts[2] ? Math.max(1, Math.round(Number(parts[2]))) : 1;
    if (!rawId || !ITEM_IDS.includes(rawId) || !Number.isFinite(count)) {
      return {
        type: 'error',
        message: `Usage: give <itemId> [count]. Items: ${ITEM_IDS.join(', ')}`,
      };
    }
    return { type: 'give', itemId: rawId, count };
  }

  if (cmd === 'spawn') {
    const rawTarget = parts.slice(1).join('_');
    if (!rawTarget) {
      return {
        type: 'error',
        message: 'Usage: spawn <item> (e.g. spawn cow, spawn chicken, spawn sheep, spawn horse, spawn pig, spawn dog)',
      };
    }
    const resolved = SPAWN_ALIASES[rawTarget] ?? rawTarget;
    if (!validCatalogIds.includes(resolved)) {
      return {
        type: 'error',
        message: `Unknown catalog item "${rawTarget}". Type "list" to see all catalog items.`,
      };
    }
    return { type: 'spawn', catalogId: resolved };
  }

  return {
    type: 'error',
    message: `Unknown command "${cmd}". Try: spawn cow, spawn chicken, hungry, feedall, grow, unlockanimals, help`,
  };
}
