import { useEffect, useState } from 'react';
import { useUpdater } from '../hooks/useUpdater';
import { InstallOverlay } from './InstallOverlay';
import { FenetreMaj, TitreMaj, LigneMaj, BoutonMaj, RangeeBoutons } from './CarteMaj';

/**
 * LA FENÊTRE DE MISE À JOUR, rendue par LicenseGuard pour TOUS les POS.
 *
 * Au démarrage, toutes les ~3 min et à chaque retour au premier plan,
 * `useUpdater` vérifie le Hub. Si une version supérieure est publiée, une
 * fenêtre illustrée s'ouvre au centre (Youma, 21/12/2026) : « Plus tard »
 * la ferme jusqu'au prochain lancement, « Installer » lance l'installation.
 *
 * Après une mise à jour, au premier démarrage de la nouvelle version, la
 * même fenêtre dit « Tout est à jour » une fois.
 *
 * Hors Tauri (preview web) ou sans mise à jour : ne rend rien.
 */

const CLE_VERSION_VUE = 'yumi.maj.version_vue';

/** La version qui tourne, ou null hors Tauri. */
async function versionCourante(): Promise<string | null> {
    try {
        const { getVersion } = await import('@tauri-apps/api/app');
        return await getVersion();
    } catch {
        return null;
    }
}

export function AutoUpdateBanner() {
    const { update } = useUpdater();
    const [installing, setInstalling] = useState(false);
    const [dismissed, setDismissed] = useState(false);
    const [installee, setInstallee] = useState<string | null>(null);

    /* Une version nouvelle depuis la dernière ouverture : elle vient d'être
       installée. Le tout premier lancement (rien de noté) ne dit rien. */
    useEffect(() => {
        let vivant = true;
        void versionCourante().then((v) => {
            if (!vivant || !v) return;
            try {
                const vue = localStorage.getItem(CLE_VERSION_VUE);
                localStorage.setItem(CLE_VERSION_VUE, v);
                if (vue && vue !== v) setInstallee(v);
            } catch { /* stockage indisponible : on ne dit rien */ }
        });
        return () => { vivant = false; };
    }, []);

    // L'installation vit dans l'OVERLAY BLOQUANT partagé : progression en %,
    // activité gelée le temps de l'install, erreurs affichées (jamais figé),
    // annulation possible pendant le téléchargement (Android).
    if (update && installing) {
        return <InstallOverlay update={update} onClose={() => setInstalling(false)} />;
    }

    if (update && !dismissed) {
        return (
            <FenetreMaj zIndex={2147483000}>
                <TitreMaj>Une nouvelle version est prête</TitreMaj>
                <LigneMaj>Corrections et nouveautés. Tes ventes restent en place.</LigneMaj>
                <RangeeBoutons>
                    <BoutonMaj onClick={() => setDismissed(true)}>Plus tard</BoutonMaj>
                    <BoutonMaj plein onClick={() => setInstalling(true)}>Installer la version {update.version}</BoutonMaj>
                </RangeeBoutons>
            </FenetreMaj>
        );
    }

    if (installee) {
        return (
            <FenetreMaj zIndex={2147483000}>
                <TitreMaj>Tout est à jour</TitreMaj>
                <LigneMaj>Version {installee}</LigneMaj>
                <RangeeBoutons>
                    <BoutonMaj plein onClick={() => setInstallee(null)}>Continuer</BoutonMaj>
                </RangeeBoutons>
            </FenetreMaj>
        );
    }

    return null;
}

