import unittest
from datetime import timedelta

import core
from tests.fixtures import MAINTENANT, PHOTOS, resa


def confirmer(rs, id, numero=None):
    return core.confirmer(rs, PHOTOS, id, numero, MAINTENANT)


def trouver(rs, id):
    return next(r for r in rs if r["id"] == id)


class ConfirmerTest(unittest.TestCase):
    def test_confirmation_avec_numero(self):
        rs = confirmer([resa("R-0001")], "R-0001", 2)
        self.assertEqual((trouver(rs, "R-0001")["statut"], trouver(rs, "R-0001")["numero"]), ("confirmee", 2))

    def test_confirmation_sans_numero(self):
        self.assertIsNone(trouver(confirmer([resa("R-0001")], "R-0001"), "R-0001")["numero"])

    def test_numero_hors_limites_ou_mal_type(self):
        for numero in (0, 4, "2", True, 1.5):
            with self.subTest(numero=numero):
                with self.assertRaises(core.Erreur) as c:
                    confirmer([resa("R-0001")], "R-0001", numero)
                self.assertEqual(c.exception.code, "invalide")

    def test_numero_deja_pris_pour_la_meme_photo_et_le_meme_pool(self):
        rs = [resa("R-0001", statut="confirmee", numero=2), resa("R-0002", format="30x20")]
        with self.assertRaises(core.Erreur) as c:
            confirmer(rs, "R-0002", 2)
        self.assertEqual(c.exception.code, "invalide")

    def test_meme_numero_autorise_pour_un_autre_pool_ou_une_autre_photo(self):
        rs = [resa("R-0001", statut="confirmee", numero=2, photo="P001"),
              resa("R-0002", statut="confirmee", numero=2, format="10x15"), resa("R-0003")]
        self.assertEqual(trouver(confirmer(rs, "R-0003", 2), "R-0003")["numero"], 2)

    def test_identifiant_introuvable(self):
        with self.assertRaises(core.Erreur) as c:
            confirmer([], "R-0001")
        self.assertEqual(c.exception.code, "introuvable")

    def test_transitions_interdites(self):
        for statut in ("liberee", "confirmee"):
            with self.subTest(statut=statut):
                with self.assertRaises(core.Erreur) as c:
                    confirmer([resa("R-0001", statut=statut)], "R-0001")
                self.assertEqual(c.exception.code, "transition")

    def test_confirmer_une_expiree_dont_l_exemplaire_a_ete_repris(self):
        rs = [resa("R-0001", photo="P001", expire_dans=timedelta(days=-1)),
              resa("R-0002", photo="P001", email="x@x.fr", ip_hash="x")]
        with self.assertRaises(core.Erreur) as c:
            confirmer(rs, "R-0001")
        self.assertEqual(c.exception.code, "indisponible")

    def test_confirmer_une_expiree_sans_concurrent(self):
        rs = confirmer([resa("R-0001", photo="P001", expire_dans=timedelta(days=-1))], "R-0001")
        self.assertEqual(trouver(rs, "R-0001")["statut"], "confirmee")

    def test_la_liste_d_origine_n_est_pas_modifiee(self):
        origine = [resa("R-0001")]
        confirmer(origine, "R-0001", 1)
        self.assertEqual(origine[0]["statut"], "en_attente")


class LibererTest(unittest.TestCase):
    def test_liberer_en_attente_ou_confirmee(self):
        for statut in ("en_attente", "confirmee"):
            with self.subTest(statut=statut):
                rs = core.liberer([resa("R-0001", statut=statut)], "R-0001", MAINTENANT)
                self.assertEqual(rs[0]["statut"], "liberee")

    def test_liberer_deux_fois_ou_inconnue(self):
        with self.assertRaises(core.Erreur) as c:
            core.liberer([resa("R-0001", statut="liberee")], "R-0001", MAINTENANT)
        self.assertEqual(c.exception.code, "transition")
        with self.assertRaises(core.Erreur) as c:
            core.liberer([], "R-0009", MAINTENANT)
        self.assertEqual(c.exception.code, "introuvable")


if __name__ == "__main__":
    unittest.main()
