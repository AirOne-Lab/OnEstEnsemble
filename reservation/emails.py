"""Composition et envoi des deux emails d'une réservation (SMTP Infomaniak)."""
import html
import re
import smtplib
from datetime import datetime
from email.message import EmailMessage
from email.utils import formataddr
from urllib.parse import urljoin

from core import DONS

SMTP_HOTE = "mail.infomaniak.com"
SMTP_PORT = 587
SMTP_DELAI = 30
NOM_AFFICHE = "On Est Ensemble"
MOIS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août",
        "septembre", "octobre", "novembre", "décembre"]
CHEMIN_PHOTO = re.compile(r"photos/[\w-]+\.(?:jpe?g|png)", re.IGNORECASE)
LARGEUR_VIGNETTE = 240


def date_fr(iso):
    d = datetime.strptime(iso, "%Y-%m-%dT%H:%M:%SZ")
    return f"{d.day} {MOIS[d.month - 1]} {d.year}"


def _une_ligne(valeur):
    if "\r" in valeur or "\n" in valeur:
        raise ValueError("retour à la ligne interdit dans un en-tête")
    return valeur


def _signature(config):
    """Nom d'expéditeur et signature : variable SIGNATURE de la fonction (des prénoms n'ont rien à faire dans ce dépôt)."""
    return _une_ligne(config.get("signature") or NOM_AFFICHE)


def _message(config, destinataire, sujet):
    m = EmailMessage()
    m["From"] = formataddr((_signature(config), _une_ligne(config["expediteur"])))
    m["To"] = _une_ligne(destinataire)
    m["Subject"] = _une_ligne(sujet)
    if config.get("reply_to"):
        m["Reply-To"] = _une_ligne(config["reply_to"])
    return m


def _don(r):
    return DONS.get(r.get("don"), "")


def _adresse_photo(config, photo):
    """Adresse publique de la photo, déduite de celle du catalogue ; None si l'une des deux est inattendue."""
    catalogue = config.get("photos_url") or ""
    chemin = str((photo or {}).get("image") or "")
    if not catalogue.startswith("https://") or not CHEMIN_PHOTO.fullmatch(chemin):
        return None
    return urljoin(catalogue, "../" + chemin)


def _html(blocs, image, legende):
    """Version mise en forme : les mêmes paragraphes que le texte, avec la photo en petit après les remerciements."""
    paragraphes = ["<p>" + "<br>".join(html.escape(ligne) for ligne in bloc) + "</p>" for bloc in blocs]
    paragraphes.insert(2, f'<p><img src="{html.escape(image)}" alt="{html.escape(legende)}" width="{LARGEUR_VIGNETTE}" '
                          f'style="display:block;width:auto;height:auto;max-width:{LARGEUR_VIGNETTE}px;max-height:{LARGEUR_VIGNETTE}px;'
                          'border-radius:4px"></p>')
    return ('<!doctype html><html lang="fr"><head><meta charset="utf-8">'
            '<meta name="viewport" content="width=device-width, initial-scale=1"></head>'
            '<body style="font-family:-apple-system,Helvetica,Arial,sans-serif;font-size:15px;line-height:1.55">'
            + "".join(paragraphes) + "</body></html>")


def email_visiteur(r, config, photo=None):
    contact = r["contact"]
    destinataire = config["admin"] if config.get("mode_test") else contact["email"]
    m = _message(config, destinataire, f"Votre réservation {r['id']} – {NOM_AFFICHE}")
    titre = str((photo or {}).get("title") or "").strip()
    legende = f"{titre} ({r['photo']})" if titre else r["photo"]
    blocs = [
        [f"Bonjour {contact['nom']},"],
        [f"Merci pour votre réservation à la galerie {NOM_AFFICHE}."],
        [f"Photo : {legende}, format {r['format'].replace('x', ' × ')} cm",
         f"Mise de côté jusqu'au : {date_fr(r['expire_le'])}",
         *([f"Association choisie : {_don(r)}"] if _don(r) else []),
         f"Référence : {r['id']}"],
        ["Nous vous écrivons très vite pour organiser le règlement par virement. Rien n'a été prélevé."],
        ["À bientôt,", _signature(config)],
    ]
    m.set_content("\n\n".join("\n".join(bloc) for bloc in blocs) + "\n")
    adresse = _adresse_photo(config, photo)
    if adresse:
        m.add_alternative(_html(blocs, adresse, titre or r["photo"]), subtype="html")
    return m


def email_admin(r, config):
    contact = r["contact"]
    m = _message(config, config["admin"], f"Nouvelle réservation {r['id']} – {contact['nom']}")
    m.set_content(
        f"Réservation {r['id']} : photo {r['photo']}, format {r['format']} ({r['pool']}).\n"
        f"Mise de côté jusqu'au {date_fr(r['expire_le'])}.\n"
        + (f"Don fléché vers : {_don(r)}.\n" if _don(r) else "") + "\n"
        f"Nom : {contact['nom']}\nEmail : {contact['email']}\nTéléphone : {contact['telephone'] or '-'}\n"
        f"Message :\n{contact['message'] or '-'}\n\n"
        f"Pour valider :  node scripts/reservations.mjs confirmer {r['id']} --numero N\n"
        f"Pour libérer :  node scripts/reservations.mjs liberer {r['id']}\n"
    )
    return m


def envoyer(config, message, smtp_factory=smtplib.SMTP):
    try:
        with smtp_factory(SMTP_HOTE, SMTP_PORT, timeout=SMTP_DELAI) as smtp:
            smtp.starttls()
            smtp.login(config["login"], config["mot_de_passe"])
            smtp.send_message(message)
        return True
    except Exception:
        return False
