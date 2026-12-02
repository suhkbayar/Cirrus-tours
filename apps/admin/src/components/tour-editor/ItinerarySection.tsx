import { useState } from 'react';
import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core';
import { SortableContext, sortableKeyboardCoordinates, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { Plus } from 'lucide-react';
import ConfirmDialog from '@/components/ConfirmDialog';
import {
  addDay,
  fieldError,
  moveDay,
  removeDay,
  type AdminTourPhoto,
  type DayDraft,
  type FieldErrors,
} from '@/lib/tour-editor';
import DayCard from './DayCard';
import { cardClass, secondaryButtonClass, sectionTitleClass } from './styles';

type ItinerarySectionProps = {
  days: DayDraft[];
  photos: AdminTourPhoto[];
  errors: FieldErrors;
  onChange: (days: DayDraft[]) => void;
};

export default function ItinerarySection({ days, photos, errors, onChange }: ItinerarySectionProps) {
  const [removeIndex, setRemoveIndex] = useState<number | null>(null);
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
  const listError = fieldError(errors, 'itinerary');

  function onDragEnd({ active, over }: DragEndEvent) {
    if (!over || active.id === over.id) return;
    const from = days.findIndex((day) => day.key === active.id);
    const to = days.findIndex((day) => day.key === over.id);
    if (from !== -1 && to !== -1) onChange(moveDay(days, from, to));
  }

  function confirmRemove() {
    if (removeIndex !== null) onChange(removeDay(days, removeIndex));
    setRemoveIndex(null);
  }

  return (
    <section id="section-itinerary" tabIndex={-1} aria-labelledby="itinerary-title" className={cardClass}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="itinerary-title" className={sectionTitleClass}>
          Itinerary · {days.length} {days.length === 1 ? 'day' : 'days'}
        </h2>
        <button type="button" onClick={() => onChange(addDay(days))} className={secondaryButtonClass}>
          <Plus size={16} aria-hidden="true" /> Add day
        </button>
      </div>

      {listError && (
        <p role="alert" className="mt-3 text-sm text-red-700">
          {listError}
        </p>
      )}

      {days.length === 0 ? (
        <p className="mt-4 rounded-lg border border-dashed border-line p-4 text-sm text-muted">
          No days yet. Add the first day of the trip.
        </p>
      ) : (
        <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
          <SortableContext items={days.map((day) => day.key)} strategy={verticalListSortingStrategy}>
            <ol className="mt-4 space-y-3">
              {days.map((day, index) => (
                <DayCard
                  key={day.key}
                  day={day}
                  index={index}
                  count={days.length}
                  photos={photos}
                  errors={errors}
                  onChange={(patch) => onChange(days.map((item, position) => (position === index ? { ...item, ...patch } : item)))}
                  onMove={(to) => onChange(moveDay(days, index, to))}
                  onRemove={() => setRemoveIndex(index)}
                />
              ))}
            </ol>
          </SortableContext>
        </DndContext>
      )}

      <ConfirmDialog
        open={removeIndex !== null}
        title={removeIndex === null ? 'Remove day?' : `Remove day ${removeIndex + 1}?`}
        description="Its text will be removed from the itinerary once you save. Leave without saving to keep it."
        confirmLabel="Remove day"
        onCancel={() => setRemoveIndex(null)}
        onConfirm={confirmRemove}
      />
    </section>
  );
}
