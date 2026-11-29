"""Serveur local d'essai : stockage en mémoire, aucun email envoyé, catalogue lu dans data/photos.json.

Usage : python3.11 reservation/serveur_local.py
Variables facultatives : ORIGINE_AUTORISEE (défaut http://localhost:8000), JETON_ADMIN, PORT.
"""
import json
import os
import sys
from datetime import datetime, timezone
from http.server import BaseHTTPRequestHandler, HTTPServer
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

import handler  # noqa: E402
from stockage import StockageMemoire  # noqa: E402

RACINE = Path(__file__).resolve().parent.parent
HOTE, PORT = "127.0.0.1", int(os.environ.get("PORT", "8760"))


def construire():
    env = {"ORIGINE_AUTORISEE": os.environ.get("ORIGINE_AUTORISEE", "http://localhost:8000"),
           "JETON_ADMIN": os.environ.get("JETON_ADMIN", "jeton-local"), "SEL_IP": "local",
           "EMAIL_EXPEDITEUR": "projet@exemple.test", "EMAIL_ADMIN": "admin@exemple.test"}

    def lire_photos():
        return json.loads((RACINE / "data" / "photos.json").read_text(encoding="utf-8"))

    def mailer(message):
        print(f"[email simulé] {message['Subject']}")  # le sujet seulement : pas de donnée personnelle
        return True

    return handler.creer_application(env, StockageMemoire(), lire_photos, mailer,
                                     lambda: datetime.now(timezone.utc)), env


APPLICATION, ENV = construire()


class Gestionnaire(BaseHTTPRequestHandler):
    def _traiter(self):
        longueur = int(self.headers.get("Content-Length") or 0)
        corps = self.rfile.read(longueur).decode("utf-8") if longueur else None
        reponse = APPLICATION({"httpMethod": self.command, "path": self.path.split("?")[0],
                               "headers": dict(self.headers.items()), "body": corps})
        donnees = reponse["body"].encode("utf-8")
        self.send_response(reponse["statusCode"])
        for nom, valeur in reponse["headers"].items():
            self.send_header(nom, valeur)
        self.send_header("Content-Length", str(len(donnees)))
        self.end_headers()
        self.wfile.write(donnees)

    do_GET = do_POST = do_OPTIONS = _traiter

    def log_message(self, format, *args):
        print(f"{self.command} {self.path.split('?')[0]}")


if __name__ == "__main__":
    print(f"Serveur de réservation local sur http://{HOTE}:{PORT} (origine autorisée : {ENV['ORIGINE_AUTORISEE']})")
    HTTPServer((HOTE, PORT), Gestionnaire).serve_forever()
