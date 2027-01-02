'use client';

import { useState, useRef, useEffect, useCallback, useMemo } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import {
  Search,
  ScanLine,
  Plus,
  Minus,
  NotebookPen,
  Trash2,
  User,
  Package,
  ChevronDown,
  ClipboardList,
  Stethoscope,
  X,
  Check,
  CalendarClock,
  Repeat,
  FileText,
  Ban,
  ShieldCheck,
} from 'lucide-react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { NumberInput } from '@/components/ui/number-input';
import { Button } from '@/components/ui/button';
import { cn, getApiErrorMessage } from '@/lib/utils';
import { gstinProblem } from '@/lib/gstin';
import { GST_STATES, gstStateName } from '@/lib/gst-states';
import { useQuery } from '@tanstack/react-query';
import { apiGet } from '@/lib/api';
import { toast } from 'sonner';
import { formatDate, formatTime24, toInputDateStr } from '@/lib/date-utils';
import { calcQuantityFromStrings } from '@/lib/dosage-calc';
import {
  clampMessage, formatBaseQty, formatDrugQty, formatQty, formatSaleQty, maxSaleQty, qtyUnitsOf, toBaseQty,
  type QtyUnits,
  roundPharmacyTotal,
} from '@/lib/pharmacy-units';
import {
  useFormulary,
  useBatchesByDrug,
  useCreatePharmacySale,
  useSalePreview,
  useDispenseIpPrescription,
  useControlledDrugSettings,
  useResolveScan,
  useCheckSaleCompliance,
  usePrescriptionQueue,
  usePrescriptionDetail,
  type FormularyItem,
  type DrugBatch,
  type PrescriptionListItem,
  type ExternalPrescription,
  type DrugSchedule,
  type PharmacySale,
  type PharmacyPaymentMethod,
  type CreatePharmacySaleInput,
  type FormularyAlternative,
  useCreditStatus,
} from '@/hooks/use-pharmacy';
import { useEffectiveDiscountPolicy, capForMargin } from '@/hooks/use-discount-policy';
import { DrugSubstitutesDialog } from '@/components/pharmacy/drug-substitutes-dialog';
import { StockTypeBadge } from '@/components/shared/stock-type-badge';
import { BillingSummaryDialog } from '@/components/pharmacy/billing-summary-dialog';
import { PharmacyReceiptDialog } from '@/components/pharmacy/pharmacy-receipt-dialog';
import { OutsidePrescriptionDialog } from '@/components/pharmacy/outside-prescription-dialog';
import { ControlledDrugPanel } from '@/components/pharmacy/controlled-drug-panel';
import { RecallAlertBanner } from '@/components/pharmacy/recall-alert-banner';
import { fullName } from '@/lib/person-name';

export default function PharmacyBillingPage() {
  return (
    <div className="space-y-4 animate-fade-in-up">
      <h1 className="font-headline text-xl font-bold">Pharmacy Billing</h1>

      {/* A recalled batch is refused at the till by the server. Without this the
          counter meets that refusal with no idea why. */}
      <RecallAlertBanner />

      <Tabs defaultValue="billing">
        <TabsList variant="line">
          <TabsTrigger value="billing">Billing</TabsTrigger>
          <TabsTrigger value="return">Return Bills</TabsTrigger>
          <TabsTrigger value="cash-counter">Cash Counter</TabsTrigger>
        </TabsList>

        <TabsContent value="billing" className="pt-4">
          <PharmacyPOS />
        </TabsContent>
        <TabsContent value="return" className="pt-4">
          <ReturnBillsTab />
        </TabsContent>
        <TabsContent value="cash-counter" className="pt-4">
          <PharmacyCashCounterTab />
        </TabsContent>
      </Tabs>
    </div>
  );
}

// ============================================================
// Cart row — one entry per prescription-item / batch pair
// ============================================================

interface CartItem {
  // Stable key (`<prescriptionItemId>::<formularyItemId>` for rx items, or
  // `walk::<formularyItemId>` for walk-in dispenses). Stays stable across
  // batch/qty edits, unique per row.
  rowKey: string;
  prescriptionItemId: string | null;
  formularyItemId: string;
  drugName: string;
  genericName: string | null;
  // Stock type. The search dropdown badges it, and the cart has to keep it —
  // otherwise the Type signal vanishes the moment a consumable joins the bill,
  // which is exactly when the cashier most needs to see it.
  category: string | null;
  // Drug schedule + NDPS overlay, so the cart can say what this line requires
  // before the cashier tries to bill it.
  schedule: DrugSchedule | null;
  controlledClass: 'narcotic' | 'psychotropic' | null;
  vaultControlled: boolean;
  isNarcotic: boolean;
  // Selected batch (null until the cashier picks one)
  batchId: string | null;
  batchNumber: string;
  expiryDate: string | null;
  // Pricing — per BASE (loose) unit, pulled from the chosen batch / formulary
  sellingPrice: number;
  purchasePrice: number;
  // Loose / sub-unit sale. packSize = base units per pack/strip. When the line
  // sells 'pack' the quantity counts packs; when 'loose' it counts sub-units.
  packSize: number;
  looseUnitLabel: string;
  // 345: the noun for a whole pack ("strip", "bottle"). For a drug with no
  // pack breakdown it equals looseUnitLabel, so the row has one selling unit.
  packLabel: string;
  // Dosage form (tablet/syrup/...) — drives the base-unit noun shown to the
  // cashier when no explicit looseUnitLabel is configured.
  dosageForm: string | null;
  taxPercent: number;
  saleUnit: 'pack' | 'loose';
  // User-editable (quantity is in the chosen saleUnit)
  quantity: number;
  discount: number;
  // §4.4: cashier marks this line non-returnable on the bill (opened/cold-chain).
  nonReturnable?: boolean;
  // Stock check — always in BASE units
  availableQty: number;
  // Prescribed dosing context — populated for prescription rows so the cashier
  // can see what the doctor ordered (e.g. "1-1-1 · 3 days → 9"). Blank for
  // walk-in / OTC rows. rxQuantity is the prescribed count in base (loose) units.
  rxDosage?: string;
  rxFrequency?: string;
  rxDuration?: string | null;
  // Per-intake dose multiplier the doctor set (default 1).
  rxDose?: number;
  rxQuantity?: number | null;
}

interface PatientResult {
  id: string;
  firstName: string;
  lastName: string;
  uhid?: string;
  mrn?: string;
  mobile?: string;
  phone?: string;
  email?: string;
  gender?: string;
  dateOfBirth?: string;
}

const toNum = (n: number | string | null | undefined): number => {
  if (n == null) return 0;
  return typeof n === 'string' ? Number(n) : n;
};

// Base (loose) units this line represents, accounting for pack vs loose selling.
function baseQtyOf(item: CartItem): number {
  return toBaseQty(item.quantity, item.saleUnit, item.packSize);
}

// 345: the row's units — one set of words for the field, the clamp and the bill.
function unitsOf(item: CartItem): QtyUnits {
  return { packSize: item.packSize > 0 ? item.packSize : 1, packNoun: item.packLabel, looseNoun: item.looseUnitLabel };
}

function computeItemGross(item: CartItem): number {
  return item.sellingPrice * baseQtyOf(item);
}

function computeItemNet(item: CartItem): number {
  const gross = computeItemGross(item);
  return gross - gross * (item.discount / 100);
}

/**
 * The browser no longer works out the tax.
 *
 * It used to: net minus net/(1+rate), with the rate falling back to a bare 12%
 * for any drug that had none — which is not a rate any medicine carries after
 * GST 2.0, and was the common case rather than the rare one. The cashier quoted
 * one figure and the receipt printed another.
 *
 * The server prices the cart now, through the same resolver the sale runs, so
 * what is quoted IS what is billed. See `useSalePreview`.
 */

// Gross profit margin % of a line (selling vs purchase, per unit) — the stable
// input to the margin-based discount bands. Null when cost is unknown, so no
// margin-derived cap can be applied.
function marginPctOf(item: CartItem): number | null {
  if (!item.purchasePrice || item.purchasePrice <= 0) return null;
  return ((item.sellingPrice - item.purchasePrice) / item.purchasePrice) * 100;
}

// ============================================================
// PharmacyPOS — wired to /pharmacy/dispensing
// ============================================================

