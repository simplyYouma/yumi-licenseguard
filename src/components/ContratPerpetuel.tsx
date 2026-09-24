import { useEffect, useState } from 'react';
import { guardTheme } from '../theme';

/**
 * ═══ LE CONTRAT DE LICENCE PERPÉTUELLE, DANS LA CAISSE ═══
 *
 * Quand un client a ACHETÉ le logiciel (mode perpétuel dans le Hub), la
 * page « Contrat & licence » de sa caisse montre un second contrat sous le
 * premier : les clauses propres à l'achat — droit d'usage sans limite de
 * durée, prix de la licence, maintenance annuelle, ce qui se passe quand
 * elle n'est pas renouvelée, réinstallation, résiliation. Et il le SIGNE,
 * de son nom complet, exactement comme le contrat d'abonnement au-dessus.
 *
 * Rien ne s'affiche pour un abonnement : ce contrat n'existe pas pour lui.
 *
 * ═══ D'OÙ VIENNENT LES CHIFFRES ═══
 *
 * Du Hub, à chaque vérification de licence : le prix d'achat, la
 * maintenance annuelle et la date jusqu'à laquelle elle est réglée sont
 * écrits dans le stockage sûr (`licence_maintenance`, voir `useLicense`).
 * Un Hub d'avant le 24/09/2026 ne les envoie pas : les clauses renvoient
 * alors au contrat signé auprès de l'éditeur, sans inventer un montant.
 *
 * La signature vit dans le stockage sûr, à part de celle du contrat
 * d'abonnement (`perpetual_signature_*`) : les deux pièces sont distinctes.
 */

const SIG_NAME_KEY = 'perpetual_signature_name';
const SIG_DATE_KEY = 'perpetual_signature_date';
const MAINT_KEY = 'licence_maintenance';

interface Maintenance {
    etat?: string;
    jusqu_au?: string | null;
    prix_licence_cfa?: number;
    prix_maintenance_cfa?: number;
}

const fr = (n: number) => Math.round(n).toLocaleString('fr-FR').replace(/ /g, ' ');
const dateLongue = (iso: string | null | undefined) => {
    if (!iso) return null;
    const d = new Date(iso.length === 10 ? iso + 'T00:00:00Z' : iso);
    return Number.isNaN(d.getTime()) ? null : d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
};

