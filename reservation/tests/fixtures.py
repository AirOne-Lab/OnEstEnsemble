from datetime import datetime, timedelta, timezone

MAINTENANT = datetime(2026, 11, 14, 10, 0, 0, tzinfo=timezone.utc)

PHOTOS = [
    {"reference": "P006", "edition_size": 3, "remaining_large": 3, "remaining_10x15": 5},
    {"reference": "P001", "edition_size": 1, "remaining_large": 1, "remaining_10x15": 5},
    {"reference": "P002", "edition_size": 1, "remaining_large": 0, "remaining_10x15": 5},
]


def iso(dt):
    return dt.strftime("%Y-%m-%dT%H:%M:%SZ")


def resa(id="R-0001", photo="P006", format="45x30", statut="en_attente",
         expire_dans=timedelta(days=3), cree_le=None, email="a@b.fr", ip_hash="h1", numero=None, don="surfrider"):
    pool = "petit" if format == "10x15" else "grand"
    expire = MAINTENANT + expire_dans
    cree = cree_le or (expire - timedelta(days=7))
    return {
        "id": id, "photo": photo, "pool": pool, "format": format, "statut": statut,
        "cree_le": iso(cree), "expire_le": iso(expire), "numero": numero, "don": don,
        "contact": {"nom": "Ana", "email": email, "telephone": "", "message": ""},
        "ip_hash": ip_hash,
    }
