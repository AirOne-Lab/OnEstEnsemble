"""Fonction HTTP de réservation : routage, CORS, administration, assemblage pour Scaleway."""
import hmac
import json
import logging
import time
import urllib.request
from datetime import datetime, timezone

import core
import emails
from stockage import Collision, modifier

ORIGINE_PAR_DEFAUT = "https://airone-lab.github.io"
CACHE_PHOTOS_SECONDES = 300
CODES_HTTP = {"invalide": 400, "trop_rapide": 400, "indisponible": 409, "limite": 429,
              "introuvable": 404, "transition": 409}

journal = logging.getLogger("reservation")


def lecteur_photos(url, telecharger, horloge=time.monotonic):
    """Renvoie `lire()` : catalogue des photos téléchargé depuis `url`, gardé 300 s en mémoire."""
    cache = {"photos": None, "date": None}

    def lire():
        if cache["photos"] is not None and horloge() - cache["date"] < CACHE_PHOTOS_SECONDES:
            return cache["photos"]
        photos = json.loads(telecharger(url))
        if not isinstance(photos, list) or not photos or not all(
                isinstance(p, dict) and isinstance(p.get("reference"), str) for p in photos):
            raise ValueError("catalogue de photos invalide")
        cache["photos"], cache["date"] = photos, horloge()
        return photos

    return lire


VARIABLES_ATTENDUES = ("ORIGINE_AUTORISEE", "PHOTOS_URL", "BUCKET", "ACCES_CLE", "ACCES_SECRET", "JETON_ADMIN", "SEL_IP",
                       "SMTP_LOGIN", "SMTP_MOT_DE_PASSE", "EMAIL_EXPEDITEUR", "EMAIL_ADMIN", "MODE_TEST")


def _etat_erreur(exception):
    """Type de l'erreur et code du service s'il existe : jamais le message, qui pourrait citer une valeur."""
    reponse = getattr(exception, "response", None)
    code = reponse.get("Error", {}).get("Code") if isinstance(reponse, dict) else None
    return f"erreur : {type(exception).__name__}" + (f" ({code})" if code else "")


def _reponse(statut, corps=None, entetes=None):
    return {"statusCode": statut, "headers": {"Content-Type": "application/json", "Cache-Control": "no-store",
                                               **(entetes or {})},
            "body": "" if corps is None else json.dumps(corps, ensure_ascii=False)}


def _ip(entetes):
    # Scaleway ajoute l'adresse réelle en fin de X-Forwarded-For : le premier élément est falsifiable.
    suite = [x.strip() for x in entetes.get("x-forwarded-for", "").split(",") if x.strip()]
    return suite[-1] if suite else entetes.get("x-real-ip", "inconnue")


