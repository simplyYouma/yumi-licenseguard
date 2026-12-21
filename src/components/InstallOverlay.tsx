import { useEffect, useRef, useState } from 'react';
import type { AvailableUpdate, InstallProgress } from '../hooks/useUpdater';
import { FenetreMaj, TitreMaj, LigneMaj, BoutonMaj, RangeeBoutons, VERT_MAJ } from './CarteMaj';

/**
 * Overlay d'installation BLOQUANT — partagé par tous les POS.
 *
 * Dès que l'utilisateur lance une mise à jour, cet écran couvre TOUTE
 * l'application (aucune activité possible pendant l'install) et montre :
 *   - la phase en cours (téléchargement → vérification → installation),
 *   - une barre de progression en pourcentage (ou indéterminée),
 *   - un bouton « Annuler » tant que le téléchargement est interruptible
 *     (Android — le flux desktop de tauri-plugin-updater ne l'est pas),
 *   - en cas d'erreur : le message exact + « Réessayer » / « Fermer » —
 *     l'app ne reste JAMAIS figée sur un échec.
 *
 * Cycle : monté → install() démarre immédiatement. Sur succès desktop,
 * l'app redémarre d'elle-même ; sur Android, l'installeur système prend
 * le relais (l'overlay reste affiché avec le libellé d'attente).
 */

interface Props {
    update: AvailableUpdate;
    /** Fermer l'overlay (après échec ou annulation — jamais en cours). */
    onClose: () => void;
}

const PHASE_LABEL: Record<InstallProgress['phase'], string> = {
    download: 'Téléchargement…',
    verify: 'Vérification…',
    install: 'Installation…',
};

const fmtMB = (b: number) => `${(b / 1024 / 1024).toFixed(1)} Mo`;

export function InstallOverlay({ update, onClose }: Props) {
    const [progress, setProgress] = useState<InstallProgress>({
        phase: 'download', percent: null, downloadedBytes: 0, totalBytes: null,
    });
    const [error, setError] = useState<string | null>(null);
    const [cancelling, setCancelling] = useState(false);
    const [attempt, setAttempt] = useState(0);
    const startedRef = useRef(-1);

    useEffect(() => {
        if (startedRef.current === attempt) return;
        startedRef.current = attempt;
        setError(null);
        setCancelling(false);
        setProgress({ phase: 'download', percent: null, downloadedBytes: 0, totalBytes: null });
        void update.install(setProgress).then(() => {
            // Succès : desktop redémarre tout seul ; Android affiche le
            // dialogue système d'installation par-dessus. Dans les deux cas
            // on laisse l'overlay en place — l'app va être remplacée.
            setProgress((p) => ({ ...p, phase: 'install', percent: 100 }));
        }).catch((e) => {
            const msg = (e as Error)?.message ?? String(e);
            setError(msg);
        });
    }, [attempt, update]);

    const cancellable = update.cancel != null && progress.phase === 'download' && !error;

    const cancel = async () => {
        if (!update.cancel) return;
        setCancelling(true);
        try { await update.cancel(); } catch { /* le flux remontera l'erreur */ }
    };

    const isCancelled = error != null && /annul/i.test(error);

    return (
        <FenetreMaj zIndex={2147483200}>
                {!error ? (
                    <>
                        <TitreMaj>{PHASE_LABEL[progress.phase]}</TitreMaj>
                        <LigneMaj>Version {update.version}. Ne ferme pas l'application.</LigneMaj>

                        {/* Barre de progression : déterminée si on connaît la taille. */}
                        <div style={{
                            height: 8, borderRadius: 9999, overflow: 'hidden', marginTop: 20,
                            background: 'rgba(255,255,255,0.12)',
                        }}>
                            <div style={{
                                height: '100%', borderRadius: 9999,
                                background: VERT_MAJ,
                                width: progress.phase !== 'download'
                                    ? '100%'
                                    : `${progress.percent ?? 30}%`,
                                transition: 'width 200ms ease',
                                ...(progress.percent == null && progress.phase === 'download'
                                    ? { animation: 'yumi-indeterminate 1.2s ease-in-out infinite' }
                                    : {}),
                            }} />
                        </div>
                        <LigneMaj>
                            <span style={{ fontVariantNumeric: 'tabular-nums' }}>
                                {progress.phase === 'download'
                                    ? (progress.percent != null
                                        ? `${progress.percent} % · ${fmtMB(progress.downloadedBytes)}${progress.totalBytes ? ` / ${fmtMB(progress.totalBytes)}` : ''}`
                                        : fmtMB(progress.downloadedBytes))
                                    : progress.phase === 'install'
                                        ? "L'application va redémarrer. Confirme si le système le demande."
                                        : 'Un instant…'}
                            </span>
                        </LigneMaj>

                        {cancellable && (
                            <RangeeBoutons>
                                <BoutonMaj onClick={() => void cancel()} disabled={cancelling}>
                                    {cancelling ? 'Annulation…' : 'Annuler'}
                                </BoutonMaj>
                            </RangeeBoutons>
                        )}
                    </>
                ) : (
                    <>
                        <TitreMaj>{isCancelled ? 'Installation annulée' : "L'installation a échoué"}</TitreMaj>
                        <p style={{ margin: '8px 0 0', fontSize: 13, lineHeight: 1.5, color: 'rgba(255,255,255,0.7)', wordBreak: 'break-word' }}>
                            {isCancelled
                                ? 'Tu pourras la relancer depuis la carte ou les Réglages.'
                                : error}
                        </p>
                        <RangeeBoutons>
                            <BoutonMaj onClick={onClose}>Fermer</BoutonMaj>
                            {!isCancelled && (
                                <BoutonMaj plein onClick={() => setAttempt((a) => a + 1)}>Réessayer</BoutonMaj>
                            )}
                        </RangeeBoutons>
                    </>
                )}
            <style>{`@keyframes yumi-indeterminate {
                0% { margin-left: 0; width: 30%; }
                50% { margin-left: 35%; width: 40%; }
                100% { margin-left: 70%; width: 30%; }
            }`}</style>
        </FenetreMaj>
    );
}
