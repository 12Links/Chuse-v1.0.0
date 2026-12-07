# Chuse Next-Release UI Upgrade Blueprint

> **Branch:** `group/3-core-shopping-ui` → `main`  
> **Maintainer & Lead Reviewer (`main`):** Jacky Mpoka (`@Jackyphuti`)  
> **Group 3 — Core Shopping UI:** Savuzwa Mpayipheli (`@savuzwampayipheli`) & Jacky Mpoka (`@Jackyphuti`)  
> **Related Docs:** [TEAM.md](TEAM.md) · [CONTRIBUTING.md](CONTRIBUTING.md) · [README.md](README.md)

---

## 1. Purpose & Dual-Role Strategy

This document serves two purposes for the next release of **Chuse**:

1. **Group 3 Execution Blueprint:** A phased, file-level plan for upgrading the user-facing shopping interface on `group/3-core-shopping-ui` — moving Chuse from a functional v1 catalog into a fast, cohesive, mobile-first South African supermarket comparison experience.
2. **Maintainer Governance Guide (`main`):** Merge sequencing, file-ownership boundaries, cross-group contracts, and release verification gates so `@Jackyphuti` can develop Group 3 UI upgrades while cleanly integrating incoming PRs from Groups 1, 2, and 4 without merge conflicts.

---

## 2. Baseline UI Audit (Current State of `group/3-core-shopping-ui`)

An audit of the current codebase identified **10 high-impact issues** to address first before layering new UI polish:

| # | Severity | Issue | Exact File(s) |
|---|---|---|---|
| 1 | **Critical** | `<header>` uses `overflow-hidden`, which clips the `SearchOmnibar` predictive typeahead dropdown (`top-full z-50`). | `src/App.tsx` |
| 2 | **Critical** | Clicking `-` on a product card stepper when `qty === 1` calls `updateQuantity(id, -1)`, which clamps at `Math.max(1, newQty)` — users cannot remove the item from the card. | `src/components/ProductCatalog.tsx`, `src/App.tsx` |
| 3 | **Critical** | The **Swap** button in `CartDrawer` calls `removeFromBasket`, loops `updateQuantity` on a non-existent item, and *then* calls `onSwapItem` (mutating stale state). | `src/components/CartDrawer.tsx` |
| 4 | **High** | **CSS Split-Brain:** `src/main.tsx` imports `src/styles/index.css` (Tailwind v4 + warm cream `#F4F3EE` theme tokens), while `src/index.css` (which defines `Barlow Semi Condensed`, `JetBrains Mono`, `.no-scrollbar`, and `.receipt-serrated-top/bottom`) is never imported. | `src/main.tsx`, `src/index.css`, `src/styles/theme.css` |
| 5 | **High** | **Missing Header Location Trigger:** `FulfillmentModal` and `NearbyStoresModal` are fully wired with GPS auto-detection, yet there is no suburb/delivery selector pill in the header. | `src/App.tsx`, `src/components/FulfillmentModal.tsx` |
| 6 | **High** | **Duplicate Mobile Navigation:** Mobile displays both the top 5-tab `<nav>` and `MobileBottomNav`, while `MobileBottomNav` omits `Shopping List`. | `src/App.tsx`, `src/components/MobileBottomNav.tsx` |
| 7 | **High** | **Broken Inflation Index Staples:** `StatsDashboard` filters hardcoded IDs (`prod-bread`, `prod-milk`, etc.) that do not match the live catalog IDs (`prod-milk-clover-2l`, `prod-eggs-nulaid-18`, etc.) and contains broken/unused `dark:*` and `slate-850`/`red-850` classes. | `src/components/StatsDashboard.tsx` |
| 8 | **Medium** | **Specials Performance & Style Drift:** `InteractiveSpecialDeals` mounts a Recharts `<PriceHistoryChart />` inside *every* card, uses mismatched `rounded-3xl` geometry, and labels its add-to-basket CTA as `"Compare"`. | `src/components/InteractiveSpecialDeals.tsx` |
| 9 | **Medium** | **Stale Chart Date & Missing Store:** `PriceHistoryChart` hardcodes `2026-06-22` as today's date and omits `spar` from `STORES_MAP`. | `src/components/PriceHistoryChart.tsx` |
| 10 | **Medium** | **Orphaned Components & Native Dialogs:** `AISavingsWizard.tsx`, `BasketOptimizer.tsx`, `FirstTimeOnboardingModal.tsx`, and `AddCustomProduct.tsx` are unmounted; `SearchOmnibar` and `ShoppingListsManager` still use native `alert()`/`confirm()` instead of installed `sonner` and Radix `AlertDialog`. | `src/components/SearchOmnibar.tsx`, `src/components/ShoppingListsManager.tsx` |

