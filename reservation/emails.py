"""Composition et envoi des deux emails d'une réservation (SMTP Infomaniak)."""
import smtplib
from datetime import datetime
from email.message import EmailMessage
from email.utils import formataddr

from core import DONS

SMTP_HOTE = "mail.infomaniak.com"
SMTP_PORT = 587
SMTP_DELAI = 30
NOM_AFFICHE = "On Est Ensemble"
MOIS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août",
        "septembre", "octobre", "novembre", "décembre"]


def date_fr(iso):
    d = datetime.strptime(iso, "%Y-%m-%dT%H:%M:%SZ")
    return f"{d.day} {MOIS[d.month - 1]} {d.year}"


def _une_ligne(valeur):
    if "\r" in valeur or "\n" in valeur:
        raise ValueError("retour à la ligne interdit dans un en-tête")
    return valeur


def _message(config, destinataire, sujet):
    m = EmailMessage()
    m["From"] = formataddr((NOM_AFFICHE, _une_ligne(config["expediteur"])))
    m["To"] = _une_ligne(destinataire)
    m["Subject"] = _une_ligne(sujet)
    if config.get("reply_to"):
        m["Reply-To"] = _une_ligne(config["reply_to"])
    return m


def _don(r):
    return DONS.get(r.get("don"), "")


def email_visiteur(r, config):
    contact = r["contact"]
    destinataire = config["admin"] if config.get("mode_test") else contact["email"]
    m = _message(config, destinataire, f"Votre réservation {r['id']} – {NOM_AFFICHE}")
    m.set_content(
        f"Bonjour {contact['nom']},\n\n"
        f"Votre réservation {r['id']} est enregistrée : photo {r['photo']}, format {r['format']}.\n"
        f"Le tirage est mis de côté jusqu'au {date_fr(r['expire_le'])}.\n"
        + (f"Votre don sera reversé à l'association : {_don(r)}.\n" if _don(r) else "") + "\n"
        "Le règlement se fait par virement bancaire : nous vous écrivons avec les coordonnées bancaires. "
        "Sans règlement avant cette date, l'exemplaire est remis à disposition.\n\n"
        "Ceci n'est pas un paiement : aucune somme n'a été prélevée.\n\n"
        f"{NOM_AFFICHE}\n"
    )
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
