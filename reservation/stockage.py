"""Stockage des réservations : lecture avec version, écriture avec contrôle de version."""
import copy
import json


class Collision(Exception):
    """La version du fichier a changé entre la lecture et l'écriture."""


class StockageMemoire:
    """Stockage en mémoire pour les tests et le serveur local."""

    def __init__(self, initial=None, avant_ecriture=None):
        self._donnees = copy.deepcopy(initial or [])
        self._version = 0
        self.avant_ecriture = avant_ecriture

    def lire(self):
        return copy.deepcopy(self._donnees), str(self._version)

    def ecrire_concurrent(self, reservations):
        """Simule l'écriture d'un autre appel : ajoute `reservations` et change la version."""
        self._donnees = [*self._donnees, *copy.deepcopy(reservations)]
        self._version += 1

    def ecrire(self, reservations, version):
        if self.avant_ecriture:
            self.avant_ecriture(self)
        if version != str(self._version):
            raise Collision()
        self._donnees = copy.deepcopy(reservations)
        self._version += 1
        return str(self._version)


_PRECONDITION = {"PreconditionFailed", "ConditionalRequestConflict", "412"}
_ABSENT = {"NoSuchKey", "404", "NotFound"}


def _code(exception):
    try:
        return str(exception.response["Error"]["Code"])
    except (AttributeError, KeyError, TypeError):
        return None


class StockageS3:
    """Fichier JSON dans un bucket compatible S3 ; `client` suit l'interface de boto3."""

    def __init__(self, client, bucket, cle="reservations.json"):
        self._client, self._bucket, self._cle = client, bucket, cle

    def lire(self):
        try:
            reponse = self._client.get_object(Bucket=self._bucket, Key=self._cle)
        except Exception as e:
            if _code(e) in _ABSENT:
                return [], ""
            raise
        return json.loads(reponse["Body"].read().decode("utf-8")), reponse["ETag"]

    def ecrire(self, reservations, version):
        parametres = {
            "Bucket": self._bucket, "Key": self._cle, "ContentType": "application/json",
            "Body": json.dumps(reservations, ensure_ascii=False).encode("utf-8"),
        }
        parametres["IfMatch" if version else "IfNoneMatch"] = version or "*"
        try:
            return self._client.put_object(**parametres)["ETag"]
        except Exception as e:
            if _code(e) in _PRECONDITION:
                raise Collision() from e
            raise


def modifier(stockage, transformer):
    """Lit, applique `transformer(liste) -> (nouvelle_liste, resultat)`, écrit ; un réessai sur collision."""
    for essai in (1, 2):
        liste, version = stockage.lire()
        nouvelle, resultat = transformer(liste)
        try:
            stockage.ecrire(nouvelle, version)
            return resultat
        except Collision:
            if essai == 2:
                raise
