import unittest

import core
from tests.fixtures import PHOTOS


def payload(**remplacements):
    base = {
        "photo": "P006", "format": "45x30", "nom": "Ana Dupont", "email": "ana@mail.fr",
        "telephone": "", "message": "", "don": "surfrider", "consentement": True, "piege": "", "duree_saisie_ms": 5000,
    }
    base.update(remplacements)
    return base


def valider(**remplacements):
    return core.valider_demande(payload(**remplacements), PHOTOS)


class ValidationTest(unittest.TestCase):
    def test_demande_valide_est_nettoyee(self):
        d = valider(email="  Ana@Mail.FR ", nom="  Ana Dupont ")
        self.assertEqual(d["email"], "ana@mail.fr")
        self.assertEqual(d["nom"], "Ana Dupont")
        self.assertEqual((d["photo"], d["format"], d["pool"]), ("P006", "45x30", "grand"))
        self.assertEqual(valider(format="10x15")["pool"], "petit")

    def test_refus_de_demandes_invalides(self):
        cas = {
            "consentement absent": {"consentement": False},
            "consentement en texte": {"consentement": "true"},
            "format inconnu": {"format": "99x99"},
            "photo inconnue": {"photo": "P999"},
            "email sans domaine": {"email": "a@b"},
            "email avec espace": {"email": "a b@c.fr"},
            "nom vide": {"nom": "   "},
            "nom trop long": {"nom": "x" * 101},
            "message trop long": {"message": "x" * 2001},
            "telephone trop long": {"telephone": "1" * 31},
        }
        for nom, remplacement in cas.items():
            with self.subTest(nom):
                with self.assertRaises(core.Erreur) as c:
                    valider(**remplacement)
                self.assertEqual(c.exception.code, "invalide")

    def test_retours_a_la_ligne_refuses_sauf_dans_le_message(self):
        for champ in ("nom", "email", "telephone"):
            for car in ("\r", "\n"):
                with self.subTest(champ=champ, car=repr(car)):
                    valeur = "ana@mail.fr" if champ == "email" else "x"
                    with self.assertRaises(core.Erreur) as c:
                        valider(**{champ: valeur + car + "Bcc: x@y.z"})
                    self.assertEqual(c.exception.code, "invalide")
        self.assertIn("\n", valider(message="ligne 1\nligne 2")["message"])

    def test_caracteres_de_controle_et_separateurs_de_ligne_refuses(self):
        for car in ("\x00", "\x0b", "\x0c", "\x1c", "\x85", "\u2028", "\u2029"):
            for champ in ("nom", "telephone"):
                with self.subTest(champ=champ, car=repr(car)):
                    with self.assertRaises(core.Erreur) as c:
                        valider(**{champ: f"Ana{car}Dupont"})
                    self.assertEqual(c.exception.code, "invalide")
        with self.assertRaises(core.Erreur):
            valider(email="ana\u2028@mail.fr")

    def test_email_avec_virgule_ou_parentheses_refuse(self):
        for email in ("a,b@c.fr", "a(1)@c.fr", "<a>@c.fr", 'a"b@c.fr', "a;b@c.fr", "a[b]@c.fr"):
            with self.subTest(email=email):
                with self.assertRaises(core.Erreur):
                    valider(email=email)

    def test_don_obligatoire_et_limite_aux_associations_connues(self):
        self.assertEqual(valider(don="secours-populaire")["don"], "secours-populaire")
        for don in (None, "", "autre", 3, "Surfrider"):
            with self.subTest(don=don):
                with self.assertRaises(core.Erreur) as c:
                    valider(don=don)
                self.assertEqual(c.exception.code, "invalide")

    def test_cle_d_idempotence_facultative_et_contrainte(self):
        self.assertNotIn("cle", valider())
        self.assertEqual(valider(cle="3f2a-9c1b")["cle"], "3f2a-9c1b")
        for cle in ("a b", "x" * 65, 12, "é"):
            with self.subTest(cle=cle):
                with self.assertRaises(core.Erreur):
                    valider(cle=cle)

    def test_accents_et_apostrophes_conserves(self):
        self.assertEqual(valider(nom="Hélène d'Aubigné")["nom"], "Hélène d'Aubigné")

    def test_piege_rempli(self):
        with self.assertRaises(core.Erreur) as c:
            valider(piege="http://spam")
        self.assertEqual(c.exception.code, "robot")

    def test_saisie_trop_rapide_puis_limite_acceptee(self):
        with self.assertRaises(core.Erreur) as c:
            valider(duree_saisie_ms=3999)
        self.assertEqual(c.exception.code, "trop_rapide")
        valider(duree_saisie_ms=4000)

    def test_duree_absente_ou_non_numerique_invalide(self):
        for valeur in (None, "5000", True):
            with self.subTest(valeur=valeur):
                with self.assertRaises(core.Erreur) as c:
                    valider(duree_saisie_ms=valeur)
                self.assertEqual(c.exception.code, "invalide")

    def test_corps_qui_n_est_pas_un_objet(self):
        with self.assertRaises(core.Erreur) as c:
            core.valider_demande(["x"], PHOTOS)
        self.assertEqual(c.exception.code, "invalide")


if __name__ == "__main__":
    unittest.main()