---

## 3. Release Roadmap (5 Focused PRs)

```mermaid
flowchart LR
    P1["Phase 1: Core UI Fixes (PR #1)"] --> P2["Phase 2: Design System & Shell (PR #2)"]
    P2 --> P3["Phase 3: Catalog & Specials v2 (PR #3)"]
    P3 --> P4["Phase 4: Cart Optimizer, Lists & AI (PR #4)"]
    P4 --> P5["Phase 5: Mobile, A11y & Release QA (PR #5)"]
```

---

## 4. Phase-by-Phase Execution Plan

### Phase 1 — Core Bug Fixes & UX Stabilization
- **Suggested Branch:** `bugfix/ui-core-stabilization` (off `group/3-core-shopping-ui`)
- **Commit Prefix:** `fix:`

**Tasks:**
- [ ] Remove `overflow-hidden` from `<header>` in `src/App.tsx` so `SearchOmnibar` dropdown renders cleanly.
- [ ] Update product card stepper in `src/components/ProductCatalog.tsx` to show a `Trash2` icon and call `removeFromBasket(product.id)` when `basketQty === 1`.
- [ ] Simplify the Smart Staple Swap button in `src/components/CartDrawer.tsx` to call only `onSwapItem?.(swap.currentProduct.id, swap.targetProduct.id)`.
- [ ] Fix `StatsDashboard.tsx` staple matching to dynamically resolve bread, milk, sugar, cooking oil, and eggs from live `products` (instead of stale hardcoded IDs), and strip invalid `dark:*` / `slate-850` classes.
- [ ] Update `PriceHistoryChart.tsx` to use `new Date()` dynamically and add `spar` to `STORES_MAP`.
- [ ] Mount `<Toaster />` from `src/components/ui/sonner.tsx` in `src/App.tsx`; replace `alert()` in `SearchOmnibar.tsx` and `confirm()` in `ShoppingListsManager.tsx` with toasts and Radix `AlertDialog`.

**Acceptance Criteria:** Search typeahead is visible above catalog; items decrement cleanly to `0`; swaps apply atomically with toast feedback; Inflation Index displays real ZAR totals for all 7 supermarkets.

---

### Phase 2 — Design System Unification & App Shell
- **Suggested Branch:** `feat/ui-design-system-shell` (off `group/3-core-shopping-ui`)
- **Commit Prefix:** `style:` / `refactor:` / `feat:`

**Tasks:**
- [ ] **Consolidate CSS Pipeline:** Merge `Barlow Semi Condensed`, `Inter`, `JetBrains Mono`, `.no-scrollbar`, and `.receipt-serrated-top/bottom` into `src/styles/index.css` & `src/styles/theme.css`. Remove unused `src/index.css` drift.
- [ ] **Lock Brand Tokens:**
  - Canvas: `#F8FAFC` background, `#FFFFFF` pure white cards, `1px solid #E2E8F0` borders.
  - Primary Action: Chuse Yellow `#FFE600` paired strictly with `#0F172A` (`slate-950`) text for WCAG AAA contrast.
  - Savings Signal: Emerald `#047857` / `#ECFDF5`.
  - Prices: `tabular-nums` everywhere; `JetBrains Mono` optional for till-slip summaries.
