# OnEstEnsemble — Galerie photo

Site statique (HTML/CSS/JS, sans framework ni build) pour présenter une galerie
de ~60 photos et recueillir des demandes d'intérêt pour des tirages en édition
limitée.

## Lancer le site en local

```bash
python3 -m http.server 8000
```

Puis ouvrir http://localhost:8000. (Un serveur local est nécessaire : ouvrir
`index.html` directement en `file://` bloque le chargement de `data/photos.json`.)

## Importer les photos

Les photos et leurs métadonnées vivent dans `data/photos.json` (un tableau
simple, aucune base de données). Pour importer un lot de photos d'un coup :

```bash
node scripts/import-photos.mjs /chemin/vers/dossier-de-photos
```

Le script copie chaque image dans `/photos`, la redimensionne pour le web
(2000px de long côté maximum, compression JPEG qualité 82 via `sips`, l'outil
d'image intégré à macOS — vos fichiers originaux dans le dossier source ne
sont pas modifiés), lui attribue une référence (P001, P002…) et ajoute une
entrée dans `data/photos.json` avec des valeurs par défaut (`edition_size: 5`,
`remaining_large: 5`, `remaining_10x15: 5`, titre déduit du nom de fichier ; le
total de 5 petits formats est aussi fixé dans `js/app.js` et `reservation/core.py`).
Il ne réimporte jamais deux fois le même fichier. Éditez ensuite
`data/photos.json` à la main pour compléter titre, description, lieu, date et
tags.

Pour classer directement les photos par chapitre à l'import, organisez le
dossier source en sous-dossiers (un par chapitre, ex. `Aqua/`, `Terra/`…) :
les photos placées à la racine du dossier source n'ont pas de chapitre, celles
dans un sous-dossier récupèrent son nom comme `chapter`.

Le script utilise `sips`, disponible uniquement sur macOS.

Pour supprimer une photo :

```bash
node scripts/import-photos.mjs --remove P003
```

Pour lister les photos existantes et leur stock restant :

```bash
node scripts/import-photos.mjs --list
```

## Remplacer des photos par une version plus définie

L'import ne sait pas inventer de détails : un original de 1086 px, agrandi à 2000 px, reste
pixelisé (et un tirage de 60×40 cm exige bien davantage). Pour remplacer une photo par un fichier
plus grand, déposez-le dans un dossier, nommé d'après sa référence (`P062.jpg`) ou son nom
d'origine, puis lancez :

```bash
node scripts/remplacer-photos.mjs ~/Desktop/photos-hd .
```

Un fichier qui n'est pas plus grand que l'original est ignoré ; l'image du site est limitée à
2000 px. Si les originaux sont dans `_Galerie/`, ils servent de référence pour la comparaison.

## Compléter les titres et descriptions dans un tableur

```bash
node scripts/export-csv.mjs
```

