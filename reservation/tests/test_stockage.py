import io
import json
import unittest

import stockage
from stockage import Collision, StockageMemoire, StockageS3, modifier


class MemoireTest(unittest.TestCase):
    def test_ecriture_avec_bonne_version_puis_mauvaise(self):
        s = StockageMemoire()
        liste, v0 = s.lire()
        self.assertEqual(liste, [])
        v1 = s.ecrire([{"id": "R-0001"}], v0)
        self.assertNotEqual(v0, v1)
        with self.assertRaises(Collision):
            s.ecrire([], v0)
        self.assertEqual(s.lire()[0], [{"id": "R-0001"}])

    def test_la_lecture_renvoie_une_copie(self):
        s = StockageMemoire([{"id": "R-0001"}])
        liste, _ = s.lire()
        liste.append({"id": "R-0002"})
        self.assertEqual(len(s.lire()[0]), 1)


class ModifierTest(unittest.TestCase):
    def ajouter(self, identifiant):
        return lambda liste: ([*liste, {"id": identifiant}], identifiant)

    def test_modifier_ecrit_et_renvoie_le_resultat(self):
        s = StockageMemoire()
        self.assertEqual(modifier(s, self.ajouter("A")), "A")
        self.assertEqual(s.lire()[0], [{"id": "A"}])

    def test_modifier_reessaie_une_fois(self):
        s = StockageMemoire()
        etat = {"deja": False}

        def concurrent(st):
            if not etat["deja"]:
                etat["deja"] = True
                st.ecrire_concurrent([{"id": "B"}])

        s.avant_ecriture = concurrent
        modifier(s, self.ajouter("A"))
        self.assertEqual([r["id"] for r in s.lire()[0]], ["B", "A"])

    def test_modifier_echoue_apres_deux_collisions(self):
        s = StockageMemoire()
        compteur = {"n": 0}

        def concurrent(st):
            compteur["n"] += 1
            st.ecrire_concurrent([{"id": f"C{compteur['n']}"}])

        s.avant_ecriture = concurrent
        with self.assertRaises(Collision):
            modifier(s, self.ajouter("A"))
        self.assertEqual(compteur["n"], 2)
        self.assertNotIn("A", [r["id"] for r in s.lire()[0]])

    def test_une_exception_du_transformateur_n_ecrit_rien(self):
        s = StockageMemoire([{"id": "X"}])

        def echoue(liste):
            raise ValueError("boum")

        with self.assertRaises(ValueError):
            modifier(s, echoue)
        self.assertEqual(s.lire()[0], [{"id": "X"}])


class FauxErreur(Exception):
    def __init__(self, code):
        super().__init__(code)
        self.response = {"Error": {"Code": code}}


class FauxClient:
    def __init__(self, contenu=None, etag='"e1"', refuser=None):
        self.contenu, self.etag, self.refuser, self.appels = contenu, etag, refuser, []

    def get_object(self, **kw):
        self.appels.append(("get", kw))
        if self.contenu is None:
            raise FauxErreur("NoSuchKey")
        return {"Body": io.BytesIO(json.dumps(self.contenu).encode()), "ETag": self.etag}

    def put_object(self, **kw):
        self.appels.append(("put", kw))
        if self.refuser:
            raise FauxErreur(self.refuser)
        self.contenu = json.loads(kw["Body"])
        self.etag = '"e2"'
        return {"ETag": self.etag}


class S3Test(unittest.TestCase):
    def test_objet_absent_puis_premiere_ecriture(self):
        c = FauxClient()
        s = StockageS3(c, "mon-bucket")
        liste, version = s.lire()
        self.assertEqual((liste, version), ([], ""))
        s.ecrire([{"id": "R-0001"}], version)
        put = c.appels[-1][1]
        self.assertEqual((put["Bucket"], put["Key"], put["IfNoneMatch"]), ("mon-bucket", "reservations.json", "*"))
        self.assertNotIn("IfMatch", put)

    def test_ecriture_suivante_utilise_if_match(self):
        c = FauxClient(contenu=[{"id": "R-0001"}])
        s = StockageS3(c, "mon-bucket")
        liste, version = s.lire()
        self.assertEqual((liste, version), ([{"id": "R-0001"}], '"e1"'))
        nouvelle = s.ecrire([*liste, {"id": "R-0002"}], version)
        self.assertEqual(c.appels[-1][1]["IfMatch"], '"e1"')
        self.assertEqual(nouvelle, '"e2"')

    def test_accents_conserves_a_l_ecriture(self):
        c = FauxClient(contenu=[])
        s = StockageS3(c, "b")
        s.ecrire([{"nom": "Hélène"}], '"e1"')
        self.assertIn("Hélène".encode("utf-8"), c.appels[-1][1]["Body"])

    def test_precondition_echouee_devient_collision(self):
        for code in ("PreconditionFailed", "ConditionalRequestConflict", "412"):
            with self.subTest(code=code):
                s = StockageS3(FauxClient(contenu=[], refuser=code), "b")
                with self.assertRaises(Collision):
                    s.ecrire([], '"e1"')

    def test_autre_erreur_propagee(self):
        s = StockageS3(FauxClient(contenu=[], refuser="AccessDenied"), "b")
        with self.assertRaises(FauxErreur):
            s.ecrire([], '"e1"')


if __name__ == "__main__":
    unittest.main()
