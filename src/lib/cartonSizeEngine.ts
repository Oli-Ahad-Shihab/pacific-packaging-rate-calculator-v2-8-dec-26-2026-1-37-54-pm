export type CartonType = 'master' | 'self_lock' | 'snap_bottom_lock';
export type MeasureUnit = 'Inch' | 'CM' | 'MM';
export type PlyType = 3 | 5 | 7;

export const UNIT_TO_MM: Record<MeasureUnit, number> = {
  Inch: 25.4,
  CM: 10.0,
  MM: 1.0,
};

export const UNIT_LABEL: Record<MeasureUnit, string> = {
  Inch: 'inch',
  CM: 'cm',
  MM: 'mm',
};

export const JOINT_DEFAULTS: Record<MeasureUnit, number> = {
  Inch: 2.0,
  CM: 5.0,
  MM: 50.0,
};

export const CARTON_TYPE_LABEL: Record<CartonType, string> = {
  master: 'Master Carton',
  self_lock: 'Self Lock Carton',
  snap_bottom_lock: 'Snap Bottom Lock',
};

export const AVAILABLE_PLY_BY_CARTON_TYPE: Record<CartonType, PlyType[]> = {
  master: [3, 5, 7],
  self_lock: [3, 5],
  snap_bottom_lock: [3, 5],
};

export interface BoardDimensionInput {
  cartonType: CartonType;
  ply: PlyType;
  unit: MeasureUnit;
  length: number;
  width: number;
  height: number;
  cartonsAcross: number;
  jointAllowance: number;
  extraAllowance: number;
}

export interface BoardDimensionResult {
  cartonType: CartonType;
  cartonTypeLabel: string;
  ply: PlyType;
  unit: MeasureUnit;
  cartonsAcross: number;
  // Auto-calculated board dimensions (mm)
  boardLengthMm: number; // Cutting Size
  boardWidthMm: number; // Rill Size
  // Allowances breakdown (mm)
  fixedLengthAllowanceMm: number;
  fixedWidthAllowanceMm: number;
  jointAllowanceMm: number; // 0 for Self Lock
  extraAllowanceMm: number;
  // Human-readable allowance descriptions for UI display
  fixedLengthAllowanceNote: string;
  fixedWidthAllowanceNote: string;
  formulaLengthNote: string;
  formulaWidthNote: string;
  // Helpful Master Carton reel info
  oneCartonRillInch?: number;
  combinedRillInch?: number;
  roundedRillInch?: number;
}

export function convertToMm(value: number, unit: MeasureUnit): number {
  return Number(value) * UNIT_TO_MM[unit];
}

export function convertFromMm(valueMm: number, unit: MeasureUnit): number {
  return Number(valueMm) / UNIT_TO_MM[unit];
}

/**
 * Existing Master Carton (RSC) reel-direction inch-rounding rule (unchanged):
 * - 3 Ply: whole advances by 1 inch; decimal <= .75 rounds up; > .75 adds one more inch.
 * - 5/7 Ply: whole advances by 1 inch; decimal <= .50 rounds up; > .50 adds one more inch.
 */
export function calculateRscBoardWidthInch(
  cartonWidthInch: number,
  cartonHeightInch: number,
  ply: PlyType
): number {
  const rawWidth = Number(cartonWidthInch) + Number(cartonHeightInch);
  const whole = Math.floor(rawWidth);
  const fraction = rawWidth - whole;

  if (Math.abs(fraction) < 1e-9 || Math.abs(1.0 - fraction) < 1e-9) {
    return whole + 1;
  }

  const threshold = ply === 3 ? 0.75 : 0.5;
  if (fraction <= threshold + 1e-9) {
    return whole + 1;
  }
  return whole + 2;
}

/**
 * 1. MASTER CARTON (Existing RSC Formula — unchanged)
 */
export function calculateMasterCarton(
  input: Omit<BoardDimensionInput, 'cartonType'>
): BoardDimensionResult {
  const { ply, unit, length, width, height, cartonsAcross, jointAllowance, extraAllowance } =
    input;

  if (ply !== 3 && ply !== 5 && ply !== 7) {
    throw new Error('Master Carton supports 3 Ply, 5 Ply, or 7 Ply.');
  }
  const across = Math.max(1, Math.min(50, Math.round(cartonsAcross)));

  const lMm = convertToMm(length, unit);
  const wMm = convertToMm(width, unit);
  const hMm = convertToMm(height, unit);
  const jointMm = convertToMm(Math.max(0, jointAllowance), unit);
  const extraMm = convertToMm(Math.max(0, extraAllowance), unit);

  // Cutting Size / Board Length: 2L + 2W + joint + extra length allowance
  const boardLengthMm = 2 * lMm + 2 * wMm + jointMm + extraMm;

  // Rill Size / Board Width: sum of (W + H) across cartons, then apply ply rounding once
  const wInch = wMm / 25.4;
  const hInch = hMm / 25.4;
  const oneCartonRillInch = wInch + hInch;
  const combinedRillInch = oneCartonRillInch * across;
  const roundedRillInch = calculateRscBoardWidthInch(combinedRillInch, 0, ply);
  const boardWidthMm = roundedRillInch * 25.4;
  const fixedWidthAllowanceMm = (roundedRillInch - combinedRillInch) * 25.4;

  return {
    cartonType: 'master',
    cartonTypeLabel: CARTON_TYPE_LABEL.master,
    ply,
    unit,
    cartonsAcross: across,
    boardLengthMm,
    boardWidthMm,
    fixedLengthAllowanceMm: 0,
    fixedWidthAllowanceMm,
    jointAllowanceMm: jointMm,
    extraAllowanceMm: extraMm,
    fixedLengthAllowanceNote: '0 (none)',
    fixedWidthAllowanceNote: `${(roundedRillInch - combinedRillInch).toFixed(2)} inch (${ply} Ply rounding)`,
    formulaLengthNote: '2L + 2W + Joint + Extra',
    formulaWidthNote: `(W + H) × ${across} → ${roundedRillInch} inch (${ply} Ply rounding)`,
    oneCartonRillInch,
    combinedRillInch,
    roundedRillInch,
  };
}

