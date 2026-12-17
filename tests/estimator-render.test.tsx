import { describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
vi.mock('next/image', () => ({ default: (props: Record<string, unknown>) => <span data-image={String(props.src)}>{String(props.alt)}</span> }));
vi.mock('next/link', () => ({ default: ({ href, children }: { href: string; children: React.ReactNode }) => <a href={href}>{children}</a> }));
import { Estimator } from '@/components/admin/estimator';

describe('estimator page', () => {
  it('renders the monthly table, the pricing strategy and the download section for a Casablanca request', () => {
    const html = renderToStaticMarkup(<Estimator pricelabs={false} request={{ requestId: 'req1', owner: 'Samir', phone: '+212600000000', cityLabel: 'Casablanca', city: 'Casablanca', address: 'Racine', type: 'Appartement', bedrooms: 2 }}/>);
    for (const text of ['Mois par mois', 'Juillet', 'Stratégie de prix recommandée', 'Prix de base', 'Télécharger le PDF', 'Racine · indice 1,13']) expect(html).toContain(text);
    expect(html).not.toContain('Note de l’annonce actuelle');
  });
});
