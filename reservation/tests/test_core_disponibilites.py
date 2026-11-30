import unittest
from datetime import timedelta

import core
from tests.fixtures import MAINTENANT, PHOTOS, resa


def dispo(reservations, photos=PHOTOS):
    return core.disponibilites(photos, reservations, MAINTENANT)


class DisponibilitesTest(unittest.TestCase):
    def test_sans_reservation_rend_le_stock_de_base(self):
        d = dispo([])
        self.assertEqual(d["P006"]["grand"], {"restant": 3, "total": 3, "en_attente": 0})
        self.assertEqual(d["P006"]["petit"], {"restant": 5, "total": 5, "en_attente": 0})

    def test_en_attente_active_retire_un_exemplaire(self):
        g = dispo([resa(expire_dans=timedelta(days=3))])["P006"]["grand"]
        self.assertEqual((g["restant"], g["en_attente"]), (2, 1))

    def test_expiration_a_la_seconde_exacte(self):
        g = dispo([resa(expire_dans=timedelta(0))])["P006"]["grand"]
        self.assertEqual((g["restant"], g["en_attente"]), (3, 0))

    def test_confirmee_compte_meme_apres_sa_date(self):
        g = dispo([resa(statut="confirmee", expire_dans=timedelta(days=-10))])["P006"]["grand"]
        self.assertEqual((g["restant"], g["en_attente"]), (2, 0))

    def test_liberee_ne_compte_pas(self):
        g = dispo([resa(statut="liberee")])["P006"]["grand"]
        self.assertEqual(g["restant"], 3)

    def test_pool_grand_partage_entre_les_trois_formats(self):
        rs = [resa("R-0001", format="30x20"), resa("R-0002", format="60x40")]
        self.assertEqual(dispo(rs)["P006"]["grand"]["restant"], 1)

    def test_petit_format_independant(self):
        d = dispo([resa(format="10x15")])["P006"]
        self.assertEqual((d["grand"]["restant"], d["petit"]["restant"]), (3, 4))

    def test_restant_jamais_negatif(self):
        rs = [resa("R-0001", photo="P001", statut="confirmee"), resa("R-0002", photo="P001", statut="confirmee")]
        self.assertEqual(dispo(rs)["P001"]["grand"]["restant"], 0)

    def test_stock_de_base_absent_ou_invalide(self):
        photos = [{"reference": "PX", "edition_size": 3}, {"reference": "PY", "edition_size": 3, "remaining_large": "abc", "remaining_10x15": None}]
        d = dispo([], photos)
        self.assertEqual(d["PX"]["grand"]["restant"], 0)
        self.assertEqual(d["PY"]["grand"]["restant"], 0)
        self.assertEqual(d["PY"]["petit"]["restant"], 0)

    def test_pool_de_inconnu_leve(self):
        with self.assertRaises(ValueError):
            core.pool_de("99x99")


if __name__ == "__main__":
    unittest.main()
