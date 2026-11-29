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
        self.assertIn("ceci n'est pas un paiement", texte.lower())
        self.assertIn("21 novembre 2026", texte)
        self.assertIn("45x30", texte)
        self.assertIn("P006", texte)
        self.assertNotIn("IBAN", texte)
        self.assertEqual(m["To"], "helene@mail.fr")
        self.assertIn("On Est Ensemble", m["From"])
        self.assertIn("projet@exemple.test", m["From"])
        self.assertEqual(m["Reply-To"], "admin@exemple.test")
        self.assertIn("Hélène", texte)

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
