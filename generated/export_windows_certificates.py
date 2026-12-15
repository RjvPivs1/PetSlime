import ssl
from pathlib import Path

output = Path(r"C:\Users\dsavenko\Documents\kimi\tasks\2026-12-14\15-53-36-5eb08b9e\generated\windows-root-ca.pem")
certificates = []
seen = set()
for store in ("ROOT", "CA"):
    try:
        entries = ssl.enum_certificates(store)
    except OSError:
        continue
    for entry in entries:
        der = entry[0] if isinstance(entry, tuple) else entry
        if der and der not in seen:
            seen.add(der)
            certificates.append(ssl.DER_cert_to_PEM_cert(der))
if not certificates:
    raise SystemExit("No trusted Windows certificates found")
output.write_text("\n".join(certificates), encoding="ascii")
print(f"Exported {len(certificates)} certificates to {output}")