/**
 * 2. SELF LOCK CARTON (Dedicated Isolated Formula)
 * Strict rule: Manufacturer Joint / Pasting Allowance = 0 always.
 */
export function calculateSelfLockCarton(
  input: Omit<BoardDimensionInput, 'cartonType'>
): BoardDimensionResult {
  const { ply, unit, length, width, height, cartonsAcross, extraAllowance } = input;

  if (ply !== 3 && ply !== 5) {
    throw new Error('Self Lock Carton supports only 3 Ply and 5 Ply.');
  }
  const across = Math.round(cartonsAcross);
  if (across !== 1 && across !== 2) {
    throw new Error(
      'Self Lock Carton currently supports 1 or 2 cartons across (formula not defined for 3+ yet).'
    );
  }

  const lMm = convertToMm(length, unit);
  const wMm = convertToMm(width, unit);
  const hMm = convertToMm(height, unit);
  const extraMm = convertToMm(Math.max(0, extraAllowance), unit);

  // Cutting Size / Board Length (same for 3 Ply & 5 Ply, 1 or 2 cartons):
  // (Height × 3) + (Width × 2) + 0.5 inch (+ extra board allowance)
  const fixedLengthAllowanceMm = 0.5 * 25.4; // 12.7 mm
  const boardLengthMm = hMm * 3 + wMm * 2 + fixedLengthAllowanceMm + extraMm;

  // Rill Size / Board Width depends on cartonsAcross and ply, then applies Master Carton Ply rounding
  let structuralFixedWidthMm = 0;
  let structuralFixedWidthNote = '';
  let rawBoardWidthMm = 0;
  let rawFormulaWidthNote = '';

  if (across === 1) {
    if (ply === 3) {
      structuralFixedWidthMm = 2.0 * 10; // 2 cm = 20 mm
      structuralFixedWidthNote = '2 cm';
      rawFormulaWidthNote = '(H × 4) + L + 2 cm';
    } else {
      structuralFixedWidthMm = 2.2 * 10; // 2.2 cm = 22 mm
      structuralFixedWidthNote = '2.2 cm';
      rawFormulaWidthNote = '(H × 4) + L + 2.2 cm';
    }
    rawBoardWidthMm = hMm * 4 + lMm + structuralFixedWidthMm;
  } else {
    // across === 2
    if (ply === 3) {
      structuralFixedWidthMm = 3.5 * 10; // 3.5 cm = 35 mm
      structuralFixedWidthNote = '3.5 cm';
      rawFormulaWidthNote = '(H × 4) + L + (H × 3) + L + 3.5 cm';
    } else {
      structuralFixedWidthMm = 4.5 * 10; // 4.5 cm = 45 mm
      structuralFixedWidthNote = '4.5 cm';
      rawFormulaWidthNote = '(H × 4) + L + (H × 3) + L + 4.5 cm';
    }
    rawBoardWidthMm = hMm * 4 + lMm + hMm * 3 + lMm + structuralFixedWidthMm;
  }

  // Apply Master Carton reel-direction Ply rounding rule to Rill Size
  const rawRillInch = rawBoardWidthMm / 25.4;
  const roundedRillInch = calculateRscBoardWidthInch(rawRillInch, 0, ply);
  const roundingAllowanceInch = roundedRillInch - rawRillInch;
  const boardWidthMm = roundedRillInch * 25.4;
  const fixedWidthAllowanceMm = structuralFixedWidthMm + roundingAllowanceInch * 25.4;
  const fixedWidthAllowanceNote = `${structuralFixedWidthNote} + ${roundingAllowanceInch.toFixed(2)} inch (${ply} Ply rounding)`;
  const formulaWidthNote = `${rawFormulaWidthNote} → ${roundedRillInch} inch (${ply} Ply rounding)`;

  return {
    cartonType: 'self_lock',
    cartonTypeLabel: CARTON_TYPE_LABEL.self_lock,
    ply,
    unit,
    cartonsAcross: across,
    boardLengthMm,
    boardWidthMm,
    fixedLengthAllowanceMm,
    fixedWidthAllowanceMm,
    jointAllowanceMm: 0, // Strictly prohibited for Self Lock Carton
    extraAllowanceMm: extraMm,
    fixedLengthAllowanceNote: '0.5 inch',
    fixedWidthAllowanceNote,
    formulaLengthNote: '(H × 3) + (W × 2) + 0.5 inch',
    formulaWidthNote,
    combinedRillInch: rawRillInch,
    roundedRillInch,
  };
}

