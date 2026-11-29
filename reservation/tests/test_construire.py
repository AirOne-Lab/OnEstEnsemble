import os
import shutil
import tempfile
import unittest
import zipfile
from pathlib import Path

import construire

FONCTION = ["core.py", "emails.py", "handler.py", "stockage.py"]


class ConstruireTest(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.mkdtemp()
        self.addCleanup(shutil.rmtree, self.tmp)

    def noms(self, chemin):
        with zipfile.ZipFile(chemin) as z:
            return sorted(z.namelist())

    def test_zip_contient_la_fonction_et_pas_les_tests(self):
        source = Path(self.tmp) / "src"
        source.mkdir()
        for nom in FONCTION + ["serveur_local.py"]:
            (source / nom).write_text("")
        chemin = construire.construire(os.path.join(self.tmp, "sortie"), source=source)
        self.assertEqual(Path(chemin).name, "fonction.zip")
        self.assertEqual(self.noms(chemin), FONCTION)

    def test_dossier_package_inclus_sans_caches(self):
        source = Path(self.tmp) / "src"
        (source / "package" / "boto3").mkdir(parents=True)
        (source / "package" / "boto3" / "__init__.py").write_text("")
        (source / "package" / "boto3" / "__pycache__").mkdir()
        (source / "package" / "boto3" / "__pycache__" / "x.pyc").write_bytes(b"x")
        for nom in FONCTION + ["serveur_local.py"]:
            (source / nom).write_text("")
        (source / "tests").mkdir()
        (source / "tests" / "test_x.py").write_text("")
        chemin = construire.construire(os.path.join(self.tmp, "sortie"), source=source)
        self.assertEqual(self.noms(chemin), sorted(FONCTION + ["boto3/__init__.py"]))


if __name__ == "__main__":
    unittest.main()
