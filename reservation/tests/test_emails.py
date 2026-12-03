import unittest

import emails

CONFIG = {
    "expediteur": "projet@exemple.test", "reply_to": "admin@exemple.test", "admin": "admin@exemple.test",
    "mode_test": False, "login": "projet@exemple.test", "mot_de_passe": "secret",
}


def reservation(**contact):
    return {
        "id": "R-0007", "photo": "P006", "pool": "grand", "format": "45x30", "statut": "en_attente",
        "cree_le": "2026-11-14T10:00:00Z", "expire_le": "2026-11-21T10:00:00Z", "numero": None,
        "don": "secours-populaire",
        "contact": {"nom": "Hélène d'Aubigné", "email": "helene@mail.fr", "telephone": "0600000000",
                    "message": "Bonjour\nmerci", **contact},
        "ip_hash": "h",
    }


def corps(message):
    return message.get_body(preferencelist=("plain",)).get_content()


class DateTest(unittest.TestCase):
    def test_date_fr(self):
        self.assertEqual(emails.date_fr("2026-11-21T10:00:00Z"), "21 novembre 2026")
        self.assertEqual(emails.date_fr("2027-02-03T10:00:00Z"), "3 février 2027")


class CompositionTest(unittest.TestCase):
    def test_sujet_contient_la_reference(self):
        self.assertIn("R-0007", emails.email_visiteur(reservation(), CONFIG)["Subject"])
        self.assertIn("R-0007", emails.email_admin(reservation(), CONFIG)["Subject"])

    def test_email_visiteur(self):
        m = emails.email_visiteur(reservation(), CONFIG)
        texte = corps(m)
        self.assertIn("Rien n'a été prélevé", texte)
        self.assertNotIn("Sans règlement", texte)
        self.assertIn("21 novembre 2026", texte)
        self.assertIn("45 × 30 cm", texte)
        self.assertIn("R-0007", texte)
        self.assertIn("P006", texte)
        self.assertNotIn("IBAN", texte)
        self.assertEqual(m["To"], "helene@mail.fr")
        self.assertIn("On Est Ensemble", m["From"])
        self.assertIn("projet@exemple.test", m["From"])
        self.assertEqual(m["Reply-To"], "admin@exemple.test")
        self.assertIn("Hélène", texte)

    def test_signature_configuree(self):
        m = emails.email_visiteur(reservation(), {**CONFIG, "signature": "Camille et Dominique"})
        self.assertIn("Camille et Dominique", m["From"])
        self.assertTrue(corps(m).rstrip().endswith("À bientôt,\nCamille et Dominique"))
        self.assertIn("On Est Ensemble", m["Subject"])
        self.assertTrue(corps(emails.email_visiteur(reservation(), CONFIG)).rstrip().endswith("À bientôt,\nOn Est Ensemble"))

    def test_signature_sur_deux_lignes_refusee(self):
        with self.assertRaises(ValueError):
            emails.email_visiteur(reservation(), {**CONFIG, "signature": "Camille\r\nBcc: x@y.z"})

    def test_photo_en_petit_dans_la_version_mise_en_forme(self):
        photo = {"reference": "P006", "title": "Été", "image": "photos/P006.jpeg"}
        config = {**CONFIG, "photos_url": "https://exemple.test/galerie/data/photos.json"}
        m = emails.email_visiteur(reservation(nom="<b>Ana</b>"), config, photo)
        mise_en_forme = m.get_body(preferencelist=("html",)).get_content()
        self.assertIn('src="https://exemple.test/galerie/photos/P006.jpeg"', mise_en_forme)
        self.assertIn('width="240"', mise_en_forme)
        self.assertIn("&lt;b&gt;Ana&lt;/b&gt;", mise_en_forme)
        self.assertNotIn("<b>", mise_en_forme)
        self.assertIn("Été (P006)", corps(m))

    def test_sans_photo_exploitable_l_email_reste_en_texte_seul(self):
        config = {**CONFIG, "photos_url": "https://exemple.test/galerie/data/photos.json"}
        for photo, cfg in ((None, config), ({"image": "https://ailleurs.test/x.jpg"}, config),
                           ({"image": "photos/P006.jpeg"}, CONFIG)):
            m = emails.email_visiteur(reservation(), cfg, photo)
            self.assertFalse(m.is_multipart())
            self.assertIn("P006", corps(m))

    def test_email_admin(self):
        m = emails.email_admin(reservation(), CONFIG)
        texte = corps(m)
        for attendu in ("Hélène d'Aubigné", "helene@mail.fr", "0600000000", "Bonjour\nmerci",
                        "confirmer R-0007", "liberer R-0007"):
            self.assertIn(attendu, texte)
        self.assertEqual(m["To"], "admin@exemple.test")

    def test_don_flèche_dans_les_deux_emails(self):
        self.assertIn("Secours populaire", corps(emails.email_visiteur(reservation(), CONFIG)))
        self.assertIn("Secours populaire", corps(emails.email_admin(reservation(), CONFIG)))

    def test_reservation_ancienne_sans_don_ne_plante_pas(self):
        r = reservation()
        del r["don"]
        self.assertTrue(corps(emails.email_visiteur(r, CONFIG)))
        self.assertTrue(corps(emails.email_admin(r, CONFIG)))

    def test_mode_test_redirige_le_visiteur_vers_admin(self):
        m = emails.email_visiteur(reservation(), {**CONFIG, "mode_test": True})
        self.assertEqual(m["To"], "admin@exemple.test")

    def test_injection_d_en_tete_refusee(self):
        with self.assertRaises(ValueError):
            emails.email_admin(reservation(nom="Ana\r\nBcc: x@y.z"), CONFIG)
        with self.assertRaises(ValueError):
            emails.email_visiteur(reservation(email="a@b.fr\r\nBcc: x@y.z"), CONFIG)

    def test_accents_encodes_en_utf8(self):
        brut = emails.email_visiteur(reservation(), CONFIG).as_bytes()
        self.assertIn(b"charset=\"utf-8\"", brut.lower())


class FauxSmtp:
    appels = []

    def __init__(self, hote, port, timeout=None):
        FauxSmtp.appels = [("init", hote, port, timeout)]

    def __enter__(self):
        return self

    def __exit__(self, *exc):
        return False

    def starttls(self):
        FauxSmtp.appels.append(("starttls",))

    def login(self, utilisateur, mot_de_passe):
        FauxSmtp.appels.append(("login", utilisateur, mot_de_passe))

    def send_message(self, message):
        FauxSmtp.appels.append(("send", message["Subject"]))


class SmtpEnPanne(FauxSmtp):
    def starttls(self):
        raise OSError("réseau coupé")


class EnvoiTest(unittest.TestCase):
    def test_envoi_reussi(self):
        m = emails.email_admin(reservation(), CONFIG)
        self.assertTrue(emails.envoyer(CONFIG, m, smtp_factory=FauxSmtp))
        self.assertEqual(FauxSmtp.appels[0], ("init", "mail.infomaniak.com", 587, 30))
        self.assertEqual([a[0] for a in FauxSmtp.appels], ["init", "starttls", "login", "send"])
        self.assertEqual(FauxSmtp.appels[2], ("login", "projet@exemple.test", "secret"))

    def test_envoi_en_echec_renvoie_faux(self):
        m = emails.email_admin(reservation(), CONFIG)
        self.assertFalse(emails.envoyer(CONFIG, m, smtp_factory=SmtpEnPanne))


if __name__ == "__main__":
    unittest.main()
