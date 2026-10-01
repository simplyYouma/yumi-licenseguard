# Sécurité de LicenseGuard : ce qui est garanti, ce qui ne l'est pas

Rédigé le 01/10/2026 en relisant le code de la v2.25.0 (`tauri/src/lib.rs`,
`src/hooks/useLicense.ts`). Ce fichier décrit le code tel qu'il est. S'il
promet un jour plus que le code, c'est lui qui a tort.

## Ce qui est garanti

**La clé de licence est signée par le Hub, et la signature est vérifiée en Rust.**
Une clé a la forme `<échéance en hexadécimal>.<signature>`. La signature
Ed25519 porte sur `projet|machine|échéance` (`verify_license`, clé publique
du Hub écrite en constante dans le crate ; la clé privée est un secret du
Worker et ne quitte jamais le Hub). Conséquences :
- une clé ne s'invente pas ;
- une clé ne passe pas d'une machine à une autre, ni d'une application à une autre ;
- l'échéance ne se prolonge pas en modifiant la clé : la signature casse.

Une ancienne forme (`machine|échéance`, sans projet) reste acceptée pour les
clés émises avant la v2.5.

**`DEV-BYPASS` n'existe pas dans un binaire de production.** La branche est sous
`#[cfg(debug_assertions)]` : elle est retirée à la compilation `--release`.

**Le Hub reste maître de la révocation et de l'échéance.** La caisse vérifie
auprès de `/api/verify` à intervalle réglé par le Hub. Une licence révoquée ou
expirée côté Hub bloque la caisse à la vérification suivante.

**Une mise à jour Android est vérifiée avant installation.** `download_and_install_apk`
vérifie la signature minisign de l'APK avec la clé publique de l'updater avant
d'ouvrir l'installeur système. Sur ordinateur, c'est `tauri-plugin-updater` qui
fait la même vérification.

## Ce qui n'est PAS garanti aujourd'hui

**Rien n'est chiffré sur le poste.** `.license`, `.last_sync`, `.last_seen`,
`.licence_mode`, `.capabilities` et les autres clés du « stockage sûr » sont des
fichiers texte du dossier de données de l'application, écrits par `fs::write`.
Le nom `secure_storage` et le commentaire de `useLicense.ts` (« non modifiable
par l'utilisateur ») disent le contraire : ils sont faux. Un ancien document
d'architecture annonçait un chiffrement AES-256-GCM lié à la machine ; il n'a
jamais été écrit (aucune trace dans l'historique du crate).

**La détection de recul d'horloge est contournable.** Elle compare l'heure
courante à `.last_seen` (5 minutes de tolérance), dans le TypeScript. Effacer
ce fichier, puis reculer l'horloge avant l'échéance signée, garde une clé
expirée valide tant que la caisse ne joint pas le Hub.

**L'obligation de synchronisation se lève en écrivant un fichier.** Le mode
perpétuel est lu dans `.licence_mode` : un poste où l'on y écrit `perpetuelle`
n'exige plus de vérification auprès du Hub. Combiné au point précédent, une
caisse hors ligne peut rester ouverte au-delà de son échéance.

Ces trois points demandent un accès au système de fichiers du poste et ne
concernent qu'un poste qui ne joint plus le Hub. Ils ne permettent ni de
fabriquer une licence, ni d'en déplacer une, ni de lire le commerce d'un autre.

## Ce qu'il faudrait pour les fermer

Sceller ces fichiers (AEAD avec une clé dérivée de l'identité machine) et faire
du mode perpétuel une information SIGNÉE par le Hub, plutôt qu'une chaîne
écrite par la caisse. Les deux changent le format de fichiers déjà présents sur
des postes en service : il faut une lecture des deux formats et une
réécriture au fil de l'eau, jamais une migration qui pourrait bloquer une
caisse au démarrage. À décider et à planifier, pas à glisser dans un correctif.

## Signaler une faille

À Youma Sokona directement, pas dans une issue publique.
