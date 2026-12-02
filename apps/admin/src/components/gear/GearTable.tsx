import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core';
import { SortableContext, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { GripVertical, ImageOff } from 'lucide-react';
import Switch from './Switch';
import { formatPrice, tagSummary, type AdminGearItem } from './gear-model';

type GearTableProps = {
  items: AdminGearItem[];
  /** False while a reorder is being saved: the grips do nothing then. */
  sortable: boolean;
  /** Ids with a toggle request in flight. */
  togglingIds: readonly string[];
  onEdit: (item: AdminGearItem) => void;
  onToggleActive: (item: AdminGearItem, active: boolean) => void;
  onMove: (activeId: string, overId: string) => void;
};

type RowProps = Pick<GearTableProps, 'sortable' | 'onEdit' | 'onToggleActive'> & {
  item: AdminGearItem;
  index: number;
  toggling: boolean;
};

function GearRow({ item, index, sortable, toggling, onEdit, onToggleActive }: RowProps) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({
    id: item.id,
    disabled: !sortable,
  });
  const tags = tagSummary(item);
  const noPhoto = item.photoUrl === '';

  return (
    <tr
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={`border-t border-line bg-white ${item.active ? '' : 'text-muted'} ${isDragging ? 'relative z-10 shadow-lg' : ''}`}
    >
      <td className="w-10 px-2 py-2">
        <button
          type="button"
          ref={setActivatorNodeRef}
          disabled={!sortable}
          aria-label={`Reorder ${item.nameEn}, position ${index + 1}. Press space, then use the arrow keys.`}
          className="inline-flex size-8 cursor-grab touch-none items-center justify-center rounded-md text-muted hover:bg-paper hover:text-ink disabled:cursor-not-allowed disabled:opacity-40"
          {...attributes}
          {...listeners}
        >
          <GripVertical size={16} aria-hidden="true" />
        </button>
      </td>
      <td className="w-16 px-2 py-2">
        {noPhoto ? (
          <span
            role="img"
            aria-label="No photo yet"
            className="flex size-12 items-center justify-center rounded-md bg-paper text-muted"
          >
            <ImageOff size={18} aria-hidden="true" />
          </span>
        ) : (
          <img
            src={item.photoUrl}
            alt=""
            loading="lazy"
            draggable={false}
            className={`size-12 rounded-md object-cover ${item.active ? '' : 'opacity-50'}`}
          />
        )}
      </td>
      <td className="px-3 py-2">
        <button
          type="button"
          onClick={() => onEdit(item)}
          className={`text-left font-medium underline-offset-2 hover:underline focus-visible:underline ${item.active ? 'text-ink' : 'text-muted'}`}
        >
          {item.nameEn}
        </button>
        <p className="text-xs text-muted">{item.id}</p>
      </td>
      <td className="px-3 py-2 whitespace-nowrap tabular-nums">{formatPrice(item.priceCents)}</td>
      <td className="px-3 py-2">
        {tags.length > 0 && (
          <ul className="flex flex-wrap gap-1" aria-label={`Tags of ${item.nameEn}`}>
            {tags.map((tag) => (
              <li
                key={tag}
                className={`rounded-full px-2 py-0.5 text-xs ${
                  tag === 'Merch'
                    ? 'bg-violet-100 text-violet-900'
                    : tag === 'Essential'
                      ? 'bg-amber-100 text-amber-900'
                      : 'bg-paper text-muted'
                }`}
              >
                {tag}
              </li>
            ))}
          </ul>
        )}
        {item.regions.length === 0 && item.seasons.length === 0 && (
          <p className={`text-xs text-muted ${tags.length > 0 ? 'mt-1' : ''}`}>Any region and season</p>
        )}
      </td>
      <td className="px-3 py-2 text-right">
        <Switch
          checked={item.active}
          label={`Active: ${item.nameEn}`}
          disabled={toggling || (noPhoto && !item.active)}
          title={noPhoto && !item.active ? 'Add a photo before activating this item' : undefined}
          onChange={(active) => onToggleActive(item, active)}
        />
      </td>
    </tr>
  );
}

/** The gear list: photo, name, price, tags and an Active switch per row; drag the grip to reorder. */
export default function GearTable({ items, sortable, togglingIds, onEdit, onToggleActive, onMove }: GearTableProps) {
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  function onDragEnd({ active, over }: DragEndEvent) {
    if (!over || active.id === over.id || !sortable) return;
    onMove(String(active.id), String(over.id));
  }

  return (
    <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
      <SortableContext items={items.map((item) => item.id)} strategy={verticalListSortingStrategy}>
        <table className="w-full min-w-3xl text-left text-sm">
          <caption className="sr-only">Gear items. Drag a row's grip to change the order they appear in.</caption>
          <thead className="bg-paper text-muted">
            <tr>
              <th scope="col" className="px-2 py-3">
                <span className="sr-only">Reorder</span>
              </th>
              <th scope="col" className="px-2 py-3">
                <span className="sr-only">Photo</span>
              </th>
              <th scope="col" className="px-3 py-3 font-medium">
                Item
              </th>
              <th scope="col" className="px-3 py-3 font-medium">
                Price
              </th>
              <th scope="col" className="px-3 py-3 font-medium">
                Tags
              </th>
              <th scope="col" className="px-3 py-3 text-right font-medium">
                Active
              </th>
            </tr>
          </thead>
          <tbody>
            {items.map((item, index) => (
              <GearRow
                key={item.id}
                item={item}
                index={index}
                sortable={sortable}
                toggling={togglingIds.includes(item.id)}
                onEdit={onEdit}
                onToggleActive={onToggleActive}
              />
            ))}
          </tbody>
        </table>
      </SortableContext>
    </DndContext>
  );
}
