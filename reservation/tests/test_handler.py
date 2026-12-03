import contextlib
import io
import json
import logging
import unittest
from datetime import timedelta

import handler
from stockage import StockageMemoire
from tests.fixtures import MAINTENANT, PHOTOS, resa

ORIGINE = "https://airone-lab.github.io"
JETON = "jeton-secret"
ENV = {"ORIGINE_AUTORISEE": ORIGINE, "JETON_ADMIN": JETON, "SEL_IP": "sel", "MODE_TEST": "0",
       "EMAIL_EXPEDITEUR": "projet@exemple.test", "EMAIL_ADMIN": "admin@exemple.test"}


def payload(**remplacements):
    base = {"photo": "P006", "format": "45x30", "nom": "Ana Dupont", "email": "ana@mail.fr", "telephone": "",
            "message": "", "don": "surfrider", "consentement": True, "piege": "", "duree_saisie_ms": 5000}
    base.update(remplacements)
    return base


class Mailer:
    def __init__(self, succes=True):
        self.succes, self.messages = succes, []

    def __call__(self, message):
        self.messages.append(message)
        return self.succes


class SignatureTest(unittest.TestCase):
    def test_la_variable_signature_arrive_dans_l_email_du_visiteur(self):
        banc = Banc(env={"SIGNATURE": " Camille et Dominique "})
        self.assertEqual(banc.appel("POST", "/reserver", payload())["statusCode"], 201)
        self.assertIn("Camille et Dominique", banc.mailer.messages[0]["From"])


class PhotoDansEmailTest(unittest.TestCase):
    def test_l_email_du_visiteur_montre_la_photo_reservee(self):
        photos = [{**p, "image": f"photos/{p['reference']}.jpeg"} for p in PHOTOS]
        banc = Banc(photos=photos, env={"PHOTOS_URL": "https://exemple.test/galerie/data/photos.json"})
        self.assertEqual(banc.appel("POST", "/reserver", payload())["statusCode"], 201)
        mise_en_forme = banc.mailer.messages[0].get_body(preferencelist=("html",)).get_content()
        self.assertIn("https://exemple.test/galerie/photos/P006.jpeg", mise_en_forme)


class Banc:
    def __init__(self, initial=None, photos=PHOTOS, mailer=None, env=None):
        self.stockage = StockageMemoire(initial)
        self.mailer = mailer or Mailer()
        self.photos = photos
        self.app = handler.creer_application({**ENV, **(env or {})}, self.stockage, self.lire_photos, self.mailer,
                                             lambda: MAINTENANT)

    def lire_photos(self):
        if self.photos is None:
            raise RuntimeError("photos.json injoignable")
        return self.photos

    def appel(self, methode, chemin, corps=None, origine=ORIGINE, jeton=None, ip="203.0.113.7"):
        headers = {"x-real-ip": ip}
        if origine:
            headers["Origin"] = origine
        if jeton:
            headers["Authorization"] = f"Bearer {jeton}"
        reponse = self.app({"httpMethod": methode, "path": chemin, "headers": headers,
                            "body": None if corps is None else json.dumps(corps)})
        reponse["json"] = json.loads(reponse["body"]) if reponse["body"] else None
        reponse["entetes"] = {k.lower(): v for k, v in reponse["headers"].items()}
        return reponse

    def stockees(self):
        return self.stockage.lire()[0]


