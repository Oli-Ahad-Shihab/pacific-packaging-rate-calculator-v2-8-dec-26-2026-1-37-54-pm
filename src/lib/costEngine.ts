import {
  UNIT_TO_MM,
  type CartonType,
  type MeasureUnit,
  type PlyType,
} from './cartonSizeEngine';
export {
  AVAILABLE_PLY_BY_CARTON_TYPE,
  CARTON_TYPE_LABEL,
  JOINT_DEFAULTS,
  UNIT_LABEL,
  UNIT_TO_MM,
  calculateBoardDimensions,
  calculateMasterCarton,
  calculateRscBoardWidthInch,
  calculateSelfLockCarton,
  calculateSnapBottomLock,
  convertFromMm,
  convertToMm,
  type BoardDimensionInput,
  type BoardDimensionResult,
  type CartonType,
  type MeasureUnit,
  type PlyType,
} from './cartonSizeEngine';

export type LayerKind = 'liner' | 'fluting' | 'media';
export type ChargeBasis = 'per_sheet' | 'total_job';

export interface PaperLayer {
  name: string;
  kind: LayerKind;
  gsm: number;
  rate_per_kg: number;
}

export interface ExtraCharge {
  name: string;
  amount: number;
  basis: ChargeBasis;
}

export interface LayerBreakdown {
  paper: string;
  kind: LayerKind;
  gsm: number;
  rate_per_kg: number;
  consumption_factor: number;
  cost_per_m2: number;
}

export interface ExtraChargeBreakdown {
  name: string;
  entered_amount: number;
  basis: ChargeBasis;
  amount_per_full_board: number;
  amount_per_sheet: number; // per single carton
}

export interface CalculationResult {
  ply: PlyType;
  sheet_length_mm: number;
  sheet_width_mm: number;
  sheet_area_m2: number;
  quantity: number;
  fluting_factor: number;
  layers: LayerBreakdown[];
  board_cost_per_m2: number;
  board_cost_per_sheet: number; // per single carton
  working_cost_percentage: number;
  working_cost_per_sheet: number; // per single carton
  extra_charges: ExtraChargeBreakdown[];
  extra_cost_per_sheet: number; // per single carton
  total_cost_per_sheet: number; // per single carton
  total_job_cost: number;
  // Full-board (pre-split) metrics for multi-up (cartons_across >= 2)
  board_cost_per_full_board: number;
  working_cost_per_full_board: number;
  extra_cost_per_full_board: number;
  total_cost_per_full_board: number;
  // View metadata attached after calculation
  carton_type: CartonType;
  carton_type_label: string;
  size_mode: 'auto' | 'manual';
  unit: MeasureUnit;
  board_length_display: number;
  board_width_display: number;
  auto_board_length_mm: number;
  auto_board_width_mm: number;
  fixed_length_allowance_mm: number;
  fixed_width_allowance_mm: number;
  fixed_length_allowance_note: string;
  fixed_width_allowance_note: string;
  joint_allowance_mm: number;
  extra_allowance_mm: number;
  manual_override: boolean;
  cartons_across: number;
}



// Physical layer order from outer face to inner face.
// Media paper is a flat middle paper layer; fluting factor applies only to fluting.
export const PLY_LAYER_SEQUENCE: Record<PlyType, LayerKind[]> = {
  3: ['liner', 'fluting', 'liner'],
  5: ['liner', 'fluting', 'media', 'fluting', 'liner'],
  7: ['liner', 'fluting', 'media', 'fluting', 'media', 'fluting', 'liner'],
};

export const KIND_LABELS: Record<LayerKind, string> = {
  liner: 'Liner',
  fluting: 'Media Fluting',
  media: 'Media Paper',
};

export function createDefaultLayers(ply: PlyType): PaperLayer[] {
  const counters: Record<LayerKind, number> = { liner: 0, fluting: 0, media: 0 };
  return PLY_LAYER_SEQUENCE[ply].map((kind) => {
    counters[kind] += 1;
    const label = KIND_LABELS[kind];
    return {
      name: `${label} ${counters[kind]}`,
      kind,
      gsm: kind === 'liner' ? 150 : 120,
      rate_per_kg: kind === 'liner' ? 50.0 : 44.0,
    };
  });
}

