import type { ReactNode } from 'react';
import imageMaj from '../assets/maj/disponible.webp';

/**
 * LA FENÊTRE DES MISES À JOUR, au centre de l'écran : l'illustration de la
 * balançoire, un titre, une phrase, des boutons. La même pour « nouvelle
 * version », « installation » et « tout est à jour » (Youma, 21/12/2026,
 * d'après la fenêtre de mise à jour qu'elle aime).
 *
 * L'illustration a un fond transparent : elle se pose sur le gris très
 * foncé de la fenêtre, sans halo. Le gris (et pas le noir) laisse voir les
 * cheveux noirs du personnage.
 *
 * Les autres illustrations de `assets/maj/` sont rangées pour plus tard.
 */

export const VERT_MAJ = '#6CB86C';
const POLICE = '"Segoe UI", system-ui, -apple-system, Roboto, sans-serif';

export function FenetreMaj({ zIndex, children }: { zIndex: number; children: ReactNode }) {
    return (
        <div style={{
            position: 'fixed', inset: 0, zIndex,
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            background: 'rgba(10, 10, 10, 0.45)',
            padding: 16, fontFamily: POLICE,
        }}>
            <div style={{
                width: 500, maxWidth: '100%', maxHeight: '100%', overflowY: 'auto',
                background: '#161616', color: '#fff',
                borderRadius: 16, padding: '34px 40px 36px', textAlign: 'center',
                boxShadow: '0 24px 60px -24px rgba(0,0,0,0.6)',
                animation: 'yumi-maj-entree 220ms ease-out',
            }}>
                <img src={imageMaj} alt="" draggable={false}
                    style={{ display: 'block', width: 320, maxWidth: '80%', margin: '0 auto' }} />
                {children}
            </div>
            <style>{`@keyframes yumi-maj-entree {
                from { opacity: 0; transform: translateY(8px); }
                to { opacity: 1; transform: none; }
            }`}</style>
        </div>
    );
}

/**
 * La même fenêtre en deux colonnes : l'illustration à gauche sur un bloc
 * sauge, le contenu à droite. Sert à l'installation (Youma, 21/12/2026).
 * Sur un écran étroit, les deux blocs s'empilent.
 */
export function FenetreDeuxColonnes({ zIndex, children }: { zIndex: number; children: ReactNode }) {
    return (
        <div style={{
            position: 'fixed', inset: 0, zIndex,
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            background: 'rgba(10, 10, 10, 0.45)',
            padding: 16, fontFamily: POLICE,
        }}>
            <div style={{
                width: 680, maxWidth: '100%',
                display: 'flex', flexWrap: 'wrap',
                background: '#161616', color: '#fff', borderRadius: 18, overflow: 'hidden',
                boxShadow: '0 24px 60px -24px rgba(0,0,0,0.6)',
                animation: 'yumi-maj-entree 220ms ease-out',
            }}>
                <div style={{
                    flex: '1 1 240px', background: '#1E2A1F',
                    display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 22,
                }}>
                    <img src={imageMaj} alt="" draggable={false}
                        style={{ display: 'block', width: '100%', maxWidth: 260 }} />
                </div>
                <div style={{ flex: '1.3 1 320px', padding: '26px 26px 24px', textAlign: 'left' }}>
                    {children}
                </div>
            </div>
            <style>{`@keyframes yumi-maj-entree {
                from { opacity: 0; transform: translateY(8px); }
                to { opacity: 1; transform: none; }
            }`}</style>
        </div>
    );
}

export function TitreMaj({ children }: { children: ReactNode }) {
    return <p style={{ margin: '18px 0 0', fontSize: 24, fontWeight: 600 }}>{children}</p>;
}

export function LigneMaj({ children }: { children: ReactNode }) {
    return (
        <p style={{ margin: '10px 0 0', fontSize: 14, lineHeight: 1.5, color: 'rgba(255,255,255,0.66)', overflowWrap: 'anywhere' }}>
            {children}
        </p>
    );
}

export function BoutonMaj({ onClick, plein, disabled, children }: {
    onClick: () => void;
    plein?: boolean;
    disabled?: boolean;
    children: ReactNode;
}) {
    return (
        <button type="button" onClick={onClick} disabled={disabled}
            style={{
                border: 'none', cursor: disabled ? 'default' : 'pointer',
                borderRadius: 8, padding: plein ? '11px 26px' : '11px 20px',
                fontSize: 14, fontWeight: plein ? 600 : 400, whiteSpace: 'nowrap',
                fontFamily: POLICE,
                background: plein ? VERT_MAJ : 'rgba(255,255,255,0.06)',
                color: plein ? '#0B1F0C' : 'rgba(255,255,255,0.75)',
                opacity: disabled ? 0.5 : 1,
            }}>
            {children}
        </button>
    );
}

export function RangeeBoutons({ children }: { children: ReactNode }) {
    return (
        <div style={{ display: 'flex', gap: 10, justifyContent: 'center', flexWrap: 'wrap', marginTop: 26 }}>
            {children}
        </div>
    );
}
