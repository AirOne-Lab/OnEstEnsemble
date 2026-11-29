"""Logique pure du module de réservation : aucune entrée-sortie, horloge injectée."""
import hashlib
import re
import unicodedata
from datetime import datetime, timedelta, timezone

DUREE_RESERVATION = timedelta(days=7)
PETIT_TOTAL = 3
MAX_EN_ATTENTE_PAR_CLE = 2
PLAFOND_PAR_JOUR = 30
PURGE_APRES = timedelta(days=30)
DUREE_SAISIE_MIN_MS = 4000
FORMATS_GRAND = ("30x20", "45x30", "60x40")
FORMAT_PETIT = "10x15"
DONS = {"surfrider": "Surfrider Foundation", "secours-populaire": "Secours populaire"}
FORMAT_ISO = "%Y-%m-%dT%H:%M:%SZ"


class Erreur(Exception):
    """Erreur métier ; `code` : invalide, trop_rapide, robot, indisponible, limite, introuvable, transition."""

    def __init__(self, code, message=""):
        super().__init__(message or code)
        self.code = code


def lire_iso(texte):
    return datetime.strptime(texte, FORMAT_ISO).replace(tzinfo=timezone.utc)


def ecrire_iso(dt):
    return dt.astimezone(timezone.utc).strftime(FORMAT_ISO)


def pool_de(format):
    if format in FORMATS_GRAND:
        return "grand"
    if format == FORMAT_PETIT:
        return "petit"
    raise ValueError(f"format inconnu : {format!r}")


def _entier_positif(valeur):
    return valeur if isinstance(valeur, int) and not isinstance(valeur, bool) and valeur > 0 else 0


def total_du_pool(photo, pool):
    return PETIT_TOTAL if pool == "petit" else _entier_positif(photo.get("edition_size"))


def base_du_pool(photo, pool):
    return _entier_positif(photo.get("remaining_10x15" if pool == "petit" else "remaining_large"))


def actives(reservations, maintenant):
    return [
        r for r in reservations
        if r["statut"] == "confirmee"
        or (r["statut"] == "en_attente" and lire_iso(r["expire_le"]) > maintenant)
    ]


def disponibilites(photos, reservations, maintenant):
    actifs = actives(reservations, maintenant)
    resultat = {}
    for photo in photos:
        ref = photo["reference"]
        resultat[ref] = {}
        for pool in ("grand", "petit"):
            du_pool = [r for r in actifs if r["photo"] == ref and r["pool"] == pool]
            en_attente = sum(1 for r in du_pool if r["statut"] == "en_attente")
            restant = max(0, base_du_pool(photo, pool) - len(du_pool))
            resultat[ref][pool] = {"restant": restant, "total": total_du_pool(photo, pool), "en_attente": en_attente}
    return resultat


_INTERDITS_EMAIL = r'@\s,;<>()\[\]"\\'
_EMAIL = re.compile(rf"^[^{_INTERDITS_EMAIL}]+@[^{_INTERDITS_EMAIL}]+\.[^{_INTERDITS_EMAIL}]+$")
_CLE = re.compile(r"^[A-Za-z0-9-]{1,64}$")
_TOLERES_DANS_UN_MESSAGE = "\n\r\t"


def _caractere_interdit(c, une_ligne):
    categorie = unicodedata.category(c)
    if categorie in ("Zl", "Zp"):
        return une_ligne
    return categorie == "Cc" and (une_ligne or c not in _TOLERES_DANS_UN_MESSAGE)


def _texte(payload, champ, maximum, obligatoire=False, une_ligne=True):
    valeur = payload.get(champ, "")
    if valeur is None:
        valeur = ""
    if not isinstance(valeur, str):
        raise Erreur("invalide", f"{champ} doit être du texte")
    valeur = valeur.strip()
    if obligatoire and not valeur:
        raise Erreur("invalide", f"{champ} est obligatoire")
    if len(valeur) > maximum:
        raise Erreur("invalide", f"{champ} est trop long")
    if any(_caractere_interdit(c, une_ligne) for c in valeur):
        raise Erreur("invalide", f"{champ} contient un caractère de contrôle ou un retour à la ligne")
    return valeur


def valider_demande(payload, photos):
    if not isinstance(payload, dict):
        raise Erreur("invalide", "corps invalide")
    if payload.get("piege"):
        raise Erreur("robot")
    duree = payload.get("duree_saisie_ms")
    if isinstance(duree, bool) or not isinstance(duree, (int, float)):
        raise Erreur("invalide", "durée de saisie absente")
    if duree < DUREE_SAISIE_MIN_MS:
        raise Erreur("trop_rapide")
    if payload.get("consentement") is not True:
        raise Erreur("invalide", "consentement obligatoire")
    if payload.get("photo") not in {p["reference"] for p in photos}:
        raise Erreur("invalide", "photo inconnue")
    try:
        pool = pool_de(payload.get("format"))
    except ValueError:
        raise Erreur("invalide", "format inconnu") from None
    if payload.get("don") not in DONS:
        raise Erreur("invalide", "association du don absente ou inconnue")
    nom = _texte(payload, "nom", 100, obligatoire=True)
    email = _texte(payload, "email", 254, obligatoire=True).lower()
    if not _EMAIL.match(email):
        raise Erreur("invalide", "email invalide")
    demande = {
        "photo": payload["photo"], "format": payload["format"], "pool": pool, "don": payload["don"],
        "nom": nom, "email": email,
        "telephone": _texte(payload, "telephone", 30),
        "message": _texte(payload, "message", 2000, une_ligne=False),
    }
    cle = payload.get("cle")
    if cle not in (None, ""):
        if not isinstance(cle, str) or not _CLE.match(cle):
            raise Erreur("invalide", "clé de reprise invalide")
        demande["cle"] = cle
    return demande


