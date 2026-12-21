import { useEffect, useRef, useState } from 'react';
import type { AvailableUpdate, InstallProgress } from '../hooks/useUpdater';
import { FenetreDeuxColonnes, BoutonMaj, VERT_MAJ } from './CarteMaj';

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
    /** Fermer l'overlay (après échec ou annulation, jamais en cours). */
    onClose: () => void;
}

type Phase = InstallProgress['phase'];
const ETAPES: { phase: Phase; mot: string }[] = [
    { phase: 'download', mot: 'Téléchargement' },
    { phase: 'verify', mot: 'Vérification' },
    { phase: 'install', mot: 'Installation' },
];

const fmtMo = (b: number) => (b / 1024 / 1024).toLocaleString('fr-FR', { maximumFractionDigits: b < 10 * 1024 * 1024 ? 1 : 0 });
const fmtDuree = (s: number) => (s < 60 ? `${Math.max(1, Math.round(s))} s` : `${Math.round(s / 60)} min`);

/**
 * LA VITESSE ET LE TEMPS RESTANT, mesurés ici : l'updater ne donne que les
 * octets reçus. On garde les relevés des cinq dernières secondes et on en
 * tire un débit lissé ; rien tant qu'on n'a pas une seconde de recul.
 */
function useDebit(octets: number, actif: boolean) {
    const releves = useRef<{ t: number; o: number }[]>([]);
    const [debit, setDebit] = useState<number | null>(null);
    useEffect(() => {
        if (!actif) { releves.current = []; setDebit(null); return; }
        const t = Date.now();
        const r = releves.current;
        r.push({ t, o: octets });
        while (r.length > 2 && t - r[0].t > 5000) r.shift();
        const duree = (t - r[0].t) / 1000;
        if (duree >= 1) setDebit(Math.max(0, (octets - r[0].o) / duree));
    }, [octets, actif]);
    return debit;
}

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
            // on laisse l'overlay en place : l'app va être remplacée.
            setProgress((p) => ({ ...p, phase: 'install', percent: 100 }));
        }).catch((e) => {
            const msg = (e as Error)?.message ?? String(e);
            setError(msg);
        });
    }, [attempt, update]);

    const enTelechargement = progress.phase === 'download' && !error;
    const debit = useDebit(progress.downloadedBytes, enTelechargement);
    const cancellable = update.cancel != null && enTelechargement;

    const cancel = async () => {
        if (!update.cancel) return;
        setCancelling(true);
        try { await update.cancel(); } catch { /* le flux remontera l'erreur */ }
    };

    const isCancelled = error != null && /annul/i.test(error);
    const indexPhase = ETAPES.findIndex((e) => e.phase === progress.phase);

    /* La barre : le téléchargement suit le pourcentage ; vérifier et
       installer sont brefs, la barre est alors pleine. */
    const largeurBarre = progress.phase !== 'download' ? 100 : (progress.percent ?? 30);
    const indetermine = progress.phase === 'download' && progress.percent == null;

    const chiffres: string[] = [];
    if (progress.phase === 'download') {
        chiffres.push(progress.totalBytes
            ? `${fmtMo(progress.downloadedBytes)} / ${fmtMo(progress.totalBytes)} Mo`
            : `${fmtMo(progress.downloadedBytes)} Mo`);
        if (debit && debit > 0) {
            chiffres.push(`${fmtMo(debit)} Mo/s`);
            if (progress.totalBytes) {
                chiffres.push(`reste ${fmtDuree((progress.totalBytes - progress.downloadedBytes) / debit)}`);
            }
        }
    } else if (progress.phase === 'install') {
        chiffres.push("L'application va redémarrer");
    } else {
        chiffres.push('Signature du fichier');
    }

    return (
        <FenetreDeuxColonnes zIndex={2147483200}>
            <PastilleVersions actuelle={update.currentVersion ?? null} nouvelle={update.version} />

            {!error ? (
                <>
                    <p style={{ margin: '14px 0 0', fontSize: 21, fontWeight: 600 }}>Mise à jour en cours</p>

                    <div style={{ marginTop: 14 }}>
                        {ETAPES.map((e, i) => {
                            const faite = i < indexPhase;
                            const courante = i === indexPhase;
                            return (
                                <div key={e.phase} style={{
                                    display: 'flex', alignItems: 'center', gap: 10, padding: '6px 0',
                                    fontSize: 14, color: faite || courante ? '#fff' : 'rgba(255,255,255,0.45)',
                                }}>
                                    <span style={{
                                        width: 22, height: 22, borderRadius: 9999, flex: 'none',
                                        display: 'flex', alignItems: 'center', justifyContent: 'center',
                                        fontSize: 11, fontWeight: 800,
                                        background: faite || courante ? VERT_MAJ : 'rgba(255,255,255,0.08)',
                                        color: faite || courante ? '#0B1F0C' : 'rgba(255,255,255,0.6)',
                                    }}>
                                        {faite ? '✓' : i + 1}
                                    </span>
                                    <span style={{ flex: 1 }}>{e.mot}</span>
                                    {courante && e.phase === 'download' && progress.percent != null && (
                                        <span style={{ color: '#9BD69A', fontVariantNumeric: 'tabular-nums' }}>
                                            {progress.percent} %
                                        </span>
                                    )}
                                </div>
                            );
                        })}
                    </div>

                    <div style={{
                        height: 8, borderRadius: 9999, overflow: 'hidden', marginTop: 14,
                        background: 'rgba(255,255,255,0.1)',
                    }}>
                        <div style={{
                            height: '100%', borderRadius: 9999, background: VERT_MAJ,
                            width: `${largeurBarre}%`, transition: 'width 200ms ease',
                            ...(indetermine ? { animation: 'yumi-indeterminate 1.2s ease-in-out infinite' } : {}),
                        }} />
                    </div>
                    <p style={{ margin: '8px 0 0', fontSize: 13, color: 'rgba(255,255,255,0.6)', fontVariantNumeric: 'tabular-nums' }}>
                        {chiffres.join(' · ')}
                    </p>

                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, marginTop: 20 }}>
                        <span style={{ fontSize: 12, color: 'rgba(255,255,255,0.5)' }}>Ne ferme pas l'application.</span>
                        {cancellable && (
                            <BoutonMaj onClick={() => void cancel()} disabled={cancelling}>
                                {cancelling ? 'Annulation…' : 'Annuler'}
                            </BoutonMaj>
                        )}
                    </div>
                </>
            ) : (
                <>
                    <p style={{ margin: '14px 0 0', fontSize: 21, fontWeight: 600 }}>
                        {isCancelled ? 'Installation annulée' : "L'installation a échoué"}
                    </p>
                    <p style={{ margin: '10px 0 0', fontSize: 13, lineHeight: 1.5, color: 'rgba(255,255,255,0.7)', wordBreak: 'break-word' }}>
                        {isCancelled
                            ? 'Tu pourras la relancer depuis la fenêtre de mise à jour ou les Réglages.'
                            : error}
                    </p>
                    <div style={{ display: 'flex', gap: 10, marginTop: 22 }}>
                        <BoutonMaj onClick={onClose}>Fermer</BoutonMaj>
                        {!isCancelled && (
                            <BoutonMaj plein onClick={() => setAttempt((a) => a + 1)}>Réessayer</BoutonMaj>
                        )}
                    </div>
                </>
            )}
            <style>{`@keyframes yumi-indeterminate {
                0% { margin-left: 0; width: 30%; }
                50% { margin-left: 35%; width: 40%; }
                100% { margin-left: 70%; width: 30%; }
            }`}</style>
        </FenetreDeuxColonnes>
    );
}

/** « 1.12.12 → 1.12.13 », ou la seule nouvelle version si l'actuelle est inconnue. */
function PastilleVersions({ actuelle, nouvelle }: { actuelle: string | null; nouvelle: string }) {
    return (
        <span style={{
            display: 'inline-flex', alignItems: 'center', gap: 8,
            fontSize: 12, fontWeight: 600, padding: '5px 12px', borderRadius: 9999,
            background: 'rgba(255,255,255,0.07)', color: 'rgba(255,255,255,0.75)',
            fontVariantNumeric: 'tabular-nums',
        }}>
            {actuelle && <>{actuelle} →</>}
            <b style={{ color: '#9BD69A', fontWeight: 700 }}>{nouvelle}</b>
        </span>
    );
}
