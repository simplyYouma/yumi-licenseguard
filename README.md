# @yumi/licenseguard

Le paquet partagé de licence des caisses Yumi : identité machine, vérification
de la clé signée par le Hub, vérification périodique auprès du Hub, capacités
(options vendues), notifications, mises à jour automatiques. Il est la seule
place où ces décisions vivent : aucun POS n'en garde une copie.

> Contrat d'architecture : `POS_Tauri/.agent/skills/yumi-hub/SKILL.md`.
> Garanties de sécurité réelles, et leurs limites : [SECURITY.md](./SECURITY.md).

## Organisation

```
yumi-licenseguard/
├── src/            TypeScript consommé EN SOURCE par les POS (rien n'est compilé)
│   ├── index.tsx       LicenseGuard et tous les exports publics
│   ├── hooks/          useLicense (vérification, Hub, capacités), useUpdater
│   ├── screens/        écrans bloquants (activation, expirée, révoquée, horloge, synchro)
│   ├── components/     HubNotification, AutoUpdateBanner, AboutPanel, ContratPerpetuel…
│   ├── capacites.ts    capacites(), aCapacite() : les options accordées par le Hub
│   └── signalement.ts  une machine sans clé se signale au Hub
└── tauri/          crate Rust `yumi-licenseguard` : commandes Tauri
                    (identité machine, Ed25519, stockage, mise à jour Android)
```

## Consommer le paquet

Par **tag git**, des deux côtés, toujours le même tag :

```jsonc
// <POS>/package.json
"@yumi/licenseguard": "github:simplyYouma/yumi-licenseguard#v2.25.0"
```

```toml
# <POS>/src-tauri/Cargo.toml
yumi-licenseguard = { git = "https://github.com/simplyYouma/yumi-licenseguard.git", tag = "v2.25.0" }
```

Intégration pas à pas (commandes à enregistrer, CSP, Vite) : [INTEGRATION.md](./INTEGRATION.md).

## Publier une version

1. Mettre la même version dans `package.json` et `tauri/Cargo.toml`, ajouter
   l'entrée de [CHANGELOG.md](./CHANGELOG.md). `npm test` refuse une version
   désalignée ou absente du journal.
2. Commit, tag `vX.Y.Z`, push du tag. Un tag poussé ne se réécrit pas : une
   erreur se corrige par une version suivante.
3. Faire suivre la flotte, depuis `POS_Tauri` :
   `node tools/sync-hub.mjs --derniere` (écrit la cible dans
   `yumi-versions.json`, aligne package.json, Cargo.toml et les deux verrous
   de chaque POS, vérifie la version installée).
   `tools/release.mjs` refuse ensuite de publier un POS qui n'est pas aligné.

## Vérifier

```bash
npm test        # vitest : décisions de la garde, versions alignées
npm run build   # typecheck
```

SemVer strict : une rupture monte le majeur.
