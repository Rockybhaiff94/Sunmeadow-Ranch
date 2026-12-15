import type { BuildCatalogItem } from './buildCatalog';

const prices:Record<string,number>={
  farm_plot:10, scarecrow:18, wooden_fence:5, workbench:85, crafting_table:120,
  small_cabin:850, farmhouse:2400, porch_cottage:1650, two_storey_house:7500,
  worker_bunkhouse:1250, road_bridge:350, road_gate:95, road_sign:12,
};

export function buildPrice(item:BuildCatalogItem):number {
  if(prices[item.id]) return prices[item.id];
  const area=item.size.width*item.size.depth;
  const parts=item.materials.reduce((sum,m)=>sum+m.count,0);
  switch(item.category){
    case 'roads': return Math.max(2,Math.round(area*2));
    case 'decoration': return 4+parts*2;
    case 'fences': return 3+parts*2;
    case 'utilities': return Math.ceil(25+5*area+4*parts);
    case 'farm_buildings': return Math.ceil(40+12*area+4*parts);
    case 'houses': return Math.ceil(500+40*area+6*parts);
  }
}

// Salvage after dismantling costs. Crew fees are never refunded.
export const salvageCash=(value:number)=>Math.max(1,Math.floor(value/4));
export const upgradePrice=(old:BuildCatalogItem,next:BuildCatalogItem)=>Math.max(10,buildPrice(next)-buildPrice(old));
