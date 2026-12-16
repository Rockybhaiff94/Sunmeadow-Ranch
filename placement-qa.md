# Sunmeadow Ranch — Placement & Shift QA Checklist

## Quick Setup
- Open Dev Console (`` ` ``) if testing rapidly and run: `money 10000`, `materials`, `unlockbuild` (and `instantbuild` to toggle instant vs. staged construction).
- Press `B` (or click **Build**) to open Construction. Cycle snap with `X` (`normal` 1.0 m -> `fine` 0.5 m -> `free`).
- Edit existing items via **Select** (click item -> bottom toolbar: **Move · $35**, **Rotate** (`R`), **Scale · $35**, **Demolish**, `Esc`/`×`) or directly with **Move · $35** / **Rotate 90°** tools.
- Reload checks: verify both **Pause (`Esc`/`P`) -> Load** and a full browser refresh (without `?fresh=1`).

---

## 1. Roads
Covers `Dirt Path`, `Flagstone Road`, `Gravel Road`, `Paved Road` (line-capable), `Stone Road Kerb`, and single pieces (`Stone Circle`, `Road Corner`, `Road Junction`, `Timber Road Bridge`, `Ranch Entrance Gate`, `Direction Road Sign`).

- [ ] **Move**: Place a road segment (and a `Timber Road Bridge` over pond/river water). Select it -> **Move · $35** (or use the **Move** tool). Verify ghost blocks invalid water/unowned/collider spots, charges `$35` (no extra materials unless scaled up), and moves cleanly.
- [ ] **Scale**: Select a `road_line` piece or `Stone Circle` -> **Scale · $35**. Resize with `Alt + Wheel` (width) and `Alt + Shift + Wheel` (depth) or `−`/`+` buttons (1–8 m), then click **Apply**; confirm `$35` + size-delta cost/materials apply.
- [ ] **Rotate**:
  - [ ] During placement/move: `Wheel` or `R` turns `90°` (`15°` on `Stone Circle` / `Direction Road Sign`; `Alt`/`Ctrl` + `Wheel`/`R` gives `15°` fine rotation).
  - [ ] On placed road: **Rotate** (`R`) in selection toolbar or **Rotate 90°** tool turns `90°` in place and conforms to terrain slope.
  - [ ] Multi-segment L-turn line draw automatically places `Road Corner` with matching orientation.
- [ ] **Cancel**:
  - [ ] While dragging a road line (after start click): 1st `Right-Click` / `Esc` clears only the start point; 2nd `Right-Click` / `Esc` / **Cancel** exits placement with `$0` and 0 materials spent.
  - [ ] During **Move** or **Scale**: `Esc` / `Right-Click` / **Cancel** restores the original road position, rotation, and dimensions (unhiding pinned road) with `$0` charged.
- [ ] **Reload**: Save/auto-save and reload. Verify moved, rotated, scaled, and corner/bridge road pieces keep exact position, yaw, `pathSize`, build progress, and NPC/worker pathing.

---

## 2. Farm Plots
Covers the starter 3×3 field and newly added `Farming Plot` (`$10 + 1 log`, Farm tab).

- [ ] **Move**: Use **Select -> Move · $35** or **Move** tool on both a starter plot and a custom-placed plot (one empty, one with a watered/growing crop). Verify neighbor-plot snapping in `normal`/`fine`, free placement in `free` (`X`), blocking over water/dug cells/other plots, `$35` deduction, and preservation of crop stage and moisture.
- [ ] **Rotate**: Press `R` / scroll `Wheel` while placing or moving, and click **Rotate** (`R`) / **Rotate 90°** tool on an existing plot. Verify soil furrows toggle cleanly between `0°` and `90°` (and `Alt`/`Ctrl` does not introduce 15° steps).
- [ ] **Cancel**:
  - [ ] While adding plots: place 1+ plots, then press `Esc` / `Right-Click` / **Cancel**. Confirm already-placed plots remain and cursor ghost exits without charging for an unplaced plot.
  - [ ] While moving an existing plot: press `Esc` / `Right-Click` / **Cancel**. Confirm plot stays at its prior spot/orientation with `$0` charged.
- [ ] **Reload**: Save and reload after moving/rotating starter plots, adding new plots, and demolishing an empty starter plot. Confirm moved/rotated positions (`quarterTurn`), added plots, removed starter plots, crop states, and moisture persist.

---

## 3. Houses
Covers player-built houses (`Small Timber Cabin`, `Classic Farmhouse`, `Two-Storey Manor`, `Garden Porch Cottage`, `Worker Bunkhouse`). *Note: the starter thatched cottage is a static landmark and is not editable.*

- [ ] **Move**: Move both an **under-construction** house (with scaffolding/builders) and a **completed** (optionally painted/upgraded) house via **Move · $35**. Verify out-of-bounds/water/overlap rejection and that confirming (`-$35`) relocates mesh, collider, and active workers without losing progress, level, or paint colors.
- [ ] **Rotate**:
  - [ ] During placement/move: `Wheel`/`R` rotates in `15°` steps; holding `Ctrl` + moving mouse aims the front door toward the cursor.
  - [ ] After placement: **Select -> Rotate** (`R`) or **Rotate 90°** tool turns the house `90°` and updates its box collider orientation.
- [ ] **Cancel**: Press `Esc` / `Right-Click` / **Cancel** during new placement or mid-move. Confirm no coins/materials are deducted and an existing house stays untouched at its original coordinates/rotation.
- [ ] **Reload**: Save and reload. Confirm house position, `rotationY`, wall/roof paint colors, upgrade level, and construction progress/worker count restore accurately.

---

## 4. Chests
Covers player-built `Storage Chest`, `Storage Shed`, and `Shipping Box` (`Utilities` / `Farm` tabs). *Note: the starter Storage Chest and starter Shipping Box by the cottage are static props.*

- [ ] **Move**: Place a `Storage Chest` (or `Storage Shed` / `Shipping Box`), deposit items via `E`, then relocate it with **Move · $35**. Confirm `$35` fee, updated collider, `E` still opens storage/shipping with contents intact, and the 22 m linked construction-material range updates to the new spot.
- [ ] **Rotate**: Test `15°` rotation (`Wheel`/`R`, or `Ctrl` + aim) while placing/moving and `90°` rotation (**Rotate** / `R` / **Rotate 90°** tool) after placement.
- [ ] **Cancel**: Cancel mid-placement or mid-move via `Esc` / `Right-Click` / **Cancel**. Confirm `$0` charged, no materials lost, and chest/shipping contents remain intact.
- [ ] **Reload**: Save and reload. Confirm placed `Storage Chest` / `Storage Shed` / `Shipping Box` position, rotation, `E` interaction, and stored slot items persist.

---

## 5. Shops
*Current codebase scope: Ranch stalls (`Seed Shop`, `Animal Market`, `Vehicle Dealer`, `Building Supply Stall`) and Bellwater city shops are static non-editable props; `BuildMenu` has no shop blueprint, and console `spawn stall` (`market_stall`) creates a non-editable, unsaved world prop.*

- [ ] **Static shop guard**: Confirm **Select**, **Move**, **Rotate**, and **Demolish** tools do not pick up or alter the `Seed Shop` or Bellwater shops, and `E` still opens them normally.
- [ ] **Reload**: Confirm static shops (and legacy stall visibility setting if toggled) remain intact after save/reload.
- [ ] **Editable/persistent shop check (gap check)**: Open **Build** (`B`) and search `"shop"` / `"stall"`. Verify whether a player-placeable shop exists; if testing `spawn stall` via console, confirm it currently cannot be moved/rotated/canceled via Build tools and does not persist across reload *(expected fail until buildable/saved shops are added)*.

---

## 6. Workers Going to City Homes After Shifts
Covers hired Farm Hands (`June` Irrigation `$100`, `Rowan` Harvest `$150`) hired at Bellwater `Town Hall`.

- [ ] **Hire & Day Shift (`05:45 AM – 07:45 PM`)**: Travel to Bellwater `Town Hall` (through Ranch Gate -> south road or Bellwater Express), press `E`, and hire `June` and `Rowan`. Return to the ranch with dry/ready planted plots and verify both workers tend fields along valid paths during daytime.
- [ ] **Shift End -> Night (`07:45 PM`, HUD moon icon)**: Watch workers at `07:45 PM` transition:
  - [ ] **Expected target**: Workers end their shift and walk south out the ranch toward Bellwater `Rosebank` homes (`12–18 Rosebank`).
  - [ ] **Current behavior check (gap check)**: Observe whether `June`/`Rowan` simply vanish in place on the ranch when night starts (`FarmHand` visibility toggles off at night), while ranch villagers (`Clara`, `Barnaby`, `Pip`) walk to the starter farmhouse porch instead of Bellwater *(flag as fail/unimplemented if city-home commuting is required)*.
- [ ] **Morning Return & Reload (`05:45 AM`)**: Wait until morning (or run `nextday` in console), and also save/reload once during night and once during day. Verify hired workers remain hired (`Town Hall` shows **Hired**) and resume tending plots during daylight.