def hacher_ip(ip, sel):
    return hashlib.sha256(f"{sel}:{ip}".encode("utf-8")).hexdigest()


def _numero_id(identifiant):
    try:
        return int(identifiant.split("-", 1)[1])
    except (IndexError, ValueError):
        return 0


def creer(reservations, demande, photos, maintenant, ip_hash):
    en_attente = [r for r in actives(reservations, maintenant) if r["statut"] == "en_attente"]
    email = demande["email"].lower()
    if sum(1 for r in en_attente if r["contact"]["email"].lower() == email) >= MAX_EN_ATTENTE_PAR_CLE:
        raise Erreur("limite", "trop de réservations en attente pour cet email")
    if sum(1 for r in en_attente if r["ip_hash"] == ip_hash) >= MAX_EN_ATTENTE_PAR_CLE:
        raise Erreur("limite", "trop de réservations en attente depuis cette adresse")
    jour = ecrire_iso(maintenant)[:10]
    if sum(1 for r in reservations if r["cree_le"][:10] == jour) >= PLAFOND_PAR_JOUR:
        raise Erreur("limite", "plafond journalier atteint")
    photo = next(p for p in photos if p["reference"] == demande["photo"])
    if disponibilites([photo], reservations, maintenant)[photo["reference"]][demande["pool"]]["restant"] < 1:
        raise Erreur("indisponible")
    suivant = max((_numero_id(r["id"]) for r in reservations), default=0) + 1
    reservation = {
        "id": f"R-{suivant:04d}", "photo": demande["photo"], "pool": demande["pool"], "format": demande["format"],
        "statut": "en_attente", "cree_le": ecrire_iso(maintenant),
        "expire_le": ecrire_iso(maintenant + DUREE_RESERVATION), "numero": None, "don": demande["don"],
        "contact": {k: demande[k] for k in ("nom", "email", "telephone", "message")},
        "ip_hash": ip_hash,
    }
    if demande.get("cle"):
        reservation["cle"] = demande["cle"]
    return [*reservations, reservation], reservation


def retrouver(reservations, cle):
    """Réservation déjà créée avec cette clé de reprise (nouvel essai après un délai dépassé), sinon None."""
    if not cle:
        return None
    return next((r for r in reservations if r.get("cle") == cle), None)


def purger(reservations, maintenant):
    """Retire les réservations expirées ou libérées depuis plus de 30 jours (date de référence : `expire_le`)."""
    limite = maintenant - PURGE_APRES
    return [r for r in reservations if r["statut"] == "confirmee" or lire_iso(r["expire_le"]) >= limite]


def _position(reservations, identifiant):
    for i, r in enumerate(reservations):
        if r["id"] == identifiant:
            return i
    raise Erreur("introuvable", f"réservation {identifiant} introuvable")


def confirmer(reservations, photos, identifiant, numero, maintenant):
    i = _position(reservations, identifiant)
    r = reservations[i]
    if r["statut"] != "en_attente":
        raise Erreur("transition", f"{identifiant} est déjà {r['statut']}")
    photo = next((p for p in photos if p["reference"] == r["photo"]), None)
    if photo is None:
        raise Erreur("introuvable", f"photo {r['photo']} absente du catalogue")
    if numero is not None:
        if isinstance(numero, bool) or not isinstance(numero, int) or not 1 <= numero <= total_du_pool(photo, r["pool"]):
            raise Erreur("invalide", "numéro d'exemplaire hors limites")
        if any(x["statut"] == "confirmee" and x["photo"] == r["photo"] and x["pool"] == r["pool"]
               and x["numero"] == numero for x in reservations):
            raise Erreur("invalide", "numéro d'exemplaire déjà attribué")
    if lire_iso(r["expire_le"]) <= maintenant:
        if disponibilites([photo], reservations, maintenant)[r["photo"]][r["pool"]]["restant"] < 1:
            raise Erreur("indisponible", "l'exemplaire a été repris depuis l'expiration")
    return [*reservations[:i], {**r, "statut": "confirmee", "numero": numero}, *reservations[i + 1:]]


def liberer(reservations, identifiant, maintenant):
    i = _position(reservations, identifiant)
    r = reservations[i]
    if r["statut"] == "liberee":
        raise Erreur("transition", f"{identifiant} est déjà libérée")
    return [*reservations[:i], {**r, "statut": "liberee"}, *reservations[i + 1:]]
