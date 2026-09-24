import { useEffect, useState, useCallback, useRef } from 'react';
import { invoke } from '@tauri-apps/api/core';
import type { LicenseState, Notification } from '../types';
import { guardTheme } from '../theme';
import { oublierCapacites } from '../capacites';
import { signalerInstallation } from '../signalement';

// ============================================================
// CONFIGURATION HUB
// ============================================================
const YUMI_HUB_API = import.meta.env.VITE_YUMI_HUB_URL || "http://localhost:4000/api/verify";
const YUMI_PROJECT_ID = (import.meta.env.VITE_YUMI_PROJECT_ID || "").replace(/"/g, "");

/**
 * L'adresse du signalement d'installation, dérivée de celle de la
 * vérification. Une seule variable d'environnement à tenir dans les cinq POS,
 * et impossible de configurer l'une sans l'autre — deux réglages auraient fini
 * par diverger dans un `.env` oublié.
 */
const YUMI_HUB_SIGNAL = YUMI_HUB_API.replace(/\/api\/verify\/?$/, "") + "/api/installations/signal";

// Bornes de sécurité pour les valeurs serveur — un Hub mal configuré ne doit
// jamais pouvoir geler tous les POS (5 min minimum) ni les laisser dériver
// pendant des semaines (24 h max).
const MIN_VERIFY_MS = 5 * 60 * 1000;
const MAX_VERIFY_MS = 24 * 60 * 60 * 1000;
const DEFAULT_VERIFY_MS = 20 * 60 * 1000;
const MIN_GRACE_DAYS = 1;
const MAX_GRACE_DAYS = 365;

function clamp(n: number, lo: number, hi: number): number {
    return Math.max(lo, Math.min(hi, n));
}

/**
 * Version courante de l'app (package/tauri.conf), remontée au Hub à chaque
 * verify pour afficher côté admin « quelle version chaque client possède » +
 * un badge à jour/obsolète. Mise en cache (elle ne change pas en cours de run).
 */
let cachedAppVersion: string | null = null;
async function getAppVersion(): Promise<string | null> {
    if (cachedAppVersion) return cachedAppVersion;
    try {
        const { getVersion } = await import('@tauri-apps/api/app');
        cachedAppVersion = await getVersion();
    } catch {
        cachedAppVersion = null;
    }
    return cachedAppVersion;
}

export interface OptionsLicence {
    /**
     * Ce poste travaille-t-il sur la caisse d'une boutique ?
     *
     * Sert UNIQUEMENT à ne pas signaler une machine légitime au Hub. Le reste
     * du cycle de vie de la licence ne change pas d'un iota — c'est
     * `<LicenseGuard appaire>` qui décide déjà de sauter les écrans.
     */
    appaire?: boolean;
}

export function useLicense({ appaire = false }: OptionsLicence = {}) {
    const [state, setState] = useState<LicenseState>({
        isLicensed: null,
        isRevoked: false,
        isExpired: false,
        isClockFraud: false,
        machineId: '',
        isSyncWarning: false,
        isSyncRequired: false,
        perpetuelle: false,
        lastSyncDate: null,
        expiresAt: null,
        avisInstallation: null,
    });

    // En ref, pas en dépendance d'effet : l'application peut calculer son
    // appairage après le premier rendu, et relancer tout le cycle de licence
    // pour ça serait un remède pire que le mal.
    const appaireRef = useRef(appaire);
    appaireRef.current = appaire;

    const [activeNotif, setActiveNotif] = useState<Notification | null>(null);
    const [isValidating, setIsValidating] = useState(false);
    const [syncError, setSyncError] = useState(false);

    // Cadence + grace : seedés depuis le theme.ts (défauts), puis écrasés par
    // les valeurs renvoyées par le Hub à chaque verify. Stockés en ref pour
    // éviter de relancer l'effet d'init à chaque changement de valeur.
    const nextVerifyMsRef = useRef<number>(DEFAULT_VERIFY_MS);
    const graceMinsRef    = useRef<number>(guardTheme.config.syncLockMins);
    const warningMinsRef  = useRef<number>(guardTheme.config.syncWarningMins);

    // --- Actions ---

    /**
     * Centralized verification with Yumi Hub.
     * Source of truth: database via Hub.
     * 'ok'          → licence active confirmée par le Hub.
     * 'refused'     → le Hub a répondu mais la licence n'est pas valide
     *                 (le state reflète déjà la raison : banni, expiré…).
     * 'unreachable' → réseau/Hub injoignable (rien de fiable reçu).
     */
    const verifyWithHub = useCallback(async (hwid: string): Promise<'ok' | 'refused' | 'unreachable'> => {
        if (!YUMI_PROJECT_ID) return 'unreachable';

        try {
            // Timeout explicite : après un retour de connexion, un fetch sans
            // timeout peut rester suspendu indéfiniment dans la webview — seul
            // un reload le débloquait. 15 s puis on tranche "unreachable".
            const abort = new AbortController();
            const timeout = setTimeout(() => abort.abort(), 15000);
            let res: Response;
            try {
                res = await fetch(YUMI_HUB_API, {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ hwid, project_id: YUMI_PROJECT_ID, app_version: await getAppVersion() }),
                    cache: 'no-store',
                    signal: abort.signal
                });
            } finally {
                clearTimeout(timeout);
            }

            if (res.ok) {
                const data = await res.json();
                const now = Date.now();
                await invoke('set_secure_storage', { key: 'last_sync', value: now.toString() });
                setState(prev => ({ ...prev, lastSyncDate: now }));

                // --- 1. NEGATIVE CHECKS (FAIL-CLOSED) ---
                // Le Hub a répondu : l'état de sync est frais, on lève le
                // verrou isSyncRequired pour laisser l'écran de la vraie
                // raison (banni/expiré…) prendre le relais.
                if (!data.valid) {
                    // ═══ ON LE DIT AU RUST, PAS SEULEMENT À L'ÉCRAN ═══
                    //
                    // Jusqu'ici, un refus du Hub ne bloquait que l'interface.
                    // Le serveur de boutique, lui, démarre AVANT React et ne
                    // consulte rien : les postes rattachés continuaient donc
                    // de vendre sur une licence morte, tant que la machine
                    // restait allumée.
                    //
                    // La garde connaissait le verdict depuis toujours. Elle ne
                    // l'écrivait nulle part où le Rust puisse le lire.
                    //
                    // ⚠️ SEULEMENT SUR UN VERDICT QUI PARLE DE CETTE LICENCE.
                    //
                    // `SERVER_ERROR` veut dire que NOTRE Hub est mal
                    // configuré. Arrêter la boutique d'un client pour une
                    // panne de notre côté serait lui faire payer notre faute —
                    // et il n'aurait aucun moyen de comprendre, ni nous de
                    // nous en apercevoir : sa caisse principale, elle,
                    // continuerait de tourner sur son délai de grâce.
                    if (data.reason === "BANNED" || data.reason === "EXPIRED" || data.reason === "NOT_FOUND") {
                        void invoke('set_secure_storage', {
                            key: 'licence_etat', value: 'bloquee',
                        }).catch(() => { /* stockage indisponible : l'écran bloque déjà */ });
                    }

                    if (data.reason === "BANNED") {
                        setState(prev => ({ ...prev, isRevoked: true, isLicensed: false, isSyncRequired: false }));
                    } else if (data.reason === "EXPIRED") {
                        setState(prev => ({ ...prev, isExpired: true, isLicensed: false, isSyncRequired: false }));
                    } else if (data.reason === "NOT_FOUND") {
                        console.warn("[LicenseGuard] License not found on Hub. Performing remote wipe.");
                        await invoke('save_license_key', { key: '' });
                        window.location.reload();
                    } else {
                        setState(prev => ({ ...prev, isLicensed: false, isSyncRequired: false }));
                    }
                    return 'refused';
                }

                // --- 2. POSITIVE CHECKS ---
                setState(prev => ({
                    ...prev,
                    isRevoked: false,
                    isExpired: false,
                    isLicensed: true,
                    isSyncRequired: false,
                    isSyncWarning: false,
                    // Fin d'abonnement — source de vérité Hub (badge Réglages).
                    expiresAt: typeof data.expiresAt === 'string' ? data.expiresAt : prev.expiresAt,
                    perpetuelle: data.perpetuelle === true,
                }));

                // ═══ LE MODE S'ÉCRIT SUR LE DISQUE, PAS SEULEMENT EN MÉMOIRE ═══
                //
                // C'est au démarrage HORS LIGNE qu'il sert : c'est là que la
                // garde décide si trente jours de silence bloquent. Une valeur
                // seulement en mémoire aurait disparu au moment précis où on
                // en a besoin. Un Hub ancien ne renvoie pas le champ : on ne
                // touche alors à rien.
                if (typeof data.perpetuelle === 'boolean') {
                    void invoke('set_secure_storage', {
                        key: 'licence_mode', value: data.perpetuelle ? 'perpetuelle' : 'abonnement',
                    }).catch(() => { /* stockage indisponible : rien de bloqué */ });
                }

                // --- LA MAINTENANCE D'UNE PERPÉTUELLE (depuis v2.25.0) ---
                //
                // Son état, sa date, et les prix convenus : c'est ce que la
                // page « Contrat & licence » affiche dans le contrat perpétuel
                // (`ContratPerpetuel`). Écrit sur le disque pour être lisible
                // hors ligne ; un Hub ancien ne l'envoie pas, on ne touche à rien.
                if (data.maintenance && typeof data.maintenance === 'object') {
                    const m = data.maintenance as Record<string, unknown>;
                    void invoke('set_secure_storage', {
                        key: 'licence_maintenance',
                        value: JSON.stringify({
                            etat: typeof m.etat === 'string' ? m.etat : undefined,
                            jusqu_au: typeof m.jusqu_au === 'string' ? m.jusqu_au : null,
                            prix_licence_cfa: typeof m.prix_licence_cfa === 'number' ? m.prix_licence_cfa : undefined,
                            prix_maintenance_cfa: typeof m.prix_maintenance_cfa === 'number' ? m.prix_maintenance_cfa : undefined,
                        }),
                    }).catch(() => { /* stockage indisponible : rien de bloqué */ });
                }

                // --- Cadence pilotée par le Hub (depuis v2.3.0) ---
                // Si le Hub a tourné un patch et renvoie ces champs, on les
                // adopte (avec clamp sécurité). Sinon on garde les défauts.
                // LE HUB A DIT OUI : on efface le verrou posé par un refus
                // précédent. Sans cet effacement, une licence renouvelée
                // laisserait le serveur muet jusqu'à la réinstallation — et
                // personne ne saurait pourquoi.
                void invoke('set_secure_storage', {
                    key: 'licence_etat', value: 'ok',
                }).catch(() => { /* stockage indisponible : rien de bloqué */ });

                if (typeof data.nextVerifyMs === 'number') {
                    nextVerifyMsRef.current = clamp(data.nextVerifyMs, MIN_VERIFY_MS, MAX_VERIFY_MS);
                }
                if (typeof data.graceDays === 'number') {
                    graceMinsRef.current = clamp(data.graceDays, MIN_GRACE_DAYS, MAX_GRACE_DAYS) * 24 * 60;
                }
                if (typeof data.warningDays === 'number') {
                    warningMinsRef.current = clamp(data.warningDays, 0, MAX_GRACE_DAYS) * 24 * 60;
                }

                // --- CAPACITÉS accordées par le Hub (depuis v2.13.0) ---
                //
                // Ce que ce client a le droit d'utiliser : multi-postes,
                // boutique en ligne, pilotage à distance. Rien n'est actif
                // par défaut — on déploie le même POS chez tout le monde, et
                // l'option s'allume quand elle est vendue.
                //
                // Écrites dans le stockage sûr, PAS seulement en mémoire :
                // au prochain démarrage hors ligne, une boutique doit
                // retrouver l'option qu'elle a payée. Une panne de réseau ne
                // reprend jamais ce qui est dû.
                //
                // Un Hub ancien ne renvoie pas ce champ : on ne touche alors
                // à rien plutôt que d'effacer — une mise à jour du Hub ne
                // doit pas couper les options le temps de son déploiement.
                if (Array.isArray(data.capabilities)) {
                    const propres = data.capabilities.filter(
                        (c: unknown): c is string => typeof c === 'string',
                    );
                    await invoke('set_secure_storage', {
                        key: 'capabilities',
                        value: JSON.stringify(propres),
                    }).catch(() => { /* le stockage sûr peut manquer : sans blocage */ });
                    // Le cache mémoire doit oublier : une option accordée dans
                    // le Hub arrive ainsi sans redémarrer l'application.
                    oublierCapacites();
                }

                // --- Notifications Broadcast ---
                //
                // ON PREND LA PREMIÈRE NON ENCORE LUE, PAS LA PLUS RÉCENTE.
                //
                // L'ancienne version ne regardait que `notifications[0]` : si
                // elle avait été fermée, plus rien ne s'affichait — et les
                // messages arrivés juste avant restaient invisibles POUR
                // TOUJOURS, puisqu'ils ne redeviennent jamais le plus récent.
                //
                // Ça n'était pas grave pour des annonces générales ; ça l'est
                // devenu depuis que le Hub annonce par ce canal l'attribution
                // d'une option. Accorder deux options à un client dans la même
                // journée en aurait perdu une : il aurait payé pour quelque
                // chose dont personne ne lui aurait jamais dit qu'il l'avait.
                if (data.notifications && data.notifications.length > 0) {
                    const dismissed: string[] = JSON.parse(
                        localStorage.getItem('yumi_dismissed_notifs') || '[]'
                    );
                    // Les plus récentes d'abord (l'ordre du Hub) : on remonte
                    // jusqu'à la première que le commerçant n'a pas encore vue.
                    const aLire = data.notifications.find((n: Notification) => !dismissed.includes(n.id));
                    setActiveNotif(aLire ?? null);
                } else {
                    setActiveNotif(null);
                }

                // --- Key Synchronization ---
                if (data.licenseKey) {
                    const localKey = await invoke<string>('get_license_key');
                    if (data.licenseKey !== localKey) {
                        await invoke('save_license_key', { key: data.licenseKey });
                        window.location.reload();
                    }
                }

                return 'ok';
            }
        } catch (e) {
            console.error("[LicenseGuard] Hub Unreachable:", e);
        }
        return 'unreachable';
    }, []);


    const dismissNotification = useCallback(() => {
        if (!activeNotif) return;
        const dismissed = JSON.parse(localStorage.getItem('yumi_dismissed_notifs') || '[]');
        dismissed.push(activeNotif.id);
        localStorage.setItem('yumi_dismissed_notifs', JSON.stringify(dismissed));
        setActiveNotif(null);
    }, [activeNotif]);

    /**
     * Manual Activation with Signature Verification.
     */
    const activateLicense = useCallback(async (key: string) => {
        setIsValidating(true);
        setSyncError(false);

        try {
            if (!key || key.trim().length < 10) return { success: false, message: "La clé est trop courte ou vide." };
            if (!YUMI_PROJECT_ID) return { success: false, message: "Configuration erronée : ID Projet manquant dans .env" };

            let sigToVerify = key.trim().split(' ').join('');
            let msgToVerify = state.machineId.trim().toUpperCase();

            console.log("[LicenseGuard] Tentative d'activation pour le projet:", YUMI_PROJECT_ID);
            const parts = sigToVerify.includes('.') ? sigToVerify.split('.') : [];
            if (parts.length === 2) {
                const expiry = parseInt(parts[0], 16);
                msgToVerify = `${YUMI_PROJECT_ID}|${msgToVerify}|${expiry}`;
                sigToVerify = parts[1];
            }

            // --- DUAL-PATH VERIFICATION (v2.5 + v1 Legacy) ---
            const hwid = state.machineId.trim().toUpperCase();

            let valid = await invoke('verify_license', { machineId: msgToVerify, licenseKey: sigToVerify });

            if (!valid && parts.length === 2) {
                const legacyMsg = `${hwid}|${parseInt(parts[0], 16)}`;
                valid = await invoke('verify_license', { machineId: legacyMsg, licenseKey: parts[1] });
            }

            if (valid) {
                await invoke('save_license_key', { key: key.trim() });
                window.location.reload();
                return { success: true };
            }
            return { success: false, message: "Signature cryptographique invalide pour ce PC/Projet." };
        } catch (e: any) {
            console.error("[LicenseGuard] Error:", e);
            return { success: false, message: `Erreur système : ${e.toString()}` };
        } finally {
            setIsValidating(false);
        }
    }, [state.machineId]);

    // --- LifeCycle ---

    useEffect(() => {
        // Le composant est-il toujours monté ? Le signalement d'installation
        // répond APRÈS que l'écran d'activation soit affiché — c'est tout son
        // intérêt —, il faut donc savoir si son résultat a encore un écran où
        // aller.
        let vivant = true;

        const init = async () => {
            // -- 1. Web Preview Check --
            if (!('__TAURI_INTERNALS__' in window)) {
                console.warn("[LicenseGuard] Web Mode: Pass-through activated.");
                setState(prev => ({ ...prev, isLicensed: true }));
                return;
            }

            try {
                // 1. Hardware ID
                const rawHwid: string = await invoke('get_machine_id');
                const hwid = rawHwid.trim().toUpperCase();
                setState(prev => ({ ...prev, machineId: hwid }));

                // 2. Existing License
                const savedLicense = await invoke<string>('get_license_key');
                if (!savedLicense) {
                    // L'ÉCRAN D'ABORD. Il s'affiche exactement comme avant, et
                    // c'est un invariant : le signalement qui suit ne doit rien
                    // retarder ni rien pouvoir casser.
                    setState(prev => ({ ...prev, isLicensed: false }));

                    // ═══ SIGNALER CETTE INSTALLATION AU HUB ═══
                    //
                    // Une machine sans clé n'appelait personne : elle était
                    // parfaitement invisible. Elle se signale désormais — une
                    // fois par 24 h au plus, et JAMAIS si elle est rattachée à
                    // la caisse d'une boutique (voir `signalement.ts`, qui
                    // porte la garde et refuse de parler en cas de doute).
                    //
                    // ⚠️ SANS `await`, ET SANS `throw` POSSIBLE. Hors ligne ou
                    // Hub muet, la fonction rend `null` et il ne se passe
                    // strictement rien de plus qu'avant.
                    void (async () => {
                        const avis = await signalerInstallation({
                            hwid,
                            projectId: YUMI_PROJECT_ID,
                            urlSignal: YUMI_HUB_SIGNAL,
                            appVersion: await getAppVersion(),
                            appaire: appaireRef.current,
                        });
                        if (vivant && avis) {
                            setState(prev => ({ ...prev, avisInstallation: avis }));
                        }
                    })();
                    return;
                }

                // 3. Time Checks (stockage sécurisé Tauri, non modifiable par l'utilisateur)
                const now = Date.now();
                const lastSync = Number(await invoke<string>('get_secure_storage', { key: 'last_sync' }) || '0');
                const lastSeen = Number(await invoke<string>('get_secure_storage', { key: 'last_seen' }) || '0');
                await invoke('set_secure_storage', { key: 'last_seen', value: now.toString() });

                // ═══ UNE PERPÉTUELLE NE SE BLOQUE JAMAIS FAUTE DE HUB ═══
                //
                // Lu ici, sur le disque, parce que c'est ICI que ça compte :
                // au démarrage, sans réseau, avant tout verify. Trente jours
                // de silence ne sont une faute que pour un abonnement.
                //
                // La fraude d'horloge, elle, reste bloquante pour tout le
                // monde : ce n'est pas une panne, c'est une triche.
                let perpetuelle = false;
                try {
                    perpetuelle = (await invoke<string>('get_secure_storage', { key: 'licence_mode' })) === 'perpetuelle';
                } catch { /* stockage vide ou absent : c'est un abonnement */ }
                if (perpetuelle) setState(prev => ({ ...prev, perpetuelle: true }));

                // Clock Fraud Detection
                if (now < lastSeen - 300000) {
                    setState(prev => ({ ...prev, isClockFraud: true, isLicensed: false }));
                    return;
                }

                // Sync Requirement — utilise les valeurs Hub si déjà reçues
                // (verify précédent), sinon les défauts du theme.
                const minsSinceSync = (now - lastSync) / (1000 * 60);
                if (!perpetuelle && lastSync > 0 && minsSinceSync > graceMinsRef.current) {
                    setState(prev => ({ ...prev, isSyncRequired: true, isLicensed: false }));
                    return;
                }

                if (!perpetuelle && lastSync > 0 && minsSinceSync > warningMinsRef.current) {
                    setState(prev => ({ ...prev, isSyncWarning: true }));
                }

                // 4. Crypto Verification
                const parts = savedLicense.split('.');
                let msgToVerify = hwid;
                let sigToVerify = savedLicense;

                if (parts.length === 2) {
                    const expiry = parseInt(parts[0], 16);
                    // Fin d'abonnement dérivée de la clé locale — disponible
                    // hors-ligne, écrasée par la valeur Hub au premier verify.
                    if (Number.isFinite(expiry) && expiry > 0) {
                        setState(prev => ({ ...prev, expiresAt: new Date(expiry).toISOString() }));
                    }
                    if (now > expiry) {
                        // La clé LOCALE paraît expirée — mais l'admin a peut-être
                        // renouvelé côté Hub (la BDD est la source de vérité, et la
                        // clé locale garde l'ancienne date tant que le Hub ne renvoie
                        // pas de clé fraîche). On interroge donc le Hub D'ABORD, en
                        // restant sur l'écran de chargement (isLicensed reste null),
                        // et on n'affiche l'écran "Expirée" que si le Hub confirme
                        // l'expiration OU est injoignable. Évite le flash orange à
                        // chaque démarrage après un renouvellement.
                        setIsValidating(true);
                        const ok = (await verifyWithHub(hwid)) === 'ok';
                        setIsValidating(false);
                        if (!ok) {
                            // Hub a confirmé l'expiration / révocation (déjà reflété
                            // dans le state) ou est injoignable → bloquer en mode
                            // expiré, hors-ligne sur une clé périmée.
                            setState(prev => prev.isLicensed === false
                                ? prev
                                : { ...prev, isExpired: true, isLicensed: false });
                        }
                        return; // Le Hub gère le chemin licencié/renouvelé (et le reload éventuel)
                    }
                    msgToVerify = `${YUMI_PROJECT_ID}|${hwid}|${expiry}`;
                    sigToVerify = parts[1];
                }

                // --- DUAL-PATH BOOT CHECK ---
                let valid = await invoke('verify_license', { machineId: msgToVerify, licenseKey: sigToVerify });

                if (!valid && parts.length === 2) {
                    const legacyMsg = `${hwid}|${parseInt(parts[0], 16)}`;
                    valid = await invoke('verify_license', { machineId: legacyMsg, licenseKey: parts[1] });
                }

                if (valid) {
                    // Accès optimiste basé sur la crypto locale
                    setState(prev => ({ ...prev, isLicensed: true }));

                    // Vérification Hub obligatoire — la BDD est la source de vérité
                    await verifyWithHub(hwid);

                    // Cycles de vérification périodique. Cadence pilotée par
                    // le Hub via `nextVerifyMsRef` (renseigné par verifyWithHub).
                    // setTimeout récursif au lieu de setInterval pour que chaque
                    // tick lise la valeur la plus récente — un changement côté
                    // admin prend effet dès le verify suivant.
                    let timer: ReturnType<typeof setTimeout> | null = null;
                    let cancelled = false;
                    const schedule = () => {
                        if (cancelled) return;
                        timer = setTimeout(async () => {
                            await verifyWithHub(hwid);
                            schedule();
                        }, nextVerifyMsRef.current);
                    };
                    schedule();
                    return () => {
                        cancelled = true;
                        if (timer) clearTimeout(timer);
                    };
                } else {
                    setState(prev => ({ ...prev, isLicensed: false }));
                }
            } catch (e) {
                console.error("[LicenseGuard] Critical Init Error:", e);
                setState(prev => ({ ...prev, isLicensed: false }));
            }
        };

        const cleanupPromise = init();
        return () => {
            vivant = false;
            cleanupPromise.then(cb => cb && cb());
        };
    }, [verifyWithHub]);

    return {
        ...state,
        activeNotif,
        isValidating,
        syncError,
        setSyncError,
        verifyWithHub: () => verifyWithHub(state.machineId),
        activateLicense,
        dismissNotification
    };
}
