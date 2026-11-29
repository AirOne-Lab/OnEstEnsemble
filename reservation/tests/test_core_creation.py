import unittest
from datetime import timedelta

import core
from tests.fixtures import MAINTENANT, PHOTOS, iso, resa


def demande(**remplacements):
    base = {"photo": "P006", "format": "45x30", "pool": "grand", "nom": "Ana", "email": "ana@mail.fr",
            "telephone": "", "message": "", "don": "secours-populaire"}
    base.update(remplacements)
    return base


def creer(reservations, ip_hash="ip1", **remplacements):
    return core.creer(reservations, demande(**remplacements), PHOTOS, MAINTENANT, ip_hash)


class CreationTest(unittest.TestCase):
    def test_don_conserve(self):
        _, r = creer([])
        self.assertEqual(r["don"], "secours-populaire")

    def test_cle_conservee_et_retrouvee(self):
        liste, r = creer([], cle="abc-123")
        self.assertEqual(r["cle"], "abc-123")
        self.assertEqual(core.retrouver(liste, "abc-123"), r)
        self.assertIsNone(core.retrouver(liste, "autre"))
        self.assertIsNone(core.retrouver(liste, None))
        _, sans = creer([])
        self.assertNotIn("cle", sans)

    def test_premiere_puis_deuxieme_reservation(self):
        liste, r1 = creer([], email="a@x.fr", ip_hash="i1")
        liste, r2 = creer(liste, email="b@x.fr", ip_hash="i2")
        self.assertEqual((r1["id"], r2["id"]), ("R-0001", "R-0002"))
        self.assertEqual(len(liste), 2)

    def test_reservation_creee(self):
        liste, r = creer([])
        self.assertEqual(r["statut"], "en_attente")
        self.assertEqual(r["cree_le"], "2026-11-14T10:00:00Z")
        self.assertEqual(r["expire_le"], "2026-11-21T10:00:00Z")
        self.assertIsNone(r["numero"])
        self.assertEqual(r["contact"], {"nom": "Ana", "email": "ana@mail.fr", "telephone": "", "message": ""})
        self.assertEqual((r["photo"], r["pool"], r["format"], r["ip_hash"]), ("P006", "grand", "45x30", "ip1"))

    def test_l_identifiant_suit_le_plus_grand_existant(self):
        _, r = creer([resa("R-0041", email="z@z.fr", ip_hash="z", statut="liberee")])
        self.assertEqual(r["id"], "R-0042")

    def test_refus_si_plus_d_exemplaire(self):
        with self.assertRaises(core.Erreur) as c:
            creer([], photo="P002")
        self.assertEqual(c.exception.code, "indisponible")

    def test_refus_si_les_mises_de_cote_epuisent_le_pool(self):
        with self.assertRaises(core.Erreur) as c:
            creer([resa("R-0001", photo="P001", email="x@x.fr", ip_hash="x")], photo="P001")
        self.assertEqual(c.exception.code, "indisponible")

    def test_troisieme_reservation_du_meme_email(self):
        rs = [resa("R-0001", email="ana@mail.fr", ip_hash="a"), resa("R-0002", email="ana@mail.fr", ip_hash="b")]
        with self.assertRaises(core.Erreur) as c:
            creer(rs, ip_hash="c")
        self.assertEqual(c.exception.code, "limite")
        creer(rs, ip_hash="c", email="autre@mail.fr")

    def test_email_compare_sans_casse(self):
        rs = [resa("R-0001", email="Ana@Mail.fr", ip_hash="a"), resa("R-0002", email="ANA@mail.fr", ip_hash="b")]
        with self.assertRaises(core.Erreur) as c:
            creer(rs, ip_hash="c")
        self.assertEqual(c.exception.code, "limite")

    def test_limite_par_ip_hash(self):
        rs = [resa("R-0001", email="a@x.fr", ip_hash="ip1"), resa("R-0002", email="b@x.fr", ip_hash="ip1")]
        with self.assertRaises(core.Erreur) as c:
            creer(rs, ip_hash="ip1", email="c@x.fr")
        self.assertEqual(c.exception.code, "limite")

    def test_expirees_et_confirmees_ne_comptent_pas_dans_les_limites(self):
        rs = [resa("R-0001", expire_dans=timedelta(seconds=0)), resa("R-0002", statut="confirmee"),
              resa("R-0003", statut="liberee")]
        creer(rs)

    def test_plafond_de_30_par_jour(self):
        aujourd_hui = [resa(f"R-{i:04d}", photo="P006", email=f"u{i}@x.fr", ip_hash=f"h{i}", statut="liberee",
                            cree_le=MAINTENANT - timedelta(hours=1)) for i in range(1, 31)]
        with self.assertRaises(core.Erreur) as c:
            creer(aujourd_hui, ip_hash="neuf", email="neuf@x.fr")
        self.assertEqual(c.exception.code, "limite")

    def test_les_creations_de_la_veille_ne_comptent_pas(self):
        hier = [resa(f"R-{i:04d}", email=f"u{i}@x.fr", ip_hash=f"h{i}", statut="liberee",
                     cree_le=MAINTENANT - timedelta(days=1)) for i in range(1, 31)]
        creer(hier, ip_hash="neuf", email="neuf@x.fr")

    def test_creer_ne_modifie_pas_la_liste_d_origine(self):
        origine = []
        creer(origine)
        self.assertEqual(origine, [])


class HachageTest(unittest.TestCase):
    def test_hachage_stable_et_sale(self):
        h = core.hacher_ip("203.0.113.7", "sel1")
        self.assertEqual(h, core.hacher_ip("203.0.113.7", "sel1"))
        self.assertNotEqual(h, core.hacher_ip("203.0.113.7", "sel2"))
        self.assertEqual(len(h), 64)
        self.assertNotIn("203.0.113.7", h)


class PurgeTest(unittest.TestCase):
    def test_purge(self):
        vieille_liberee = resa("R-0001", statut="liberee", expire_dans=timedelta(days=-31))
        liberee_recente = resa("R-0002", statut="liberee", expire_dans=timedelta(days=-1))
        expiree_31 = resa("R-0003", expire_dans=timedelta(days=-31))
        expiree_29 = resa("R-0004", expire_dans=timedelta(days=-29))
        confirmee_ancienne = resa("R-0005", statut="confirmee", expire_dans=timedelta(days=-400))
        active = resa("R-0006", expire_dans=timedelta(days=2))
        restantes = core.purger([vieille_liberee, liberee_recente, expiree_31, expiree_29, confirmee_ancienne, active], MAINTENANT)
        self.assertEqual([r["id"] for r in restantes], ["R-0002", "R-0004", "R-0005", "R-0006"])


if __name__ == "__main__":
    unittest.main()