- [ ] **Single Source of Truth for Retailers:** Route *all* supermarket badge/dot/chart colors through `RETAILER_THEMES` in `src/lib/retailerTokens.ts` (updating `HeroPromos.tsx`, `InteractiveSpecialDeals.tsx`, `StatsDashboard.tsx`, `PriceHistoryChart.tsx`).
- [ ] **Header Location & Fulfillment Pill:** Add a compact clickable suburb/mode pill (`MapPin` + `Sandton City · Delivery ▾`) to the header in `src/App.tsx` wired to `FulfillmentModal` and `NearbyStoresModal`.
- [ ] **Unify Mobile & Desktop Navigation:**
  - Hide the top horizontal `<nav>` on mobile (`hidden md:flex`) to eliminate duplicate nav bars.
  - Update `src/components/MobileBottomNav.tsx` tabs to: **Groceries**, **Specials**, center **Scan** FAB, **Lists**, and **Basket** (with live Rand badge). Surface **Inflation Index** cleanly via a header/catalog quick link.
- [ ] **URL-Driven Routing:** Migrate `activeTab` state in `src/App.tsx` to `react-router-dom` routes (`/`, `/specials`, `/lists`, `/index`, `/settings`) plus query params (`?q=`, `?store=`, `?aisle=`, `?product=`) for shareable links and Android hardware back-button support.

**Acceptance Criteria:** Zero duplicate nav bars on mobile; location selector reachable in 1 tap from any page; browser Back/Forward works across tabs and product modals.

---

### Phase 3 — Core Shopping Catalog & Specials Hub v2
- **Suggested Branch:** `feat/ui-catalog-specials-v2` (off `group/3-core-shopping-ui`)
- **Commit Prefix:** `feat:`

**Tasks:**
- [ ] **2-Column Mobile Product Grid:** Upgrade `ProductCatalog.tsx` from `grid-cols-1` to `grid-cols-2 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-2.5 sm:gap-3.5` with tight mobile card hierarchy (packshot, 2-line title, ZAR price + store badge, unit price, full-width `+ Add` / stepper).
- [ ] **Composable Filters:** Allow combining promo filters (`Specials Only`, `Multi-Buys`, `Price Drops <30d`) with dietary filters (`Halaal`, `Vegan`, `Gluten-Free`) simultaneously, with removable active-filter pills.
- [ ] **Loyalty-Card Aware Pricing:** Pass `user?.loyaltyCards` into `ProductCatalog.tsx` to highlight when the winning price matches a loyalty card the shopper owns (e.g., *Xtra Savings*, *Smart Shopper*, *W-Rewards*).
- [ ] **Skeleton Loaders & Smooth Pagination:** Display `Skeleton` card grids (`src/components/ui/skeleton.tsx`) during initial fetch and real-time search; paginate/chunk rendering (e.g. 24 items + "Load More") to keep 60fps scrolling on mid-range Android devices.
- [ ] **Harmonize `InteractiveSpecialDeals.tsx`:**
  - Match `ProductCatalog` card geometry (`rounded-xl`, `border-slate-200`, `RETAILER_THEMES` badges).
  - Remove heavy inline Recharts charts from every special card — tapping a card opens the unified Product Deep Comparison Sheet (`StapleTimingSection` + `PriceHistoryChart`).
  - Fix the CTA to show `Add to Basket` / live quantity stepper, and add quick filters (*Biggest % Off*, *Multi-Buys*, *Under R50*, *By Store*).

**Acceptance Criteria:** Mobile browsing shows 2 products per row with zero horizontal overflow; Specials tab loads instantaneously without Recharts lag; active filter combinations are transparent and resettable.

---

### Phase 4 — Basket Optimizer, Contextual AI & Lists
- **Suggested Branch:** `feat/ui-cart-optimizer-ai` (off `group/3-core-shopping-ui`)
- **Commit Prefix:** `feat:`

**Tasks:**
- [ ] **Upgrade `CartDrawer.tsx` (merging `BasketOptimizer.tsx` capabilities):**
  - Add **Store Exclusion Toggles** so shoppers can exclude supermarkets they don't visit and recalculate optimal splits live.
  - Add a **7-Store Single-Trip Ranking** showing each store's total + stock fill rate (`8/8 items` vs `6/8 items`).
  - Add an optional **Delivery / Fuel Tradeoff Toggle** (e.g. `R35 per extra store`) so Chuse shows *net* savings of splitting vs. single-store shopping.
