import { test } from "node:test";
import assert from "node:assert/strict";
import { requisitiDi, segnaRequisiti } from "../scripts/scheda-tavolo/componenti.mjs";
import { h, testoDi, trova, tutti } from "../scripts/scheda-tavolo/portale/schede-vista.mjs";

const inc = (id, name, materials, activities = []) => ({ id, name, type: "spell", system: { materials, activities, properties: new Set(["material"]) } });
const oggetti = [
  inc("a", "Identificare", { value: "una perla", cost: 100 }),
  inc("b", "Trova famiglio", { value: "incenso", cost: 10, consumed: true }, [{ consumption: { targets: [{ type: "material", target: "z" }] } }]),
  inc("c", "Armatura magica", { value: "cuoio", cost: 0 }),
  { id: "z", name: "Incenso", type: "loot", system: { quantity: 3 } }
];
const t = (k, d) => (d ? `${d.n} mo` : k.split(".").pop());

test("solo componenti con un prezzo o consumati, con quanto c'e' nello zaino", () => {
  assert.deepEqual(requisitiDi(oggetti).map(r => [r.id, r.costo, r.consumato, r.nelloZaino]), [["a", 100, false, null], ["b", 10, true, 3]]);
});

test("la riga e il riquadro dicono cosa serve", () => {
  const riga = nome => h("button", { class: "riga riga--inc", "aria-label": nome, info: { titolo: nome, righe: [] } }, h("span", { class: "riga-testo" }));
  const albero = h("div", {}, h("section", { "data-sezione": "incantesimi" }, riga("Identificare"), riga("Trova famiglio"), riga("Armatura magica")));
  segnaRequisiti(albero, requisitiDi(oggetti), t);
  const [a, b, c] = tutti(albero, n => n.tag === "button");
  assert.equal(testoDi(a).trim(), "ReqNeeds: una perla · 100 mo");
  assert.equal(testoDi(b).trim(), "ReqNeeds: incenso · 10 mo · ReqConsumedShort · ×3");
  assert.deepEqual(a.info.righe, [["ReqNeeds", "una perla (100 mo)"]]);
  assert.equal(trova(c, n => n.props?.class?.includes("riga-requisito")), null);
});

test("il prezzo scritto solo nel testo conta come quello dichiarato, e non si ripete", () => {
  const spells = [
    inc("p", "Identificare", { value: "una perla del valore di 100 mo o più", cost: 0 }),
    inc("g", "Legame", { value: "gemme per 1.000 mo", cost: 0 }),
    inc("n", "Luce", { value: "un pezzo di muschio", cost: 0 })
  ];
  const r = requisitiDi(spells);
  assert.deepEqual(r.map(x => [x.id, x.costo]), [["p", 100], ["g", 1000]]);
  const albero = h("section", { "data-sezione": "incantesimi" },
    h("button", { class: "riga riga--inc", "aria-label": "Legame", info: { titolo: "Legame", righe: [] } }, h("span", { class: "riga-testo" })));
  segnaRequisiti(h("div", {}, albero), r, t);
  assert.equal(testoDi(albero).trim(), "ReqNeeds: gemme per 1.000 mo");
});
