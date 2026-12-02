import { useCallback, useEffect, useRef, useState } from 'react';
import { Package, Plus } from 'lucide-react';
import { toast } from 'sonner';
import GearDrawer from '@/components/gear/GearDrawer';
import GearTable from '@/components/gear/GearTable';
import { gearErrorMessage, listGear, reorderGear, setGearActive } from '@/components/gear/gear-api';
import { applyOrder, reorderedIds, upsertItem, type AdminGearItem } from '@/components/gear/gear-model';

/** `version` changes when the item is reloaded, which remounts the drawer on the fresh copy. */
type DrawerState = { mode: 'new' } | { mode: 'edit'; id: string; version: number };

export default function Gear() {
  const [items, setItems] = useState<AdminGearItem[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [drawer, setDrawer] = useState<DrawerState | null>(null);
  const [togglingIds, setTogglingIds] = useState<string[]>([]);
  const [reordering, setReordering] = useState(false);
  const [status, setStatus] = useState('');

  // Handlers run long after the render that created them; they must read the latest list.
  const latest = useRef<AdminGearItem[] | null>(items);
  latest.current = items;

  const load = useCallback(async () => {
    try {
      setItems(await listGear());
      setLoadError(null);
    } catch (error) {
      setLoadError(gearErrorMessage(error));
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  function handleSaved(saved: AdminGearItem, created: boolean) {
    setItems((current) => upsertItem(current ?? [], saved));
    // A new item stays open: its photo can only be uploaded now that it exists.
    if (created) setDrawer({ mode: 'edit', id: saved.id, version: 0 });
  }

  async function handleReload() {
    const fresh = await listGear();
    setItems(fresh);
    setDrawer((current) => {
      if (current?.mode !== 'edit') return current;
      if (!fresh.some((item) => item.id === current.id)) {
        toast.error('That item no longer exists.');
        return null;
      }
      return { ...current, version: current.version + 1 };
    });
  }

  async function handleToggleActive(item: AdminGearItem, active: boolean) {
    setTogglingIds((current) => [...current, item.id]);
    try {
      const saved = await setGearActive(item.id, active);
      setItems((current) => upsertItem(current ?? [], saved));
      setStatus(`${saved.nameEn} is now ${saved.active ? 'active' : 'inactive'}.`);
      toast.success(saved.active ? `${saved.nameEn} is on the marketplace` : `${saved.nameEn} is hidden`);
    } catch (error) {
      toast.error(gearErrorMessage(error));
    } finally {
      setTogglingIds((current) => current.filter((id) => id !== item.id));
    }
  }

  async function handleMove(activeId: string, overId: string) {
    const before = latest.current;
    if (!before || reordering) return;
    const ids = reorderedIds(before.map((item) => item.id), activeId, overId);
    setItems(applyOrder(before, ids));
    setReordering(true);
    try {
      setItems(await reorderGear(ids));
      const moved = before.find((item) => item.id === activeId);
      setStatus(`${moved?.nameEn ?? 'Item'} moved to position ${ids.indexOf(activeId) + 1}.`);
    } catch (error) {
      setItems(before);
      toast.error(`Could not save the new order. ${gearErrorMessage(error)}`);
      // The list may have changed under us (an item added elsewhere): show the real one.
      void load();
    } finally {
      setReordering(false);
    }
  }

  const editing = drawer?.mode === 'edit' ? (items?.find((item) => item.id === drawer.id) ?? null) : null;
  const activeCount = items?.filter((item) => item.active).length ?? 0;

  return (
    <section>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Gear</h1>
          <p className="mt-2 text-muted">
            The items on the marketplace. Switch an item off to hide it; drag the grip to change the order.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setDrawer({ mode: 'new' })}
          className="inline-flex items-center gap-2 rounded-md bg-blue px-4 py-2 text-sm font-medium text-white hover:opacity-90"
        >
          <Plus size={17} aria-hidden="true" /> New item
        </button>
      </div>

      {items && items.length > 0 && (
        <p className="mt-5 text-sm text-muted">
          {items.length} {items.length === 1 ? 'item' : 'items'} · {activeCount} active
        </p>
      )}
      <p role="status" aria-live="polite" className="sr-only">
        {status}
      </p>

      <div className="mt-3 overflow-x-auto rounded-lg border border-line bg-white">
        {loadError ? (
          <div className="p-6 text-sm" role="alert">
            <p className="text-red-800">{loadError}</p>
            <button type="button" onClick={() => void load()} className="mt-3 text-blue underline">
              Try again
            </button>
          </div>
        ) : !items ? (
          <p className="p-6 text-sm text-muted">Loading gear…</p>
        ) : items.length === 0 ? (
          <div className="flex flex-col items-center px-6 py-14 text-center">
            <span className="rounded-full bg-paper p-4 text-muted">
              <Package size={26} aria-hidden="true" />
            </span>
            <h2 className="mt-4 text-lg font-semibold">No gear yet</h2>
            <p className="mt-2 max-w-md text-sm leading-6 text-muted">
              Add an item and it appears here. A new item stays hidden until it has a photo and you switch it on.
            </p>
            <button
              type="button"
              onClick={() => setDrawer({ mode: 'new' })}
              className="mt-5 rounded-md bg-blue px-4 py-2 text-sm font-medium text-white hover:opacity-90"
            >
              Add the first item
            </button>
          </div>
        ) : (
          <GearTable
            items={items}
            sortable={!reordering}
            togglingIds={togglingIds}
            onEdit={(item) => setDrawer({ mode: 'edit', id: item.id, version: 0 })}
            onToggleActive={(item, active) => void handleToggleActive(item, active)}
            onMove={(activeId, overId) => void handleMove(activeId, overId)}
          />
        )}
      </div>

      {drawer?.mode === 'new' && (
        <GearDrawer
          key="new"
          item={null}
          onClose={() => setDrawer(null)}
          onSaved={handleSaved}
          onReload={handleReload}
          onToggleActive={handleToggleActive}
        />
      )}
      {drawer?.mode === 'edit' && editing && (
        <GearDrawer
          key={`${drawer.id}:${drawer.version}`}
          item={editing}
          onClose={() => setDrawer(null)}
          onSaved={handleSaved}
          onReload={handleReload}
          onToggleActive={handleToggleActive}
        />
      )}
    </section>
  );
}
