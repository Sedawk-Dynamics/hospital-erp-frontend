export type ComputeFn = (values: Record<string, unknown>) => unknown;
export type SpecialtyComputeMap = Record<string, Record<string, ComputeFn>>;
export type CellTone = 'green' | 'amber' | 'red' | 'muted' | 'blue';
export type TableCellComputeFn = (
  row: Record<string, unknown>,
  values: Record<string, unknown>,
) => { text: string; tone: CellTone };
export type FieldAlertFn = (
  value: unknown,
  values: Record<string, unknown>,
) => { text: string; tone: CellTone } | null;