- [ ] **Re-Integrate `AISavingsWizard.tsx` Contextually:**
  - Add an **"Ask AI to Cut My Basket"** CTA inside `CartDrawer.tsx` (and a lightweight header/floating sparkle trigger) that opens `AISavingsWizard` in a slide-over sheet rather than adding top-level tab clutter.
  - Restyle `AISavingsWizard` to match Chuse's light retail tokens with one-tap prompts (*"Cut basket by R100"*, *"Swap to house brands"*, *"Budget braai under R400"*).
- [ ] **Upgrade `ShoppingListsManager.tsx`:**
  - Add a color-coded **Budget Progress Bar** (Emerald `< 80%`, Amber `80–100%`, Rose `> 100%`).
  - Add a 1-click **"Load List into Basket"** button and a persistent **In-Store Checkoff Mode** (checked items collapse/move to the bottom).
- [ ] **Upgrade `StatsDashboard.tsx`:**
  - Replace the raw custom SVG bar chart with responsive `recharts` charts supporting mobile tap tooltips.
  - Add a 1-click **"Add Essential Basket to Cart"** CTA and a **"Compare My Current Basket"** view toggle.

**Acceptance Criteria:** Shoppers can exclude stores, compare net split savings vs. single-store cost, launch AI coaching directly from their basket, and check off items in-store.

---

### Phase 5 — Mobile / Capacitor Ergonomics, Accessibility & QA
- **Suggested Branch:** `feat/ui-mobile-a11y-polish` (off `group/3-core-shopping-ui`)
- **Commit Prefix:** `feat:` / `polish:`

**Tasks:**
- [ ] **Native-Feeling Sheets (`vaul` & Radix Dialog):** Migrate custom `fixed inset-0` overlays (`inspectProduct`, `FulfillmentModal`, `NearbyStoresModal`, `PriceDiscrepancyReporter`) to Radix `Dialog` on desktop and swipe-to-dismiss `vaul` bottom drawers on mobile.
- [ ] **Touch & Safe-Area Ergonomics:** Enforce `>= 44×44px` tap targets on mobile buttons/steppers, `env(safe-area-inset-top)` on sticky headers, and `env(safe-area-inset-bottom)` on `MobileBottomNav` and drawers.
- [ ] **Accessibility (WCAG AA):** Verify keyboard navigation, `Escape`-to-close, focus trapping on all overlays, and `aria-live="polite"` announcements for basket updates and search results.
- [ ] **Dead Code Cleanup:** Archive or delete superseded standalone components once merged (e.g., if `BasketOptimizer.tsx` is fully folded into `CartDrawer.tsx`).

---

## 5. Group 3 Work Split Suggestion

To maximize velocity inside `group/3-core-shopping-ui` without stepping on each other's files:

| Team Member | Primary UI Ownership | Focus Areas |
|---|---|---|
| **Savuzwa Mpayipheli (`@savuzwampayipheli`)** | Core Shopping Views & Interactions | `ProductCatalog.tsx`, `InteractiveSpecialDeals.tsx`, `ShoppingListsManager.tsx`, `StatsDashboard.tsx`, `SearchOmnibar.tsx` |
| **Jacky Mpoka (`@Jackyphuti`)** | Design System, App Shell, Cart & Lead Review | `src/styles/*`, `retailerTokens.ts`, `App.tsx` (header/routing/nav), `MobileBottomNav.tsx`, `CartDrawer.tsx`, `AISavingsWizard.tsx` integration, and final UI polish & PR merges to `main` |

---

## 6. Maintainer Governance & Cross-Group Integration (`main`)

As maintainer of `main` (`@Jackyphuti`), use the following ownership map and merge sequence to prevent cross-branch conflicts across all 4 groups:

### 6.1 File Ownership Boundaries (Conflict Prevention)

