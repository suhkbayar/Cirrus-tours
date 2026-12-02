import type { GearItemDTO, TourDTO } from '@cirrus/db/types';
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { reconcileGearCart } from './gear-cart';
import { Footer, Header, PhotoImage } from './Site';
import { photos } from './travel';

type Catalog = { tours: TourDTO[]; gear: GearItemDTO[] };
type CatalogContextValue = Catalog & { refresh: () => Promise<void> };
type CatalogState =
  | { status: 'loading' }
  | { status: 'ready'; catalog: Catalog }
  | { status: 'error' };

const CatalogContext = createContext<CatalogContextValue | null>(null);
let initialRequest: Promise<Catalog> | undefined;

async function fetchCatalog() {
  const response = await fetch('/api/catalog');
  if (!response.ok) throw new Error('Catalog request failed');
  const result: unknown = await response.json();
  if (!result || typeof result !== 'object') throw new Error('Invalid catalog response');
  const { tours, gear } = result as Partial<Catalog>;
  if (!Array.isArray(tours) || !Array.isArray(gear)) throw new Error('Invalid catalog response');
  return { tours, gear: gear.filter((item) => item.active) };
}

function loadInitialCatalog() {
  initialRequest ??= fetchCatalog().catch((error) => {
    initialRequest = undefined;
    throw error;
  });
  return initialRequest;
}

function CatalogShell({ error, onRetry }: { error?: boolean; onRetry?: () => void }) {
  return (
    <>
      <a className="skip-link" href="#main">Skip to content</a>
      <Header overlay />
      <main id="main">
        <section className="detail-hero">
          <PhotoImage photo={photos.sunset} eager />
          <div className="shell detail-hero-copy">
            <p className="eyebrow"><span className="diamond" /> Cirrus Tours</p>
            <h1>{error ? 'We could not load the journeys.' : 'Finding your Mongolia…'}</h1>
            {error ? (
              <div>
                <p>Please check your connection and try again.</p>
                <button className="button button--sky" type="button" onClick={onRetry}>Try again</button>
              </div>
            ) : <p role="status">Loading tours and travel gear…</p>}
          </div>
        </section>
      </main>
      <Footer />
    </>
  );
}

export function CatalogProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<CatalogState>({ status: 'loading' });

  const accept = useCallback((catalog: Catalog) => {
    reconcileGearCart(catalog.gear);
    setState({ status: 'ready', catalog });
  }, []);

  const refresh = useCallback(async () => {
    try {
      accept(await fetchCatalog());
    } catch {
      setState({ status: 'error' });
    }
  }, [accept]);

  useEffect(() => {
    let current = true;
    loadInitialCatalog().then((catalog) => {
      if (current) accept(catalog);
    }).catch(() => {
      if (current) setState({ status: 'error' });
    });
    return () => { current = false; };
  }, [accept]);

  if (state.status === 'loading') return <CatalogShell />;
  if (state.status === 'error') return <CatalogShell error onRetry={() => { setState({ status: 'loading' }); void refresh(); }} />;
  return <CatalogContext.Provider value={{ ...state.catalog, refresh }}>{children}</CatalogContext.Provider>;
}

// The provider and its hook intentionally share this module as one public catalog boundary.
// eslint-disable-next-line react-refresh/only-export-components
export function useCatalog() {
  const catalog = useContext(CatalogContext);
  if (!catalog) throw new Error('useCatalog must be used inside CatalogProvider');
  return catalog;
}
