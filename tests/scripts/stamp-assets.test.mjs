import test from "node:test";
import assert from "node:assert/strict";
import { stamperHtml, empreinte } from "../../scripts/stamp-assets.mjs";

const HTML = `<link rel="stylesheet" href="css/style.css">
<link rel="stylesheet" href="css/style.css?v=ancien">
<script src="js/app.js"></script>
<script src="js/app.js?v=ancien"></script>
<script src="js/config.js"></script>
<link href="https://fonts.googleapis.com/css2?family=Inter" rel="stylesheet">`;

test("stamperHtml ajoute ou remplace ?v= sur les fichiers locaux seulement", () => {
  const sortie = stamperHtml(HTML, { "css/style.css": "aaaa1111", "js/app.js": "bbbb2222" });
  assert.equal((sortie.match(/css\/style\.css\?v=aaaa1111/g) || []).length, 2);
  assert.equal((sortie.match(/js\/app\.js\?v=bbbb2222/g) || []).length, 2);
  assert.ok(!sortie.includes("ancien"));
  assert.ok(sortie.includes('src="js/config.js"'), "fichier sans empreinte fournie : inchangé");
  assert.ok(sortie.includes("fonts.googleapis.com/css2?family=Inter"), "ressource externe : inchangée");
});

test("stamperHtml est idempotent", () => {
  const h = { "css/style.css": "aaaa1111", "js/app.js": "bbbb2222" };
  assert.equal(stamperHtml(stamperHtml(HTML, h), h), stamperHtml(HTML, h));
});

test("empreinte change avec le contenu et fait 8 caractères hexadécimaux", () => {
  assert.match(empreinte("a"), /^[0-9a-f]{8}$/);
  assert.notEqual(empreinte("a"), empreinte("b"));
  assert.equal(empreinte("a"), empreinte("a"));
});
