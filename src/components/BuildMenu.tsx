import {buildPrice} from '../game/buildPrices';
import './BuildMenu.css';
import React, { useMemo, useState } from 'react';
import {
  BookOpen,
  Hammer,
  Lock,
  Move,
  MousePointer2,
  Paintbrush,
  RotateCw,
  Search,
  Shovel,
  Trash2,
  Wrench,
  X,
} from 'lucide-react';
import { CONFIG, type BuildToolMode, type HudSnapshot } from '../game/config';
import {
  BUILD_CATALOG_LIST,
  getBuildCatalogByCategory,
  isBuildItemUnlocked,
  type BuildCatalogItem,
} from '../game/buildCatalog';
import {
  BUILD_CATEGORIES,
  computeMaterialChecklist,
  planCraftMissingMaterials,
  type BuildCategory,
} from '../game/buildLogic';
import { BuildCategoryIcon, CashIcon, ItemIcon } from './Icons';
import { BuildPreviewCanvas } from './BuildPreviewCanvas';

interface BuildMenuProps {
  hud: HudSnapshot;
  onClose: () => void;
  onSelectBlueprint: (buildId: string) => void;
  onSetToolMode: (mode: BuildToolMode) => void;
  onSetWorkerTier: (tier: number) => void;
  onSetPaintColors: (wallHex: number, roofHex: number) => void;
  onCycleGridMode: () => void;
  onCraftMissing: (buildId: string) => void;
}

