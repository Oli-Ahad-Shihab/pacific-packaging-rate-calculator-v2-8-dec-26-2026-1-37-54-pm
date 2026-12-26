import { LIMITS, MATERIAL_TYPES, type PurchaseParty } from './accountsTypes';

const CUSTOM_MATERIALS_KEY = 'pacific_packaging_custom_materials_v1';

export function loadCustomMaterials(): string[] {
  try {
    const raw = window.localStorage.getItem(CUSTOM_MATERIALS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        return parsed
          .map((item) => String(item || '').trim())
          .filter((item) => item.length > 0 && item.toLowerCase() !== 'other');
      }
    }
  } catch {
    // ignore storage errors
  }
  return [];
}

export function saveCustomMaterial(value: string): string[] {
  const cleaned = value.trim().slice(0, LIMITS.MATERIAL_TYPE);
  if (!cleaned || cleaned.toLowerCase() === 'other') return loadCustomMaterials();
  const existing = loadCustomMaterials();
  const lowerSet = new Set(existing.map((m) => m.toLowerCase()));
  const baseLower = new Set(MATERIAL_TYPES.map((m) => m.toLowerCase()));
  if (!lowerSet.has(cleaned.toLowerCase()) && !baseLower.has(cleaned.toLowerCase())) {
    const next = [...existing, cleaned];
    try {
      window.localStorage.setItem(CUSTOM_MATERIALS_KEY, JSON.stringify(next));
    } catch {
      // ignore storage errors
    }
    return next;
  }
  return existing;
}

export function buildMaterialOptions(
  savedCustomMaterials: string[],
  suppliers: PurchaseParty[]
): string[] {
  const baseWithoutOther = MATERIAL_TYPES.filter((m) => m !== 'Other');
  const seen = new Set<string>();
  const out: string[] = [];
  const addUnique = (val: string) => {
    const cleaned = val.trim();
    if (!cleaned || cleaned.toLowerCase() === 'other') return;
    const key = cleaned.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      out.push(cleaned);
    }
  };
  baseWithoutOther.forEach(addUnique);
  savedCustomMaterials.forEach(addUnique);
  suppliers.forEach((s) => addUnique(s.materialType || ''));
  out.push('Other');
  return out;
}