class RoutesPubliquesTest(unittest.TestCase):
    def test_options_204_avec_cors(self):
        r = Banc().appel("OPTIONS", "/reserver")
        self.assertEqual(r["statusCode"], 204)
        self.assertEqual(r["entetes"]["access-control-allow-origin"], ORIGINE)

    def test_origine_etrangere_403(self):
        b = Banc()
        for methode, chemin, corps in (("OPTIONS", "/reserver", None), ("GET", "/disponibilites", None),
                                       ("POST", "/reserver", payload())):
            with self.subTest(methode=methode):
                r = b.appel(methode, chemin, corps, origine="https://pirate.test")
                self.assertEqual(r["statusCode"], 403)
        self.assertEqual(b.stockees(), [])

    def test_sans_origine_403(self):
        self.assertEqual(Banc().appel("GET", "/disponibilites", origine=None)["statusCode"], 403)

    def test_disponibilites_200_forme(self):
        r = Banc([resa("R-0001")]).appel("GET", "/disponibilites")
        self.assertEqual(r["statusCode"], 200)
        self.assertEqual(r["json"]["P006"]["grand"], {"restant": 2, "total": 3, "en_attente": 1})
        self.assertEqual(r["entetes"]["access-control-allow-origin"], ORIGINE)

    def test_route_inconnue_404(self):
        self.assertEqual(Banc().appel("GET", "/nimporte")["statusCode"], 404)

    def test_reserver_succes_201(self):
        b = Banc()
        r = b.appel("POST", "/reserver", payload())
        self.assertEqual(r["statusCode"], 201)
        self.assertEqual(r["json"], {"id": "R-0001", "expire_le": "2026-11-21T10:00:00Z"})
        stockees = b.stockees()
        self.assertEqual(len(stockees), 1)
        self.assertEqual(len(b.mailer.messages), 2)
        self.assertNotEqual(stockees[0]["ip_hash"], "203.0.113.7")

    def test_corps_illisible_400(self):
        b = Banc()
        r = b.app({"httpMethod": "POST", "path": "/reserver", "headers": {"Origin": ORIGINE}, "body": "{pas du json"})
        self.assertEqual(r["statusCode"], 400)

    def test_codes_d_erreur_metier(self):
        b = Banc([resa("R-0001", email="ana@mail.fr", ip_hash="a"), resa("R-0002", email="ana@mail.fr", ip_hash="b")])
        self.assertEqual(b.appel("POST", "/reserver", payload())["statusCode"], 429)
        self.assertEqual(b.appel("POST", "/reserver", payload(email="x@y.fr", duree_saisie_ms=100))["json"]["code"], "trop_rapide")
        self.assertEqual(b.appel("POST", "/reserver", payload(email="x@y.fr", format="99x99"))["json"]["code"], "invalide")
        r = Banc().appel("POST", "/reserver", payload(photo="P002"))
        self.assertEqual((r["statusCode"], r["json"]["code"]), (409, "indisponible"))

    def test_piege_201_factice_sans_stockage(self):
        b = Banc()
        r = b.appel("POST", "/reserver", payload(piege="x"))
        self.assertEqual((r["statusCode"], r["json"]["id"]), (201, "R-0000"))
        self.assertEqual((b.stockees(), b.mailer.messages), ([], []))

    def test_email_en_echec_garde_la_reservation_201(self):
        b = Banc(mailer=Mailer(succes=False))
        r = b.appel("POST", "/reserver", payload())
        self.assertEqual(r["statusCode"], 201)
        stockees = b.stockees()
        self.assertEqual(len(stockees), 1)
        self.assertTrue(stockees[0]["email_en_echec"])

    def test_meme_cle_deux_fois_une_seule_reservation(self):
        b = Banc()
        premiere = b.appel("POST", "/reserver", payload(cle="cle-1"))
        seconde = b.appel("POST", "/reserver", payload(cle="cle-1"))
        self.assertEqual((premiere["statusCode"], seconde["statusCode"]), (201, 201))
        self.assertEqual(premiere["json"], seconde["json"])
        self.assertEqual(len(b.stockees()), 1)
        self.assertEqual(len(b.mailer.messages), 2, "pas de nouveaux emails au rejeu")

    def test_caractere_exotique_refuse_sans_rien_stocker(self):
        b = Banc()
        r = b.appel("POST", "/reserver", payload(nom="Ana\u2028Dupont"))
        self.assertEqual((r["statusCode"], r["json"]["code"]), (400, "invalide"))
        self.assertEqual(b.stockees(), [])

    def test_composition_d_email_impossible_garde_la_reservation_201(self):
        b = Banc(env={"EMAIL_EXPEDITEUR": "a\nb@exemple.test"})
        r = b.appel("POST", "/reserver", payload())
        self.assertEqual(r["statusCode"], 201)
        stockees = b.stockees()
        self.assertEqual(len(stockees), 1)
        self.assertTrue(stockees[0]["email_en_echec"])

    def test_purge_a_chaque_ecriture(self):
        vieille = resa("R-0001", statut="liberee", expire_dans=timedelta(days=-40), email="v@x.fr", ip_hash="v")
        b = Banc([vieille])
        b.appel("POST", "/reserver", payload())
        self.assertEqual([r["id"] for r in b.stockees()], ["R-0002"])

    def test_deux_demandes_pour_le_dernier_exemplaire(self):
        b = Banc()
        reponses = []
        etat = {"fait": False}

        def concurrent(_):
            if not etat["fait"]:
                etat["fait"] = True
                reponses.append(b.appel("POST", "/reserver", payload(photo="P001", email="autre@mail.fr"), ip="198.51.100.9"))

        b.stockage.avant_ecriture = concurrent
        reponses.append(b.appel("POST", "/reserver", payload(photo="P001", email="premier@mail.fr")))
        codes = sorted(r["statusCode"] for r in reponses)
        self.assertEqual(codes, [201, 409])
        self.assertEqual(next(r for r in reponses if r["statusCode"] == 409)["json"]["code"], "indisponible")
        self.assertEqual(len(b.stockees()), 1)

    def test_collision_persistante_409_collision(self):
        b = Banc()
        compteur = {"n": 0}

        def concurrent(st):
            compteur["n"] += 1
            st.ecrire_concurrent([resa(f"R-{900 + compteur['n']}", photo="P002", email=f"c{compteur['n']}@x.fr", ip_hash=f"c{compteur['n']}")])

        b.stockage.avant_ecriture = concurrent
        r = b.appel("POST", "/reserver", payload())
        self.assertEqual((r["statusCode"], r["json"]["code"]), (409, "collision"))

    def test_aucune_donnee_personnelle_dans_les_journaux(self):
        journaux = []

        class Collecteur(logging.Handler):
            def emit(self, record):
                journaux.append(record.getMessage())

        racine = logging.getLogger()
        collecteur = Collecteur(level=logging.DEBUG)
        ancien = racine.level
        racine.addHandler(collecteur)
        racine.setLevel(logging.DEBUG)
        sortie, erreur = io.StringIO(), io.StringIO()
        try:
            with contextlib.redirect_stdout(sortie), contextlib.redirect_stderr(erreur):
                b = Banc(mailer=Mailer(succes=False))
                b.appel("POST", "/reserver", payload(email="secret.visiteur@mail.fr", nom="Nom Secret"))
        finally:
            racine.removeHandler(collecteur)
            racine.setLevel(ancien)
        tout = "\n".join(journaux) + sortie.getvalue() + erreur.getvalue()
        self.assertNotIn("secret.visiteur@mail.fr", tout)
        self.assertNotIn("Nom Secret", tout)

    def test_mode_test_envoie_tout_a_l_administrateur(self):
        b = Banc(env={"MODE_TEST": "1"})
        b.appel("POST", "/reserver", payload())
        self.assertEqual({m["To"] for m in b.mailer.messages}, {"admin@exemple.test"})