/** Les clauses, remplies avec ce que la caisse sait. */
export function clausesPerpetuelles(app: string, m: Maintenance): { titre: string; corps: string }[] {
    const prixLicence = m.prix_licence_cfa && m.prix_licence_cfa > 0
        ? `${fr(m.prix_licence_cfa)} francs CFA, payé une fois`
        : 'le prix convenu au contrat signé auprès de l\'éditeur, payé une fois';
    const prixMaint = m.prix_maintenance_cfa && m.prix_maintenance_cfa > 0
        ? `${fr(m.prix_maintenance_cfa)} francs CFA par an`
        : 'le montant annuel convenu au contrat signé auprès de l\'éditeur';
    const jusquAu = dateLongue(m.jusqu_au);
    return [
        {
            titre: 'Objet',
            corps: `L'éditeur concède au client, qui l'accepte, un droit d'usage du logiciel ${app} pour les besoins propres de son établissement, sur la machine principale et les postes rattachés compris, SANS LIMITATION DE DURÉE, moyennant le paiement du prix de la licence. Le client achète le droit d'utiliser le logiciel ; il n'en achète pas la propriété.`,
        },
        {
            titre: 'Durée',
            corps: `La licence n'expire pas. Le logiciel continue de fonctionner sur la machine principale que la maintenance soit ou non renouvelée, dans les conditions de l'article « Maintenance ». La licence ne peut prendre fin que par la résiliation prévue ci-dessous.`,
        },
        {
            titre: 'Prix de la licence',
            corps: `Le prix de la licence est de ${prixLicence}, contre reçu. Il comprend la première année de maintenance. Tant que le prix n'est pas intégralement réglé, la licence est traitée comme un abonnement aux conditions convenues pour le règlement échelonné.`,
        },
        {
            titre: 'Maintenance',
            corps: `La maintenance annuelle est de ${prixMaint}, payable d'avance à chaque date anniversaire${jusquAu ? ` ; elle est réglée jusqu'au ${jusquAu}` : ''}. Elle comprend les corrections et mises à jour du logiciel, l'assistance à distance aux heures ouvrées, et une réinstallation par an sur une autre machine en cas de panne ou de remplacement, l'ancienne machine étant désactivée.

Lorsque la maintenance n'est pas renouvelée à son échéance, et après quinze jours de courtoisie : le logiciel CONTINUE DE FONCTIONNER sur la machine principale avec toutes ses données ; les mises à jour ne sont plus distribuées ; les options du Hub (postes et accès à distance, boutique en ligne, plateforme, livraison) sont suspendues jusqu'au règlement. Le règlement de la maintenance échue rétablit l'ensemble, sans pénalité, pour une année à compter de la date de règlement.`,
        },
        {
            titre: 'Options',
            corps: `Les options sont des services distincts du logiciel, qui reposent sur le Hub de l'éditeur et sont facturés séparément, par abonnement, quel que soit le mode de la licence. Elles cessent à la fin de la période réglée.`,
        },
        {
            titre: 'Propriété et étendue de la licence',
            corps: `Le logiciel, son code, ses écrans et la marque Yumi demeurent la propriété exclusive de l'éditeur. La licence est personnelle, non exclusive et non transférable : le client s'interdit de céder, prêter, louer ou partager le logiciel ou ses clés d'activation, de le décompiler ou d'en contourner les protections, et de l'utiliser pour un autre établissement que celui désigné. Le client reste propriétaire de ses données, qu'il peut exporter à tout moment depuis le module Sauvegarde.`,
        },
        {
            titre: 'Résiliation',
            corps: `Le client peut à tout moment cesser de renouveler la maintenance ; la licence subsiste. Il peut renoncer à la licence par notification écrite ; aucune somme versée n'est alors remboursée. L'éditeur ne peut résilier la licence qu'en cas de manquement grave du client, notamment partage, contrefaçon ou contournement des protections, trente jours après une mise en demeure restée sans effet. En cas de cessation d'activité de l'éditeur, le logiciel continue de fonctionner ; l'éditeur remet au client, sur demande, une clé d'activation ne dépendant plus du Hub.`,
        },
        {
            titre: 'Droit applicable',
            corps: `Le présent contrat est régi par le droit de la République du Mali et, pour ce qui relève d'eux, par les Actes uniformes de l'OHADA. À défaut d'accord amiable dans les trente jours, le différend est porté devant les juridictions compétentes de Bamako. Le contrat complet, numéroté et signé, est conservé par l'éditeur ; le client en reçoit une copie PDF.`,
        },
    ];
}

interface Props {
    className?: string;
}

