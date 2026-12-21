# Journal des versions

Une ligne par version taguée, reconstruite depuis l'historique git le
01/10/2026 (le fichier était annoncé par le README et n'existait pas).
À compléter à CHAQUE tag : un test (`src/versions.test.ts`) refuse une version
de `package.json` absente d'ici.

**Rust** = la version a modifié `tauri/src`. Les autres ne touchent que le
TypeScript : le Cargo.toml d'un POS peut alors rester sur un tag plus ancien
sans conséquence, mais `tools/sync-hub.mjs` aligne les deux de toute façon.

Les POS consomment ce paquet par tag git, jamais par registre. Pour faire
suivre la flotte après un tag : depuis `POS_Tauri`, `node tools/sync-hub.mjs --derniere`.

## 2.26.0 (21/12/2026)
- La mise à jour s'annonce dans une fenêtre illustrée (balançoire), et l'installation se suit en deux colonnes : étapes, Mo reçus, vitesse et temps restant. Premier lancement d'une nouvelle version : « Tout est à jour ».

## 2.25.0 (24/09/2026)
- Le contrat de licence perpétuelle se lit et se signe dans la caisse (`ContratPerpetuel`, `clausesPerpetuelles`).

## 2.24.0 (23/09/2026)
- Une licence perpétuelle ne se bloque jamais faute de Hub (`licence_mode`, `licence_maintenance`).

## 2.23.0 (12/09/2026)
- `livraison_yumi` entre dans la liste des capacités connues.

## 2.22.0 (12/09/2026)
- Notifications : une icône par sujet, plus une par couleur.

## 2.21.0 (04/09/2026)
- Capacité `plateforme_yumi` (la place sur la vitrine commune, vendue à part).

## 2.20.1 (03/09/2026) · Rust
- Version du crate Rust réalignée sur celle du paquet.

## 2.20.0 (03/09/2026)
- L'écran de licence ne rogne plus son contenu.

## 2.19.0 (31/08/2026) · Rust
- Identité machine Windows : plus aucune console noire ne clignote.

## 2.18.0 (29/08/2026) · Rust
- Identité machine Windows sans `wmic` (retiré par Windows) : l'identité ne change plus toute seule.

## 2.17.0 (03/08/2026)
- Une machine sans clé se signale au Hub ; un poste rattaché jamais.

## 2.16.0 (01/08/2026)
- La garde écrit le verdict du Hub là où le Rust peut le lire.

## 2.15.0 (01/08/2026)
- Un poste rattaché à une caisse n'a pas besoin de sa propre clé.

## 2.14.1 (01/08/2026)
- Type explicite (le typecheck de 2.14.0 échouait).

## 2.14.0 (01/08/2026)
- Notifications : la première non lue, et les retours à la ligne.

## 2.13.0 (31/07/2026)
- Le POS lit les capacités accordées par le Hub (`capacites`, `aCapacite`).

## 2.12.0 (31/07/2026)
- « À propos » : un squelette au lieu du vide, vérification réseau après l'affichage.

## 2.11.0 (30/07/2026)
- `AboutPanel` v2.

## 2.10.0 (30/07/2026)
- Page « À propos » et signature d'acceptation du contrat.

## 2.9.0 (29/07/2026) · Rust · rupture
- Mise à jour avec progression, blocage d'activité, erreurs gérées et annulation.

## 2.8.0 (25/07/2026)
- La version de l'application remonte au Hub à chaque vérification.

## 2.7.0 (25/07/2026)
- Mises à jour détectées toutes les 3 min et au retour au premier plan.

## 2.6.0 (21/07/2026) · Rust
- Mise à jour Android native de bout en bout (`download_and_install_apk`).

## 2.5.2 (21/07/2026)
- `useUpdater` désactivé sur Android (l'installation du plugin officiel n'y fait rien).

## 2.5.1 (21/07/2026)
- L'écran « synchronisation requise » se resynchronise seul.

## 2.5.0 (10/06/2026)
- `AutoUpdateBanner` intégrée à `LicenseGuard` ; l'écran « expirée » attend la réponse du Hub.

## 2.4.1 (12/05/2026)
- `UpdateCheckButton`.

## 2.4.0 (12/05/2026)
- Hook `useUpdater`.

## 2.3.0 (11/05/2026)
- Cadence de vérification pilotée par le Hub, et délai de grâce hors ligne.

## 2.2.0 (11/05/2026) · Rust
- Identité machine multiplateforme (Android, iOS, macOS, Linux, Windows).

## 2.1.1 (03/05/2026)
- Nouveau dessin de `HubNotification`.

## 2.1.0 (03/05/2026)
- `HubNotification` et `SyncWarning` sur les classes CSS du paquet.

## 2.0.0 (02/05/2026) · rupture
- Architecture CSS propre au paquet, identité Yumi.

## 1.2.0 (02/05/2026)
- Les six écrans redessinés.

## 1.1.0 (02/05/2026) · Rust
- Nouvel écran d'activation, prop `logoUrl`, contournement de développement.

## 1.0.0 (02/05/2026)
- Premier paquet partagé : licence, identité machine, cryptographie.
