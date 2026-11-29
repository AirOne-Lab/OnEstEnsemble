function detecterSeparateur(texte) {
  const entete = texte.split(/\r?\n/, 1)[0];
  const nombres = [";", "\t", ","].map((c) => [c, entete.split(c).length - 1]);
  const [meilleur, compte] = nombres.reduce((a, b) => (b[1] > a[1] ? b : a));
  return compte > 0 ? meilleur : ",";
}

export function parseCsv(text) {
  text = text.replace(/^\uFEFF/, "");
  const separateur = detecterSeparateur(text);
  const rows = [];
  let row = [];
  let field = "";
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const c = text[i];

    if (inQuotes) {
      if (c === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += c;
      }
      continue;
    }

    if (c === '"') {
      inQuotes = true;
    } else if (c === separateur) {
      row.push(field);
      field = "";
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else {
      field += c;
    }
  }
  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }

  const header = rows.shift().map((h) => h.trim());
  return rows.filter((r) => r.some((cell) => cell.trim() !== "")).map((r) => {
    const obj = {};
    header.forEach((key, i) => {
      obj[key] = (r[i] ?? "").trim();
    });
    return obj;
  });
}

export function toCsvField(value, separateur = ",") {
  const str = String(value ?? "");
  if (/["\n\r]/.test(str) || str.includes(separateur) || str.includes(",")) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function toCsvRow(fields, separateur = ",") {
  return fields.map((f) => toCsvField(f, separateur)).join(separateur);
}
