import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import GearDrawer from './GearDrawer';
import GearPhotoField from './GearPhotoField';
import GearTable from './GearTable';
import MultiSelect from './MultiSelect';
import type { AdminGearItem } from './gear-model';

/*
 * Render smoke tests: the table, drawer and fields render on the server without throwing and carry the labels, states
 * and accessible names the page promises. Behaviour (typing, dragging, uploading) is covered by the pure helpers in
 * gear-model.test.ts and gear-api.test.ts and has to be tried in a browser.
 */

const item = (overrides: Partial<AdminGearItem> = {}): AdminGearItem => ({
  id: 'headlamp',
  nameEn: 'Headlamp',
  nameMn: 'Толгойн гэрэл',
  whyEn: 'Dark nights in the ger camp.',
  whyMn: null,
  priceCents: 1800,
  photoUrl: 'https://example.com/headlamp.jpg',
  merch: false,
  essential: true,
  regions: ['gobi'],
  seasons: ['winter'],
  interests: ['Hiking'],
  active: true,
  sortOrder: 0,
  createdAt: '2026-12-01T10:00:00.000Z',
  updatedAt: '2026-12-01T10:00:00.123Z',
  ...overrides,
});

const noop = () => {};

describe('GearTable', () => {
  const items = [
    item(),
    item({ id: 'cap', nameEn: 'Cirrus cap', priceCents: 2450, merch: true, essential: false, regions: [], seasons: [], active: false }),
    item({ id: 'new-thing', nameEn: 'New thing', photoUrl: '', active: false }),
  ];
  const html = renderToStaticMarkup(
    <GearTable items={items} sortable togglingIds={[]} onEdit={noop} onToggleActive={noop} onMove={noop} />,
  );

  it('shows name, id, price and tags for each item', () => {
    expect(html).toContain('Headlamp');
    expect(html).toContain('headlamp');
    expect(html).toContain('$18.00');
    expect(html).toContain('$24.50');
    expect(html).toContain('Essential');
    expect(html).toContain('Merch');
    expect(html).toContain('Gobi Desert');
    expect(html).toContain('Winter');
    expect(html).toContain('Any region and season');
  });

  it('has the column headings and a caption', () => {
    for (const heading of ['Item', 'Price', 'Tags', 'Active']) expect(html).toContain(`>${heading}</th>`);
    expect(html).toContain('<caption');
  });

  it('gives every row a keyboard-operable grip and an Active switch with a name', () => {
    expect(html).toContain('Reorder Headlamp, position 1');
    expect(html).toContain('Reorder Cirrus cap, position 2');
    expect(html).toContain('aria-label="Active: Headlamp"');
    expect(html).toMatch(/role="switch"[^>]*aria-checked="true"[^>]*aria-label="Active: Headlamp"/);
    expect(html).toMatch(/role="switch"[^>]*aria-checked="false"[^>]*aria-label="Active: Cirrus cap"/);
  });

  it('disables switching on an item without a photo', () => {
    expect(html).toContain('No photo yet');
    expect(html).toMatch(/aria-label="Active: New thing"[^>]*disabled=""/);
    expect(html).not.toMatch(/aria-label="Active: Cirrus cap"[^>]*disabled=""/);
  });

  it('disables the grips while an order is being saved', () => {
    const busy = renderToStaticMarkup(
      <GearTable items={items} sortable={false} togglingIds={['cap']} onEdit={noop} onToggleActive={noop} onMove={noop} />,
    );
    expect(busy).toMatch(/aria-label="Reorder Headlamp[^"]*"[^>]*disabled=""|disabled=""[^>]*aria-label="Reorder Headlamp/);
    expect(busy).toMatch(/aria-label="Active: Cirrus cap"[^>]*disabled=""/);
  });
});

describe('GearDrawer', () => {
  const props = { onClose: noop, onSaved: noop, onReload: vi.fn(async () => {}), onToggleActive: vi.fn(async () => {}) };

  it('creating: shows the editable id and explains the photo comes later', () => {
    const html = renderToStaticMarkup(<GearDrawer item={null} {...props} />);
    expect(html).toContain('New gear item');
    expect(html).toContain('for="gear-id"');
    expect(html).toContain('cannot be changed later');
    expect(html).toContain('Create item');
    expect(html).toContain('Save the item first, then upload its photo here');
    expect(html).not.toContain('role="switch" aria-checked="true" aria-label="Active');
  });

  it('editing: shows the id as permanent text, the saved values and the Active switch', () => {
    const html = renderToStaticMarkup(<GearDrawer item={item()} {...props} />);
    expect(html).not.toContain('for="gear-id"');
    expect(html).toContain('The id is permanent');
    expect(html).toContain('value="Headlamp"');
    expect(html).toContain('value="Толгойн гэрэл"');
    expect(html).toContain('value="18.00"');
    expect(html).toContain('Dark nights in the ger camp.');
    expect(html).toContain('Save changes');
    expect(html).toContain('aria-label="Active: Headlamp"');
    expect(html).toContain('Replace photo');
  });

  it('has the multi-selects for regions, seasons and interests with the saved choices checked', () => {
    const html = renderToStaticMarkup(<GearDrawer item={item()} {...props} />);
    for (const legend of ['Regions', 'Seasons', 'Interests']) expect(html).toContain(`>${legend}</legend>`);
    expect(html).toMatch(/checked=""[^>]*\/>Gobi Desert/);
    expect(html).toMatch(/checked=""[^>]*\/>Winter/);
    expect(html).toMatch(/checked=""[^>]*\/>Hiking/);
    expect(html).not.toMatch(/checked=""[^>]*\/>Altai Mountains/);
  });

  it('is a labelled modal dialog', () => {
    const html = renderToStaticMarkup(<GearDrawer item={item()} {...props} />);
    expect(html).toContain('role="dialog"');
    expect(html).toContain('aria-modal="true"');
    expect(html).toContain('aria-labelledby="gear-drawer-title"');
  });

  it('an item without a photo cannot be switched on from the drawer', () => {
    const html = renderToStaticMarkup(<GearDrawer item={item({ photoUrl: '', active: false })} {...props} />);
    expect(html).toContain('Upload a photo before switching it on');
    expect(html).toContain('Upload photo');
    expect(html).toMatch(/aria-label="Active: Headlamp"[^>]*disabled=""/);
  });
});

describe('MultiSelect', () => {
  it('renders one checkbox per option inside a fieldset', () => {
    const html = renderToStaticMarkup(
      <MultiSelect
        legend="Seasons"
        hint="None selected means any season."
        options={[
          { value: 'spring', label: 'Spring' },
          { value: 'summer', label: 'Summer' },
        ]}
        value={['summer']}
        onChange={noop}
      />,
    );
    expect(html).toContain('<fieldset');
    expect(html.match(/type="checkbox"/g)).toHaveLength(2);
    expect(html).toContain('None selected means any season.');
    expect(html).toMatch(/checked=""[^>]*\/>Summer/);
  });
});

describe('GearPhotoField', () => {
  it('shows the current photo and a replace button', () => {
    const html = renderToStaticMarkup(<GearPhotoField item={item()} onSaved={noop} onStale={noop} />);
    expect(html).toContain('alt="Photo of Headlamp"');
    expect(html).toContain('Replace photo');
    expect(html).toContain('at least 1600 px wide');
  });

  it('has no upload button for an item that does not exist yet', () => {
    const html = renderToStaticMarkup(<GearPhotoField item={null} onSaved={noop} onStale={noop} />);
    expect(html).not.toContain('type="file"');
    expect(html).toContain('Save the item first');
  });
});