function PharmacyPOS() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const initialPrescriptionId = searchParams.get('prescriptionId');

  // --- Patient state ---
  const [patientSearch, setPatientSearch] = useState('');
  const [selectedPatient, setSelectedPatient] = useState<PatientResult | null>(null);
  // G7: IP advance picture for the selected patient (drives the Advance tender).
  const { data: creditStatus } = useCreditStatus(selectedPatient?.id ?? null);
  // G8: drug whose same-composition alternatives are being shown (substitute search).
  const [substituteFor, setSubstituteFor] = useState<
    { id: string; drugName: string; genericName: string | null } | null
  >(null);
  // §4.1 Flow 2: consolidated IP billing / TPA summary for the selected patient.
  const [billingSummaryOpen, setBillingSummaryOpen] = useState(false);
  const [showPatientDropdown, setShowPatientDropdown] = useState(false);
  const patientDropdownRef = useRef<HTMLDivElement>(null);
  const [debouncedPatient, setDebouncedPatient] = useState('');

  // --- Prescription state ---
  const [activePrescriptionId, setActivePrescriptionId] = useState<string | null>(initialPrescriptionId);
  const [prescriptionPickerOpen, setPrescriptionPickerOpen] = useState(false);
  // A paper prescription captured at the counter. Independent of
  // activePrescriptionId — a sale is backed by one or the other.
  const [outsideRxOpen, setOutsideRxOpen] = useState(false);
  const [externalRx, setExternalRx] = useState<ExternalPrescription | null>(null);
  const prescriptionPickerRef = useRef<HTMLDivElement>(null);

  // --- Walk-in medicine search ---
  const [medicineSearch, setMedicineSearch] = useState('');
  // Barcode-driven dispensing (spec Section 2) — the scan-to-add input.
  const [scanCode, setScanCode] = useState('');
  const [showDropdown, setShowDropdown] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const [debouncedMedicine, setDebouncedMedicine] = useState('');

  // --- Cart + payment state ---
  const [cart, setCart] = useState<CartItem[]>([]);
  // 344: payment is chosen BEFORE the bill is generated, and the sale, its
  // payment and the hand-over are saved in one server transaction. The old
  // two-step flow (generate an unpaid bill, then POST /billing/payments) left
  // a pending bill whose medicine already read "Dispensed" whenever the second
  // step failed or was skipped — and that second request was the bare 400.
  const [paymentMode, setPaymentMode] = useState<string>('Cash');
  const [amountTendered, setAmountTendered] = useState<string>('');
  // G-8: card slip / UPI reference — optional.
  const [paymentRef, setPaymentRef] = useState<string>('');
  // 344: "Pay later" / short payment needs a reason to dispense on credit.
  const [creditReason, setCreditReason] = useState<string>('');
  // G-4: optional registered buyer — makes the sale a B2B tax invoice.
  const [buyerOpen, setBuyerOpen] = useState(false);
  const [buyerGstin, setBuyerGstin] = useState('');
  const [buyerName, setBuyerName] = useState('');
  const [buyerAddress, setBuyerAddress] = useState('');
  // M-06: the buyer's place of supply. Empty = follow the GSTIN's own state.
  // A staff override (e.g. an over-the-counter pickup) wins over that default.
  const [placeOfSupply, setPlaceOfSupply] = useState('');
  // G2: bill-level discount applied on top of any per-item discounts.
  const [billDiscPct, setBillDiscPct] = useState<string>('');
  // G7: split payment — when on, the bill is settled across multiple tenders.
  const [splitMode, setSplitMode] = useState(false);
  const [tenders, setTenders] = useState<Array<{ id: string; method: string; amount: string }>>([
    { id: 'tender-1', method: 'Cash', amount: '' },
  ]);

  // --- Receipt ---
  const [receiptSale, setReceiptSale] = useState<PharmacySale | null>(null);
  const [receiptOpen, setReceiptOpen] = useState(false);

  // --- Batch picker (modal) ---
  const [batchPickerForRow, setBatchPickerForRow] = useState<string | null>(null);
  const [batchPickerDrugId, setBatchPickerDrugId] = useState<string | null>(null);

  // --- Debounces ---
  useEffect(() => {
    const t = setTimeout(() => setDebouncedMedicine(medicineSearch), 300);
    return () => clearTimeout(t);
  }, [medicineSearch]);

  useEffect(() => {
    const t = setTimeout(() => setDebouncedPatient(patientSearch), 300);
    return () => clearTimeout(t);
  }, [patientSearch]);

  // --- Patient search query ---
  const { data: patientData, isLoading: patientLoading } = useQuery({
    queryKey: ['patients', 'search', debouncedPatient],
    queryFn: async () => {
      const response = await apiGet<PatientResult[]>('/patients/search', {
        params: { search: debouncedPatient, limit: 10 },
      });
      return response.data;
    },
    enabled: debouncedPatient.length >= 2,
  });
  const patientResults = patientData ?? [];

  // --- Pending prescriptions for the selected patient (for the picker) ---
  const { data: pendingForPatient } = usePrescriptionQueue(
    selectedPatient
      ? { patientId: selectedPatient.id, status: 'pending', dispensed: false, limit: 20 }
      : undefined,
  );
  // --- Past (already dispensed) prescriptions — so a patient returning ONLY
  // for a refill, with no new pending Rx, can still be served from a prior one. ---
  const { data: pastForPatient } = usePrescriptionQueue(
    selectedPatient ? { patientId: selectedPatient.id, dispensed: true, limit: 10 } : undefined,
  );

  // --- Active prescription detail (when chosen via deep-link or picker) ---
  const { data: activePrescription } = usePrescriptionDetail(activePrescriptionId);

  // --- Walk-in formulary search ---
  const { data: formularyData, isLoading: searchLoading } = useFormulary({
    search: debouncedMedicine || undefined,
    limit: 15,
    isActive: true,
  });
  const searchResults = formularyData?.data ?? [];

  // --- Batch fetch for picker ---
  const { data: batchesForDrug, isLoading: batchesLoading } = useBatchesByDrug(batchPickerDrugId);
  const availableBatches = (batchesForDrug ?? []).filter((b) => b.quantityInStock > 0);

  // --- Mutation ---
  const createSale = useCreatePharmacySale();
  const dispenseIp = useDispenseIpPrescription();
  // IP prescription → billed to the patient's hospital IP ledger, ₹0 collected here.
  const isIp = activePrescription?.prescriptionType === 'ip';
  const resolveScan = useResolveScan();
  const checkCompliance = useCheckSaleCompliance();

  // --- Auto-load patient + cart when prescription detail arrives ---
  useEffect(() => {
    if (!activePrescription) return;
    // Hydrate selected patient from the prescription if needed.
    if (!selectedPatient || selectedPatient.id !== activePrescription.patient.id) {
      setSelectedPatient({
        id: activePrescription.patient.id,
        firstName: activePrescription.patient.firstName,
        lastName: activePrescription.patient.lastName,
        mrn: activePrescription.patient.mrn,
      });
      setPatientSearch(fullName(activePrescription.patient));
    }
    // Replace the cart with the prescription's items (only those with a
    // formulary link — free-text rows can be searched and added manually).
    const newCart: CartItem[] = activePrescription.prescriptionItems
      .filter((it) => it.drugId)
      .map((it) => {
        // The dispense count the doctor intends: the stored quantity, or one
        // derived from the dose pattern × duration × per-intake dose (e.g. 1-1-1
        // for 3 days with dose 2 → 18).
        const rxQty = it.quantity ?? calcQuantityFromStrings(it.frequency, it.duration, it.doseQuantity);
        const rxDose = Number(it.doseQuantity ?? 1) || 1;
        return {
          rowKey: `${it.id}::${it.drugId}`,
          prescriptionItemId: it.id,
          formularyItemId: it.drugId as string,
          drugName: it.drugName,
          genericName: null,
          category: it.drug?.category ?? null,
          schedule: it.drug?.schedule ?? null,
          controlledClass: it.drug?.controlledClass ?? null,
          vaultControlled: Boolean(it.drug?.vaultControlled),
          isNarcotic: Boolean(it.drug?.isNarcotic),
          batchId: null,
          batchNumber: '-',
          expiryDate: null,
          sellingPrice: 0,
          purchasePrice: 0,
          packSize: 1,
          looseUnitLabel: 'unit',
          packLabel: 'unit',
          dosageForm: null,
          // No rate is guessed here any more — the server resolves it. Kept at
          // zero so nothing downstream can mistake a placeholder for an answer.
          taxPercent: 0,
          // Prescriptions are written in loose units (tablets), never packs —
          // bill the exact count the doctor ordered.
          saleUnit: 'loose',
          quantity: rxQty ?? 1,
          discount: 0,
          availableQty: 0,
          rxDosage: it.dosage,
          rxFrequency: it.frequency,
          rxDuration: it.duration,
          rxDose,
          rxQuantity: rxQty ?? null,
        };
      });
    setCart(newCart);
    // FEFO — auto-pick the nearest-expiry batch for each prescription line.
    newCart.forEach((c) => void autoSelectBatch(c.rowKey, c.formularyItemId));
    if (activePrescription.prescriptionItems.some((it) => !it.drugId)) {
      toast.info('Some items lack a formulary link and need to be selected manually.');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activePrescription?.id]);

  // --- Outside-click handlers ---
  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setShowDropdown(false);
      }
      if (patientDropdownRef.current && !patientDropdownRef.current.contains(e.target as Node)) {
        setShowPatientDropdown(false);
      }
      if (prescriptionPickerRef.current && !prescriptionPickerRef.current.contains(e.target as Node)) {
        setPrescriptionPickerOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // --- Patient handlers ---
  const selectPatient = useCallback((patient: PatientResult) => {
    setSelectedPatient(patient);
    setPatientSearch(fullName(patient));
    setShowPatientDropdown(false);
  }, []);

  const clearPatient = useCallback(() => {
    setSelectedPatient(null);
    setPatientSearch('');
    setActivePrescriptionId(null);
    setCart([]);
  }, []);

  // --- Prescription handlers ---
  const selectPrescription = useCallback((rx: PrescriptionListItem) => {
    setActivePrescriptionId(rx.id);
    setPrescriptionPickerOpen(false);
  }, []);

  const clearPrescription = useCallback(() => {
    setActivePrescriptionId(null);
    setCart([]);
  }, []);

  const selectBatch = useCallback((rowKey: string, batch: DrugBatch) => {
    setCart((prev) =>
      prev.map((c) => {
        if (c.rowKey !== rowKey) return c;
        // Pull pack/loose/GST config off the batch's formulary drug (if present).
        const pack = batch.drug?.packSize && batch.drug.packSize > 0 ? batch.drug.packSize : c.packSize;

        // First batch pick (the FEFO auto-select on load) of a prescription line
        // for a loose-sellable drug (tablets/caps, packSize > 1): default to
        // billing the doctor's exact count in LOOSE units, never packs — so a
        // "30 tablets" Rx auto-bills 30 tablets. A later manual re-pick keeps
        // whatever unit/qty the cashier has since chosen.
        const firstPick = c.batchId === null;
        const rxLooseSolid = c.prescriptionItemId != null && pack > 1;

        let saleUnit: 'pack' | 'loose';
        let quantity: number;
        if (firstPick && rxLooseSolid) {
          saleUnit = 'loose';
          const target = c.rxQuantity ?? c.quantity ?? 1;
          quantity = Math.max(1, Math.min(target, batch.quantityInStock));
        } else {
          saleUnit = pack > 1 ? c.saleUnit : 'pack';
          // 345: a batch holding less than one whole strip can only be sold by
          // the tablet — it used to be offered as "1 strip" it did not have.
          if (saleUnit === 'pack' && maxSaleQty(batch.quantityInStock, 'pack', pack) === 0) saleUnit = 'loose';
          const maxInUnit = maxSaleQty(batch.quantityInStock, saleUnit, pack);
          quantity = Math.max(1, Math.min(c.quantity || 1, maxInUnit || 1));
        }

        return {
          ...c,
          batchId: batch.id,
          batchNumber: batch.batchNumber,
          sellingPrice: toNum(batch.sellingPrice) || c.sellingPrice,
          purchasePrice: toNum(batch.purchasePrice),
          packSize: pack,
          dosageForm: batch.drug?.dosageForm ?? c.dosageForm,
          // 345: one pair of unit nouns, from the batch's drug when it has one.
          ...(batch.drug
            ? (() => {
                const u = qtyUnitsOf({ ...batch.drug, packSize: pack });
                return { looseUnitLabel: u.looseNoun, packLabel: u.packNoun };
              })()
            : { looseUnitLabel: c.looseUnitLabel, packLabel: c.packLabel }),
          taxPercent: batch.drug?.taxPercent != null ? toNum(batch.drug.taxPercent) : c.taxPercent,
          saleUnit,
          availableQty: batch.quantityInStock,
          expiryDate: batch.expiryDate,
          quantity,
        };
      }),
    );
    setBatchPickerForRow(null);
    setBatchPickerDrugId(null);
  }, []);

  // FEFO — auto-pick the nearest-expiry available batch for a freshly-added row.
  const autoSelectBatch = useCallback(async (rowKey: string, drugId: string) => {
    try {
      const res = await apiGet<DrugBatch[]>('/pharmacy/batches', {
        params: { drugId, availableOnly: true, limit: 50 },
      });
      const batches = (res.data ?? []).filter((b) => b.quantityInStock > 0);
      if (batches.length === 0) return;
      const nearest = batches
        .slice()
        .sort((a, b) => new Date(a.expiryDate).getTime() - new Date(b.expiryDate).getTime())[0];
      selectBatch(rowKey, nearest);
    } catch {
      /* leave unselected — the cashier can pick manually */
    }
  }, [selectBatch]);

  // --- Walk-in cart helpers ---
  const addWalkInItem = useCallback((item: FormularyItem) => {
    if (activePrescriptionId) {
      toast.warning('This bill is linked to a prescription. Clear it first to add walk-in items.');
      return;
    }
    const pack = item.packSize && item.packSize > 0 ? item.packSize : 1;
    const rowKey = `walk::${item.id}`;
    const alreadyInCart = cart.some((c) => c.rowKey === rowKey);
    setCart((prev) => {
      const existing = prev.find((c) => c.rowKey === rowKey);
      if (existing) {
        // 345: adding it again (a second scan) is clamped like the + button.
        if (existing.availableQty > 0 && existing.quantity + 1 > maxSaleQty(existing.availableQty, existing.saleUnit, existing.packSize)) {
          toast.warning(clampMessage(existing.availableQty, existing.saleUnit, unitsOf(existing)));
          return prev;
        }
        return prev.map((c) =>
          c.rowKey === rowKey ? { ...c, quantity: c.quantity + 1 } : c,
        );
      }
      return [
        ...prev,
        {
          rowKey,
          prescriptionItemId: null,
          formularyItemId: item.id,
          drugName: item.drugName,
          genericName: item.genericName,
          category: item.category ?? null,
          schedule: item.schedule ?? null,
          controlledClass: item.controlledClass ?? null,
          vaultControlled: Boolean(item.vaultControlled),
          isNarcotic: Boolean(item.isNarcotic),
          batchId: null,
          batchNumber: '-',
          expiryDate: null,
          sellingPrice: toNum(item.price),
          purchasePrice: 0,
          packSize: pack,
          ...(() => {
            const u = qtyUnitsOf({ ...item, packSize: pack });
            return { looseUnitLabel: u.looseNoun, packLabel: u.packNoun };
          })(),
          dosageForm: item.dosageForm ?? null,
          taxPercent: item.taxPercent != null ? toNum(item.taxPercent) : 0,
          // Default to loose so "give me X" works out of the box; the cashier
          // can flip to pack selling when a packSize is configured.
          saleUnit: pack > 1 ? 'loose' : 'pack',
          quantity: 1,
          discount: 0,
          availableQty: 0,
        },
      ];
    });
    // Auto-pick the nearest-expiry batch (FEFO) for newly-added rows.
    if (!alreadyInCart) void autoSelectBatch(rowKey, item.id);
    setMedicineSearch('');
    setShowDropdown(false);
    searchInputRef.current?.focus();
  }, [activePrescriptionId, cart, autoSelectBatch]);

  // Barcode-driven dispensing (spec Section 2): one scan resolves a GS1 DataMatrix /
  // GTIN / internal batch barcode to a product and drops it onto the bill, FEFO by
  // default (the scan's exact batch is honoured by autoSelectBatch when present).
  const handleScan = useCallback(async (code: string) => {
    const c = code.trim();
    if (!c) return;
    try {
      const res = await resolveScan.mutateAsync(c);
      addWalkInItem({
        id: res.drug.id,
        drugName: res.drug.drugName,
        genericName: res.drug.genericName,
        dosageForm: res.drug.dosageForm as FormularyItem['dosageForm'],
        strength: res.drug.strength,
        price: res.drug.price,
        packSize: res.drug.packSize,
        looseUnitLabel: res.drug.looseUnitLabel,
        unitOfMeasurement: res.drug.unitOfMeasurement ?? null,
        taxPercent: null,
      } as unknown as FormularyItem);
      toast.success(
        `Added ${res.drug.drugName}${res.batch ? ` · batch ${res.batch.batchNumber}` : ''} (${res.resolvedVia.toUpperCase()})`,
      );
      setScanCode('');
    } catch (e) {
      toast.error(getApiErrorMessage(e, 'No product matched this scan'));
    }
  }, [resolveScan, addWalkInItem]);

  // 345: the noun for the unit this row is being sold in.
  const saleUnitNoun = (c: CartItem): string => (c.saleUnit === 'loose' ? c.looseUnitLabel : c.packLabel);

  // Max quantity in the row's current unit (packs vs loose), given base stock.
  const maxQtyInUnit = (c: CartItem): number => {
    if (c.availableQty <= 0) return Infinity; // batch not chosen yet — no cap
    return maxSaleQty(c.availableQty, c.saleUnit, c.packSize);
  };

  const updateQty = (rowKey: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((c) => {
          if (c.rowKey !== rowKey) return c;
          const max = maxQtyInUnit(c);
          const newQty = Math.max(0, c.quantity + delta);
          if (newQty > max) {
            toast.warning(clampMessage(c.availableQty, c.saleUnit, unitsOf(c)));
            return c;
          }
          return { ...c, quantity: newQty };
        })
        .filter((c) => c.quantity > 0),
    );
  };

  // Typed quantity (free entry). Empty string keeps 0 transiently; clamped to stock.
  const setQtyExact = (rowKey: string, raw: string) => {
    const parsed = Math.floor(Number(raw));
    setCart((prev) =>
      prev.map((c) => {
        if (c.rowKey !== rowKey) return c;
        if (!raw || Number.isNaN(parsed) || parsed < 0) return { ...c, quantity: 0 };
        const max = maxQtyInUnit(c);
        if (parsed > max) {
          toast.warning(clampMessage(c.availableQty, c.saleUnit, unitsOf(c)));
          return { ...c, quantity: max === Infinity ? parsed : max };
        }
        return { ...c, quantity: parsed };
      }),
    );
  };

  // Flip a row between selling whole packs and loose sub-units, re-clamping qty.
  const toggleSaleUnit = (rowKey: string, unit: 'pack' | 'loose') => {
    setCart((prev) =>
      prev.map((c) => {
        if (c.rowKey !== rowKey) return c;
        const next = { ...c, saleUnit: unit };
        const max = maxQtyInUnit(next);
        // 345: less than one whole pack left — nothing to sell in that unit.
        if (max === 0) {
          toast.warning(clampMessage(c.availableQty, unit, unitsOf(c)));
          return c;
        }
        return { ...next, quantity: Math.max(1, Math.min(c.quantity || 1, max === Infinity ? c.quantity || 1 : max)) };
      }),
    );
  };

  const removeItem = (rowKey: string) => {
    setCart((prev) => prev.filter((c) => c.rowKey !== rowKey));
  };


  const { data: discountPolicy } = useEffectiveDiscountPolicy();
  const capForItem = (item: CartItem): number | null => {
    if (!discountPolicy?.enabled) return null;
    const mp = marginPctOf(item);
    if (mp == null) return null;
    return capForMargin(discountPolicy.rules, mp);
  };

  const updateDiscount = (rowKey: string, discount: number) => {
    const item = cart.find((c) => c.rowKey === rowKey);
    let d = Math.min(100, Math.max(0, Number.isFinite(discount) ? discount : 0));
    // In 'cap' mode the configured band is an enforced ceiling; 'suggest' only hints.
    if (item && discountPolicy?.enabled && discountPolicy.mode === 'cap') {
      const cap = capForItem(item);
      if (cap != null && d > cap) {
        const mp = marginPctOf(item);
        toast.warning(`Max ${cap}% discount allowed${mp != null ? ` (margin ${mp.toFixed(0)}%)` : ''}`);
        d = cap;
      }
    }
    setCart((prev) => prev.map((c) => (c.rowKey === rowKey ? { ...c, discount: d } : c)));
  };

  // --- Summary ---
  const summary = useMemo(() => {
    const subtotal = cart.reduce((s, c) => s + computeItemGross(c), 0);
    const totalDiscount = cart.reduce((s, c) => s + computeItemGross(c) * (c.discount / 100), 0);
    const afterDiscount = subtotal - totalDiscount;
    // #345: the same rule the server applies — loose tablets never round up past the MRP.
    const hasLoose = cart.some((c) => c.saleUnit === 'loose' && c.packSize > 1);
    const { rounded, roundOff } = roundPharmacyTotal(afterDiscount, hasLoose);
    return { subtotal, totalDiscount, afterDiscount, rounded, roundOff };
  }, [cart]);

  /**
   * What the server says this cart is taxed at.
   *
   * Only what changes the tax is sent — batch, quantity, unit, price, discount
   * — so the preview refires when one of those moves and not when anything else
   * on the screen does.
   */
  const previewItems = useMemo(
    () =>
      cart
        // A cart row with no batch behind it is not sellable and cannot be
        // priced — the checkout refuses it, and quoting it would be a guess.
        .filter((c): c is typeof c & { batchId: string } => !!c.batchId)
        .map((c) => ({
          drugBatchId: c.batchId,
          quantity: c.quantity,
          saleUnit: c.saleUnit,
          unitPrice: c.sellingPrice,
          discountPercent: c.discount,
        })),
    [cart],
  );
  // M-06: a valid buyer GSTIN carries its own state in its first two digits. The
  // place of supply defaults to that state, and a staff override wins over it.
  // Empty for a B2C walk-in (no GSTIN), which stays the hospital's own state.
  const buyerStateCode =
    buyerGstin.trim().length >= 2 && !gstinProblem(buyerGstin) ? buyerGstin.trim().slice(0, 2) : '';
  const posStateCode = buyerStateCode ? placeOfSupply || buyerStateCode : '';
  // G-6: the patient travels with the quote so an admitted patient's lines are
  // priced with the same exemption the sale will apply. M-06: the place of supply
  // travels too, so the quote shows IGST when the buyer is in another state.
  const salePreview = useSalePreview(
    previewItems,
    previewItems.length > 0,
    selectedPatient?.id,
    posStateCode || undefined,
  );
  const gst = salePreview.data?.totals;
  /**
   * The server's answer per line, so a cart row shows the rate it will actually
   * be billed at. Keyed by batch: two rows on the same batch are the same drug
   * and carry the same rate, so a collision is the right answer anyway.
   */
  const gstByBatch = useMemo(() => {
    const m = new Map<string, { taxRatePercent: number; gstTreatment: string; taxReason: string }>();
    for (const l of salePreview.data?.lines ?? []) {
      m.set(l.drugBatchId, {
        taxRatePercent: l.taxRatePercent,
        gstTreatment: l.gstTreatment,
        taxReason: l.taxReason,
      });
    }
    return m;
  }, [salePreview.data]);

  // 348: margin = (retail excl. tax − cost) ÷ cost — the formula the Reports
  // and Detailed Analysis use. Retail is taken ex-GST at the rate the server
  // quoted; a line with no purchase price is "cost not set", never ₹0 cost.
  const marginSummary = useMemo(() => {
    let profit = 0;
    let cost = 0;
    let missing = 0;
    for (const c of cart) {
      if (!c.purchasePrice || c.purchasePrice <= 0) { missing += 1; continue; }
      const lineCost = c.purchasePrice * baseQtyOf(c);
      const rate = (c.batchId && gstByBatch.get(c.batchId)?.taxRatePercent) || 0;
      const exTax = (computeItemNet(c) * 100) / (100 + rate);
      profit += exTax - lineCost;
      cost += lineCost;
    }
    return { profit, pct: cost > 0 ? (profit / cost) * 100 : null, missing };
  }, [cart, gstByBatch]);

  // G2: bill-level discount on top of per-item discounts → final payable.
  const billDiscPctNum = Math.min(100, Math.max(0, Number(billDiscPct) || 0));
  const billDiscountValue = Math.round(summary.rounded * (billDiscPctNum / 100) * 100) / 100;
  // IP: nothing is collected at the pharmacy — the charge goes to the IP ledger.
  const payable = isIp ? 0 : Math.max(0, Math.round((summary.rounded - billDiscountValue) * 100) / 100);

  const tenderedNum = Number(amountTendered) || 0;
  const changeDue = Math.max(0, tenderedNum - payable);

  const fmt = (n: number) =>
    n.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  const { data: controlledSettings } = useControlledDrugSettings();
  const cartHasAllBatches = cart.length > 0 && cart.every((c) => c.batchId !== null);
  // A bill needs a cart with a batch per line. Patient AND prescription are
  // both OPTIONAL — a walk-in / OTC counter sale needs neither. For an IP Rx we
  // dispense straight from the prescription (FEFO) → only the Rx is required.
  // #262: a cart the server will refuse (a retired GST rate, an unclassified
  // medicine) is stopped here, before any money is asked for. An IP dispense is
  // left to the server, which lets a life-saving drug through.
  const billBlockers = isIp ? [] : salePreview.data?.blockers ?? [];
  const retiredNames = new Set((salePreview.data?.retiredRates ?? []).map((r) => r.drugName));
  const canCreateBill = isIp
    ? !!activePrescriptionId
    : cart.length > 0 && cartHasAllBatches && billBlockers.length === 0;

  const PAYMENT_METHOD_MAP: Record<string, PharmacyPaymentMethod> = {
    Cash: 'cash',
    Card: 'credit_card',
    UPI: 'upi',
    'Bank Transfer': 'net_banking',
    Insurance: 'insurance',
    Advance: 'advance',
  };
  // G7: Advance Deduction is offered only for an admitted IP patient who has
  // prepaid advance left (deposit − running bills). The backend re-validates.
  const advanceAvailable =
    creditStatus?.hasAdmission ? Math.max(0, creditStatus.available) : 0;
  const paymentModes = [
    'Cash',
    'Card',
    'UPI',
    'Bank Transfer',
    'Insurance',
    ...(advanceAvailable > 0 ? ['Advance'] : []),
    // 344: explicit credit — dispensed with a reason, shown as "To collect".
    'Pay later',
  ];
  // 344: a short cash tender or "Pay later" leaves a balance → needs a reason.
  const leavesBalance =
    paymentMode === 'Pay later' ||
    (paymentMode === 'Cash' && amountTendered.trim() !== '' && Number(amountTendered) < payable);

  // Sum of all split tenders entered (in split mode).
  const tendersTotal = tenders.reduce((s, t) => s + (Number(t.amount) || 0), 0);

  // Bills the whole cart as one invoice, then opens the printable receipt.
  const runSale = async () => {
    if (isIp && activePrescriptionId) {
      try {
        await dispenseIp.mutateAsync({
          prescriptionId: activePrescriptionId,
          batches: cart.flatMap((item) =>
            item.prescriptionItemId && item.batchId
              ? [{ itemId: item.prescriptionItemId, drugBatchId: item.batchId,quantity:baseQtyOf(item) }]
              : [],
          ),
        });
        toast.success("Dispensed — billed to the patient's IP ledger (₹0 at the pharmacy).");
        setCart([]);
        setActivePrescriptionId(null);
        clearPatient();
        router.push('/pharmacy/queue');
      } catch (err: unknown) {
        toast.error(getApiErrorMessage(err, 'Could not dispense to the IP ledger'));
      }
      return;
    }
    try {
      // Automated compliance validation (spec Section 2): surface HSN/GST/Schedule
      // warnings and hard-block a Schedule-X-without-Rx sale before charging.
      const withBatch = cart.filter((c) => c.batchId);
      // Schedule H2 pack codes, keyed by batch. Collected below when the
      // compliance check asks for them, and carried into the sale so the
      // pre-check and the gate see the same thing.
      const packCodes: Record<string, string> = {};
      if (withBatch.length) {
        const runCheck = () =>
          checkCompliance.mutateAsync({
            items: withBatch.map((c) => ({
              drugBatchId: c.batchId as string,
              scannedCode: packCodes[c.batchId as string] ?? undefined,
            })),
            prescriptionId: activePrescriptionId || undefined,
            // A paper Rx backs the sale just as an in-system one does.
            externalPrescriptionId: externalRx?.id,
          });

        let comp = await runCheck();

        // Schedule H2 — the Rule 96(6)-(7) pack check. Ask for the code for
        // exactly the packs the server named, then re-check. Without this,
        // 'require' mode would make an H2 medicine unsellable with no way to
        // satisfy it, which is worse than not enforcing it at all.
        if (comp.needsScan?.length) {
          for (const n of comp.needsScan) {
            const code = window.prompt(
              `${n.drugName} is a Schedule H2 formulation.\n\nScan or type the QR/barcode printed on the pack to confirm it is genuine.\nLeave blank to continue without it.`,
            );
            if (code && code.trim()) packCodes[n.drugBatchId] = code.trim();
          }
          if (Object.keys(packCodes).length) comp = await runCheck();
        }

        if (!comp.ok) {
          toast.error(comp.blockers.join(' '));
          return;
        }
        if (comp.warnings.length) {
          const proceed = window.confirm(
            `Compliance notes:\n\n• ${comp.warnings.join('\n• ')}\n\nProceed with the sale?`,
          );
          if (!proceed) return;
        }
      }

      const short = cart
        .filter((c) => c.rxQuantity != null && baseQtyOf(c) < (c.rxQuantity ?? 0))
        .map((c) => ({
          name: c.drugName,
          prescribed: c.rxQuantity as number,
          dispensing: baseQtyOf(c),
          dosageForm: c.dosageForm,
          looseUnitLabel: c.looseUnitLabel,
        }));
      if (short.length) {
        const lines = short.map(
          (l) =>
            `• ${l.name}: prescribed ${formatBaseQty(l.prescribed, l.dosageForm, l.looseUnitLabel)}, ` +
            `dispensing ${formatBaseQty(l.dispensing, l.dosageForm, l.looseUnitLabel)} ` +
            `(short by ${formatBaseQty(l.prescribed - l.dispensing, l.dosageForm, l.looseUnitLabel)})`,
        );
        const proceed = window.confirm(
          `Dispensing LESS than prescribed:\n\n${lines.join('\n')}\n\n` +
            `The patient will not have the full course. Tell them what is short and ` +
            `whether to come back for the rest.\n\nDispense the reduced quantity anyway?`,
        );
        if (!proceed) return;
      }

      const payload: CreatePharmacySaleInput = {
        // Omitted for walk-in — backend bills it to the tenant Walk-in customer.
        patientId: selectedPatient?.id,
        prescriptionId: activePrescriptionId || undefined,
        externalPrescriptionId: externalRx?.id,
        items: cart.map((c) => ({
          drugBatchId: c.batchId as string,
          // The Schedule H2 pack code, when the counter read one.
          scannedCode: packCodes[c.batchId as string] || undefined,
          prescriptionItemId: c.prescriptionItemId || undefined,
          quantity: c.quantity,
          saleUnit: c.saleUnit,
          discountPercent: c.discount || undefined,
          nonReturnable: c.nonReturnable || undefined,
        })),
        // G-6: the admission the screen saw; the server re-resolves it.
        admissionId: creditStatus?.hasAdmission ? creditStatus.admissionId ?? undefined : undefined,
      };
      // 344 / G-8: the tender travels WITH the sale, so the sale and its payment
      // commit together. A full payment is left for the server to size (it owns
      // the total and the round-off), so a client-side rounding difference can
      // never leave a few paise owing or be refused as an overpayment.
      const ref = paymentRef.trim() || undefined;
      if (leavesBalance) {
        if (!creditReason.trim()) {
          toast.error('Give a reason to dispense on credit, or take the full payment.');
          return;
        }
        payload.creditReason = creditReason.trim();
        payload.paymentMethod = 'cash';
        payload.amountPaid = paymentMode === 'Pay later' ? 0 : Math.max(0, Number(amountTendered) || 0);
      } else if (paymentMode === 'Insurance' || paymentMode === 'Advance') {
        payload.payments = [{ method: PAYMENT_METHOD_MAP[paymentMode], amount: payable, reference: ref }];
      } else {
        payload.paymentMethod = (PAYMENT_METHOD_MAP[paymentMode] ?? 'cash') as CreatePharmacySaleInput['paymentMethod'];
        payload.paymentReference = ref;
      }
      if (billDiscPctNum > 0) payload.billDiscountPercent = billDiscPctNum;
      if (buyerGstin.trim()) {
        const problem = gstinProblem(buyerGstin);
        if (problem) {
          toast.error(`Buyer GSTIN: ${problem}`);
          return;
        }
        if (!buyerName.trim()) {
          toast.error("Enter the buyer's legal name for the B2B invoice");
          return;
        }
        payload.buyer = {
          gstin: buyerGstin.trim().toUpperCase(),
          legalName: buyerName.trim(),
          address: buyerAddress.trim() || undefined,
        };
        // M-06: the place of supply decides CGST+SGST vs IGST. Defaults to the
        // GSTIN's own state; a staff override wins.
        if (posStateCode) payload.placeOfSupplyStateCode = posStateCode;
      }
      const sale = await createSale.mutateAsync(payload);
      setReceiptSale(sale);
      setReceiptOpen(true);
      toast.success(
        Number(sale.bill.balanceDue) > 0
          ? `Bill ${sale.bill.billNumber} dispensed on credit — ₹${fmt(Number(sale.bill.balanceDue))} to collect`
          : `Bill ${sale.bill.billNumber} paid`,
      );
      // Reset the counter for the next sale.
      setBillDiscPct('');
      setSplitMode(false);
      setTenders([{ id: 'tender-1', method: 'Cash', amount: '' }]);
      setAmountTendered('');
      setPaymentRef('');
      setCreditReason('');
      setBuyerOpen(false);
      setBuyerGstin('');
      setBuyerName('');
      setBuyerAddress('');
      setPlaceOfSupply('');
      setPaymentMode('Cash');
      setCart([]);
      setActivePrescriptionId(null);
      setExternalRx(null);
      clearPatient();
    } catch (err: unknown) {
      // G-6 / G-8: the server's own words (field errors included), never
      // "Request failed with status code 400".
      toast.error(getApiErrorMessage(err, 'Failed to create bill'));
    }
  };

  const handleCreateBill = async () => {
    // IP: dispensed straight from the prescription lines to the hospital ledger —
    // there is no cart to validate, so skip the counter-sale guards.
    if (isIp) {
      if (!activePrescriptionId) return toast.error('No IP prescription selected');
      await runSale();
      return;
    }
    if (cart.length === 0) return toast.error('Add at least one medicine to the cart');
    if (!cartHasAllBatches) return toast.error('Please select a batch for each medicine');
    if (billBlockers.length) return toast.error(billBlockers.join(' '));

    await runSale();
  };

  const handleSaveDraft = async () => {
    if (cart.length === 0) return toast.error('Add at least one medicine to the cart');
    const draft = {
      id: crypto.randomUUID(),
      patient: selectedPatient,
      prescriptionId: activePrescriptionId,
      items: cart,
      paymentMode,
      summary,
      createdAt: new Date().toISOString(),
    };
    try {
      const existingRaw = localStorage.getItem('pharmacy_drafts');
      const existing = existingRaw ? JSON.parse(existingRaw) : [];
      existing.push(draft);
      localStorage.setItem('pharmacy_drafts', JSON.stringify(existing));
      toast.success('Draft saved locally');
    } catch {
      toast.error('Failed to save draft');
    }
  };

  return (
    <div className="space-y-4">
      {/* Patient + prescription selectors */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative flex-1 max-w-md min-w-[260px]" ref={patientDropdownRef}>
          <User className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            placeholder="Search patient (optional for walk-in)..."
            value={patientSearch}
            onChange={(e) => {
              setPatientSearch(e.target.value);
              if (selectedPatient) setSelectedPatient(null);
              setShowPatientDropdown(true);
            }}
            onFocus={() => {
              if (patientSearch.length >= 2 && !selectedPatient) setShowPatientDropdown(true);
            }}
            className="pl-9"
          />

          {selectedPatient && (
            <div className="absolute right-2 top-1/2 -translate-y-1/2 flex items-center gap-1">
              <span className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-2 py-0.5 text-xs font-medium text-primary">
                {selectedPatient.mrn && <span className="text-primary/70">{selectedPatient.mrn}</span>}
                <button
                  onClick={clearPatient}
                  className="ml-0.5 text-primary/60 hover:text-primary transition-colors"
                  aria-label="Clear patient"
                >
                  <X className="h-3 w-3" />
                </button>
              </span>
            </div>
          )}

          {showPatientDropdown && patientSearch.length >= 2 && !selectedPatient && (
            <div className="absolute top-full left-0 right-0 z-50 mt-1 max-h-60 overflow-y-auto rounded-lg border bg-popover shadow-lg">
              {patientLoading ? (
                <div className="px-4 py-3 text-sm text-muted-foreground text-center">
                  <div className="inline-block h-4 w-4 animate-spin rounded-full border-2 border-primary border-t-transparent mr-2" />
                  Searching patients...
                </div>
              ) : patientResults.length === 0 ? (
                <div className="px-4 py-3 text-sm text-muted-foreground text-center">No patients found</div>
              ) : (
                patientResults.map((p) => (
                  <button
                    key={p.id}
                    onClick={() => selectPatient(p)}
                    className="flex w-full items-center gap-3 px-4 py-2.5 text-left hover:bg-muted/50 transition-colors border-b last:border-0"
                  >
                    <div className="flex h-8 w-8 items-center justify-center rounded-full bg-primary/10 text-primary text-xs font-semibold">
                      {p.firstName?.[0]}{p.lastName?.[0]}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium text-foreground">
                        {p.firstName} {p.lastName}
                        {(p.mrn || p.uhid) && (
                          <span className="ml-2 text-xs text-muted-foreground">
                            ({p.mrn ?? p.uhid})
                          </span>
                        )}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {p.mobile || p.phone || ''}{p.gender ? ` · ${p.gender}` : ''}
                      </p>
                    </div>
                  </button>
                ))
              )}
            </div>
          )}
        </div>

        {/* Prescription picker — visible once a patient is selected */}
        <div className="relative" ref={prescriptionPickerRef}>
          <Button
            variant="outline"
            size="sm"
            onClick={() => setPrescriptionPickerOpen((o) => !o)}
            disabled={!selectedPatient}
          >
            <ClipboardList className="h-4 w-4 mr-1.5" />
            {activePrescription
              ? `Rx: ${activePrescription.id.slice(0, 8)} (${activePrescription.prescriptionItems.length} items)`
              : 'Select Prescription'}
            <ChevronDown className="h-3 w-3 ml-1" />
          </Button>
          {activePrescriptionId && (
            <button
              type="button"
              onClick={clearPrescription}
              className="ml-1 text-xs text-muted-foreground hover:text-destructive"
              aria-label="Clear prescription"
            >
              <X className="inline h-3 w-3" />
            </button>
          )}
          {prescriptionPickerOpen && selectedPatient && (
            <div className="absolute top-full left-0 z-50 mt-1 w-[420px] rounded-lg border bg-popover shadow-lg overflow-hidden">
              <div className="px-3 py-2 border-b bg-muted/30 flex items-center justify-between">
                <p className="text-xs font-medium">
                  Prescriptions for {selectedPatient.firstName} {selectedPatient.lastName}
                </p>
              </div>
              <div className="max-h-72 overflow-y-auto">
                {(pendingForPatient?.data ?? []).length === 0 &&
                (pastForPatient?.data ?? []).length === 0 ? (
                  <div className="px-4 py-6 text-sm text-muted-foreground text-center">
                    No prescriptions for this patient.
                  </div>
                ) : (
                  <>
                    {(pendingForPatient?.data ?? []).map((rx) => (
                      <button
                        key={rx.id}
                        onClick={() => selectPrescription(rx)}
                        className="flex w-full flex-col items-start gap-1 px-3 py-2.5 text-left hover:bg-muted/50 transition-colors border-b last:border-0"
                      >
                        <div className="flex w-full items-center justify-between">
                          <span className="text-xs font-mono text-muted-foreground">
                            {rx.id.slice(0, 8)}
                          </span>
                          <span className="text-[10px] uppercase tracking-wide text-muted-foreground">
                            {rx.prescriptionType} · {rx.status.replace('_', ' ')}
                          </span>
                        </div>
                        <p className="text-xs text-muted-foreground">
                          <Stethoscope className="inline h-3 w-3 mr-1" />
                          {rx.doctor?.user
                            ? `Dr. ${fullName(rx.doctor.user)}`
                            : 'Doctor'}
                        </p>
                        <p className="text-xs text-foreground line-clamp-2">
                          {rx.prescriptionItems.map((it) => it.drugName).join(', ') || '—'}
                        </p>
                        <p className="text-[10px] text-muted-foreground">
                          {formatDate(rx.createdAt)} · {rx.prescriptionItems.length} item{rx.prescriptionItems.length > 1 ? 's' : ''}
                        </p>
                      </button>
                    ))}
                    {/* Refill: previously dispensed prescriptions for this patient. */}
                    {(pastForPatient?.data ?? []).length > 0 && (
                      <p className="px-3 pt-2 pb-1 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground border-t bg-muted/20">
                        Previous prescriptions (refill)
                      </p>
                    )}
                    {(pastForPatient?.data ?? []).map((rx) => (
                      <button
                        key={`past-${rx.id}`}
                        onClick={() => selectPrescription(rx)}
                        className="flex w-full flex-col items-start gap-1 px-3 py-2.5 text-left hover:bg-muted/50 transition-colors border-b last:border-0"
                      >
                        <div className="flex w-full items-center justify-between">
                          <span className="text-xs font-mono text-muted-foreground">{rx.id.slice(0, 8)}</span>
                          <span className="rounded-full bg-sky-100 px-1.5 py-0.5 text-[9px] font-semibold uppercase text-sky-700">
                            Dispense again
                          </span>
                        </div>
                        <p className="text-xs text-foreground line-clamp-2">
                          {rx.prescriptionItems.map((it) => it.drugName).join(', ') || '—'}
                        </p>
                        <p className="text-[10px] text-muted-foreground">
                          {formatDate(rx.createdAt)} · {rx.prescriptionItems.length} item{rx.prescriptionItems.length > 1 ? 's' : ''}
                        </p>
                      </button>
                    ))}
                  </>
                )}
              </div>
            </div>
          )}
        </div>

        <div className="flex items-center gap-1">
          <Button
            variant={externalRx ? 'secondary' : 'outline'}
            size="sm"
            onClick={() => setOutsideRxOpen(true)}
          >
            <FileText className="h-4 w-4 mr-1.5" />
            {externalRx
              ? `Outside Rx: ${externalRx.prescriberName}${externalRx.prescriberRegNo ? ` (${externalRx.prescriberRegNo})` : ''}`
              : 'Outside Prescription'}
          </Button>
          {externalRx && (
            <button
              type="button"
              onClick={() => setExternalRx(null)}
              className="text-xs text-muted-foreground hover:text-destructive"
              aria-label="Clear outside prescription"
            >
              <X className="inline h-3 w-3" />
            </button>
          )}
        </div>

        <div className="ml-auto flex items-center gap-2">
          {/* §4.1 Flow 2: consolidated IP billing / TPA-submission summary */}
          {selectedPatient && creditStatus?.hasAdmission && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => setBillingSummaryOpen(true)}
              title="View / print the patient's consolidated bills (TPA submission for insurance)"
            >
              <FileText className="mr-1.5 h-4 w-4" />
              {creditStatus.category === 'insurance' || creditStatus.category === 'corporate'
                ? 'TPA Summary'
                : 'Billing'}
            </Button>
          )}
        </div>
      </div>

      {/* Barcode scan-to-add (spec Section 2) — GS1 DataMatrix / GTIN / internal
          batch barcode. Scanners append Enter, so submit on Enter. FEFO default. */}
      <div className="relative max-w-lg">
        <ScanLine className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-primary z-10" />
        <Input
          placeholder="Scan barcode (GS1 / GTIN / batch) to add to bill…"
          value={scanCode}
          onChange={(e) => setScanCode(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              void handleScan(scanCode);
            }
          }}
          disabled={resolveScan.isPending}
          className="pl-9 font-mono"
        />
      </div>

      {/* Walk-in medicine search (disabled when prescription is loaded) */}
      <div className="relative max-w-lg" ref={dropdownRef}>
        <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground z-10" />
        <Input
          ref={searchInputRef}
          placeholder={
            activePrescriptionId
              ? 'Cart locked to prescription items — clear Rx to add walk-in items'
              : 'Search medicine to add (walk-in)...'
          }
          value={medicineSearch}
          onChange={(e) => {
            setMedicineSearch(e.target.value);
            setShowDropdown(true);
          }}
          onFocus={() => {
            if (medicineSearch.length > 0) setShowDropdown(true);
          }}
          className="pl-9"
          disabled={!!activePrescriptionId}
        />
        {showDropdown && medicineSearch.length > 0 && !activePrescriptionId && (
          <div className="absolute top-full left-0 right-0 z-50 mt-1 max-h-72 overflow-y-auto rounded-lg border bg-popover shadow-lg">
            {searchLoading ? (
              <div className="px-4 py-3 text-sm text-muted-foreground text-center">
                <div className="inline-block h-4 w-4 animate-spin rounded-full border-2 border-primary border-t-transparent mr-2" />
                Searching...
              </div>
            ) : searchResults.length === 0 ? (
              <div className="px-4 py-3 text-sm text-muted-foreground text-center">No medicines found</div>
            ) : (
              searchResults.map((item) => {
                const inStock = (item.totalStock ?? 0) > 0;
                return (
                  <div
                    key={item.id}
                    className="flex items-center justify-between gap-2 px-4 py-2.5 hover:bg-muted/50 transition-colors border-b last:border-0"
                  >
                    {/* Main row — add the brand when stocked; out of stock opens substitutes */}
                    <button
                      type="button"
                      onClick={() =>
                        inStock
                          ? addWalkInItem(item)
                          : setSubstituteFor({ id: item.id, drugName: item.drugName, genericName: item.genericName })
                      }
                      className="min-w-0 flex-1 text-left"
                    >
                      <p className="flex items-center gap-1.5 text-sm font-medium text-foreground">
                        <span className="truncate">{item.drugName}</span>
                        {/* Non-medicine stock (consumable / surgical / …) — same
                            flow as a medicine, just flagged so the counter
                            knows what it is selling. */}
                        <StockTypeBadge category={item.category} />
                      </p>
                      <p className="text-xs text-muted-foreground truncate">
                        {item.genericName && `${item.genericName} · `}
                        {item.dosageForm && `${item.dosageForm} `}
                        {item.strength && `${item.strength}`}
                        {item.manufacturer && ` · ${item.manufacturer}`}
                      </p>
                      <p className="mt-0.5 text-[10px]">
                        {inStock ? (
                          <span className="text-emerald-600">
                            In stock: {formatDrugQty(item.totalStock ?? 0, item)}
                          </span>
                        ) : (
                          <span className="font-medium text-amber-600">Out of stock — tap for alternatives</span>
                        )}
                      </p>
                    </button>
                    <div className="flex flex-shrink-0 items-center gap-2">
                      <div className="text-right">
                        <p className="text-sm font-semibold text-foreground">
                          {item.price != null ? `₹${toNum(item.price).toFixed(2)}` : '-'}
                          {item.price != null && (
                            <span className="text-[10px] font-normal text-muted-foreground">
                              {' '}/{qtyUnitsOf(item).looseNoun}
                            </span>
                          )}
                        </p>
                        {/* 345: the price of a whole pack beside the single unit. */}
                        {qtyUnitsOf(item).packSize > 1 && (
                          <p className="text-[10px] text-muted-foreground">
                            {item.price != null && `₹${(toNum(item.price) * qtyUnitsOf(item).packSize).toFixed(2)} / ${qtyUnitsOf(item).packNoun} of `}
                            {item.price == null && `1 ${qtyUnitsOf(item).packNoun} = `}
                            {formatSaleQty(qtyUnitsOf(item).packSize, qtyUnitsOf(item).looseNoun)}
                          </p>
                        )}
                      </div>
                      {/* G8: alternative brands (same composition) */}
                      {item.genericName && (
                        <button
                          type="button"
                          onClick={() =>
                            setSubstituteFor({ id: item.id, drugName: item.drugName, genericName: item.genericName })
                          }
                          className="rounded-md border px-2 py-1.5 text-muted-foreground transition-colors hover:bg-muted hover:text-primary"
                          title="Alternative brands (same composition)"
                        >
                          <Repeat className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        )}
      </div>

      {/* Cart + summary */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3 lg:grid-cols-3">
        <div className="lg:col-span-2 bg-surface-container-lowest rounded-xl shadow-sanctuary overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-surface-container">
                  <th className="px-3 py-2 text-left font-medium text-muted-foreground">Medicine</th>
                  <th className="px-3 py-2 text-left font-medium text-muted-foreground">Batch</th>
                  <th className="px-3 py-2 text-center font-medium text-muted-foreground">Qty</th>
                  <th className="px-3 py-2 text-right font-medium text-muted-foreground">Price</th>
                  <th className="px-3 py-2 text-center font-medium text-muted-foreground">Disc %</th>
                  <th className="px-3 py-2 text-right font-medium text-muted-foreground">Amount</th>
                  <th className="px-3 py-2 text-center font-medium text-muted-foreground w-10"></th>
                </tr>
              </thead>
              <tbody>
                {cart.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-3 py-12 text-center text-muted-foreground">
                      {activePrescriptionId
                        ? 'Loading prescription items...'
                        : 'Search for medicines to add to bill, or pick a prescription'}
                    </td>
                  </tr>
                ) : (
                  cart.map((item) => (
                    <tr key={item.rowKey} className="group hover:bg-surface-container-low transition-colors">
                      <td className="px-3 py-2.5">
                        <p className="flex items-center gap-1.5 font-medium text-foreground">
                          {item.drugName}
                          <StockTypeBadge category={item.category} />
                        </p>
                        {item.genericName && (
                          <p className="text-xs text-muted-foreground">{item.genericName}</p>
                        )}
                        {item.packSize > 1 && (
                          <p className="text-[10px] text-muted-foreground">
                            <Package className="mr-0.5 inline h-2.5 w-2.5" />
                            1 {item.packLabel} = {formatSaleQty(item.packSize, item.looseUnitLabel)}
                          </p>
                        )}
                        {retiredNames.has(item.drugName) && (
                          <p className="text-[10px] font-semibold text-error">
                            GST rate no longer legal — cannot be billed until it is corrected
                          </p>
                        )}
                        {item.prescriptionItemId && (
                          <div className="mt-0.5 space-y-0.5">
                            {[item.rxDosage, item.rxFrequency, item.rxDuration, (item.rxDose ?? 1) > 1 ? `× ${item.rxDose} dose` : null].filter(Boolean).length > 0 && (
                              <p className="text-[11px] text-muted-foreground">
                                {[item.rxDosage, item.rxFrequency, item.rxDuration, (item.rxDose ?? 1) > 1 ? `× ${item.rxDose} dose` : null].filter(Boolean).join(' · ')}
                              </p>
                            )}
                            {item.rxQuantity != null && (
                              <p className="text-[10px]">
                                <span className="uppercase tracking-wide text-emerald-600">Rx qty: </span>
                                <span className="font-semibold text-foreground">
                                  {formatBaseQty(item.rxQuantity, item.dosageForm, item.looseUnitLabel)}
                                </span>
                                {item.batchId && baseQtyOf(item) !== item.rxQuantity && (
                                  <span
                                    className={
                                      baseQtyOf(item) < (item.rxQuantity ?? 0)
                                        ? 'ml-1 font-semibold text-error'
                                        : 'ml-1 text-amber-600'
                                    }
                                  >
                                    {baseQtyOf(item) < (item.rxQuantity ?? 0)
                                      ? `— SHORT by ${formatBaseQty((item.rxQuantity ?? 0) - baseQtyOf(item), item.dosageForm, item.looseUnitLabel)}`
                                      : `(billing ${formatQty(baseQtyOf(item), unitsOf(item))})`}
                                  </span>
                                )}
                              </p>
                            )}
                            {item.rxQuantity == null && (
                              <p className="text-[10px] uppercase tracking-wide text-emerald-600">From Rx</p>
                            )}
                          </div>
                        )}
                        {/* §4.4: mark the line non-returnable on the bill */}
                        <button
                          type="button"
                          onClick={() =>
                            setCart((prev) =>
                              prev.map((c) =>
                                c.rowKey === item.rowKey ? { ...c, nonReturnable: !c.nonReturnable } : c,
                              ),
                            )
                          }
                          className={cn(
                            'mt-1 inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[10px] transition-colors',
                            item.nonReturnable
                              ? 'border-amber-400 bg-amber-50 text-amber-700'
                              : 'border-transparent text-muted-foreground hover:text-foreground hover:border-border',
                          )}
                          title="Mark this line non-returnable on the bill (no patient return)"
                        >
                          <Ban className="h-2.5 w-2.5" />
                          {item.nonReturnable ? 'Non-returnable' : 'Mark non-returnable'}
                        </button>
                      </td>
                      <td className="px-3 py-2.5">
                        <button
                          onClick={() => {
                            setBatchPickerForRow(item.rowKey);
                            setBatchPickerDrugId(item.formularyItemId);
                          }}
                          className={cn(
                            'inline-flex items-center gap-1 rounded px-2 py-1 text-xs transition-colors',
                            item.batchId
                              ? 'bg-muted/50 hover:bg-muted text-foreground'
                              : 'bg-amber-50 text-amber-700 hover:bg-amber-100 border border-amber-200',
                          )}
                        >
                          {item.batchId ? (
                            <>
                              <Package className="h-3 w-3" />
                              {item.batchNumber}
                              {item.expiryDate && (() => {
                                const days = Math.floor(
                                  (new Date(item.expiryDate).getTime() - Date.now()) / 86400000,
                                );
                                if (days < 0) {
                                  return (
                                    <span className="ml-1 rounded-full bg-red-100 px-1.5 py-0.5 text-[9px] font-bold uppercase text-red-700">
                                      Expired {formatDate(item.expiryDate)}
                                    </span>
                                  );
                                }
                                if (days <= 30) {
                                  return (
                                    <span className="ml-1 rounded-full bg-amber-100 px-1.5 py-0.5 text-[9px] font-bold uppercase text-amber-700">
                                      Expires in {days}d
                                    </span>
                                  );
                                }
                                return (
                                  <span className="text-muted-foreground ml-1">
                                    (Exp: {formatDate(item.expiryDate)})
                                  </span>
                                );
                              })()}
                              <ChevronDown className="h-3 w-3 opacity-60" />
                            </>
                          ) : (
                            <>
                              Select Batch
                              <ChevronDown className="h-3 w-3" />
                            </>
                          )}
                        </button>
                      </td>
                      <td className="px-3 py-2.5">
                        <div className="flex items-center justify-center gap-1">
                          <button
                            onClick={() => updateQty(item.rowKey, -1)}
                            className="flex h-6 w-6 items-center justify-center rounded border bg-muted/50 hover:bg-muted transition-colors"
                          >
                            <Minus className="h-3 w-3" />
                          </button>
                          <input
                            type="number"
                            min={0}
                            value={item.quantity || ''}
                            onChange={(e) => setQtyExact(item.rowKey, e.target.value)}
                            className="h-6 w-12 rounded border bg-background text-center text-xs"
                          />
                          <button
                            onClick={() => updateQty(item.rowKey, 1)}
                            className="flex h-6 w-6 items-center justify-center rounded border bg-muted/50 hover:bg-muted transition-colors"
                          >
                            <Plus className="h-3 w-3" />
                          </button>
                        </div>
                        {item.packSize > 1 && (
                          <div className="mt-1 flex items-center justify-center gap-1">
                            {(['pack', 'loose'] as const).map((u) => (
                              <button
                                key={u}
                                type="button"
                                aria-pressed={item.saleUnit === u}
                                title={
                                  u === 'pack'
                                    ? `Sell by the ${item.packLabel}`
                                    : `Sell by the single ${item.looseUnitLabel || 'unit'} (type more than one ${item.packLabel} for a mixed sale)`
                                }
                                onClick={() => toggleSaleUnit(item.rowKey, u)}
                                className={cn(
                                  'rounded border px-1.5 py-0.5 text-[10px] capitalize transition-colors',
                                  item.saleUnit === u
                                    ? 'border-primary/30 bg-primary/10 text-primary'
                                    : 'border-border text-muted-foreground hover:bg-muted/50',
                                )}
                              >
                                {u === 'loose' ? item.looseUnitLabel || 'loose' : item.packLabel}
                              </button>
                            ))}
                          </div>
                        )}
                        {item.packSize <= 1 && (
                          <p className="text-center text-[10px] text-muted-foreground mt-0.5">{item.packLabel}</p>
                        )}
                        {/* 345: what is being sold, in the words the bill will print. */}
                        {item.packSize > 1 && item.quantity > 0 && (
                          <p className="text-center text-[11px] font-medium text-foreground mt-0.5">
                            {formatQty(baseQtyOf(item), unitsOf(item))}
                          </p>
                        )}
                        {item.availableQty > 0 && (
                          <p className="text-center text-[10px] text-muted-foreground mt-0.5">
                            Avl: {formatQty(item.availableQty, unitsOf(item))}
                          </p>
                        )}
                      </td>
                      <td className="px-3 py-2.5 text-right">
                        {`₹${fmt(item.saleUnit === 'loose' ? item.sellingPrice : item.sellingPrice * (item.packSize || 1))}`}
                        <div className="text-[10px] text-muted-foreground">
                          {`/${saleUnitNoun(item)}`}
                        </div>
                      </td>
                      <td className="px-3 py-2.5">
                        {(() => {
                          const cap = capForItem(item);
                          return (
                            <div className="flex flex-col items-center gap-0.5">
                              <NumberInput
                                min={0}
                                max={discountPolicy?.enabled && discountPolicy.mode === 'cap' && cap != null ? cap : 100}
                                value={item.discount}
                                onValueChange={(v) => updateDiscount(item.rowKey, v)}
                                className="h-7 w-16 text-center text-xs mx-auto"
                              />
                              {discountPolicy?.enabled && cap != null && (
                                <span className="text-[10px] text-muted-foreground">
                                  {discountPolicy.mode === 'cap' ? `max ${cap}%` : `up to ${cap}%`}
                                </span>
                              )}
                            </div>
                          );
                        })()}
                      </td>
                      <td className="px-3 py-2.5 text-right font-medium">
                        {`₹${fmt(computeItemNet(item))}`}
                        {/* The rate the SERVER resolved for this line. It used
                            to print the browser's own guess, which fell back to
                            12% for any drug with no rate on it. */}
                        {(() => {
                          const g = item.batchId ? gstByBatch.get(item.batchId) : undefined;
                          if (!g) return null;
                          return (
                            <div
                              className="text-[10px] font-normal text-muted-foreground"
                              title={g.taxReason}
                            >
                              {g.gstTreatment === 'taxable'
                                ? `incl. GST ${g.taxRatePercent}%`
                                : g.gstTreatment === 'exempt'
                                  ? 'exempt'
                                  : g.gstTreatment.replace(/_/g, ' ')}
                            </div>
                          );
                        })()}
                      </td>
                      <td className="px-3 py-2.5 text-center">
                        <button
                          onClick={() => removeItem(item.rowKey)}
                          className="text-muted-foreground hover:text-destructive transition-colors"
                          aria-label="Remove item"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
          {cart.length > 0 && (
            <div className="border-t px-3 py-2 bg-muted/20 flex justify-between items-center text-xs text-muted-foreground">
              <span>{cart.length} item{cart.length !== 1 ? 's' : ''} in cart</span>
              <span title="Single units (tablets, bottles…), not packs">
                Total single units: {cart.reduce((s, c) => s + baseQtyOf(c), 0)}
              </span>
            </div>
          )}
        </div>

        {/* Summary panel */}
        <div className="bg-surface-container-lowest rounded-xl shadow-sanctuary p-6 space-y-4">
          <h3 className="font-semibold text-foreground">Bill Summary</h3>

          {selectedPatient ? (
            <div className="rounded-md border bg-muted/20 px-3 py-2">
              <p className="text-xs text-muted-foreground">Patient</p>
              <p className="text-sm font-medium text-foreground">
                {selectedPatient.firstName} {selectedPatient.lastName}
              </p>
              {selectedPatient.mrn && (
                <p className="text-xs text-muted-foreground">MRN: {selectedPatient.mrn}</p>
              )}
            </div>
          ) : (
            <div className="rounded-md border bg-muted/20 px-3 py-2 flex items-center gap-2">
              <User className="h-4 w-4 text-muted-foreground" />
              <div>
                <p className="text-sm font-medium text-foreground">Walk-in customer</p>
                <p className="text-xs text-muted-foreground">No patient — OTC counter sale</p>
              </div>
            </div>
          )}

          {activePrescription && (
            <div className="rounded-md border bg-emerald-50 border-emerald-200 px-3 py-2">
              <p className="text-xs text-emerald-700">Linked Prescription</p>
              <p className="text-sm font-medium text-emerald-900 font-mono">
                {activePrescription.id.slice(0, 12)}
              </p>
              <p className="text-xs text-emerald-700">
                {activePrescription.doctor?.user
                  ? `Dr. ${fullName(activePrescription.doctor.user)}`
                  : 'Doctor'}
              </p>
              {/* Progress notes the doctor connected to this prescription. */}
              {(activePrescription.progressNotes?.length ?? 0) > 0 && (
                <div className="mt-2 space-y-1.5 border-t border-emerald-200 pt-2">
                  <p className="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wide text-emerald-700">
                    <NotebookPen className="h-3 w-3" /> Doctor&apos;s progress notes
                  </p>
                  {activePrescription.progressNotes!.map((n) => (
                    <div key={n.id} className="rounded bg-white/70 px-2 py-1 text-[11px] text-emerald-900">
                      <p className="whitespace-pre-wrap">{n.content}</p>
                      <p className="mt-0.5 text-[10px] text-emerald-600">
                        {n.doctor?.user ? `Dr. ${fullName(n.doctor.user)}` : 'Doctor'}
                        {' · '}{formatDate(n.createdAt)}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* What the controlled lines in this cart require. Renders nothing
              when the cart holds none, which is the common case. */}
          <ControlledDrugPanel
            lines={cart}
            hasRx={!!activePrescriptionId || !!externalRx}
            requireWitness={false}
            enforced={controlledSettings?.mode === 'inline'}
          />

          {/* Validation warnings */}
          {cart.length > 0 && !cartHasAllBatches && (
            <div className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2">
              <p className="text-xs text-amber-700">
                Select a batch for each medicine before billing.
              </p>
            </div>
          )}

          <div className="space-y-2 text-sm">
            <div className="flex justify-between">
              <span className="text-muted-foreground">Sub Amount</span>
              <span className="font-medium">{`₹${fmt(summary.subtotal)}`}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Discount</span>
              <span className="font-medium text-green-600">
                {summary.totalDiscount > 0 ? `-₹${fmt(summary.totalDiscount)}` : '0.00'}
              </span>
            </div>
            {/* The server's figure, broken out the way the receipt will print
                it. CGST/SGST and IGST are mutually exclusive, so only the pair
                that applies is shown — and a cart with no tax says so rather
                than showing a silent zero. */}
            {salePreview.isLoading ? (
              <div className="flex justify-between text-xs">
                <span className="text-muted-foreground">GST</span>
                <span className="text-muted-foreground">pricing…</span>
              </div>
            ) : gst ? (
              <>
                <div className="flex justify-between text-xs">
                  <span className="text-muted-foreground">Taxable value</span>
                  <span className="text-muted-foreground">₹{fmt(gst.taxableValue)}</span>
                </div>
                {gst.igstAmount > 0 ? (
                  <div className="flex justify-between text-xs">
                    <span className="text-muted-foreground">IGST</span>
                    <span className="text-muted-foreground">₹{fmt(gst.igstAmount)}</span>
                  </div>
                ) : (
                  <>
                    <div className="flex justify-between text-xs">
                      <span className="text-muted-foreground">CGST</span>
                      <span className="text-muted-foreground">₹{fmt(gst.cgstAmount)}</span>
                    </div>
                    <div className="flex justify-between text-xs">
                      <span className="text-muted-foreground">SGST</span>
                      <span className="text-muted-foreground">₹{fmt(gst.sgstAmount)}</span>
                    </div>
                  </>
                )}
                <div className="flex justify-between text-xs">
                  <span className="text-muted-foreground">
                    {gst.taxAmount > 0 ? 'Incl. GST' : 'GST'}
                  </span>
                  <span className="text-muted-foreground">
                    {gst.taxAmount > 0 ? `₹${fmt(gst.taxAmount)}` : 'exempt'}
                  </span>
                </div>
              </>
            ) : null}
            {/* Why this cart cannot be billed as it stands.
                The sale itself refuses an unclassified medicine and one priced
                at a rate that is not a legal slab — both would go onto a
                numbered Tax Invoice and into a return. Finding that out at
                "Generate Bill", with the patient at the counter, is the worst
                possible moment, so the reason arrives with the pricing. */}
            {(salePreview.data?.blockers?.length ?? 0) > 0 && (
              <div className="rounded-md border border-red-300 bg-red-50 px-2.5 py-2 text-[11px] leading-relaxed text-red-800">
                {salePreview.data!.blockers!.map((b) => (
                  <p key={b}>{b}</p>
                ))}
              </div>
            )}
            {summary.roundOff !== 0 && (
              <div className="flex justify-between">
                <span className="text-muted-foreground">Round Off</span>
                <span className="font-medium">
                  {summary.roundOff > 0 ? `+${fmt(summary.roundOff)}` : fmt(summary.roundOff)}
                </span>
              </div>
            )}
            {/* G2: bill-level discount (in addition to per-item discounts) */}
            <div className="flex items-center justify-between gap-2">
              <span className="text-muted-foreground">Bill Discount %</span>
              <div className="flex items-center gap-2">
                {billDiscountValue > 0 && (
                  <span className="text-xs text-green-600">-₹{fmt(billDiscountValue)}</span>
                )}
                <Input
                  type="number"
                  min={0}
                  max={100}
                  step="0.5"
                  placeholder="0"
                  value={billDiscPct}
                  onChange={(e) => setBillDiscPct(e.target.value)}
                  className="h-7 w-16 text-right"
                />
              </div>
            </div>
            <div className="border-t pt-2 flex justify-between text-base">
              <span className="font-semibold">Payable Amount</span>
              <span className="font-bold text-primary">{`₹${fmt(payable)}`}</span>
            </div>
            <div className="flex justify-between text-xs">
              <span className="text-muted-foreground">Margin / Profit</span>
              {marginSummary.pct == null ? (
                <span className="font-medium text-muted-foreground">Cost not set</span>
              ) : (
                <span
                  className={cn('font-medium', marginSummary.profit >= 0 ? 'text-emerald-600' : 'text-red-600')}
                  title={marginSummary.missing ? `${marginSummary.missing} line(s) have no cost and are left out` : 'On cost, excluding GST'}
                >
                  {`₹${fmt(marginSummary.profit)} · ${marginSummary.pct.toFixed(1)}%`}
                  {marginSummary.missing ? ' *' : ''}
                </span>
              )}
            </div>
          </div>

          {isIp && (
            <div className="flex items-start gap-1.5 rounded-lg border border-purple-300 bg-purple-50/40 px-3 py-2 text-xs text-purple-800">
              <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span>
                <strong>IP patient</strong> — nothing is collected at the pharmacy. The medicine cost is
                posted to the patient&apos;s <strong>hospital IP ledger</strong> and settled in Hospital
                Billing.
              </span>
            </div>
          )}

          {/* Payment — single mode, or G7 split across multiple tenders. */}
          {false && !isIp && (
          <div>
            <div className="mb-2 flex items-center justify-between">
              <p className="text-xs text-muted-foreground">Payment</p>
              <button
                type="button"
                onClick={() => {
                  setSplitMode((s) => !s);
                  if (!splitMode) {
                    // Seed the first tender with the balance for a quick split.
                    setTenders([{ id: 'tender-1', method: paymentMode, amount: '' }]);
                  }
                }}
                className={cn(
                  'rounded-full border px-2.5 py-0.5 text-[11px] transition-colors',
                  splitMode
                    ? 'border-primary/40 bg-primary/10 text-primary'
                    : 'border-border text-muted-foreground hover:bg-muted/50',
                )}
              >
                {splitMode ? 'Split: ON' : 'Split payment'}
              </button>
            </div>

            {/* G7: surface the IP advance the patient can settle against. */}
            {advanceAvailable > 0 && (
              <p className="mb-2 rounded-md bg-primary/5 px-2.5 py-1 text-[11px] text-primary">
                Advance available: ₹{fmt(advanceAvailable)} — selectable as a payment mode.
              </p>
            )}

            {!splitMode ? (
              <>
                <div className="flex flex-wrap gap-2">
                  {paymentModes.map((mode) => (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => setPaymentMode(mode)}
                      className={cn(
                        'rounded-full border px-3 py-1 text-xs transition-colors',
                        paymentMode === mode
                          ? 'border-primary/40 bg-primary/10 text-primary'
                          : 'border-border text-muted-foreground hover:bg-muted/50',
                      )}
                    >
                      {mode}
                    </button>
                  ))}
                </div>
                <div className="mt-3">
                  <p className="text-xs text-muted-foreground mb-1">Amount Tendered</p>
                  <Input
                    type="number"
                    min={0}
                    placeholder={`Default: ₹${fmt(payable)} (full)`}
                    value={amountTendered}
                    onChange={(e) => setAmountTendered(e.target.value)}
                    className="h-9"
                  />
                  {tenderedNum > 0 && (
                    <div className="mt-1 flex justify-between text-xs">
                      <span className="text-muted-foreground">
                        {tenderedNum >= payable ? 'Change to return' : 'Balance due'}
                      </span>
                      <span className={cn('font-medium', tenderedNum >= payable ? 'text-emerald-600' : 'text-amber-600')}>
                        ₹{fmt(tenderedNum >= payable ? changeDue : payable - tenderedNum)}
                      </span>
                    </div>
                  )}
                </div>
              </>
            ) : (
              <div className="space-y-2">
                {tenders.map((t, idx) => (
                  <div key={t.id} className="flex items-center gap-2">
                    <select
                      value={t.method}
                      onChange={(e) =>
                        setTenders((prev) =>
                          prev.map((x) => (x.id === t.id ? { ...x, method: e.target.value } : x)),
                        )
                      }
                      className="h-9 rounded-md border border-border bg-background px-2 text-xs"
                    >
                      {paymentModes.map((m) => (
                        <option key={m} value={m}>
                          {m}
                        </option>
                      ))}
                    </select>
                    <Input
                      type="number"
                      min={0}
                      placeholder="0.00"
                      value={t.amount}
                      onChange={(e) =>
                        setTenders((prev) =>
                          prev.map((x) => (x.id === t.id ? { ...x, amount: e.target.value } : x)),
                        )
                      }
                      className="h-9 flex-1"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setTenders((prev) =>
                          prev.length > 1 ? prev.filter((x) => x.id !== t.id) : prev,
                        )
                      }
                      disabled={tenders.length <= 1}
                      className="text-muted-foreground hover:text-destructive disabled:opacity-30"
                      title="Remove tender"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                    {idx === tenders.length - 1 && (
                      <button
                        type="button"
                        onClick={() =>
                          setTenders((prev) => {
                            const remaining = Math.max(0, payable - tendersTotal);
                            return [
                              ...prev,
                              {
                                id: `tender-${prev.length + 1}-${Date.now()}`,
                                method: 'UPI',
                                amount: remaining ? remaining.toFixed(2) : '',
                              },
                            ];
                          })
                        }
                        className="text-primary hover:text-primary/80"
                        title="Add another tender"
                      >
                        <Plus className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                ))}
                <div className="flex justify-between text-xs">
                  <span className="text-muted-foreground">Allocated / Payable</span>
                  <span
                    className={cn(
                      'font-medium',
                      Math.abs(tendersTotal - payable) < 0.01
                        ? 'text-emerald-600'
                        : 'text-amber-600',
                    )}
                  >
                    ₹{fmt(tendersTotal)} / ₹{fmt(payable)}
                  </span>
                </div>
                {tendersTotal < payable && (
                  <p className="text-[11px] text-amber-600">
                    Balance due ₹{fmt(payable - tendersTotal)} will remain unpaid on the bill.
                  </p>
                )}
              </div>
            )}
          </div>
          )}

          {/* 344: payment step — chosen BEFORE the bill is generated. */}
          {!isIp && cart.length > 0 && (
            <div className="space-y-3 rounded-md border border-border p-3">
              <p className="text-xs text-muted-foreground">Payment</p>
              {advanceAvailable > 0 && (
                <p className="rounded-md bg-primary/5 px-2.5 py-1 text-[11px] text-primary">
                  Advance available: ₹{fmt(advanceAvailable)} — selectable as a payment mode.
                </p>
              )}
              <div className="flex flex-wrap gap-2">
                {paymentModes.map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => setPaymentMode(mode)}
                    className={cn(
                      'rounded-full border px-3 py-1 text-xs transition-colors',
                      paymentMode === mode
                        ? 'border-primary/40 bg-primary/10 text-primary'
                        : 'border-border text-muted-foreground hover:bg-muted/50',
                    )}
                  >
                    {mode}
                  </button>
                ))}
              </div>
              {paymentMode === 'Cash' && (
                <div>
                  <p className="mb-1 text-xs text-muted-foreground">Amount Tendered</p>
                  <Input
                    type="number"
                    min={0}
                    step="0.01"
                    placeholder={`Default: ₹${fmt(payable)} (full)`}
                    value={amountTendered}
                    onChange={(e) => setAmountTendered(e.target.value)}
                    className="h-9"
                  />
                  {tenderedNum > 0 && (
                    <div className="mt-1 flex justify-between text-xs">
                      <span className="text-muted-foreground">
                        {tenderedNum >= payable ? 'Change to return' : 'Balance to collect'}
                      </span>
                      <span className={cn('font-medium', tenderedNum >= payable ? 'text-emerald-600' : 'text-amber-600')}>
                        ₹{fmt(tenderedNum >= payable ? changeDue : payable - tenderedNum)}
                      </span>
                    </div>
                  )}
                </div>
              )}
              {['Card', 'UPI', 'Bank Transfer', 'Insurance'].includes(paymentMode) && (
                <div>
                  <p className="mb-1 text-xs text-muted-foreground">Reference (optional)</p>
                  <Input
                    maxLength={100}
                    placeholder={paymentMode === 'Card' ? 'Card slip / approval no.' : 'Transaction / UTR no.'}
                    value={paymentRef}
                    onChange={(e) => setPaymentRef(e.target.value)}
                    className="h-9"
                  />
                </div>
              )}
              {/* G-4: a business buyer's GSTIN makes this a B2B tax invoice. */}
              <div>
                <button
                  type="button"
                  className="text-xs text-primary underline-offset-2 hover:underline"
                  onClick={() => setBuyerOpen((o) => !o)}
                >
                  {buyerOpen ? 'Hide' : buyerGstin.trim() ? `B2B buyer: ${buyerGstin.trim()}` : '+ Buyer GSTIN (B2B invoice)'}
                </button>
                {buyerOpen && (
                  <div className="mt-1 space-y-1.5">
                    <Input
                      maxLength={15}
                      placeholder="Buyer GSTIN"
                      value={buyerGstin}
                      onChange={(e) => setBuyerGstin(e.target.value.toUpperCase())}
                      className="h-9 font-mono uppercase"
                    />
                    {buyerGstin.trim() && gstinProblem(buyerGstin) && (
                      <p className="text-[11px] text-red-600">{gstinProblem(buyerGstin)}</p>
                    )}
                    <Input
                      maxLength={200}
                      placeholder="Legal name (as registered)"
                      value={buyerName}
                      onChange={(e) => setBuyerName(e.target.value)}
                      className="h-9"
                    />
                    <Input
                      maxLength={500}
                      placeholder="Address (optional)"
                      value={buyerAddress}
                      onChange={(e) => setBuyerAddress(e.target.value)}
                      className="h-9"
                    />
                    {/* M-06: the place of supply decides CGST+SGST vs IGST. It
                        defaults to the GSTIN's own state; change it for an
                        over-the-counter pickup that stays intra-state. */}
                    {buyerStateCode && (
                      <div className="space-y-1">
                        <label className="text-[11px] text-muted-foreground">
                          Place of supply (buyer&rsquo;s state)
                        </label>
                        <select
                          value={placeOfSupply || buyerStateCode}
                          onChange={(e) => setPlaceOfSupply(e.target.value)}
                          className="h-9 w-full rounded-md border border-input bg-background px-2 text-sm"
                        >
                          {GST_STATES.map((s) => (
                            <option key={s.code} value={s.code}>
                              {s.code} — {s.name}
                            </option>
                          ))}
                        </select>
                        <p className="text-[11px] text-muted-foreground">
                          {gst && Number(gst.igstAmount) > 0
                            ? 'Inter-state supply → IGST'
                            : 'Intra-state supply → CGST + SGST'}
                          {placeOfSupply && placeOfSupply !== buyerStateCode
                            ? ` · overriding GSTIN state (${buyerStateCode} — ${gstStateName(buyerStateCode) ?? ''})`
                            : ''}
                        </p>
                      </div>
                    )}
                  </div>
                )}
              </div>
              {leavesBalance && (
                <div>
                  <p className="mb-1 text-xs text-amber-700">
                    Dispense on credit — reason (required). The bill will show &ldquo;To collect&rdquo;.
                  </p>
                  <Input
                    maxLength={500}
                    placeholder="e.g. Staff — salary deduction / Patient returning with cash"
                    value={creditReason}
                    onChange={(e) => setCreditReason(e.target.value)}
                    className="h-9"
                  />
                </div>
              )}
            </div>
          )}

          <div className="flex gap-2">
            {!isIp && (
              <Button
                variant="outline"
                className="flex-1"
                disabled={cart.length === 0}
                onClick={handleSaveDraft}
              >
                Save Draft
              </Button>
            )}
            <Button
              className="flex-1"
              disabled={
                !canCreateBill ||
                createSale.isPending ||
                dispenseIp.isPending ||
                (!isIp && leavesBalance && !creditReason.trim())
              }
              onClick={handleCreateBill}
            >
              {isIp
                ? dispenseIp.isPending
                  ? 'Dispensing…'
                  : 'Dispense to IP ledger'
                : createSale.isPending
                  ? 'Billing...'
                  : leavesBalance
                    ? 'Generate Bill & dispense on credit'
                    : `Generate Bill & collect ₹${fmt(payable)}`}
            </Button>
          </div>
        </div>
      </div>

      {/* Batch selection modal (opens on top; FEFO-sorted, nearest expiry first) */}
      <Dialog
        open={batchPickerForRow !== null}
        onOpenChange={(o) => {
          if (!o) {
            setBatchPickerForRow(null);
            setBatchPickerDrugId(null);
          }
        }}
      >
        <DialogContent className="sm:max-w-md">
          {(() => {
            const pickItem = cart.find((c) => c.rowKey === batchPickerForRow) ?? null;
            const sorted = availableBatches
              .slice()
              .sort((a, b) => new Date(a.expiryDate).getTime() - new Date(b.expiryDate).getTime());
            return (
              <>
                <DialogHeader>
                  <DialogTitle className="flex items-center gap-2 text-base">
                    <Package className="h-4 w-4 text-primary" />
                    Select Batch{pickItem ? ` — ${pickItem.drugName}` : ''}
                  </DialogTitle>
                </DialogHeader>
                {batchesLoading ? (
                  <div className="py-8 text-center text-sm text-muted-foreground">
                    <div className="inline-block h-5 w-5 animate-spin rounded-full border-2 border-primary border-t-transparent" />
                  </div>
                ) : sorted.length === 0 ? (
                  <div className="py-8 text-center text-sm text-muted-foreground">
                    No in-stock batches for this drug. Add stock under Batches.
                  </div>
                ) : (
                  <div className="max-h-[55vh] space-y-1.5 overflow-y-auto">
                    {sorted.map((batch, idx) => {
                      const days = Math.floor(
                        (new Date(batch.expiryDate).getTime() - Date.now()) / 86400000,
                      );
                      const isNearest = idx === 0;
                      const isSelected = pickItem?.batchId === batch.id;
                      const expiringSoon = days <= 30;
                      return (
                        <button
                          key={batch.id}
                          onClick={() => pickItem && selectBatch(pickItem.rowKey, batch)}
                          className={cn(
                            'flex w-full items-center justify-between rounded-lg border px-3 py-2.5 text-left transition-colors',
                            isSelected
                              ? 'border-primary bg-primary/5'
                              : 'border-border hover:bg-muted/50',
                          )}
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span className="font-medium text-sm">{batch.batchNumber}</span>
                              {isNearest && (
                                <Badge className="bg-primary/10 text-primary border-primary/20 text-[10px]">
                                  <CalendarClock className="mr-0.5 h-2.5 w-2.5" />
                                  Earliest expiry
                                </Badge>
                              )}
                              {isSelected && <Check className="h-3.5 w-3.5 text-primary" />}
                            </div>
                            <p className={cn('text-xs', expiringSoon ? 'text-amber-600' : 'text-muted-foreground')}>
                              Exp: {formatDate(batch.expiryDate)} ({days}d) · Stock: {formatDrugQty(batch.quantityInStock, batch.drug)}
                            </p>
                          </div>
                          {batch.sellingPrice != null && (
                            <p className="shrink-0 font-semibold text-sm">
                              ₹{toNum(batch.sellingPrice).toFixed(2)}
                              <span className="text-[10px] font-normal text-muted-foreground"> /{qtyUnitsOf(batch.drug).looseNoun}</span>
                            </p>
                          )}
                        </button>
                      );
                    })}
                  </div>
                )}
                <p className="text-[11px] text-muted-foreground">
                  The earliest-expiry batch is auto-selected (FEFO). Pick another to override.
                </p>
              </>
            );
          })()}
        </DialogContent>
      </Dialog>

      <PharmacyReceiptDialog sale={receiptSale} open={receiptOpen} onOpenChange={setReceiptOpen} />

      {/* Capture a paper prescription a walk-in presents at the counter. */}
      <OutsidePrescriptionDialog
        open={outsideRxOpen}
        onOpenChange={setOutsideRxOpen}
        patientId={selectedPatient?.id ?? null}
        patientName={
          selectedPatient ? `${selectedPatient.firstName} ${selectedPatient.lastName ?? ''}`.trim() : null
        }
        onCaptured={setExternalRx}
      />

      {/* §4.1 Flow 2: consolidated IP billing / TPA submission summary */}
      <BillingSummaryDialog
        patientId={selectedPatient?.id ?? null}
        open={billingSummaryOpen}
        onOpenChange={setBillingSummaryOpen}
      />

      {/* G8: same-composition alternative brands surfaced from the counter search */}
      <DrugSubstitutesDialog
        drug={substituteFor}
        onOpenChange={(o) => !o && setSubstituteFor(null)}
        onAdd={(alt: FormularyAlternative) => {
          // FormularyAlternative carries the fields addWalkInItem reads; tax is
          // re-derived server-side at billing, so the default is harmless.
          addWalkInItem(alt as unknown as FormularyItem);
          setSubstituteFor(null);
        }}
      />
    </div>
  );
}

// ============================================================
// Return Bills Tab
// ============================================================

function ReturnBillsTab() {
  const router = useRouter();
  const [search, setSearch] = useState('');

  const { data, isLoading } = useQuery({
    queryKey: ['pharmacy', 'returns', search],
    queryFn: async () => {
      const response = await apiGet<Array<{
        id: string;
        status: string;
        reason?: string;
        quantity?: number;
        createdAt: string;
        drugBatch?: { drug?: { drugName: string }; batchNumber: string };
        patient?: { firstName: string; lastName: string };
      }>>('/pharmacy/returns', { params: { search: search || undefined, limit: 50 } });
      return response.data;
    },
  });

  const returns = data ?? [];

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3">
        <div className="relative flex-1 max-w-sm">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input placeholder="Search return bills..." value={search} onChange={(e) => setSearch(e.target.value)} className="pl-9" />
        </div>
        <Button onClick={() => router.push('/pharmacy/returns')}>
          <Plus className="mr-1.5 h-4 w-4" />
          New Return
        </Button>
      </div>
      <div className="bg-surface-container-lowest rounded-xl shadow-sanctuary overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-surface-container">
              <th className="px-4 pb-4 pt-5 text-left font-semibold text-on-surface-variant font-label text-[10px] uppercase tracking-widest">Return #</th>
              <th className="px-4 pb-4 pt-5 text-left font-semibold text-on-surface-variant font-label text-[10px] uppercase tracking-widest">Drug</th>
              <th className="px-4 pb-4 pt-5 text-left font-semibold text-on-surface-variant font-label text-[10px] uppercase tracking-widest">Batch</th>
              <th className="px-4 pb-4 pt-5 text-right font-semibold text-on-surface-variant font-label text-[10px] uppercase tracking-widest">Qty</th>
              <th className="px-4 pb-4 pt-5 text-left font-semibold text-on-surface-variant font-label text-[10px] uppercase tracking-widest">Reason</th>
              <th className="px-4 pb-4 pt-5 text-left font-semibold text-on-surface-variant font-label text-[10px] uppercase tracking-widest">Date</th>
              <th className="px-4 pb-4 pt-5 text-left font-semibold text-on-surface-variant font-label text-[10px] uppercase tracking-widest">Status</th>
            </tr>
          </thead>
          <tbody>
            {isLoading ? (
              <tr><td colSpan={7} className="px-4 py-8 text-center"><div className="inline-block h-5 w-5 animate-spin rounded-full border-2 border-primary border-t-transparent" /></td></tr>
            ) : returns.length === 0 ? (
              <tr><td colSpan={7} className="px-4 py-8 text-center font-label text-on-surface-variant">No return bills found.</td></tr>
            ) : (
              returns.map((r) => (
                <tr key={r.id} className="group hover:bg-surface-container-low transition-colors">
                  <td className="px-4 py-3 font-medium">{r.id.slice(0, 8)}</td>
                  <td className="px-4 py-3">{r.drugBatch?.drug?.drugName ?? '-'}</td>
                  <td className="px-4 py-3 text-muted-foreground">{r.drugBatch?.batchNumber ?? '-'}</td>
                  <td className="px-4 py-3 text-right">{r.quantity ?? '-'}</td>
                  <td className="px-4 py-3 text-muted-foreground">{r.reason || '-'}</td>
                  <td className="px-4 py-3 text-muted-foreground">{formatDate(r.createdAt)}</td>
                  <td className="px-4 py-3">
                    <span className={cn(
                      'text-[10px] font-bold px-2 py-0.5 rounded-full capitalize',
                      r.status === 'processed' && 'bg-green-100 text-green-800',
                      r.status === 'pending' && 'bg-amber-100 text-amber-800',
                      r.status === 'rejected' && 'bg-red-100 text-red-800',
                    )}>{r.status?.replace('_', ' ')}</span>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// ============================================================
// Cash Counter Tab
// ============================================================

function PharmacyCashCounterTab() {
  const { data: dispensing, isLoading } = useQuery({
    queryKey: ['pharmacy', 'cash-counter'],
    queryFn: async () => {
      const today = toInputDateStr();
      const response = await apiGet<Array<{
        id: string;
        quantityDispensed: number;
        dispensedAt: string;
        verifiedBy: string | null;
        notes?: string | null;
        unitPrice?: number | string | null;
        lineTotal?: number | string | null;
        drugBatch?: { drug?: { drugName: string }; batchNumber: string; sellingPrice?: number | string };
        patient?: { firstName: string; lastName: string };
        dispenser?: { firstName: string; lastName: string | null } | null;
        // 344: the bill this line went out on, so an unpaid one reads "To collect".
        billNumber?: string | null;
        billStatus?: string | null;
        creditReason?: string | null;
      }>>('/pharmacy/dispensing', { params: { fromDate: today, toDate: today, limit: 100 } });
      return response.data;
    },
  });

  const records = dispensing ?? [];
  // Prefer the price actually billed (lineTotal/unitPrice recorded on the sale);
  // fall back to the batch selling price for legacy/queue dispenses.
  const lineAmountOf = (r: {
    lineTotal?: number | string | null;
    unitPrice?: number | string | null;
    quantityDispensed: number;
    drugBatch?: { sellingPrice?: number | string };
  }) => {
    if (r.lineTotal != null) return Number(r.lineTotal);
    const unit = r.unitPrice != null ? Number(r.unitPrice) : Number(r.drugBatch?.sellingPrice ?? 0);
    return unit * (r.quantityDispensed || 0);
  };
  // 344/346: a sale is a PAID bill; lines handed over on credit are money to
  // collect, not takings.
  const isToCollect = (r: { billStatus?: string | null }) =>
    r.billStatus === 'pending' || r.billStatus === 'partially_paid';
  const total = records.filter((r) => !isToCollect(r)).reduce((sum, r) => sum + lineAmountOf(r), 0);
  const toCollect = records.filter(isToCollect).reduce((sum, r) => sum + lineAmountOf(r), 0);
  const fmt = (n: number) => `₹${n.toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
        <div className="rounded-lg border p-4">
          <p className="text-xs font-medium text-muted-foreground uppercase">Today&apos;s Sales</p>
          <p className="font-headline text-3xl font-extrabold mt-1">{fmt(total)}</p>
          <p className="text-xs text-muted-foreground">
            {records.length} transactions{toCollect > 0 ? ` · ${fmt(toCollect)} to collect` : ''}
          </p>
        </div>
        <div className="rounded-lg border p-4">
          <p className="text-xs font-medium text-muted-foreground uppercase">Items Dispensed</p>
          <p className="font-headline text-3xl font-extrabold mt-1">
            {records.reduce((s, r) => s + (r.quantityDispensed || 0), 0)}
          </p>
        </div>
        <div className="rounded-lg border p-4">
          <p className="text-xs font-medium text-muted-foreground uppercase">Verified</p>
          <p className="text-2xl font-bold text-emerald-600 mt-1">
            {records.filter((r) => r.verifiedBy).length}
          </p>
        </div>
      </div>

      <div className="bg-surface-container-lowest rounded-xl shadow-sanctuary overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-surface-container">
              <th className="px-4 pb-4 pt-5 text-left font-semibold text-on-surface-variant font-label text-[10px] uppercase tracking-widest">Drug</th>
              <th className="px-4 pb-4 pt-5 text-left font-semibold text-on-surface-variant font-label text-[10px] uppercase tracking-widest">Patient</th>
              <th className="px-4 pb-4 pt-5 text-left font-semibold text-on-surface-variant font-label text-[10px] uppercase tracking-widest">Batch</th>
              <th className="px-4 pb-4 pt-5 text-right font-semibold text-on-surface-variant font-label text-[10px] uppercase tracking-widest">Qty</th>
              <th className="px-4 pb-4 pt-5 text-right font-semibold text-on-surface-variant font-label text-[10px] uppercase tracking-widest">Amount</th>
              <th className="px-4 pb-4 pt-5 text-left font-semibold text-on-surface-variant font-label text-[10px] uppercase tracking-widest">Time</th>
              {/* Gap 347: who handed the line over. */}
              <th className="px-4 pb-4 pt-5 text-left font-semibold text-on-surface-variant font-label text-[10px] uppercase tracking-widest">Dispensed By</th>
              <th className="px-4 pb-4 pt-5 text-left font-semibold text-on-surface-variant font-label text-[10px] uppercase tracking-widest">Status</th>
            </tr>
          </thead>
          <tbody>
            {isLoading ? (
              <tr><td colSpan={8} className="px-4 py-8 text-center"><div className="inline-block h-5 w-5 animate-spin rounded-full border-2 border-primary border-t-transparent" /></td></tr>
            ) : records.length === 0 ? (
              <tr><td colSpan={8} className="px-4 py-8 text-center font-label text-on-surface-variant">No dispensing records today.</td></tr>
            ) : (
              records.map((r) => {
                const lineAmount = lineAmountOf(r);
                return (
                  <tr key={r.id} className="group hover:bg-surface-container-low transition-colors">
                    <td className="px-4 py-3 font-medium">{r.drugBatch?.drug?.drugName ?? '-'}</td>
                    <td className="px-4 py-3">{r.patient ? fullName(r.patient) : '-'}</td>
                    <td className="px-4 py-3 text-muted-foreground">{r.drugBatch?.batchNumber ?? '-'}</td>
                    <td className="px-4 py-3 text-right">{r.quantityDispensed}</td>
                    <td className="px-4 py-3 text-right font-medium">{lineAmount > 0 ? fmt(lineAmount) : '-'}</td>
                    <td className="px-4 py-3 text-muted-foreground">{formatTime24(r.dispensedAt)}</td>
                    <td className="px-4 py-3">{r.dispenser ? fullName(r.dispenser) : '-'}</td>
                    <td className="px-4 py-3">
                      {isToCollect(r) ? (
                        <span
                          className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-800"
                          title={r.creditReason ? `On credit: ${r.creditReason}` : 'Bill not yet paid'}
                        >
                          To collect
                        </span>
                      ) : (
                        <span className={cn(
                          'text-[10px] font-bold px-2 py-0.5 rounded-full capitalize',
                          r.verifiedBy ? 'bg-green-100 text-green-800' : 'bg-blue-100 text-blue-800',
                        )}>
                          {r.verifiedBy ? 'verified' : 'dispensed'}
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
