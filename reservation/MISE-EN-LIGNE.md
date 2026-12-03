# Mise en ligne de la fonction de réservation

À faire par le propriétaire du site, dans l'ordre. **Aucune valeur secrète ne s'écrit dans ce dépôt** : elles se saisissent
uniquement dans la console Scaleway (variables « secret ») et dans le fichier `.env` local, ignoré par git.

## 0. Essais préalables (avant de construire quoi que ce soit)

- [ ] Projet Scaleway créé, **alerte de facturation à 1 €** active, aucun moyen de paiement superflu.
- [ ] Bucket Object Storage **privé** en `fr-par`, clés d'accès IAM limitées à ce bucket.
- [ ] Essai d'écriture conditionnelle : un `put_object` avec `IfMatch` périmé doit répondre `412`
      (sinon le stockage JSON n'est pas sûr : revenir à la spec §13 pour une base serverless).
- [ ] Mot de passe d'appareil Infomaniak **distinct** créé pour la boîte d'envoi.
- [ ] Essai SMTP depuis une fonction Scaleway vers `mail.infomaniak.com:587` (STARTTLS).
- [ ] Runtime Python 3.11 ou plus récent ; `import boto3` fonctionne (sinon : étape « boto3 » ci-dessous).

## 1. Construire le paquet

```bash
python3.11 reservation/construire.py
```

Le fichier `reservation/dist/fonction.zip` contient `handler.py`, `core.py`, `stockage.py`, `emails.py`
(et le contenu de `reservation/package/` s'il existe). Il ne contient ni tests ni serveur local.

**boto3** — seulement si l'essai d'import échoue sur Scaleway :

```bash
pip install boto3 -t reservation/package
python3.11 reservation/construire.py
```

## 2. Créer la fonction

- [ ] Namespace de fonctions en `fr-par`, fonction Python 3.11, point d'entrée `handler.handle`, accès HTTP public.
- [ ] Téléverser `fonction.zip`, mémoire minimale (128 Mo), délai maximal 60 s.
- [ ] Variables d'environnement :

| Nom | Contenu | Secret |
|---|---|---|
| `ORIGINE_AUTORISEE` | `https://airone-lab.github.io` (exactement, sans barre finale) | non |
| `PHOTOS_URL` | `https://airone-lab.github.io/OnEstEnsemble/data/photos.json` | non |
| `BUCKET` | nom du bucket privé | non |
| `ACCES_CLE` / `ACCES_SECRET` | clés IAM du bucket | **oui** |
| `JETON_ADMIN` | longue chaîne aléatoire (`openssl rand -hex 32`) | **oui** |
| `SEL_IP` | autre chaîne aléatoire (sert à hacher les adresses IP) | **oui** |
| `SMTP_LOGIN` | adresse de la boîte d'envoi | non |
| `SMTP_MOT_DE_PASSE` | mot de passe d'appareil Infomaniak | **oui** |
| `EMAIL_EXPEDITEUR` | adresse de la boîte d'envoi | non |
| `EMAIL_ADMIN` | adresse qui reçoit les alertes et les réponses | non |
| `MODE_TEST` | `1` pendant les essais (tous les emails vont à `EMAIL_ADMIN`), `0` ensuite | non |
| `SIGNATURE` | facultatif : nom d'expéditeur et signature des emails (vide : « On Est Ensemble ») | non |

## 3. Vérifier de l'extérieur

Remplacer `URL` par l'adresse publique de la fonction.

```bash
curl -s -H 'Origin: https://airone-lab.github.io' "$URL/disponibilites"
```
Attendu : un JSON contenant `P006` (sans l'en-tête `Origin`, la fonction répond `403`).

```bash
curl -s -o /dev/null -w '%{http_code}' -H 'Origin: https://exemple.test' "$URL/disponibilites"
```
Attendu : `403`.

- [ ] Réservation en `MODE_TEST=1` depuis le site local : un email reçu, réservation visible avec `node scripts/reservations.mjs liste`.
- [ ] Console de facturation : consommation visible, alerte à 1 € active ; revérifier après 24 h.
- [ ] Passer `MODE_TEST` à `0`.

## 4. Activer sur le site

- [ ] Renseigner `RESERVATION_API_URL` et `CONTACT_EMAIL` dans `js/config.js`, puis pousser. Tant que
      `RESERVATION_API_URL` est vide, le site garde le formulaire Tally.
- [ ] Créer le fichier `.env` local (ignoré par git) avec `RESERVATION_API_URL` et `RESERVATION_ADMIN_TOKEN`.

## Retour arrière

Vider `RESERVATION_API_URL` dans `js/config.js` : le site revient au formulaire Tally.