export const BuildMenu: React.FC<BuildMenuProps> = ({
  hud,
  onClose,
  onSelectBlueprint,
  onSetToolMode,
  onSetWorkerTier,
  onSetPaintColors,
  onCycleGridMode,
  onCraftMissing,
}) => {
  const [activeCategory, setActiveCategory] = useState<BuildCategory>('houses');
  const [viewMode, setViewMode] = useState<'catalog' | 'blueprints'>('catalog');
  const [search, setSearch] = useState('');
  const [selectedId, setSelectedId] = useState<string>('small_cabin');

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    const base =
      q.length > 0
        ? BUILD_CATALOG_LIST.filter(
            (b) =>
              b.name.toLowerCase().includes(q) ||
              b.description.toLowerCase().includes(q) ||
              b.category.toLowerCase().includes(q)
          )
        : getBuildCatalogByCategory(activeCategory);
    return base;
  }, [activeCategory, search]);

  const items = viewMode === 'blueprints' && !search.trim() ? BUILD_CATALOG_LIST : filteredItems;
  const selectedItem = items.find(item => item.id === selectedId) ?? items[0];
  const [paintOpen, setPaintOpen] = useState(false);
  if (!hud.buildMenuOpen || hud.mode !== 'playing') return null;

  const unlocked = (b: BuildCatalogItem) => isBuildItemUnlocked(b, hud.level, hud.allBuildUnlocked);
  const checklist = computeMaterialChecklist(selectedItem?.materials ?? [], hud.availableMaterials);
  const craftPlan = planCraftMissingMaterials(selectedItem?.materials ?? [], hud.availableMaterials);
  const tier = CONFIG.building.workerTiers[hud.buildWorkerTier] ?? CONFIG.building.workerTiers[1];
  const plot = selectedItem?.id === 'farm_plot';
  const fee = hud.instantBuild || plot ? 0 : tier.fee;
  const price=selectedItem ? buildPrice(selectedItem) : 0;
  const flexible=selectedItem?.placementStyle==='road_line' || selectedItem?.id==='stone_circle';
  const blocked = !selectedItem ? 'No selection' : !unlocked(selectedItem) ? 'Unlocks at level ' + selectedItem.unlockLevel
    : (!checklist.canAfford && selectedItem.placementStyle !== 'road_line' && selectedItem.id !== 'stone_circle') ? 'Missing materials' : hud.coins < fee+(flexible?2:price) ? 'Need $' + (fee+(flexible?2:price)) : '';
  const tools = [
    { mode: 'select', label: 'Select', icon: MousePointer2 },
    { mode: 'dig', label: 'Dig', icon: Shovel },
    { mode: 'move', label: 'Move · $' + CONFIG.building.moveFee, icon: Move },
    { mode: 'rotate', label: 'Rotate 90°', icon: RotateCw },
    { mode: 'paint', label: 'Paint', icon: Paintbrush },
    { mode: 'demolish', label: 'Demolish', icon: Trash2 },
  ] as const;

  return (
    <aside className="construction-dock storybook-panel" data-testid="build-menu" data-ui-interactive="true" aria-label="Ranch Build Menu">
      <header>
        <strong><Hammer size={18}/> Construction</strong>
        <div className="dock-scroll dock-tools">
          {tools.map(({mode, label, icon: Icon}) => (
            <button key={mode} data-testid={'build-tool-' + mode} onClick={() => onSetToolMode(mode)}>
              <Icon size={15}/>{label}
            </button>
          ))}
          <button aria-expanded={paintOpen} onClick={() => setPaintOpen(!paintOpen)}>Colors</button>
          <button data-testid="btn-grid-mode" onClick={onCycleGridMode}>Grid [X] · {hud.buildGridMode}</button>
        </div>
        <label className="dock-filter"><Search size={14}/><input type="search" aria-label="Search all buildings" data-testid="build-search-input"
          placeholder="Search buildings" value={search} onChange={e => setSearch(e.target.value)}/></label>
        <span className="dock-money"><CashIcon className="w-4 h-4"/>{hud.coins.toLocaleString()}</span>
        <button data-testid="btn-close-build-menu" aria-label="Close construction" onClick={onClose}><X size={18}/></button>
      </header>
      {paintOpen && <div className="dock-scroll dock-colors">
        {(['wall','roof'] as const).map(part => <React.Fragment key={part}>
          {part}
          {CONFIG.building[part === 'wall' ? 'wallSwatches' : 'roofSwatches'].map(sw =>
            <button key={sw.hex} title={part + ' ' + sw.name} aria-label={part + ' ' + sw.name}
              aria-pressed={(part === 'wall' ? hud.buildPaintWallColor : hud.buildPaintRoofColor) === sw.hex}
              style={{background: sw.css}} onClick={() => onSetPaintColors(
                part === 'wall' ? sw.hex : hud.buildPaintWallColor, part === 'roof' ? sw.hex : hud.buildPaintRoofColor)}/>
          )}
        </React.Fragment>)}
      </div>}
      <div className="dock-body">
        <section className="dock-browser">
          <nav className="dock-scroll" aria-label="Building categories">
            {BUILD_CATEGORIES.map(cat => <button key={cat.id} data-testid={'build-tab-' + cat.id}
              aria-pressed={viewMode === 'catalog' && activeCategory === cat.id && !search.trim()}
              onClick={() => { setViewMode('catalog'); setSearch(''); setActiveCategory(cat.id); }}>
              <BuildCategoryIcon category={cat.id} className="w-4 h-4"/>{cat.shortLabel}
            </button>)}
            <button data-testid="build-tab-blueprints" aria-pressed={viewMode === 'blueprints'}
              onClick={() => { setSearch(''); setViewMode(viewMode === 'catalog' ? 'blueprints' : 'catalog'); }}>
              <BookOpen size={15}/>Blueprints
            </button>
            <span className="dock-count">{items.filter(unlocked).length}/{items.length} unlocked</span>
          </nav>
          <div key={activeCategory + viewMode + search} className="dock-scroll dock-cards"
            onWheel={e => {
              const row = e.currentTarget;
              if (!e.deltaX && !e.ctrlKey && row.scrollWidth > row.clientWidth) row.scrollLeft += e.deltaY;
            }}>
            {!items.length && <p>No matches. Try a building name or category.</p>}
            {items.map(b => {
              const ready = computeMaterialChecklist(b.materials, hud.availableMaterials).canAfford;
              return <button key={b.id} data-testid={'build-card-' + b.id} aria-pressed={selectedItem.id === b.id}
                onClick={() => setSelectedId(b.id)}>
                <img src={'/build-catalog/' + b.id + '.png'} alt="" draggable={false}/>
                <b>{b.name}</b><span className="text-[#257046] font-extrabold text-xs">${buildPrice(b)}</span>
                <small>{!unlocked(b) ? <><Lock size={11}/> Level {b.unlockLevel}</> :
                  <><i className={ready ? 'ready' : ''}/>{b.id === 'farm_plot' ? '1 log · Instant' : b.size.width + ' × ' + b.size.depth + ' m · ' + b.buildTime + 's'}</>}</small>
              </button>;
            })}
          </div>
        </section>
        {selectedItem && <section className="dock-details" aria-label="Selected blueprint">
          <div className="dock-spec" key={selectedItem.id}>
            <div className="dock-model"><BuildPreviewCanvas buildId={selectedItem.id}/></div>
            <h3>{selectedItem.name} · <span className="text-[#257046]">${price}</span></h3>
            <p>{selectedItem.placementStyle === 'road_line' || selectedItem.id === 'stone_circle' ? '$2 per 1 × 1 m block · Ctrl + wheel width · Add Shift for depth.' : selectedItem.description}</p>
            <div className="dock-stock">
              {checklist.items.map(m => <span key={m.itemId} className={m.ok ? '' : 'missing'}>
                <ItemIcon kind={m.itemId} className="w-4 h-4"/>{m.name} {m.have}/{m.need}
              </span>)}
              {!checklist.canAfford && craftPlan.steps.length > 0 && <button data-testid="btn-craft-missing"
                onClick={() => onCraftMissing(selectedItem.id)}><Wrench size={13}/>Craft missing</button>}
            </div>
          </div>
          {plot ? <span>Instant · No crew required</span> : <div className="dock-crew">
            {CONFIG.building.workerTiers.map((t,i) => <button key={i} data-testid={'worker-tier-' + i}
              aria-pressed={hud.buildWorkerTier === i} onClick={() => onSetWorkerTier(i)}>
              {i ? i + ' crew' : 'Solo'}<small>{hud.instantBuild || !t.fee ? 'No fee' : '$' + t.fee}</small>
            </button>)}
          </div>}
          <button className="dock-place" data-testid="btn-start-build" disabled={!!blocked}
            onClick={() => onSelectBlueprint(selectedItem.id)}>
            {blocked || (plot ? 'Add farming plots' : hud.instantBuild ? 'Place instantly' : 'Start placement') + ' · $' + (price+fee)}
          </button>
        </section>}
      </div>
    </aside>
  );
};