class PhotosInjoignablesTest(unittest.TestCase):
    def test_503_sans_ecriture(self):
        b = Banc([resa("R-0001")], photos=None)
        self.assertEqual(b.appel("GET", "/disponibilites")["statusCode"], 503)
        self.assertEqual(b.appel("POST", "/reserver", payload())["statusCode"], 503)
        self.assertEqual(b.appel("POST", "/admin/confirmer", {"id": "R-0001"}, origine=None, jeton=JETON)["statusCode"], 503)
        self.assertEqual([r["id"] for r in b.stockees()], ["R-0001"])


class AdminTest(unittest.TestCase):
    def test_sans_jeton_ou_mauvais_jeton_401(self):
        b = Banc([resa("R-0001")])
        for jeton in (None, "faux", ""):
            with self.subTest(jeton=jeton):
                self.assertEqual(b.appel("GET", "/admin/reservations", origine=None, jeton=jeton)["statusCode"], 401)
        self.assertEqual(b.appel("POST", "/admin/liberer", {"id": "R-0001"}, origine=None)["statusCode"], 401)

    def test_jeton_admin_non_configure_refuse_tout(self):
        b = Banc([resa("R-0001")], env={"JETON_ADMIN": ""})
        self.assertEqual(b.appel("GET", "/admin/reservations", origine=None, jeton="")["statusCode"], 401)

    def test_liste_confirmer_liberer(self):
        b = Banc([resa("R-0001"), resa("R-0002", format="10x15", email="b@x.fr", ip_hash="b")])
        liste = b.appel("GET", "/admin/reservations", origine=None, jeton=JETON)
        self.assertEqual((liste["statusCode"], [r["id"] for r in liste["json"]]), (200, ["R-0001", "R-0002"]))
        ok = b.appel("POST", "/admin/confirmer", {"id": "R-0001", "numero": 2}, origine=None, jeton=JETON)
        self.assertEqual((ok["statusCode"], ok["json"]["statut"]), (200, "confirmee"))
        self.assertEqual(b.stockees()[0]["numero"], 2)
        ok = b.appel("POST", "/admin/liberer", {"id": "R-0002"}, origine=None, jeton=JETON)
        self.assertEqual((ok["statusCode"], ok["json"]["statut"]), (200, "liberee"))

    def test_erreurs_admin(self):
        b = Banc([resa("R-0001", statut="liberee")])
        self.assertEqual(b.appel("POST", "/admin/confirmer", {"id": "R-0009"}, origine=None, jeton=JETON)["statusCode"], 404)
        self.assertEqual(b.appel("POST", "/admin/confirmer", {"id": "R-0001"}, origine=None, jeton=JETON)["statusCode"], 409)
        self.assertEqual(b.appel("POST", "/admin/confirmer", {"numero": 1}, origine=None, jeton=JETON)["statusCode"], 400)


