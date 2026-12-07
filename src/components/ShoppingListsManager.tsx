import React, { useState, useEffect, useMemo } from 'react';
import {
  Plus,
  Trash2,
  ListPlus,
  ClipboardList,
  Check,
  CheckCircle2,
  Circle,
  AlertTriangle,
  ShoppingBag,
  RotateCcw
} from 'lucide-react';
import { toast } from 'sonner';
import { Product, BasketItem } from '../types';
import { STORES } from '../data/catalog';
import { supabase, isSupabaseConfigured } from '../lib/supabase';
import { RETAILER_THEMES } from '../lib/retailerTokens';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle
} from './ui/alert-dialog';

import {
  CHECKED_ITEMS_STORAGE_KEY,
  STARTER_TEMPLATES,
  type SavedList,
} from '../features/lists/templates';

interface ShoppingListsManagerProps {
  products: Product[];
  onAddToBasket: (productId: string) => void;
  currentBasket: BasketItem[];
}

export default function ShoppingListsManager({
  products,
  onAddToBasket,
  currentBasket
}: ShoppingListsManagerProps) {
  const [lists, setLists] = useState<SavedList[]>([]);
  const [selectedListId, setSelectedListId] = useState<string | null>(null);
  const [newListName, setNewListName] = useState('');
  const [newListBudget, setNewListBudget] = useState<number>(500);
  const [searchQuery, setSearchQuery] = useState('');
  const [inStoreMode, setInStoreMode] = useState(true);
  const [listToDelete, setListToDelete] = useState<{ id: string; name: string } | null>(null);

  const [checkedItems, setCheckedItems] = useState<Record<string, Record<string, boolean>>>(() => {
    try {
      const stored = localStorage.getItem(CHECKED_ITEMS_STORAGE_KEY);
      return stored ? JSON.parse(stored) : {};
    } catch {
      return {};
    }
  });

  // Persist checkoff state to localStorage
  useEffect(() => {
    try {
      localStorage.setItem(CHECKED_ITEMS_STORAGE_KEY, JSON.stringify(checkedItems));
    } catch {
      // Ignore storage quota errors
    }
  }, [checkedItems]);

  // Load lists on mount
  useEffect(() => {
    let isMounted = true;
    const saved = localStorage.getItem('sa_saved_shopping_lists');
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        setLists(parsed);
        if (parsed.length > 0) {
          setSelectedListId(parsed[0].id);
        }
      } catch (e) {
        console.error('Failed to parse saved lists:', e);
      }
    }

    if (!isSupabaseConfigured) return;

    supabase.auth
      .getSession()
      .then(({ data: { session } }) => {
        if (!isMounted || !session?.user?.id) return;
        supabase
          .from('shopping_lists')
          .select('*')
          .eq('user_id', session.user.id)
          .then(({ data, error }) => {
            if (!isMounted || error || !data || data.length === 0) return;
            const remoteLists: SavedList[] = data.map((d: any) => ({
              id: d.id,
              name: d.name,
              budget: d.budget || 500,
              items: d.items || [],
              createdAt: d.created_at
                ? d.created_at.split('T')[0]
                : new Date().toISOString().split('T')[0]
            }));
            setLists(remoteLists);
            setSelectedListId(remoteLists[0].id);
            localStorage.setItem('sa_saved_shopping_lists', JSON.stringify(remoteLists));
          });
      })
      .catch(() => {});

    return () => {
      isMounted = false;
    };
  }, []);

  const saveListsToStorage = (updatedLists: SavedList[]) => {
    setLists(updatedLists);
    try {
      localStorage.setItem('sa_saved_shopping_lists', JSON.stringify(updatedLists));
    } catch {}

    if (!isSupabaseConfigured) return;

    supabase.auth
      .getSession()
      .then(({ data: { session } }) => {
        if (!session?.user?.id) return;
        updatedLists.forEach(async (list) => {
          try {
            await supabase.from('shopping_lists').upsert({
              id: list.id.startsWith('list-') ? undefined : list.id,
              user_id: session.user.id,
              name: list.name,
              items: list.items,
              updated_at: new Date().toISOString()
            });
          } catch (e) {
            console.warn('Could not sync shopping list to Supabase:', e);
          }
        });
      })
      .catch(() => {});
  };

  const handleCreateList = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newListName.trim()) return;

    const newList: SavedList = {
      id: `list-${Date.now()}`,
      name: newListName.trim(),
      budget: Number(newListBudget) || 500,
      items: [],
      createdAt: new Date().toISOString().split('T')[0]
    };

    const updated = [...lists, newList];
    saveListsToStorage(updated);
    setSelectedListId(newList.id);
    setNewListName('');
    setNewListBudget(500);
    toast.success(`Created "${newList.name}"`);
  };

  const handleCreateFromTemplate = (tpl: (typeof STARTER_TEMPLATES)[0]) => {
    const templateItems: BasketItem[] = tpl.itemIds
      .filter(id => products.some(p => p.id === id))
      .map(productId => ({ productId, quantity: 1 }));

    const finalItems =
      templateItems.length > 0
        ? templateItems
        : products.slice(0, 4).map(p => ({ productId: p.id, quantity: 1 }));

    const newList: SavedList = {
      id: `list-${Date.now()}`,
      name: tpl.name,
      budget: tpl.budget,
      items: finalItems,
      createdAt: new Date().toISOString().split('T')[0]
    };

    const updated = [...lists, newList];
    saveListsToStorage(updated);
    setSelectedListId(newList.id);
    toast.success(`Created "${tpl.name}" list!`);
  };

  const confirmDeleteList = () => {
    if (!listToDelete) return;
    const { id, name } = listToDelete;
    const updated = lists.filter(list => list.id !== id);
    saveListsToStorage(updated);
    if (selectedListId === id) {
      setSelectedListId(updated.length > 0 ? updated[0].id : null);
    }
    setListToDelete(null);
    toast.success(`Deleted "${name}"`);
  };

  const activeList = lists.find(list => list.id === selectedListId);

  const handleAddProductToList = (productId: string) => {
    if (!selectedListId) return;

    const updated = lists.map(list => {
      if (list.id === selectedListId) {
        const existing = list.items.find(item => item.productId === productId);
        const newItems = existing
          ? list.items.map(item =>
              item.productId === productId ? { ...item, quantity: item.quantity + 1 } : item
            )
          : [...list.items, { productId, quantity: 1 }];
        return { ...list, items: newItems };
      }
      return list;
    });

    saveListsToStorage(updated);
  };

  const handleRemoveProductFromList = (productId: string) => {
    if (!selectedListId) return;

    const updated = lists.map(list => {
      if (list.id === selectedListId) {
        return {
          ...list,
          items: list.items.filter(item => item.productId !== productId)
        };
      }
      return list;
    });

    saveListsToStorage(updated);
  };

  const handleUpdateQuantityInList = (productId: string, delta: number) => {
    if (!selectedListId) return;

    const updated = lists.map(list => {
      if (list.id === selectedListId) {
        return {
          ...list,
          items: list.items.map(item => {
            if (item.productId === productId) {
              return { ...item, quantity: Math.max(1, item.quantity + delta) };
            }
            return item;
          })
        };
      }
      return list;
    });

    saveListsToStorage(updated);
  };

  const toggleCheckItem = (productId: string) => {
    if (!selectedListId) return;
    setCheckedItems(prev => {
      const listMap = prev[selectedListId] || {};
      return {
        ...prev,
        [selectedListId]: {
          ...listMap,
          [productId]: !listMap[productId]
        }
      };
    });
  };

  const resetCheckedForActiveList = () => {
    if (!selectedListId) return;
    setCheckedItems(prev => ({ ...prev, [selectedListId]: {} }));
    toast.info('Cleared in-store checkmarks');
  };

  const handleImportCurrentBasket = () => {
    if (currentBasket.length === 0) {
      toast.info('Your basket is empty. Add groceries from the catalog first.');
      return;
    }

    const name = `Basket Import - ${new Date().toLocaleDateString('en-ZA')}`;
    const newList: SavedList = {
      id: `list-${Date.now()}`,
      name,
      budget: 800,
      items: [...currentBasket],
      createdAt: new Date().toISOString().split('T')[0]
    };

    const updated = [...lists, newList];
    saveListsToStorage(updated);
    setSelectedListId(newList.id);
    toast.success('Imported current basket into a new list');
  };

  const handleLoadListIntoBasket = () => {
    if (!activeList || activeList.items.length === 0) return;

    activeList.items.forEach(item => {
      for (let i = 0; i < item.quantity; i++) {
        onAddToBasket(item.productId);
      }
    });

    toast.success(`Loaded ${activeList.items.length} items from "${activeList.name}" into your basket`);
  };

  // Calculate prices per store for the selected list
  const totals = useMemo(() => {
    if (!activeList || activeList.items.length === 0) return [];

    return STORES.map(store => {
      let total = 0;
      let missingItemsCount = 0;

      activeList.items.forEach(item => {
        const prod = products.find(p => p.id === item.productId);
        if (prod) {
          const storePrice = prod.prices.find(p => p.storeId === store.id);
          if (storePrice && storePrice.inStock && storePrice.price > 0) {
            total += storePrice.price * item.quantity;
          } else {
            const genericPrice = prod.prices[0]?.price || 30;
            total += genericPrice * item.quantity;
            missingItemsCount++;
          }
        }
      });

      return {
        storeId: store.id,
        storeName: RETAILER_THEMES[store.id]?.name || store.name,
        total,
        missingItemsCount
      };
    }).sort((a, b) => a.total - b.total);
  }, [activeList, products]);

  const cheapestStore = totals[0];
  const mostExpensiveStore = totals[totals.length - 1];
  const maxSavings =
    cheapestStore && mostExpensiveStore ? mostExpensiveStore.total - cheapestStore.total : 0;

  // Color-coded budget progress bar (Emerald <80%, Amber 80-100%, Rose >100%)
  const budgetUsedPct =
    activeList && activeList.budget > 0 && cheapestStore
      ? (cheapestStore.total / activeList.budget) * 100
      : 0;
  const budgetBarColor =
    budgetUsedPct > 100
      ? 'bg-rose-500'
      : budgetUsedPct >= 80
      ? 'bg-amber-400'
      : 'bg-emerald-500';
  const budgetTextColor =
    budgetUsedPct > 100
      ? 'text-rose-400'
      : budgetUsedPct >= 80
      ? 'text-amber-300'
      : 'text-emerald-400';

  // In-Store Checkoff sorting: checked items move to bottom when inStoreMode is enabled
  const orderedActiveItems = useMemo(() => {
    if (!activeList) return [];
    const listChecks = checkedItems[activeList.id] || {};
    if (!inStoreMode) return activeList.items;
    return [...activeList.items].sort((a, b) => {
      const aChecked = Boolean(listChecks[a.productId]);
      const bChecked = Boolean(listChecks[b.productId]);
      if (aChecked === bChecked) return 0;
      return aChecked ? 1 : -1;
    });
  }, [activeList, checkedItems, inStoreMode]);

  const checkedCount = activeList
    ? activeList.items.filter(item => Boolean(checkedItems[activeList.id]?.[item.productId])).length
    : 0;

  const suggestedProducts = useMemo(() => {
    return products
      .filter(p => {
        if (searchQuery === '') return p.isPopular;
        return (
          p.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
          p.category.toLowerCase().includes(searchQuery.toLowerCase())
        );
      })
      .slice(0, 5);
  }, [products, searchQuery]);

  return (
    <div className="space-y-6 text-left font-sans">
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 pb-5 border-b border-[var(--border-subtle)]">
        <div>
          <h2 className="text-2xl font-black text-[var(--text-primary)] font-display uppercase tracking-tight">
            My Shopping Lists
          </h2>
          <p className="text-xs text-[var(--text-secondary)] font-medium mt-1">
            Plan staple lists, monitor budgets in real time, and check off items in-store
          </p>
        </div>

        <div className="flex flex-col sm:items-end gap-1.5">
          <button
            type="button"
            onClick={handleImportCurrentBasket}
            disabled={currentBasket.length === 0}
            className={`min-h-[40px] inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-bold transition-all shadow-xs ${
              currentBasket.length === 0
                ? 'bg-[var(--surface-muted)] text-[var(--text-secondary)] border border-[var(--border-subtle)] cursor-not-allowed'
                : 'bg-[#FFE600] border border-yellow-400 text-black hover:bg-yellow-400 cursor-pointer active:scale-95'
            }`}
          >
            <ListPlus className="w-4 h-4" />
            <span>Import Live Basket</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left Sidebar */}
        <div className="lg:col-span-4 space-y-5">
          <div className="bg-[var(--surface-elevated)] border border-[var(--border-subtle)] rounded-xl p-4 sm:p-5 space-y-3.5 shadow-2xs">
            <span className="text-xs font-extrabold text-[var(--text-primary)] uppercase tracking-wider block">
              Saved Shopping Lists ({lists.length})
            </span>

            <div className="space-y-2 max-h-[240px] overflow-y-auto pr-1 no-scrollbar">
              {lists.map(list => {
                const isActive = list.id === selectedListId;
                return (
                  <div
                    key={list.id}
                    onClick={() => setSelectedListId(list.id)}
                    className={`p-3 rounded-xl border transition-all cursor-pointer flex items-center justify-between group ${
                      isActive
                        ? 'bg-[#FFE600]/20 border-yellow-400 ring-1 ring-yellow-400/40'
                        : 'bg-[var(--surface-studio)] hover:bg-[var(--surface-muted)] border-[var(--border-subtle)]'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <ClipboardList className={`w-4 h-4 shrink-0 ${isActive ? 'text-[var(--text-primary)]' : 'text-[var(--text-secondary)]'}`} />
                      <div className="text-left leading-none min-w-0">
                        <span className="text-xs font-bold text-[var(--text-primary)] block truncate">
                          {list.name}
                        </span>
                        <span className="text-[10.5px] text-[var(--text-secondary)] font-semibold block mt-1 tabular-nums">
                          {list.items.length} items • Budget: R{list.budget}
                        </span>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setListToDelete({ id: list.id, name: list.name });
                      }}
                      className="p-2 rounded-md text-[var(--text-secondary)] hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer shrink-0"
                      aria-label={`Delete ${list.name}`}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                );
              })}

              {lists.length === 0 && (
                <div className="text-center py-6 border border-dashed border-[var(--border-strong)] rounded-lg bg-[var(--surface-studio)]">
                  <span className="text-xs text-[var(--text-secondary)] font-semibold">
                    No saved lists yet. Create one or pick a starter template!
                  </span>
                </div>
              )}
            </div>
          </div>

          {/* Starter Templates */}
          <div className="bg-[var(--surface-elevated)] border border-[var(--border-subtle)] rounded-xl p-4 space-y-2.5 shadow-2xs">
            <span className="text-xs font-extrabold text-[var(--text-primary)] uppercase tracking-wider block">
              Starter Templates
            </span>
            <div className="space-y-1.5">
              {STARTER_TEMPLATES.map((tpl) => (
                <button
                  key={tpl.name}
                  type="button"
                  onClick={() => handleCreateFromTemplate(tpl)}
                  className="w-full min-h-[44px] text-left px-3 py-2 rounded-lg border border-[var(--border-subtle)] hover:border-[var(--border-strong)] bg-[var(--surface-studio)] hover:bg-[var(--surface-muted)] flex items-center justify-between transition-colors group cursor-pointer"
                >
                  <div className="min-w-0 pr-2">
                    <span className="text-xs font-bold text-[var(--text-primary)] block group-hover:text-black truncate">
                      {tpl.name}
                    </span>
                    <span className="text-[10px] text-[var(--text-secondary)] block tabular-nums">
                      Budget: R{tpl.budget}
                    </span>
                  </div>
                  <Plus className="w-4 h-4 text-[var(--text-secondary)] group-hover:text-black shrink-0" />
                </button>
              ))}
            </div>
          </div>

          {/* Create New List */}
          <div className="bg-[var(--surface-elevated)] border border-[var(--border-subtle)] rounded-xl p-4 sm:p-5 space-y-4 shadow-2xs">
            <span className="text-xs font-extrabold text-[var(--text-primary)] uppercase tracking-wider block">
              New Shopping List
            </span>

            <form onSubmit={handleCreateList} className="space-y-3.5">
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-[var(--text-secondary)] block">List Name</label>
                <input
                  type="text"
                  placeholder="e.g. Monthly Pantry Staples"
                  value={newListName}
                  onChange={e => setNewListName(e.target.value)}
                  className="w-full min-h-[44px] px-3 py-2 bg-[var(--surface-elevated)] rounded-xl border border-[var(--border-strong)] focus:outline-none focus:border-slate-900 text-base sm:text-sm font-medium text-[var(--text-primary)]"
                  required
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-[var(--text-secondary)] block">
                  Allocated Budget (ZAR)
                </label>
                <input
                  type="number"
                  placeholder="e.g. 500"
                  value={newListBudget}
                  onChange={e => setNewListBudget(Number(e.target.value))}
                  className="w-full min-h-[44px] px-3 py-2 bg-[var(--surface-elevated)] rounded-xl border border-[var(--border-strong)] focus:outline-none focus:border-slate-900 text-base sm:text-sm font-medium text-[var(--text-primary)] tabular-nums"
                  min="50"
                  max="20000"
                  required
                />
              </div>

              <button
                type="submit"
                disabled={!newListName.trim()}
                className={`w-full min-h-[44px] py-2.5 transition-all active:scale-[0.99] rounded-xl text-xs font-bold ${
                  !newListName.trim()
                    ? 'bg-[var(--surface-muted)] text-[var(--text-secondary)] border border-[var(--border-subtle)] cursor-not-allowed'
                    : 'bg-slate-950 text-white hover:bg-[#FFE600] hover:text-black cursor-pointer'
                }`}
              >
                Create New List
              </button>
            </form>
          </div>
        </div>

        {/* Right Side: Active List Workspace */}
        <div className="lg:col-span-8 space-y-6">
          {activeList ? (
            <div className="space-y-5">
              {/* Header + Budget Progress Bar */}
              <div className="bg-slate-950 text-white rounded-2xl p-5 sm:p-6 shadow-sm space-y-4 relative overflow-hidden border border-slate-800">
                <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h3 className="text-xl font-black font-display uppercase tracking-tight text-white">
                        {activeList.name}
                      </h3>
                      <span className="bg-[#FFE600] text-black text-[9.5px] font-black px-2 py-0.5 rounded uppercase tracking-wider">
                        Active
                      </span>
                    </div>
                    <span className="text-xs text-[var(--text-secondary)] font-medium block">
                      Created on {activeList.createdAt}
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={handleLoadListIntoBasket}
                    disabled={activeList.items.length === 0}
                    className="min-h-[40px] px-4 py-2 bg-[#FFE600] hover:bg-yellow-400 text-black text-xs font-black rounded-lg transition-all cursor-pointer inline-flex items-center gap-1.5 disabled:opacity-40 disabled:cursor-not-allowed shadow-xs"
                  >
                    <ShoppingBag className="w-3.5 h-3.5" />
                    <span>Load List into Basket</span>
                  </button>
                </div>

                {/* Color-Coded Budget Progress Bar */}
                <div className="space-y-1.5 pt-2 border-t border-slate-800">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-[var(--text-secondary)] font-semibold">Budget Utilization</span>
                    <span className={`font-black tabular-nums ${budgetTextColor}`}>
                      R{cheapestStore ? cheapestStore.total.toFixed(2) : '0.00'} / R{activeList.budget}{' '}
                      ({Math.round(budgetUsedPct)}%)
                    </span>
                  </div>
                  <div className="w-full h-2.5 bg-slate-800 rounded-full overflow-hidden">
                    <div
                      className={`h-full transition-all duration-300 rounded-full ${budgetBarColor}`}
                      style={{ width: `${Math.min(100, Math.max(0, budgetUsedPct))}%` }}
                    />
                  </div>
                  <div className="flex items-center justify-between text-[10px] text-[var(--text-secondary)] font-medium">
                    <span>Emerald &lt;80% · Amber 80–100% · Rose &gt;100%</span>
                    {cheapestStore && cheapestStore.total <= activeList.budget && (
                      <span className="text-emerald-400 font-bold tabular-nums">
                        R{(activeList.budget - cheapestStore.total).toFixed(2)} remaining
                      </span>
                    )}
                  </div>
                </div>

                {/* KPI Metrics */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2">
                  <div className="bg-slate-900 border border-slate-800 rounded-xl p-3">
                    <span className="text-[9.5px] text-[var(--text-secondary)] font-bold block uppercase tracking-wider">
                      Budget Limit
                    </span>
                    <span className="text-sm font-black text-slate-100 block mt-1 tabular-nums">
                      R{activeList.budget}
                    </span>
                  </div>

                  <div className="bg-slate-900 border border-slate-800 rounded-xl p-3">
                    <span className="text-[9.5px] text-[var(--text-secondary)] font-bold block uppercase tracking-wider">
                      Cheapest Store
                    </span>
                    <span className="text-sm font-black text-[#FFE600] block mt-1 truncate">
                      {cheapestStore ? cheapestStore.storeName : 'N/A'}
                    </span>
                  </div>

                  <div className="bg-slate-900 border border-slate-800 rounded-xl p-3">
                    <span className="text-[9.5px] text-[var(--text-secondary)] font-bold block uppercase tracking-wider">
                      Estimated Total
                    </span>
                    <span className="text-sm font-black text-slate-100 block mt-1 tabular-nums">
                      {cheapestStore ? `R${cheapestStore.total.toFixed(2)}` : 'R0.00'}
                    </span>
                  </div>

                  <div className="bg-slate-900 border border-slate-800 rounded-xl p-3">
                    <span className="text-[9.5px] text-[var(--text-secondary)] font-bold block uppercase tracking-wider">
                      Max Spread
                    </span>
                    <span className="text-sm font-black text-emerald-400 block mt-1 tabular-nums">
                      R{maxSavings.toFixed(2)}
                    </span>
                  </div>
                </div>

                {cheapestStore && cheapestStore.total > activeList.budget && (
                  <div className="bg-rose-500/15 border border-rose-500/30 text-rose-200 text-xs p-3 rounded-xl flex items-center gap-2 font-semibold">
                    <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
                    <span className="tabular-nums">
                      Cheapest total (R{cheapestStore.total.toFixed(2)}) is R
                      {(cheapestStore.total - activeList.budget).toFixed(2)} over your R{activeList.budget} budget.
                    </span>
                  </div>
                )}
              </div>

              {/* In-Store Checkoff Items Panel */}
              <div className="bg-[var(--surface-elevated)] border border-[var(--border-subtle)] rounded-xl p-5 shadow-2xs space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[var(--border-subtle)]">
                  <div>
                    <span className="text-xs font-extrabold uppercase tracking-wider text-[var(--text-primary)] block">
                      List Items ({activeList.items.length})
                    </span>
                    <span className="text-[11px] text-[var(--text-secondary)] font-medium tabular-nums">
                      {checkedCount} of {activeList.items.length} collected in-store
                    </span>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setInStoreMode(!inStoreMode)}
                      className={`min-h-[34px] px-3 py-1 rounded-full text-[11px] font-bold border transition-all cursor-pointer ${
                        inStoreMode
                          ? 'bg-emerald-700 text-white border-emerald-700'
                          : 'bg-[var(--surface-studio)] text-[var(--text-secondary)] border-[var(--border-subtle)]'
                      }`}
                    >
                      {inStoreMode ? 'In-Store Sort: Checked Bottom' : 'Default Order'}
                    </button>

                    {checkedCount > 0 && (
                      <button
                        type="button"
                        onClick={resetCheckedForActiveList}
                        className="min-h-[34px] px-2.5 py-1 rounded-full text-[11px] font-bold text-[var(--text-secondary)] hover:text-[var(--text-primary)] bg-[var(--surface-muted)] hover:bg-[var(--border-subtle)] inline-flex items-center gap-1 cursor-pointer"
                      >
                        <RotateCcw className="w-3 h-3" />
                        <span>Reset</span>
                      </button>
                    )}
                  </div>
                </div>

                <div className="space-y-2">
                  {orderedActiveItems.map(item => {
                    const prod = products.find(p => p.id === item.productId);
                    if (!prod) return null;
                    const isChecked = Boolean(checkedItems[selectedListId!]?.[item.productId]);

                    return (
                      <div
                        key={item.productId}
                        className={`flex items-center justify-between gap-3 border rounded-xl transition-all ${
                          isChecked
                            ? 'px-3 py-2 bg-[var(--surface-studio)] border-[var(--border-subtle)] opacity-65'
                            : 'p-3 bg-[var(--surface-elevated)] border-[var(--border-subtle)] hover:border-[var(--border-strong)]'
                        }`}
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <button
                            type="button"
                            onClick={() => toggleCheckItem(item.productId)}
                            className="p-1 text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors cursor-pointer shrink-0"
                            aria-label={isChecked ? `Uncheck ${prod.name}` : `Check off ${prod.name}`}
                          >
                            {isChecked ? (
                              <CheckCircle2 className="w-5 h-5 text-emerald-600 fill-emerald-100" />
                            ) : (
                              <Circle className="w-5 h-5 text-slate-300" />
                            )}
                          </button>

                          {!isChecked && (
                            <img
                              src={prod.imageUrl}
                              alt={prod.name}
                              className="w-10 h-10 object-contain rounded-lg bg-[var(--surface-studio)] border border-[var(--border-subtle)] p-1 shrink-0"
                            />
                          )}

                          <div className="text-left min-w-0">
                            <span
                              className={`text-xs font-bold block truncate ${
                                isChecked ? 'line-through text-[var(--text-secondary)]' : 'text-[var(--text-primary)]'
                              }`}
                            >
                              {prod.name}
                            </span>
                            {!isChecked && (
                              <span className="text-[10px] text-[var(--text-secondary)] font-semibold">
                                {prod.unit} • {prod.category}
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <div className="flex items-center gap-1 bg-[var(--surface-muted)] rounded-lg p-0.5 border border-[var(--border-subtle)]">
                            <button
                              type="button"
                              onClick={() => handleUpdateQuantityInList(item.productId, -1)}
                              className="w-7 h-7 rounded-md bg-[var(--surface-elevated)] flex items-center justify-center text-xs font-black shadow-2xs hover:bg-[var(--surface-studio)] cursor-pointer"
                              aria-label="Decrease quantity"
                            >
                              -
                            </button>
                            <span className="w-6 text-center text-xs font-black text-[var(--text-primary)] tabular-nums">
                              {item.quantity}
                            </span>
                            <button
                              type="button"
                              onClick={() => handleUpdateQuantityInList(item.productId, 1)}
                              className="w-7 h-7 rounded-md bg-[var(--surface-elevated)] flex items-center justify-center text-xs font-black shadow-2xs hover:bg-[var(--surface-studio)] cursor-pointer"
                              aria-label="Increase quantity"
                            >
                              +
                            </button>
                          </div>

                          <button
                            type="button"
                            onClick={() => handleRemoveProductFromList(item.productId)}
                            className="p-2 text-[var(--text-secondary)] hover:text-rose-600 hover:bg-rose-50 rounded-lg cursor-pointer"
                            aria-label={`Remove ${prod.name}`}
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    );
                  })}

                  {activeList.items.length === 0 && (
                    <div className="text-center py-10 border-2 border-dashed border-[var(--border-subtle)] rounded-xl space-y-2">
                      <ClipboardList className="w-8 h-8 text-slate-300 mx-auto" />
                      <div className="text-xs text-[var(--text-secondary)] font-bold uppercase tracking-wider">
                        Your list is empty
                      </div>
                      <p className="text-[11px] text-[var(--text-secondary)] max-w-sm mx-auto">
                        Add items quickly below to compare supermarket totals.
                      </p>
                    </div>
                  )}
                </div>
              </div>

              {/* Quick Item Search and Compiler */}
              <div className="bg-[var(--surface-elevated)] border border-[var(--border-subtle)] rounded-xl p-5 shadow-2xs space-y-3.5">
                <span className="text-xs font-extrabold uppercase tracking-wider text-[var(--text-primary)] block">
                  Quick Add to List
                </span>

                <input
                  type="text"
                  placeholder="Search SA grocery catalog (e.g. coffee, milk, sugar)..."
                  value={searchQuery}
                  onChange={e => setSearchQuery(e.target.value)}
                  className="w-full px-3.5 py-2.5 bg-[var(--surface-studio)] border border-[var(--border-subtle)] rounded-lg focus:outline-none focus:border-slate-950 focus:bg-[var(--surface-elevated)] text-xs font-semibold"
                />

                <div className="space-y-1.5">
                  {suggestedProducts.map(prod => {
                    const isAlreadyIn = activeList.items.some(item => item.productId === prod.id);
                    return (
                      <div
                        key={prod.id}
                        className="flex items-center justify-between p-2.5 border border-[var(--border-subtle)] hover:border-[var(--border-subtle)] rounded-xl transition-all gap-2"
                      >
                        <div className="flex items-center gap-2.5 text-left min-w-0">
                          <img
                            src={prod.imageUrl}
                            alt={prod.name}
                            className="w-8 h-8 object-contain rounded bg-[var(--surface-studio)] border border-[var(--border-subtle)] p-0.5 shrink-0"
                          />
                          <div className="min-w-0">
                            <span className="text-xs font-bold text-[var(--text-primary)] block leading-tight truncate">
                              {prod.name}
                            </span>
                            <span className="text-[10px] text-[var(--text-secondary)] font-semibold block mt-0.5">
                              {prod.unit} • {prod.category}
                            </span>
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => {
                            handleAddProductToList(prod.id);
                            toast.success(`Added ${prod.name} to "${activeList.name}"`);
                          }}
                          className="min-h-[34px] flex items-center gap-1 text-[10.5px] font-black uppercase bg-[#FFE600] hover:bg-yellow-400 text-black px-3 py-1.5 rounded-lg border border-yellow-400 transition-all cursor-pointer shrink-0"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>{isAlreadyIn ? 'Add +1' : 'Add'}</span>
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Comparative Multi-Store Totals */}
              {activeList.items.length > 0 && (
                <div className="bg-[var(--surface-elevated)] border border-[var(--border-subtle)] rounded-xl p-5 shadow-2xs space-y-3.5">
                  <span className="text-xs font-extrabold uppercase tracking-wider text-[var(--text-primary)] block">
                    7-Supermarket List Comparison
                  </span>

                  <div className="space-y-2">
                    {totals.map((t, idx) => {
                      const isCheapest = idx === 0;
                      const theme = RETAILER_THEMES[t.storeId];
                      const percentAboveCheapest =
                        isCheapest || !cheapestStore?.total
                          ? 0
                          : ((t.total - cheapestStore.total) / cheapestStore.total) * 100;

                      return (
                        <div
                          key={t.storeId}
                          className={`flex items-center justify-between p-3 border rounded-xl transition-all ${
                            isCheapest
                              ? 'bg-emerald-50/60 border-emerald-300'
                              : 'bg-[var(--surface-elevated)] border-[var(--border-subtle)]'
                          }`}
                        >
                          <div className="flex items-center gap-2.5">
                            <span
                              className={`w-6 h-6 rounded-md flex items-center justify-center font-black text-[11px] ${
                                isCheapest
                                  ? 'bg-emerald-700 text-white'
                                  : 'bg-[var(--surface-muted)] text-[var(--text-secondary)]'
                              }`}
                            >
                              #{idx + 1}
                            </span>

                            <div>
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <span
                                  className={`text-[10px] font-bold px-2 py-0.5 rounded uppercase ${theme?.badgeBg} ${theme?.badgeText}`}
                                >
                                  {theme?.shortName || t.storeName}
                                </span>
                                {isCheapest && (
                                  <span className="text-[9.5px] font-extrabold text-emerald-800 uppercase">
                                    Cheapest
                                  </span>
                                )}
                              </div>
                              <span className="text-[10px] text-[var(--text-secondary)] font-medium block mt-0.5">
                                {t.missingItemsCount > 0
                                  ? `Estimated (${t.missingItemsCount} OOS)`
                                  : '100% In-Stock'}
                              </span>
                            </div>
                          </div>

                          <div className="text-right">
                            <span
                              className={`text-sm font-black block tabular-nums ${
                                isCheapest ? 'text-emerald-700' : 'text-[var(--text-primary)]'
                              }`}
                            >
                              R{t.total.toFixed(2)}
                            </span>
                            {!isCheapest && (
                              <span className="text-[10px] text-rose-600 font-bold block tabular-nums">
                                +{percentAboveCheapest.toFixed(1)}%
                              </span>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="bg-[var(--surface-elevated)] border border-[var(--border-subtle)] rounded-xl p-8 sm:p-10 text-center space-y-6 shadow-2xs">
              <div className="w-12 h-12 rounded-full bg-[var(--surface-muted)] flex items-center justify-center mx-auto text-[var(--text-secondary)]">
                <ClipboardList className="w-6 h-6" />
              </div>
              <div className="space-y-1.5">
                <h3 className="text-base sm:text-lg font-bold text-[var(--text-primary)]">
                  Select a list or pick a template below to compare basket prices
                </h3>
                <p className="text-xs text-[var(--text-secondary)] max-w-md mx-auto leading-relaxed">
                  Plan your multi-supermarket shop with starter templates or import your live basket.
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5 pt-2 text-left">
                {STARTER_TEMPLATES.map((tpl) => (
                  <button
                    key={tpl.name}
                    type="button"
                    onClick={() => handleCreateFromTemplate(tpl)}
                    className="p-4 rounded-xl border border-[var(--border-subtle)] hover:border-slate-400 bg-[var(--surface-studio)] hover:bg-[var(--surface-elevated)] transition-all cursor-pointer flex flex-col justify-between gap-3"
                  >
                    <div>
                      <span className="text-xs font-extrabold text-[var(--text-primary)] block">
                        {tpl.name}
                      </span>
                      <p className="text-[11px] text-[var(--text-secondary)] mt-1 leading-snug">
                        {tpl.description}
                      </p>
                    </div>
                    <span className="text-[11px] font-bold text-emerald-700 tabular-nums">
                      Budget: R{tpl.budget} →
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Radix AlertDialog replacing window.confirm() */}
      <AlertDialog
        open={Boolean(listToDelete)}
        onOpenChange={(open) => {
          if (!open) setListToDelete(null);
        }}
      >
        <AlertDialogContent className="bg-[var(--surface-elevated)] border-[var(--border-subtle)] text-[var(--text-primary)]">
          <AlertDialogHeader>
            <AlertDialogTitle className="font-display font-black uppercase text-[var(--text-primary)]">
              Delete Shopping List?
            </AlertDialogTitle>
            <AlertDialogDescription className="text-[var(--text-secondary)] text-xs">
              Are you sure you want to permanently delete{' '}
              <strong className="text-[var(--text-primary)]">"{listToDelete?.name}"</strong>? This action cannot
              be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="cursor-pointer">Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={confirmDeleteList}
              className="bg-rose-600 hover:bg-rose-700 text-white cursor-pointer"
            >
              Delete List
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