export function ContratPerpetuel({ className = '' }: Props) {
    const [perpetuelle, setPerpetuelle] = useState(false);
    const [maintenance, setMaintenance] = useState<Maintenance>({});
    const [signedName, setSignedName] = useState<string | null>(null);
    const [signedDate, setSignedDate] = useState<string | null>(null);
    const [draft, setDraft] = useState('');
    const [busy, setBusy] = useState(false);
    const [loaded, setLoaded] = useState(false);

    useEffect(() => {
        if (!('__TAURI_INTERNALS__' in window)) { setLoaded(true); return; }
        void (async () => {
            try {
                const { invoke } = await import('@tauri-apps/api/core');
                const lire = (key: string) => invoke<string>('get_secure_storage', { key }).catch(() => '');
                const [mode, maint, name, date] = await Promise.all([
                    lire('licence_mode'), lire(MAINT_KEY), lire(SIG_NAME_KEY), lire(SIG_DATE_KEY),
                ]);
                setPerpetuelle(mode === 'perpetuelle');
                if (maint) { try { setMaintenance(JSON.parse(maint) as Maintenance); } catch { /* illisible : sans chiffres */ } }
                if (name) { setSignedName(name); setSignedDate(date || null); }
            } catch { /* stockage indisponible : rien à montrer */ }
            setLoaded(true);
        })();
    }, []);

    const sign = async () => {
        const name = draft.trim().replace(/\s+/g, ' ');
        if (name.split(' ').filter((w) => w.length >= 2).length < 2) return;
        setBusy(true);
        try {
            const { invoke } = await import('@tauri-apps/api/core');
            const date = new Date().toISOString();
            await invoke('set_secure_storage', { key: SIG_NAME_KEY, value: name });
            await invoke('set_secure_storage', { key: SIG_DATE_KEY, value: date });
            setSignedName(name);
            setSignedDate(date);
        } catch { /* réessayable */ } finally { setBusy(false); }
    };

    if (!loaded || !perpetuelle) return null;

    const app = guardTheme.config.projectName.replace('{{PROJECT_NAME}}', 'Yumi');
    const clauses = clausesPerpetuelles(app, maintenance);
    const valid = draft.trim().split(/\s+/).filter((w) => w.length >= 2).length >= 2;
    const etiquette: React.CSSProperties = { margin: 0, fontSize: 10, fontWeight: 800, letterSpacing: '0.18em', textTransform: 'uppercase', opacity: 0.5 };

    return (
        <div className={className}
            style={{
                borderTop: '1px solid var(--lg-color-border, rgba(0,0,0,0.1))',
                paddingTop: 22, marginTop: 18,
            }}>
            <p style={etiquette}>Contrat de licence perpétuelle</p>
            <p style={{ margin: '10px 0 0', fontSize: 13, lineHeight: 1.6, opacity: 0.75 }}>
                Cet établissement a acheté {app}. Le contrat ci-dessous complète les conditions
                générales : il dit ce que l'achat comprend, ce que la maintenance annuelle couvre,
                et ce qui se passe si elle n'est pas renouvelée.
            </p>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 16, marginTop: 18 }}>
                {clauses.map((c, i) => (
                    <div key={c.titre}>
                        <p style={{ ...etiquette, opacity: 0.7, letterSpacing: '0.14em' }}>{i + 1}. {c.titre}</p>
                        {c.corps.split('\n\n').map((p, j) => (
                            <p key={j} style={{ margin: '8px 0 0', fontSize: 13, lineHeight: 1.65, opacity: 0.85 }}>{p}</p>
                        ))}
                    </div>
                ))}
            </div>

            {signedName ? (
                <div style={{ borderTop: '1px solid var(--lg-color-border, rgba(0,0,0,0.1))', paddingTop: 18, marginTop: 22 }}>
                    <p style={etiquette}>Acceptation du contrat perpétuel</p>
                    <p style={{ margin: '10px 0 0', fontSize: 13, lineHeight: 1.6, opacity: 0.85 }}>
                        Lu et accepté par{' '}
                        <span style={{ fontStyle: 'italic', fontWeight: 700, fontSize: 16, fontFamily: 'var(--font-display, Georgia, serif)' }}>
                            {signedName}
                        </span>
                        {signedDate && <> le {new Date(signedDate).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })}</>}.
                    </p>
                </div>
            ) : (
                <div style={{ borderTop: '1px solid var(--lg-color-border, rgba(0,0,0,0.1))', paddingTop: 18, marginTop: 22 }}>
                    <p style={etiquette}>Acceptation du contrat perpétuel</p>
                    <p style={{ margin: '8px 0 12px', fontSize: 12, lineHeight: 1.6, opacity: 0.7 }}>
                        En signant de son nom complet, le détenteur de la licence reconnaît avoir lu
                        et accepté l'intégralité du contrat de licence perpétuelle ci-dessus.
                    </p>
                    <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
                        <input
                            type="text"
                            value={draft}
                            onChange={(e) => setDraft(e.target.value)}
                            onKeyDown={(e) => { if (e.key === 'Enter' && valid && !busy) void sign(); }}
                            placeholder="Nom complet (ex. Aïssata Sow)"
                            style={{
                                flex: '1 1 220px', height: 42, padding: '0 16px',
                                borderRadius: 12, fontSize: 14,
                                fontFamily: 'var(--font-display, Georgia, serif)', fontStyle: 'italic',
                                background: 'var(--lg-color-bg-soft, rgba(0,0,0,0.04))',
                                border: '1px solid var(--lg-color-border, rgba(0,0,0,0.12))',
                                color: 'inherit', outline: 'none',
                            }} />
                        <button type="button" onClick={() => void sign()} disabled={!valid || busy}
                            style={{
                                height: 42, padding: '0 22px', borderRadius: 9999,
                                background: 'var(--lg-color-bg, #1c1917)', color: 'var(--lg-color-fg, #fafaf9)',
                                border: 'none', fontSize: 12, fontWeight: 800,
                                letterSpacing: '0.06em', textTransform: 'uppercase',
                                cursor: valid && !busy ? 'pointer' : 'default',
                                opacity: valid && !busy ? 1 : 0.45,
                            }}>
                            {busy ? 'Enregistrement…' : 'Signer et accepter'}
                        </button>
                    </div>
                </div>
            )}
        </div>
    );
}