Crée `data/photos-import.csv` avec **une ligne par photo affichée sur le site**
(les chapitres masqués, comme « Reserve », n'y figurent pas), dans l'ordre du site.
Ouvrez-le dans Excel, Numbers ou Google Sheets. Colonnes :

- `reference`, `fichier`, `chapitre` : pour vous repérer, ne pas modifier ;
- `title` : le nom de la photo (aujourd'hui, le nom du fichier) ; une cellule vide laisse le titre actuel ;
- `description` : le petit texte affiché sous la photo ;
- `location`, `shot_date` (texte libre, ex. `2025-09-12`) ;
- `tags` : séparés par une virgule.

Enregistrez en **CSV** (UTF-8), puis réimportez :

```bash
node scripts/import-csv.mjs data/photos-import.csv
```

Seules les colonnes présentes dans le fichier sont appliquées : le chapitre, la
mise en avant et le stock ne sont jamais touchés. Vous pouvez relancer l'export
et l'import autant de fois que nécessaire. Le fichier est ignoré par git.

Pour l'ancien export complet (toutes les photos, avec `chapter`, `featured` et
`edition_size`, à utiliser seulement pour la saisie initiale) :
`node scripts/export-csv.mjs --complet`.

## Chapitres

La galerie regroupe les photos par chapitre (`Aqua`, `Terra`, `Ignis`, `Aer`,
`Fera`, `Homo`, dans cet ordre fixe), avec un titre par section, un espacement
généreux entre chapitres, et une navigation rapide en haut de page pour sauter
directement à une section. Les photos sans chapitre assigné (ou avec une
valeur non reconnue) sont regroupées dans une section "Autres" à la fin.
L'assignation se fait via la colonne `chapter` du CSV (voir ci-dessus) ou
directement dans `data/photos.json`.

Un dossier `Selection/` dans `_Galerie` fonctionne différemment : il ne
définit pas de chapitre, il marque les photos qu'il contient comme
`featured: true`. Ces photos apparaissent dans une section "Selection" mise
en avant (gras, couleur `#1b4b5a`, en tête de galerie) **en plus** de leur
chapitre habituel — elles ne le quittent pas. En pratique, mettez une copie
du fichier dans `Selection/` tout en le laissant dans son chapitre d'origine.

Si vous réorganisez les photos entre les sous-dossiers de `_Galerie` après
import (pour changer leur chapitre), resynchronisez `data/photos.json` avec
l'emplacement actuel des fichiers :

```bash
node scripts/sync-chapters.mjs
```

La section « Selection » se masque avec `SHOW_SELECTION: false` dans `js/config.js`
(`true` pour la réafficher) ; les photos restent dans leur chapitre.

Pour **masquer un chapitre** du site sans toucher aux données, ajoutez son nom à
`HIDDEN_CHAPTERS` dans `js/config.js` (par défaut `["Reserve"]`) ; retirez-le pour
le réafficher. Masquer n'est pas protéger : les fichiers image restent publics
dans le dépôt.

## Menu « Lieu »

Le menu filtre la galerie par continent, d'après le **pays, écrit en dernier**
dans `location` (ex. `Fitz Roy, Argentine`) ; sur les vignettes, ce pays occupe
seul la dernière ligne. Un pays nouveau s'ajoute à la liste `CONTINENTS` de
`js/app.js`, sinon ses photos se rangent sous « Autres lieux ». Les `tags` restent
dans les données mais ne sont plus affichés sur le site.

## Gestion du stock

Après une vente hors ligne, éditez directement `data/photos.json` :
décrémentez `remaining_large` (pour du 60x40/45x30/30x20) ou `remaining_10x15`
(pour du 10x15). Le site se met à jour au prochain chargement de page.

## Formulaire de demande de tirage

Le bouton "Je suis intéressé·e par un tirage" ouvre un formulaire Tally en
iframe (aucun backend à héberger). Étapes :

1. Créer un compte sur https://tally.so et un formulaire avec les champs :
   - Nom (texte court, obligatoire)
   - Email (obligatoire)
   - Format souhaité (liste déroulante à choix unique : 10x15 / 30x20 / 45x30 / 60x40)
   - Message (paragraphe, optionnel)
   - Un champ caché nommé `photo_reference`
   - Un champ caché nommé `photo_title`
2. Récupérer l'identifiant du formulaire dans son URL d'édition
   (`https://tally.so/forms/XXXXXX/edit` → `XXXXXX`).
3. Le coller dans `js/config.js`, clé `TALLY_FORM_ID`.

Les deux champs cachés reçoivent automatiquement la référence et le titre de
la photo consultée (passés en paramètre d'URL par le site) et apparaissent
dans chaque réponse reçue sur Tally.

## Réservation sans paiement (module facultatif)

Le visiteur choisit un format, remplit un formulaire intégré au site et le
tirage est mis de côté **7 jours**, automatiquement. Aucun paiement en ligne :
le règlement se fait par virement, vous écrivez vous-même avec les
coordonnées bancaires (elles ne figurent jamais sur le site ni dans les
emails automatiques).

Fonctionnement :

- une fonction Scaleway (France, `reservation/`) garde les réservations dans
  un fichier JSON d'un bucket **privé** et envoie deux emails (visiteur et
  vous) par SMTP Infomaniak ;
- le site lit les disponibilités dans cette fonction : stock de
  `data/photos.json` moins les réservations confirmées et les mises de côté
  encore actives ; si la fonction ne répond pas, le site affiche les valeurs
  de `photos.json` ;
- tant que `RESERVATION_API_URL` est vide dans `js/config.js`, le site garde
  le formulaire Tally ci-dessus. **Retour arrière** : vider cette valeur
  rétablit Tally immédiatement.

**Règle de stock : une vente conclue par le module ne se retire pas de
`photos.json`.** Le module compte lui-même les réservations confirmées. Seules
les ventes faites hors module (voir « Gestion du stock ») se retirent à la main.

Gérer les réservations (le fichier `.env`, ignoré par git, contient
`RESERVATION_API_URL` et `RESERVATION_ADMIN_TOKEN`) :

```bash
node scripts/reservations.mjs liste
node scripts/reservations.mjs confirmer R-0007 --numero 2
node scripts/reservations.mjs liberer R-0007
```

`confirmer` à la réception du virement (le numéro d'exemplaire est facultatif) ;
`liberer` pour remettre l'exemplaire à disposition avant les 7 jours. Sans
action, une mise de côté expire seule et l'exemplaire redevient disponible.

Essayer en local, sans rien envoyer ni stocker de réel :

```bash
python3 -m http.server 8752
ORIGINE_AUTORISEE=http://localhost:8752 python3 reservation/serveur_local.py
```

puis renseigner temporairement `RESERVATION_API_URL: "http://127.0.0.1:8760"`
dans `js/config.js` (sans le commiter).

Mise en ligne de la fonction : `reservation/MISE-EN-LIGNE.md`. Tests :

```bash
python3 -m unittest discover -s reservation/tests -t reservation
node --test "tests/js/*.test.js" "tests/scripts/*.test.mjs"
```

Budget : 0 €. Une **alerte de facturation à 1 €** doit être active dans la
console Scaleway. Aucun secret (jetons, mots de passe, clés) ni adresse
personnelle ne va dans le dépôt : tout passe par les variables
d'environnement de la fonction et par `.env`.

## Personnalisation

- `js/config.js` : associations proposées pour le don (`ASSOCIATIONS`), sections masquées, identifiant du formulaire Tally, adresse de la fonction de réservation (`RESERVATION_API_URL`) et adresse de secours (`CONTACT_EMAIL`, publique si renseignée).
- `data/sizes.json` : tarifs des formats (communs à toutes les photos).
- `css/style.css` : couleurs, typographie.

## Versions des fichiers (cache du navigateur)

`index.html` référence les fichiers du site avec un numéro de version (`js/app.js?v=53365551`) : sans cela,
un navigateur peut garder un ancien `app.js` avec un nouvel `index.html` et le site s'affiche de travers
(par exemple un texte coupé sans bouton « Lire la suite »). **Après toute modification de `css/` ou `js/`,
et avant de commiter :**

```bash
node scripts/stamp-assets.mjs
```

## Déploiement

Le site est 100% statique : n'importe quel hébergeur de fichiers statiques
convient (Netlify, Vercel, GitHub Pages, etc.). Il suffit de déployer le
dossier tel quel — aucune étape de build.
