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
entrée dans `data/photos.json` avec des valeurs par défaut (`edition_size: 1`,
`remaining_large: 1`, `remaining_10x15: 3`, titre déduit du nom de fichier).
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

## Compléter les métadonnées via un CSV

Une fois les photos importées (titres placeholder, reste vide), le plus
simple pour saisir description/lieu/date/tags en une fois est de passer par
un tableur :

```bash
node scripts/export-csv.mjs
```

Génère `data/photos-import.csv` avec une ligne par photo (référence, titre,
et les colonnes à compléter). Ouvrez-le dans Excel / Numbers / Google Sheets,
remplissez :
- `description`, `location`, `shot_date` (texte libre, ex. `2025-09-12`)
- `tags` : plusieurs tags séparés par `;` (ex. `faune;coucher de soleil`)
- `chapter` : un des chapitres (`Aqua`, `Terra`, `Ignis`, `Aer`, `Fera`, `Homo`, `Reserve`),
  ou vide pour laisser la photo dans "Autres"
- `featured` : `oui` pour mettre la photo en avant dans la section "Selection"
  en tête de galerie, en plus de son chapitre (elle reste aussi visible dans
  son chapitre normal) ; vide sinon
- `edition_size` : laissez vide pour ne pas y toucher, sinon `1` ou `3`
  (à utiliser uniquement lors de cette saisie initiale — voir plus bas,
  ça réinitialise aussi `remaining_large`)

Puis réimportez :

```bash
node scripts/import-csv.mjs data/photos-import.csv
```

Chaque ligne est associée à la photo correspondante via sa référence
(colonne `reference`) et met à jour titre/description/lieu/date/tags/chapitre
dans `data/photos.json`. Vous pouvez relancer l'export/import autant de fois
que nécessaire.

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

## Personnalisation

- `js/config.js` : nom de l'association bénéficiaire, identifiant du formulaire Tally.
- `data/sizes.json` : tarifs des formats (communs à toutes les photos).
- `css/style.css` : couleurs, typographie.

## Déploiement

Le site est 100% statique : n'importe quel hébergeur de fichiers statiques
convient (Netlify, Vercel, GitHub Pages, etc.). Il suffit de déployer le
dossier tel quel — aucune étape de build.
