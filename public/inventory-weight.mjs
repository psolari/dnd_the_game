// Shared by the character editor, sheet and authoritative carrying-load calculation.
// Preserve legacy string entries, including the previous custom-item quantity format.
export function parseCustomItem(value) {
  const raw = String(value ?? '');
  const match = /^(.*?)\s+[×xX]\s*(\d+)$/.exec(raw.trim());
  const quantity = Number(match?.[2]);
  return match && match[1].trim() && Number.isSafeInteger(quantity) && quantity > 0
    ? { name: match[1].trim(), quantity } : { name: raw, quantity: 1 };
}
export function customItemKey(name) { return String(name).normalize('NFKC').trim().toLowerCase(); }
export function formatCustomItem(name, quantity) {
  return String(name).trim() + ' ×' + quantity;
}
export function validItemWeight(weight) {
  return typeof weight === 'number' && Number.isFinite(weight) && weight >= 0 && weight <= 100000;
}
export function itemWeight(actor, id, fallback = 0) {
  const value = Object.hasOwn(actor.itemWeightOverrides ?? {}, id) ? actor.itemWeightOverrides[id] : undefined;
  return validItemWeight(value) ? value : validItemWeight(fallback) ? fallback : 0;
}
export function customItemWeight(actor, name) {
  const key = customItemKey(name);
  const value = Object.hasOwn(actor.customItemWeights ?? {}, key) ? actor.customItemWeights[key] : undefined;
  return validItemWeight(value) ? value : 0;
}
export function customInventoryWeight(actor) {
  return (actor.customItems ?? []).reduce((sum, entry) => {
    const {name, quantity} = parseCustomItem(entry);
    return sum + quantity * customItemWeight(actor, name);
  }, 0);
}
