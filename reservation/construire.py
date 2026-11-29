"""Construit `fonction.zip` à téléverser sur Scaleway : python3.11 reservation/construire.py [dossier_sortie]."""
import sys
import zipfile
from pathlib import Path

FICHIERS = ("handler.py", "core.py", "stockage.py", "emails.py")


def construire(dossier_sortie, source=None):
    source = Path(source) if source else Path(__file__).resolve().parent
    sortie = Path(dossier_sortie)
    sortie.mkdir(parents=True, exist_ok=True)
    chemin = sortie / "fonction.zip"
    with zipfile.ZipFile(chemin, "w", zipfile.ZIP_DEFLATED) as z:
        for nom in FICHIERS:
            z.write(source / nom, nom)
        paquets = source / "package"
        if paquets.is_dir():
            for fichier in sorted(paquets.rglob("*")):
                if fichier.is_file() and "__pycache__" not in fichier.parts and fichier.suffix != ".pyc":
                    z.write(fichier, fichier.relative_to(paquets).as_posix())
    return str(chemin)


if __name__ == "__main__":
    print(construire(sys.argv[1] if len(sys.argv) > 1 else str(Path(__file__).resolve().parent / "dist")))
