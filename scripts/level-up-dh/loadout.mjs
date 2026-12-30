/** Dopo il livello le carte nuove nascono nel Vault: finche' c'e' posto, passano nel Loadout. */
export async function nelLoadout(actor, prima) {
  for (const carta of actor.items.filter(i => i.type === "domainCard" && i.system.inVault && !prima.has(i.id))) {
    if (!actor.system.loadoutSlot?.available) return;
    await actor.updateEmbeddedDocuments("Item", [{ _id: carta.id, "system.inVault": false }]);
  }
}