class DiagnosticTest(unittest.TestCase):
    def test_exige_le_jeton(self):
        self.assertEqual(Banc().appel("GET", "/admin/diagnostic", origine=None)["statusCode"], 401)

    def test_tout_va_bien(self):
        r = Banc([resa("R-0001")]).appel("GET", "/admin/diagnostic", origine=None, jeton=JETON)
        self.assertEqual(r["statusCode"], 200)
        self.assertEqual((r["json"]["catalogue"], r["json"]["stockage"]), ("ok", "ok"))
        self.assertEqual(r["json"]["reservations"], 1)

    def test_indique_l_etape_en_echec_sans_valeur(self):
        class Casse(StockageMemoire):
            def lire(self):
                raise PermissionError("AccessDenied pour la cle SECRETE123")

        b = Banc(photos=None)
        b.stockage = Casse()
        b.app = handler.creer_application({**ENV}, b.stockage, b.lire_photos, b.mailer, lambda: MAINTENANT)
        r = b.appel("GET", "/admin/diagnostic", origine=None, jeton=JETON)
        self.assertEqual(r["statusCode"], 200)
        self.assertEqual(r["json"]["catalogue"], "erreur : RuntimeError")
        self.assertEqual(r["json"]["stockage"], "erreur : PermissionError")
        self.assertNotIn("SECRETE123", r["body"])

    def test_variables_presentes_ou_absentes_sans_valeur(self):
        r = Banc(env={"BUCKET": "mon-bucket", "SMTP_MOT_DE_PASSE": ""}).appel(
            "GET", "/admin/diagnostic", origine=None, jeton=JETON)
        variables = r["json"]["variables"]
        self.assertTrue(variables["BUCKET"])
        self.assertFalse(variables["SMTP_MOT_DE_PASSE"])
        self.assertNotIn("mon-bucket", r["body"])


class LecteurPhotosTest(unittest.TestCase):
    def test_cache_de_cinq_minutes(self):
        appels = []
        horloge = {"t": 1000.0}

        def telecharger(url):
            appels.append(url)
            return json.dumps(PHOTOS)

        lire = handler.lecteur_photos("https://exemple.test/photos.json", telecharger, lambda: horloge["t"])
        lire()
        horloge["t"] += 299
        lire()
        self.assertEqual(len(appels), 1)
        horloge["t"] += 2
        lire()
        self.assertEqual(len(appels), 2)

    def test_contenu_invalide_leve(self):
        for brut in ("pas du json", "{}", '[{"sans_reference": 1}]'):
            with self.subTest(brut=brut):
                lire = handler.lecteur_photos("u", lambda url, b=brut: b, lambda: 0.0)
                with self.assertRaises(Exception):
                    lire()


if __name__ == "__main__":
    unittest.main()