/**
 * 3. SNAP BOTTOM LOCK CARTON (Dedicated Isolated Formula)
 * Manufacturer Joint / Pasting Allowance IS active.
 */
export function calculateSnapBottomLock(
  input: Omit<BoardDimensionInput, 'cartonType'>
): BoardDimensionResult {
  const { ply, unit, length, width, height, cartonsAcross, jointAllowance, extraAllowance } =
    input;

  if (ply !== 3 && ply !== 5) {
    throw new Error('Snap Bottom Lock supports only 3 Ply and 5 Ply.');
  }
  const across = Math.round(cartonsAcross);
  if (across !== 1 && across !== 2) {
    throw new Error(
      'Snap Bottom Lock currently supports 1 or 2 cartons across (formula not defined for 3+ yet).'
    );
  }

  const lMm = convertToMm(length, unit);
  const wMm = convertToMm(width, unit);
  const hMm = convertToMm(height, unit);
  const jointMm = convertToMm(Math.max(0, jointAllowance), unit);
  const extraMm = convertToMm(Math.max(0, extraAllowance), unit);

  // Cutting Size / Board Length: existing Master Carton Board Length formula
  const boardLengthMm = 2 * lMm + 2 * wMm + jointMm + extraMm;

  // Rill Size / Board Width, then apply Master Carton Ply rounding
  let structuralFixedWidthMm = 0;
  let structuralFixedWidthNote = '';
  let rawBoardWidthMm = 0;
  let rawFormulaWidthNote = '';

  if (across === 1) {
    structuralFixedWidthMm = 2.5 * 25.4; // 63.5 mm
    structuralFixedWidthNote = '2.5 inch';
    rawBoardWidthMm = wMm * 1.5 + hMm + structuralFixedWidthMm;
    rawFormulaWidthNote = '(W × 1.5) + H + 2.5 inch';
  } else {
    // across === 2
    const fixed1 = 2.5 * 25.4;
    const fixed2 = 1.25 * 25.4;
    structuralFixedWidthMm = fixed1 + fixed2; // 3.75 inch = 95.25 mm
    structuralFixedWidthNote = '3.75 inch (2.5 + 1.25 inch)';
    rawBoardWidthMm = wMm * 1.5 + hMm + fixed1 + hMm + wMm * 0.5 + fixed2;
    rawFormulaWidthNote = '(W × 1.5) + H + 2.5 inch + H + (W × 0.5) + 1.25 inch';
  }

  // Apply Master Carton reel-direction Ply rounding rule to Rill Size
  const rawRillInch = rawBoardWidthMm / 25.4;
  const roundedRillInch = calculateRscBoardWidthInch(rawRillInch, 0, ply);
  const roundingAllowanceInch = roundedRillInch - rawRillInch;
  const boardWidthMm = roundedRillInch * 25.4;
  const fixedWidthAllowanceMm = structuralFixedWidthMm + roundingAllowanceInch * 25.4;
  const fixedWidthAllowanceNote = `${structuralFixedWidthNote} + ${roundingAllowanceInch.toFixed(2)} inch (${ply} Ply rounding)`;
  const formulaWidthNote = `${rawFormulaWidthNote} → ${roundedRillInch} inch (${ply} Ply rounding)`;

  return {
    cartonType: 'snap_bottom_lock',
    cartonTypeLabel: CARTON_TYPE_LABEL.snap_bottom_lock,
    ply,
    unit,
    cartonsAcross: across,
    boardLengthMm,
    boardWidthMm,
    fixedLengthAllowanceMm: 0,
    fixedWidthAllowanceMm,
    jointAllowanceMm: jointMm,
    extraAllowanceMm: extraMm,
    fixedLengthAllowanceNote: '0 (uses Master Carton formula)',
    fixedWidthAllowanceNote,
    formulaLengthNote: '2L + 2W + Joint + Extra',
    formulaWidthNote,
    combinedRillInch: rawRillInch,
    roundedRillInch,
  };
}

/**
 * Unified dispatcher — routes strictly to the isolated function for each carton type.
 */
export function calculateBoardDimensions(
  input: BoardDimensionInput
): BoardDimensionResult {
  const { cartonType, ...rest } = input;
  switch (cartonType) {
    case 'master':
      return calculateMasterCarton(rest);
    case 'self_lock':
      return calculateSelfLockCarton(rest);
    case 'snap_bottom_lock':
      return calculateSnapBottomLock(rest);
    default: {
      const exhaustiveCheck: never = cartonType;
      throw new Error(`Unsupported carton type: ${String(exhaustiveCheck)}`);
    }
  }
}