| Group | Branch | Owned Paths (Do Not Edit From Other Branches Without Sync) |
|---|---|---|
| **Group 1 — Data & Scrapers** | `group/1-data-scrapers` | `scraper.py`, `backend/pnp_scraper_postgres.py`, `.github/workflows/scraper.yml`, `scripts/generate_full_catalog.js`, `src/data/initialProducts.json` |
| **Group 2 — Backend, Optimizer & AI** | `group/2-backend-optimizer-ai` | `server.ts`, `api/*`, `backend/app/*`, `src/lib/api.ts`, `src/lib/prices.ts`, `src/lib/priceTiming.ts` |
| **Group 3 — Core Shopping UI** | `group/3-core-shopping-ui` | `src/App.tsx`, `src/styles/*`, `src/lib/retailerTokens.ts`, `src/components/{ProductCatalog,HeroPromos,SearchOmnibar,CartDrawer,InteractiveSpecialDeals,ShoppingListsManager,StatsDashboard,StapleTimingSection,PriceHistoryChart,MobileBottomNav,ReceiptModal,FulfillmentModal,NearbyStoresModal,PriceDiscrepancyReporter}.tsx` |
| **Group 4 — Mobile, Auth & Platform** | `group/4-mobile-auth-platform` | `android/*`, `ios/*`, `capacitor.config.*`, `src/components/{AuthenticationPage,SignInForm,SignUpForm,SignUpCarousel,BarcodeScanner,FirstTimeOnboardingModal,SettingsPage}.tsx`, `src/lib/{supabase,syncService,notificationService}.ts` |

### 6.2 Cross-Group Interface Contracts

Before merging Phase 3 & Phase 4 into `main`, align with partner groups on these lightweight contracts:

- **With Group 1 (`@Mat6577`, `@SelloAphanee`):** Add optional fields to `StorePrice` / `Product` in `src/types.ts`: `regularPrice?: number`, `promoEndsAt?: string`, `dietaryTags?: string[]`, and `lastUpdated?: string`. Group 3 UI will gracefully fall back when absent.
- **With Group 2 (`@NuttyHack`, `@lesego432`):** Confirm response schemas for `/api/ai/savings` (used by `AISavingsWizard`) and `/api/basket/optimize` (for server-computed split totals and dynamic house-brand swaps replacing `HOUSE_BRAND_SWAPS` in `CartDrawer.tsx`).
- **With Group 4 (`@Lwandiso1234`):** Coordinate Android hardware back-button integration with `react-router-dom`, safe-area CSS insets for Capacitor WebView, and where `FirstTimeOnboardingModal.tsx` triggers on first launch.

### 6.3 Recommended Merge Order into `main`

For each release cycle, merge into `main` in dependency order and ask downstream groups to rebase/pull `main`:

1. **Group 1 (`group/1-data-scrapers`)** — Schema & fresh catalog data first.
2. **Group 2 (`group/2-backend-optimizer-ai`)** — Backend APIs & AI/optimizer endpoints second.
3. **Group 3 (`group/3-core-shopping-ui`)** — UI consuming updated types and endpoints third.
4. **Group 4 (`group/4-mobile-auth-platform`)** — Auth polish, `npm run build && npx cap sync`, and Android/iOS build verification last.

---

## 7. Maintainer Pre-Merge & Release Checklist (`@Jackyphuti`)

Run this checklist on every Group 3 PR before merging into `main`:

- [ ] **Branch Synced:** `git pull origin main` completed with conflicts cleanly resolved.
- [ ] **Type Safety:** `npm run lint` (`tsc --noEmit`) passes with `0` errors.
- [ ] **Production Build:** `npm run build` compiles Vite bundle + Express `dist/server.cjs` with `0` errors.
- [ ] **Responsive Visual Pass:** Tested at **375px** (mobile), **768px** (tablet), and **1280px** (desktop) across Groceries, Specials, Shopping List, Inflation Index, Settings, CartDrawer, and Product Compare sheet.
- [ ] **Clean Code:** No leftover `console.log`, broken image placeholders, hardcoded mock dates, or native `alert()`/`confirm()` calls.
- [ ] **Cross-Platform Smoke Check (Pre-Release):** Coordinate `npm run android:sync` with Group 4 and verify Vercel preview deployment before tagging the release.