function roundTo(value: number, decimals: number): number {
  const factor = Math.pow(10, decimals);
  return Math.round((value + Number.EPSILON) * factor) / factor;
}

function assertPositive(value: number, field: string): void {
  if (!Number.isFinite(value) || value <= 0) {
    throw new Error(`${field} must be greater than zero.`);
  }
}

export function toMm(value: number, unit: MeasureUnit): number {
  return Number(value) * UNIT_TO_MM[unit];
}

export function fromMm(value: number, unit: MeasureUnit): number {
  return Number(value) / UNIT_TO_MM[unit];
}

export function fmtMeasure(value: number, decimals = 2): string {
  if (!Number.isFinite(value)) return '0';
  const rendered = value.toLocaleString('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
  return rendered.includes('.') ? rendered.replace(/\.?0+$/, '') : rendered;
}

export function fmtMoney(value: number): string {
  if (!Number.isFinite(value)) return '0.00';
  return value.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

export function fmtNumber(value: number, decimals = 0): string {
  if (!Number.isFinite(value)) return '0';
  return value.toLocaleString('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}



export function validateLayers(ply: PlyType, layers: PaperLayer[]): void {
  const expected = PLY_LAYER_SEQUENCE[ply];
  if (!expected) {
    throw new Error('Ply must be 3, 5, or 7.');
  }
  if (
    layers.length !== expected.length ||
    layers.some((l, i) => l.kind !== expected[i])
  ) {
    throw new Error(`${ply}-ply layer order must be: ${expected.join(' → ')}`);
  }
  layers.forEach((layer, idx) => {
    assertPositive(layer.gsm, `Layer ${idx + 1} GSM`);
    assertPositive(layer.rate_per_kg, `Layer ${idx + 1} rate/kg`);
  });
}

export function calculateCost(params: {
  ply: PlyType;
  sheet_length_mm: number;
  sheet_width_mm: number;
  quantity: number;
  layers: PaperLayer[];
  fluting_factor: number;
  extra_charges: ExtraCharge[];
  working_cost_percentage: number;
  size_mode: 'auto' | 'manual';
  unit: MeasureUnit;
  board_length_display: number;
  board_width_display: number;
  cartons_across: number;
  carton_type?: CartonType;
  carton_type_label?: string;
  auto_board_length_mm?: number;
  auto_board_width_mm?: number;
  fixed_length_allowance_mm?: number;
  fixed_width_allowance_mm?: number;
  fixed_length_allowance_note?: string;
  fixed_width_allowance_note?: string;
  joint_allowance_mm?: number;
  extra_allowance_mm?: number;
  manual_override?: boolean;
}): CalculationResult {
  const {
    ply,
    sheet_length_mm,
    sheet_width_mm,
    quantity,
    layers,
    fluting_factor,
    extra_charges,
    working_cost_percentage,
    size_mode,
    unit,
    board_length_display,
    board_width_display,
    cartons_across,
    carton_type = 'master',
    carton_type_label = 'Master Carton',
    auto_board_length_mm = sheet_length_mm,
    auto_board_width_mm = sheet_width_mm,
    fixed_length_allowance_mm = 0,
    fixed_width_allowance_mm = 0,
    fixed_length_allowance_note = '0',
    fixed_width_allowance_note = '0',
    joint_allowance_mm = 0,
    extra_allowance_mm = 0,
    manual_override = false,
  } = params;

  assertPositive(sheet_length_mm, 'Sheet length');
  assertPositive(sheet_width_mm, 'Sheet width');
  assertPositive(quantity, 'Quantity');
  assertPositive(fluting_factor, 'Fluting factor');
  validateLayers(ply, layers);

  if (working_cost_percentage < 0) {
    throw new Error('Working cost percentage cannot be negative.');
  }

  const sheet_area_m2 = (sheet_length_mm * sheet_width_mm) / 1_000_000;

  let board_cost_per_m2 = 0;
  const layer_breakdown: LayerBreakdown[] = layers.map((layer) => {
    const factor = layer.kind === 'fluting' ? fluting_factor : 1.0;
    const cost_per_m2 = (layer.gsm * layer.rate_per_kg * factor) / 1000;
    board_cost_per_m2 += cost_per_m2;
    return {
      paper: layer.name,
      kind: layer.kind,
      gsm: layer.gsm,
      rate_per_kg: layer.rate_per_kg,
      consumption_factor: factor,
      cost_per_m2: roundTo(cost_per_m2, 4),
    };
  });

  const safeCartonsAcross = Math.max(1, Math.round(cartons_across));

  // Full board (Cutting Size × Rill Size) holds `safeCartonsAcross` cartons
  const board_cost_per_full_board = board_cost_per_m2 * sheet_area_m2;
  const working_cost_per_full_board =
    (board_cost_per_full_board * working_cost_percentage) / 100;

  // Per single carton paper & working costs
  const board_cost_per_sheet = board_cost_per_full_board / safeCartonsAcross;
  const working_cost_per_sheet = working_cost_per_full_board / safeCartonsAcross;

  let extra_cost_per_full_board = 0;
  let extra_cost_per_sheet = 0;
  const extra_breakdown: ExtraChargeBreakdown[] = extra_charges.map((charge) => {
    if (charge.amount < 0) {
      throw new Error(`${charge.name} amount cannot be negative.`);
    }
    const perFullBoard =
      charge.basis === 'per_sheet'
        ? charge.amount
        : (charge.amount / quantity) * safeCartonsAcross;
    const perCarton =
      charge.basis === 'per_sheet'
        ? charge.amount / safeCartonsAcross
        : charge.amount / quantity;

    extra_cost_per_full_board += perFullBoard;
    extra_cost_per_sheet += perCarton;

    return {
      name: charge.name,
      entered_amount: charge.amount,
      basis: charge.basis,
      amount_per_full_board: roundTo(perFullBoard, 4),
      amount_per_sheet: roundTo(perCarton, 4),
    };
  });

  const total_cost_per_full_board =
    board_cost_per_full_board +
    working_cost_per_full_board +
    extra_cost_per_full_board;
  const total_cost_per_sheet =
    board_cost_per_sheet + working_cost_per_sheet + extra_cost_per_sheet;

  return {
    ply,
    sheet_length_mm,
    sheet_width_mm,
    sheet_area_m2: roundTo(sheet_area_m2, 6),
    quantity,
    fluting_factor,
    layers: layer_breakdown,
    board_cost_per_m2: roundTo(board_cost_per_m2, 4),
    board_cost_per_sheet: roundTo(board_cost_per_sheet, 4),
    working_cost_percentage,
    working_cost_per_sheet: roundTo(working_cost_per_sheet, 4),
    extra_charges: extra_breakdown,
    extra_cost_per_sheet: roundTo(extra_cost_per_sheet, 4),
    total_cost_per_sheet: roundTo(total_cost_per_sheet, 4),
    total_job_cost: roundTo(total_cost_per_sheet * quantity, 2),
    board_cost_per_full_board: roundTo(board_cost_per_full_board, 4),
    working_cost_per_full_board: roundTo(working_cost_per_full_board, 4),
    extra_cost_per_full_board: roundTo(extra_cost_per_full_board, 4),
    total_cost_per_full_board: roundTo(total_cost_per_full_board, 4),
    carton_type,
    carton_type_label,
    size_mode,
    unit,
    board_length_display,
    board_width_display,
    auto_board_length_mm,
    auto_board_width_mm,
    fixed_length_allowance_mm,
    fixed_width_allowance_mm,
    fixed_length_allowance_note,
    fixed_width_allowance_note,
    joint_allowance_mm,
    extra_allowance_mm,
    manual_override,
    cartons_across: safeCartonsAcross,
  };
}

export function calculatePaperConsumptionKg(result: CalculationResult): {
  liner: number;
  media: number;
  fluting: number;
  total: number;
  boardsRequired: number;
} {
  const area_m2 = result.sheet_area_m2;
  const boardsRequired = Math.ceil(result.quantity / Math.max(1, result.cartons_across));
  const paperKg = { liner: 0, media: 0, fluting: 0 };

  for (const layer of result.layers) {
    const kgPerBoard = (layer.gsm * layer.consumption_factor * area_m2) / 1000.0;
    paperKg[layer.kind] += kgPerBoard * boardsRequired;
  }

  return {
    ...paperKg,
    total: paperKg.liner + paperKg.media + paperKg.fluting,
    boardsRequired,
  };
}