def creer_application(env, stockage, lire_photos, mailer, maintenant):
    origine = env.get("ORIGINE_AUTORISEE") or ORIGINE_PAR_DEFAUT
    jeton_admin = env.get("JETON_ADMIN") or ""
    sel = env.get("SEL_IP") or ""
    config = {"expediteur": env.get("EMAIL_EXPEDITEUR", ""), "reply_to": env.get("EMAIL_ADMIN", ""),
              "admin": env.get("EMAIL_ADMIN", ""), "mode_test": env.get("MODE_TEST") == "1",
              "signature": env.get("SIGNATURE", "").strip(), "photos_url": env.get("PHOTOS_URL", "")}
    cors = {"Access-Control-Allow-Origin": origine, "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
            "Access-Control-Allow-Headers": "Content-Type", "Vary": "Origin"}

    def disponibilites(_corps, _ip_visiteur):
        photos = lire_photos()
        liste, _ = stockage.lire()
        return _reponse(200, core.disponibilites(photos, liste, maintenant()), cors)

    def reserver(corps, ip_visiteur):
        photos = lire_photos()
        now = maintenant()
        try:
            demande = core.valider_demande(corps, photos)
        except core.Erreur as e:
            if e.code == "robot":
                return _reponse(201, {"id": "R-0000", "expire_le": core.ecrire_iso(now + core.DUREE_RESERVATION)}, cors)
            raise
        ip_hash = core.hacher_ip(ip_visiteur, sel)

        def transformer(liste):
            deja = core.retrouver(liste, demande.get("cle"))
            if deja is not None:  # nouvel essai du même visiteur après un délai dépassé : pas de doublon
                return liste, (deja, False)
            # La purge vient après la création : un identifiant purgé ne doit jamais être réutilisé.
            nouvelle, creee = core.creer(liste, demande, photos, now, ip_hash)
            return core.purger(nouvelle, now), (creee, True)

        reservation, nouvelle = modifier(stockage, transformer)
        if not nouvelle:
            return _reponse(201, {"id": reservation["id"], "expire_le": reservation["expire_le"]}, cors)
        try:
            photo = next((p for p in photos if p["reference"] == reservation["photo"]), None)
            envoye = mailer(emails.email_visiteur(reservation, config, photo)) & mailer(emails.email_admin(reservation, config))
        except Exception:  # composition impossible : la réservation reste enregistrée
            envoye = False
        if not envoye:
            journal.warning("email en échec pour %s", reservation["id"])
            try:
                modifier(stockage, lambda liste: (
                    [{**r, "email_en_echec": True} if r["id"] == reservation["id"] else r for r in liste], None))
            except Exception:
                journal.warning("marquage email_en_echec impossible pour %s", reservation["id"])
        return _reponse(201, {"id": reservation["id"], "expire_le": reservation["expire_le"]}, cors)

    def lister(_corps, _ip_visiteur):
        liste, _ = stockage.lire()
        return _reponse(200, [{k: v for k, v in r.items() if k != "ip_hash"} for r in liste])

    def _identifiant(corps):
        identifiant = corps.get("id") if isinstance(corps, dict) else None
        if not isinstance(identifiant, str) or not identifiant:
            raise core.Erreur("invalide", "identifiant manquant")
        return identifiant

    def _resultat(liste, identifiant):
        r = next(x for x in liste if x["id"] == identifiant)
        return _reponse(200, {k: v for k, v in r.items() if k != "ip_hash"})

    def confirmer(corps, _ip_visiteur):
        identifiant = _identifiant(corps)
        photos = lire_photos()
        now = maintenant()
        modifier(stockage, lambda liste: (
            core.confirmer(core.purger(liste, now), photos, identifiant, corps.get("numero"), now), None))
        liste, _ = stockage.lire()
        return _resultat(liste, identifiant)

    def liberer(corps, _ip_visiteur):
        identifiant = _identifiant(corps)
        now = maintenant()
        modifier(stockage, lambda liste: (core.liberer(core.purger(liste, now), identifiant, now), None))
        liste, _ = stockage.lire()
        return _resultat(liste, identifiant)

    def diagnostic(_corps, _ip_visiteur):
        resultat = {"variables": {nom: bool(env.get(nom)) for nom in VARIABLES_ATTENDUES}}
        try:
            resultat["catalogue"] = "ok" if lire_photos() else "vide"
        except Exception as e:
            resultat["catalogue"] = _etat_erreur(e)
        try:
            liste, _ = stockage.lire()
            resultat["stockage"], resultat["reservations"] = "ok", len(liste)
        except Exception as e:
            resultat["stockage"] = _etat_erreur(e)
        return _reponse(200, resultat)

    publiques = {("GET", "/disponibilites"): disponibilites, ("POST", "/reserver"): reserver}
    admin = {("GET", "/admin/diagnostic"): diagnostic, ("GET", "/admin/reservations"): lister, ("POST", "/admin/confirmer"): confirmer,
             ("POST", "/admin/liberer"): liberer}

    def jeton_valide(entetes):
        recu = entetes.get("authorization", "")
        if not jeton_admin or not recu.startswith("Bearer "):
            return False
        return hmac.compare_digest(recu[7:].encode("utf-8"), jeton_admin.encode("utf-8"))

    def application(event):
        methode = (event.get("httpMethod") or "").upper()
        chemin = event.get("path") or ""
        entetes = {str(k).lower(): v for k, v in (event.get("headers") or {}).items()}
        est_admin = chemin.startswith("/admin/")
        try:
            if est_admin:
                if not jeton_valide(entetes):
                    return _reponse(401, {"code": "non_autorise"})
                route = admin.get((methode, chemin))
            else:
                if entetes.get("origin") != origine:
                    return _reponse(403, {"code": "origine"})
                if methode == "OPTIONS":
                    return _reponse(204, None, cors)
                route = publiques.get((methode, chemin))
            if route is None:
                return _reponse(404, {"code": "route"})
            corps = None
            if methode == "POST":
                try:
                    corps = json.loads(event.get("body") or "")
                except ValueError:
                    raise core.Erreur("invalide", "corps illisible") from None
            return route(corps, _ip(entetes))
        except core.Erreur as e:
            return _reponse(CODES_HTTP.get(e.code, 400), {"code": e.code}, None if est_admin else cors)
        except Collision:
            return _reponse(409, {"code": "collision"}, None if est_admin else cors)
        except Exception:
            journal.exception("erreur interne")
            return _reponse(503, {"code": "indisponible_temporairement"}, None if est_admin else cors)

    return application


def _telecharger(url):
    if not url.startswith("https://") and not url.startswith("http://127.0.0.1"):
        raise ValueError("URL du catalogue non sûre")
    with urllib.request.urlopen(url, timeout=10) as reponse:  # noqa: S310 (schéma vérifié ci-dessus)
        return reponse.read().decode("utf-8")


def _maintenant():
    return datetime.now(timezone.utc)


_application = None


def handle(event, context):
    """Point d'entrée Scaleway (`handler.handle`)."""
    global _application
    if _application is None:
        import os
        import boto3  # fourni par l'exécution ou par package/ (voir MISE-EN-LIGNE.md)
        from stockage import StockageS3

        env = dict(os.environ)
        client = boto3.client("s3", endpoint_url=env.get("S3_ENDPOINT", "https://s3.fr-par.scw.cloud"),
                              region_name=env.get("S3_REGION", "fr-par"),
                              aws_access_key_id=env.get("ACCES_CLE"), aws_secret_access_key=env.get("ACCES_SECRET"))
        smtp = {**{"login": env.get("SMTP_LOGIN", ""), "mot_de_passe": env.get("SMTP_MOT_DE_PASSE", "")},
                "expediteur": env.get("EMAIL_EXPEDITEUR", "")}
        _application = creer_application(
            env, StockageS3(client, env["BUCKET"]), lecteur_photos(env["PHOTOS_URL"], _telecharger),
            lambda message: emails.envoyer(smtp, message), _maintenant)
    return _application(event)
