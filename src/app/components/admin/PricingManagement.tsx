import React, { useEffect, useState } from "react";
import {
  BadgeDollarSign,
  Edit2,
  Tag,
  FileText,
  Printer,
  Camera,
  StickyNote,
  Layers,
  RotateCcw,
  Clock,
} from "lucide-react";
import { toast } from "sonner";
import Layout from "../Layout";
import { Card } from "../ui/card";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import { Label } from "../ui/label";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "../ui/tabs";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "../ui/dialog";
import { ConfirmationDialog } from "../ui/confirmation-dialog";
import { Skeleton } from "../ui/skeleton";
import { useHydrating } from "../../utils/useHydrating";
import { adminMenuItems } from "../../utils/adminMenuItems";
import {
  pricingStore,
  formatPrice,
  COLOR_TIER_LABELS,
  CONTENT_TYPE_LABELS,
  PAPER_SIZE_LABELS,
  SERVICE_TYPE_LABELS,
  PHOTO_SIZE_LABELS,
  type ColorTier,
  type ContentType,
  type PaperSizeKey,
  type PricingMatrix,
  type PricingValues,
  type PricingItemSpec,
  type PricingCategory,
  type PhotoSizeKey,
  type ServiceType,
} from "../../utils/pricingStore";
import { PRICING_ITEMS } from "../../utils/pricingStore";
import { formatDuration } from "../../utils/pricingStore";

const menuItems = adminMenuItems;

const COLOR_TIERS: ColorTier[] = ["bw", "partial", "full"];
const PAPER_SIZES: PaperSizeKey[] = ["short", "a4", "long"];
const CONTENT_TYPES: ContentType[] = ["text", "textWithImage", "imageOnly"];
const PHOTO_SIZES: PhotoSizeKey[] = ["2R", "3R", "4R", "5R", "6R", "A4photo"];

const SERVICE_ICON: Record<ServiceType, React.ReactNode> = {
  document: <Layers className="w-4 h-4 text-[#2F6FD6]" />,
  vellum: <FileText className="w-4 h-4 text-[#2F6FD6]" />,
  sticker: <StickyNote className="w-4 h-4 text-[#2F6FD6]" />,
  photo: <Camera className="w-4 h-4 text-[#2F6FD6]" />,
};

// Short labels for the service tabs so all four fit on one row with even
// spacing (full descriptions are shown in each section's content header).
const SERVICE_TAB_LABELS: Record<ServiceType, string> = {
  document: "Plain Paper",
  vellum: "Vellum",
  sticker: "Sticker",
  photo: "Photo Paper",
};

const CATEGORY_ICON: Record<PricingCategory, React.ReactNode> = {
  "Color & Black and White": <Tag className="w-4 h-4 text-[#2F6FD6]" />,
  "Paper Size": <FileText className="w-4 h-4 text-[#2F6FD6]" />,
  "Printing Options": <Printer className="w-4 h-4 text-[#2F6FD6]" />,
  "Order Rules": <Camera className="w-4 h-4 text-[#2F6FD6]" />,
};

const CATEGORY_ORDER: PricingCategory[] = [
  "Color & Black and White",
  "Paper Size",
  "Printing Options",
  "Order Rules",
];

// A payment window of 0 does not mean "never expires" — the shop's closing
// time becomes the deadline, so the shared duration label cannot be used here.
function formatPaymentWindow(seconds: number): string {
  return Number.isFinite(seconds) && seconds > 0
    ? formatDuration(seconds)
    : "Closing time";
}

// The two order-rule deadline windows are edited as a full duration
// (hours/minutes/seconds) instead of a single number input.
const DURATION_WINDOW_IDS: Array<keyof PricingValues> = [
  "cashPickupPaymentWindowSeconds",
  "onlinePaymentVerificationWindowSeconds",
];

// The two order-rule thresholds are edited as a peso amount. They must stay in
// ascending order — the 50%-down band only exists between them.
const THRESHOLD_IDS: Array<keyof PricingValues> = [
  "downPaymentThreshold",
  "fullPaymentThreshold",
];

type DurationUnit = "hours" | "minutes" | "seconds";
const DURATION_UNIT_MULTIPLIER: Record<DurationUnit, number> = {
  hours: 3600,
  minutes: 60,
  seconds: 1,
};
const DURATION_UNIT_LABELS: Record<DurationUnit, string> = {
  hours: "Hours",
  minutes: "Minutes",
  seconds: "Seconds",
};

// A single editable cell described by its location in the matrix.
type EditTarget =
  | { kind: "document"; content: ContentType; tier: ColorTier; size: PaperSizeKey }
  | { kind: "vellum"; tier: ColorTier; size: PaperSizeKey }
  | { kind: "sticker"; tier: ColorTier }
  | { kind: "photo"; size: PhotoSizeKey; field: "price" | "minQty" };

function EditTargetLabel(target: EditTarget): string {
  switch (target.kind) {
    case "document":
      return `${SERVICE_TYPE_LABELS.document} · ${CONTENT_TYPE_LABELS[target.content]} · ${COLOR_TIER_LABELS[target.tier]} · ${PAPER_SIZE_LABELS[target.size]}`;
    case "vellum":
      return `${SERVICE_TYPE_LABELS.vellum} · ${COLOR_TIER_LABELS[target.tier]} · ${PAPER_SIZE_LABELS[target.size]}`;
    case "sticker":
      return `${SERVICE_TYPE_LABELS.sticker} · ${COLOR_TIER_LABELS[target.tier]}`;
    case "photo":
      return `${SERVICE_TYPE_LABELS.photo} · ${PHOTO_SIZE_LABELS[target.size]} · ${target.field === "price" ? "Price" : "Minimum Order"}`;
  }
}

// Loading placeholder laid out like the pricing page: the four-tab strip and
// the price card (icon chip + heading, then per-content-type tables with their
// color rows), so the real matrix fills these boxes.
function PricingSkeleton() {
  return (
    <div role="status" aria-live="polite" aria-busy="true" aria-label="Loading prices" className="space-y-4">
      <span className="sr-only">Loading prices…</span>

      {/* Tabs */}
      <div className="flex flex-wrap gap-1">
        {Array.from({ length: 4 }).map((_, i) => (
          <Skeleton key={i} className="h-9 w-28 rounded-md" />
        ))}
      </div>

      {/* Price card */}
      <Card className="p-6">
        <div className="mb-1 flex items-center gap-2">
          <Skeleton className="h-8 w-8 shrink-0 rounded-lg" />
          <Skeleton className="h-4 w-56 rounded-full" />
        </div>
        <Skeleton className="mb-4 ml-10 h-3.5 w-64 rounded-full" />

        {Array.from({ length: 2 }).map((_, section) => (
          <div key={section} className="mb-5 last:mb-0">
            <Skeleton className="mb-2 h-3.5 w-32 rounded-full" />
            <div className="overflow-hidden rounded-xl border border-gray-300">
              <div className="flex items-center justify-between border-b border-gray-200 bg-gray-50/70 px-4 py-3">
                <Skeleton className="h-3 w-24 rounded-full" />
                <div className="flex items-center gap-6">
                  <Skeleton className="h-3 w-12 rounded-full" />
                  <Skeleton className="h-3 w-12 rounded-full" />
                  <Skeleton className="h-3 w-12 rounded-full" />
                </div>
              </div>
              {Array.from({ length: 3 }).map((_, row) => (
                <div key={row} className="flex items-center justify-between border-b border-gray-100 px-4 py-3 last:border-0">
                  <Skeleton className="h-3.5 w-28 rounded-full" />
                  <div className="flex items-center gap-6">
                    <Skeleton className="h-3.5 w-14 rounded-full" />
                    <Skeleton className="h-3.5 w-14 rounded-full" />
                    <Skeleton className="h-3.5 w-14 rounded-full" />
                  </div>
                </div>
              ))}
            </div>
          </div>
        ))}
      </Card>
    </div>
  );
}

export default function PricingManagement() {
  const hydrating = useHydrating();
  const [pricing, setPricing] = useState<PricingValues>(pricingStore.getPricing());
  const [matrix, setMatrix] = useState<PricingMatrix>(pricingStore.getMatrix());
  const [showResetConfirm, setShowResetConfirm] = useState(false);

  const [editing, setEditing] = useState<EditTarget | null>(null);
  const [editValue, setEditValue] = useState("");

  const [legacyEditing, setLegacyEditing] = useState<PricingItemSpec | null>(null);
  const [legacyEditValue, setLegacyEditValue] = useState("");
  const [showSaveConfirm, setShowSaveConfirm] = useState(false);
  const [showLegacySaveConfirm, setShowLegacySaveConfirm] = useState(false);

  useEffect(() => {
    const load = () => {
      setPricing(pricingStore.getPricing());
      setMatrix(pricingStore.getMatrix());
    };
    load();
    const unsubscribe = pricingStore.subscribe(load);
    return unsubscribe;
  }, []);

  const currentValue = (target: EditTarget): number => {
    switch (target.kind) {
      case "document":
        return matrix.document[target.content][target.tier][target.size];
      case "vellum":
        return matrix.vellum[target.tier][target.size];
      case "sticker":
        return matrix.sticker[target.tier];
      case "photo":
        return matrix.photo[target.size][target.field];
    }
  };

  const openEdit = (target: EditTarget) => {
    setEditing(target);
    setEditValue(String(currentValue(target)));
    setShowResetConfirm(false);
  };

  const closeEdit = () => {
    setEditing(null);
    setEditValue("");
  };

  const handleSave = () => {
    if (!editing) return;
    const parsed = Number(editValue);
    if (editValue.trim() === "" || !Number.isFinite(parsed) || parsed < 0) {
      toast.error("Please enter a valid number (0 or greater).");
      return;
    }
    const path: string[] =
      editing.kind === "document"
        ? [editing.content, editing.tier, editing.size]
        : editing.kind === "vellum"
          ? [editing.tier, editing.size]
          : editing.kind === "sticker"
            ? [editing.tier]
            : [editing.size, editing.field];
    const ok = pricingStore.updateMatrixCell(editing.kind, path, parsed);
    if (!ok) {
      toast.error("Could not update that price. Please try again.");
      return;
    }
    toast.success("Pricing updated successfully.");
    closeEdit();
  };

  const openLegacyEdit = (item: PricingItemSpec) => {
    setLegacyEditing(item);
    setLegacyEditValue(String(pricing[item.id]));
    setShowResetConfirm(false);
  };

  const closeLegacyEdit = () => {
    setLegacyEditing(null);
    setLegacyEditValue("");
  };

  const [durationTarget, setDurationTarget] = useState<PricingItemSpec | null>(null);
  const [durUnit, setDurUnit] = useState<DurationUnit>("hours");
  const [durValue, setDurValue] = useState("0");
  const [showDurationSaveConfirm, setShowDurationSaveConfirm] = useState(false);

  const openDurationEdit = (item: PricingItemSpec) => {
    const seconds = Number.isFinite(pricing[item.id])
      ? Math.floor(pricing[item.id])
      : 0;
    let unit: DurationUnit = "seconds";
    let value = seconds;
    if (seconds > 0 && seconds % 3600 === 0) {
      unit = "hours";
      value = seconds / 3600;
    } else if (seconds > 0 && seconds % 60 === 0) {
      unit = "minutes";
      value = seconds / 60;
    }
    setDurUnit(unit);
    setDurValue(String(value));
    setDurationTarget(item);
    setShowResetConfirm(false);
  };

  const closeDurationEdit = () => {
    setDurationTarget(null);
    setShowDurationSaveConfirm(false);
  };

  const durationTotalSeconds = () => {
    const n = Number(durValue);
    const v = Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
    return v * DURATION_UNIT_MULTIPLIER[durUnit];
  };

  const handleDurationSave = () => {
    if (!durationTarget) return;
    const total = durationTotalSeconds();
    const ok = pricingStore.updatePricing(durationTarget.id, total);
    if (!ok) {
      toast.error(`Could not update ${durationTarget.label}. Please try again.`);
      return;
    }
    toast.success("Pricing updated successfully.");
    closeDurationEdit();
  };

  const DurationRow = ({ item }: { item: PricingItemSpec }) => (
    <div className="py-3.5 flex items-center justify-between gap-4">
      <div className="min-w-0">
        <p className="font-medium text-gray-900">{item.label}</p>
        <p className="text-sm text-gray-500 mt-0.5">{item.description}</p>
      </div>
      <div className="flex items-center gap-3 shrink-0">
        <span className="text-sm font-semibold text-[#10316B] whitespace-nowrap">
          {formatPaymentWindow(pricing[item.id])}
        </span>
        <Button
          variant="outline"
          size="sm"
          className="h-9"
          onClick={() => openDurationEdit(item)}
        >
          <Edit2 className="w-3.5 h-3.5" /> Edit
        </Button>
      </div>
    </div>
  );

  const [thresholdTarget, setThresholdTarget] = useState<PricingItemSpec | null>(null);
  const [thresholdValue, setThresholdValue] = useState("");
  const [showThresholdSaveConfirm, setShowThresholdSaveConfirm] = useState(false);

  const openThresholdEdit = (item: PricingItemSpec) => {
    setThresholdTarget(item);
    setThresholdValue(String(pricing[item.id]));
    setShowThresholdSaveConfirm(false);
  };

  const closeThresholdEdit = () => {
    setThresholdTarget(null);
    setThresholdValue("");
    setShowThresholdSaveConfirm(false);
  };

  const handleThresholdSave = () => {
    if (!thresholdTarget) return;
    const parsed = Number(thresholdValue);
    if (thresholdValue.trim() === "" || !Number.isFinite(parsed) || parsed < 0) {
      toast.error("Please enter a valid amount (0 or greater).");
      return;
    }
    const isDown = thresholdTarget.id === "downPaymentThreshold";
    const down = isDown ? parsed : pricing.downPaymentThreshold;
    const full = isDown ? pricing.fullPaymentThreshold : parsed;
    if (down >= full) {
      toast.error(
        "The Down Payment threshold must be lower than the Full Payment threshold.",
      );
      return;
    }
    if (!pricingStore.updatePricing(thresholdTarget.id, parsed)) {
      toast.error(`Could not update ${thresholdTarget.label}. Please try again.`);
      return;
    }
    toast.success("Pricing updated successfully.");
    closeThresholdEdit();
  };

  const ThresholdRow = ({ item }: { item: PricingItemSpec }) => (
    <div className="py-3.5 flex items-center justify-between gap-4">
      <div className="min-w-0">
        <p className="font-medium text-gray-900">{item.label}</p>
        <p className="text-sm text-gray-500 mt-0.5">{item.description}</p>
      </div>
      <div className="flex items-center gap-3 shrink-0">
        <span className="text-sm font-semibold text-[#10316B] whitespace-nowrap">
          {formatPrice(pricing[item.id])}
        </span>
        <Button
          variant="outline"
          size="sm"
          className="h-9"
          onClick={() => openThresholdEdit(item)}
        >
          <Edit2 className="w-3.5 h-3.5" /> Edit
        </Button>
      </div>
    </div>
  );

  const handleLegacySave = () => {
    if (!legacyEditing) return;
    const parsed = Number(legacyEditValue);
    if (legacyEditValue.trim() === "" || !Number.isFinite(parsed) || parsed < 0) {
      toast.error("Please enter a valid number (0 or greater).");
      return;
    }
    const ok = pricingStore.updatePricing(legacyEditing.id, parsed);
    if (!ok) {
      toast.error(`Could not update ${legacyEditing.label}. Please try again.`);
      return;
    }
    toast.success("Pricing updated successfully.");
    closeLegacyEdit();
  };

  const legacyDisplayValue = (item: PricingItemSpec) => {
    const price = `${item.prefix || ""}${formatPrice(pricing[item.id])}`;
    if (item.unit === "₱") return price;
    return `${price} ${item.unit}`;
  };

  const confirmReset = () => {
    pricingStore.resetPricing();
    toast.success("Pricing reset to the default values.");
    setShowResetConfirm(false);
  };

  const EditableRow = ({
    label,
    sublabel,
    target,
  }: {
    label: string;
    sublabel?: string;
    target: EditTarget;
  }) => (
    <div className="py-3.5 flex items-center justify-between gap-4">
      <div className="min-w-0">
        <p className="font-medium text-gray-900">{label}</p>
        {sublabel && (
          <p className="text-sm text-gray-500 mt-0.5">{sublabel}</p>
        )}
      </div>
      <div className="flex items-center gap-3 shrink-0">
        <span className="text-sm font-semibold text-[#10316B] whitespace-nowrap">
          {formatPrice(currentValue(target))}
        </span>
        <Button
          variant="outline"
          size="sm"
          className="h-9"
          onClick={() => openEdit(target)}
        >
          <Edit2 className="w-3.5 h-3.5" /> Edit
        </Button>
      </div>
    </div>
  );

  const ColorSizeTable = ({
    rows,
    makeTarget,
  }: {
    rows: { key: ColorTier; label: string }[];
    makeTarget: (tier: ColorTier, size: PaperSizeKey) => EditTarget;
  }) => (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="text-left text-xs text-gray-600 border-b border-gray-300 bg-gray-50">
            <th className="py-2.5 pl-4 pr-6 font-semibold uppercase tracking-wider min-w-[10rem]">
              Color Option
            </th>
            {PAPER_SIZES.map((s) => (
              <th key={s} className="py-2.5 px-4 font-semibold text-right">
                {PAPER_SIZE_LABELS[s]}
              </th>
            ))}
            <th className="py-2.5 pl-4 w-24" />
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.key} className="border-b border-gray-200 last:border-0">
              <td className="py-3 pl-4 pr-6 font-medium text-gray-900 whitespace-nowrap">
                {row.label}
              </td>
              {PAPER_SIZES.map((size) => {
                const target = makeTarget(row.key, size);
                return (
                  <td key={size} className="py-3 px-4 text-right">
                    <div className="inline-flex items-center gap-2">
                      <span className="text-[#10316B]">
                        {formatPrice(currentValue(target))}
                      </span>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-7 w-7 text-slate-400"
                        title="Edit"
                        onClick={() => openEdit(target)}
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                      </Button>
                    </div>
                  </td>
                );
              })}
              <td />
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );

  return (
    <Layout menuItems={menuItems} title="Pricing Management" showBackButton>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex flex-col md:flex-row gap-4 items-start md:items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-xl bg-[#F2F7FF] text-[#1668D9] flex items-center justify-center shrink-0">
              <BadgeDollarSign className="w-6 h-6" />
            </div>
            <div>
              <h2 className="text-2xl font-bold text-[#10316B]">
                Printing Prices
              </h2>
              <p className="text-gray-600 mt-1">
                Manage the prices customers see and pay. Changes apply everywhere immediately.
              </p>
            </div>
          </div>
          <Button
            variant="destructive-outline"
            className="h-11 w-full sm:h-10 sm:w-auto"
            onClick={() => setShowResetConfirm(true)}
          >
            <RotateCcw className="w-4 h-4" />
            Reset to Defaults
          </Button>
        </div>

        {hydrating && <PricingSkeleton />}
        <div className={hydrating ? "hidden" : undefined}>
        <Tabs defaultValue="document">
          <TabsList className="w-full sm:w-auto flex-wrap h-auto gap-1">
            {(["document", "vellum", "sticker", "photo"] as ServiceType[]).map(
              (service) => (
                <TabsTrigger key={service} value={service} className="gap-2">
                  {SERVICE_ICON[service]}
                  <span>{SERVICE_TAB_LABELS[service]}</span>
                </TabsTrigger>
              ),
            )}
          </TabsList>

          {/* Document */}
          <TabsContent value="document" className="mt-4">
            <Card className="p-6">
              <div className="flex items-center gap-2 mb-1">
                <span className="w-8 h-8 rounded-lg bg-[#F2F7FF] flex items-center justify-center shrink-0">
                  <Layers className="w-4 h-4 text-[#2F6FD6]" />
                </span>
                <h3 className="font-bold text-gray-900">
                  Plain Paper Printing (Standard Paper)
                </h3>
              </div>
              <p className="text-sm text-gray-500 mb-4 ml-10">
                Per-page price by content type, color and paper size.
              </p>
              {CONTENT_TYPES.map((ct) => (
                <div key={ct} className="mb-5 last:mb-0">
                  <h4 className="text-sm font-semibold text-[#2F6FD6] mb-2">
                    {CONTENT_TYPE_LABELS[ct]}
                  </h4>
                  <div className="rounded-xl border border-gray-300 shadow-sm overflow-hidden">
                    <ColorSizeTable
                      rows={COLOR_TIERS.map((tier) => ({
                        key: tier,
                        label: COLOR_TIER_LABELS[tier],
                      }))}
                      makeTarget={(tier, size) => ({ kind: "document", content: ct, tier, size })}
                    />
                  </div>
                </div>
              ))}
            </Card>
          </TabsContent>

          {/* Vellum */}
          <TabsContent value="vellum" className="mt-4">
            <Card className="p-6">
              <div className="flex items-center gap-2 mb-1">
                <span className="w-8 h-8 rounded-lg bg-[#F2F7FF] flex items-center justify-center shrink-0">
                  <FileText className="w-4 h-4 text-[#2F6FD6]" />
                </span>
                <h3 className="font-bold text-gray-900">
                  Vellum Paper (Image Only)
                </h3>
              </div>
              <p className="text-sm text-gray-500 mb-4 ml-10">
                Per-page price by color option and paper size. Vellum is always
                image-only printing.
              </p>
              <div className="rounded-xl border border-gray-300 shadow-sm overflow-hidden">
                <ColorSizeTable
                  rows={COLOR_TIERS.map((tier) => ({
                    key: tier,
                    label: COLOR_TIER_LABELS[tier],
                  }))}
                  makeTarget={(tier, size) => ({ kind: "vellum", tier, size })}
                />
              </div>
            </Card>
          </TabsContent>

          {/* Sticker */}
          <TabsContent value="sticker" className="mt-4">
            <Card className="p-6">
              <div className="flex items-center gap-2 mb-1">
                <span className="w-8 h-8 rounded-lg bg-[#F2F7FF] flex items-center justify-center shrink-0">
                  <StickyNote className="w-4 h-4 text-[#2F6FD6]" />
                </span>
                <h3 className="font-bold text-gray-900">Sticker Paper (A4)</h3>
              </div>
              <p className="text-sm text-gray-500 mb-4 ml-10">
                Price per sheet, by color option. Sticker printing is A4 only.
              </p>
              <div className="divide-y divide-gray-100">
                {COLOR_TIERS.map((tier) => (
                  <EditableRow
                    key={tier}
                    label={COLOR_TIER_LABELS[tier]}
                    sublabel="Per sheet"
                    target={{ kind: "sticker", tier }}
                  />
                ))}
              </div>
            </Card>
          </TabsContent>

          {/* Photo */}
          <TabsContent value="photo" className="mt-4">
            <Card className="p-6">
              <div className="flex items-center gap-2 mb-1">
                <span className="w-8 h-8 rounded-lg bg-[#F2F7FF] flex items-center justify-center shrink-0">
                  <Camera className="w-4 h-4 text-[#2F6FD6]" />
                </span>
                <h3 className="font-bold text-gray-900">
                  Photo Paper Printing (Matte or Glossy)
                </h3>
              </div>
              <p className="text-sm text-gray-500 mb-4 ml-10">
                Per-piece price and minimum order quantity for each photo size.
              </p>
              <div className="overflow-x-auto rounded-xl border border-gray-300 shadow-sm">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="text-left text-xs text-gray-600 border-b border-gray-300 bg-gray-50">
                      <th className="py-2.5 pl-4 pr-6 font-semibold uppercase tracking-wider min-w-[10rem]">
                        Photo Size
                      </th>
                      <th className="py-2.5 px-4 font-semibold text-right">Price / each</th>
                      <th className="py-2.5 px-4 font-semibold text-right">Minimum Order</th>
                      <th className="py-2.5 pl-4 w-24" />
                    </tr>
                  </thead>
                  <tbody>
                    {PHOTO_SIZES.map((size) => (
                      <tr key={size} className="border-b border-gray-200 last:border-0">
                        <td className="py-3 pl-4 pr-6 font-medium text-gray-900">
                          {PHOTO_SIZE_LABELS[size]}
                        </td>
                        <td className="py-3 px-4 text-right">
                          <div className="inline-flex items-center gap-2">
                            <span className="text-[#10316B]">
                              {formatPrice(matrix.photo[size].price)}
                            </span>
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-7 w-7 text-slate-400"
                              title="Edit price"
                              onClick={() =>
                                openEdit({ kind: "photo", size, field: "price" })
                              }
                            >
                              <Edit2 className="w-3.5 h-3.5" />
                            </Button>
                          </div>
                        </td>
                        <td className="py-3 px-4 text-right">
                          <div className="inline-flex items-center gap-2">
                            <span className="text-[#10316B]">
                              {matrix.photo[size].minQty > 0
                                ? `${matrix.photo[size].minQty} pcs`
                                : "—"}
                            </span>
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-7 w-7 text-slate-400"
                              title="Edit minimum order"
                              onClick={() =>
                                openEdit({ kind: "photo", size, field: "minQty" })
                              }
                            >
                              <Edit2 className="w-3.5 h-3.5" />
                            </Button>
                          </div>
                        </td>
                        <td />
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          </TabsContent>
          </Tabs>

          {/* Order Rules — the upfront payment each order owes, and how long it
              has to settle it. */}
          <Card className="p-6 mt-4">
            <div className="flex items-center gap-2 mb-1">
              <span className="w-8 h-8 rounded-lg bg-[#F2F7FF] flex items-center justify-center shrink-0">
                <Clock className="w-4 h-4 text-[#2F6FD6]" />
              </span>
              <h3 className="font-bold text-gray-900">Order Rules</h3>
            </div>
            <p className="text-sm text-gray-500 mb-2 ml-10">
              How much a customer pays upfront, based on the order total.
            </p>

            <h4 className="mt-4 text-xs font-semibold uppercase tracking-wider text-gray-500">
              Payment Thresholds
            </h4>
            <div className="divide-y divide-gray-200 border-t border-gray-200">
              {PRICING_ITEMS.filter((item) =>
                THRESHOLD_IDS.includes(item.id),
              ).map((item) => (
                <ThresholdRow key={item.id} item={item} />
              ))}
            </div>
            <p className="mt-2 text-xs text-gray-500">
              Under {formatPrice(pricing.downPaymentThreshold)}: pay at pickup ·{" "}
              {formatPrice(pricing.downPaymentThreshold)} and above (below{" "}
              {formatPrice(pricing.fullPaymentThreshold)}): 50% down payment ·{" "}
              {formatPrice(pricing.fullPaymentThreshold)} and above: full payment
              upfront, Cash on Pickup disabled.
            </p>

            <h4 className="mt-6 text-xs font-semibold uppercase tracking-wider text-gray-500">
              Payment Deadlines
            </h4>
            <div className="divide-y divide-gray-200 border-t border-gray-200">
              {PRICING_ITEMS.filter((item) =>
                DURATION_WINDOW_IDS.includes(item.id),
              ).map((item) => (
                <DurationRow key={item.id} item={item} />
              ))}
            </div>
            <p className="mt-2 text-xs text-gray-500">
              Awaiting-payment orders are cancelled as expired after their
              deadline — the earlier of this window and the shop's closing time
              on the day the order was placed.
            </p>
          </Card>
        </div>
      </div>

      {/* Edit Matrix Cell Dialog */}
      <Dialog
        open={!!editing}
        onOpenChange={(open) => {
          if (!open) closeEdit();
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="text-[#10316B]">
              {editing ? EditTargetLabel(editing) : "Edit Price"}
            </DialogTitle>
            <DialogDescription>
              {editing?.kind === "photo" && editing.field === "minQty"
                ? "0 means no minimum."
                : "Set the price in Philippine pesos (₱)."}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="space-y-2">
              <Label htmlFor="pricing-value">
                {editing?.kind === "photo" && editing.field === "minQty"
                  ? "Minimum Order (pcs)"
                  : "Price (₱)"}
              </Label>
              <Input
                id="pricing-value"
                type="number"
                min="0"
                step="0.5"
                value={editValue}
                onChange={(e) => setEditValue(e.target.value)}
                placeholder="0"
                className="h-11 bg-white text-sm"
              />
            </div>
          </div>
          <DialogFooter className="gap-2">
            <Button
              variant="outline"
              className="h-11 w-full sm:w-auto"
              onClick={closeEdit}
            >
              Cancel
            </Button>
            <Button
              variant="primary"
              data-primary-action
              className="h-11 w-full sm:w-auto"
              onClick={() => setShowSaveConfirm(true)}
            >
              <Edit2 className="w-4 h-4" /> Save Changes
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Save Matrix Price Confirmation */}
      {showSaveConfirm && editing && (
        <ConfirmationDialog
          open
          onOpenChange={setShowSaveConfirm}
          onConfirm={handleSave}
          title="Update Price?"
          description={`Set ${EditTargetLabel(editing)} to ₱${editValue}? This applies everywhere immediately.`}
          confirmLabel="Save Changes"
          cancelLabel="Go Back"
          destructive={false}
        />
      )}

      {/* Edit Legacy Dialog */}
      <Dialog
        open={!!legacyEditing}
        onOpenChange={(open) => {
          if (!open) closeLegacyEdit();
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="text-[#10316B]">
              Edit {legacyEditing?.label}
            </DialogTitle>
            <DialogDescription>{legacyEditing?.description}</DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="space-y-2">
              <Label htmlFor="legacy-pricing-value">Price</Label>
              <div className="flex items-center gap-2">
                <span className="text-lg font-semibold text-gray-500">₱</span>
                <Input
                  id="legacy-pricing-value"
                  type="number"
                  min="0"
                  step="0.5"
                  value={legacyEditValue}
                  onChange={(e) => setLegacyEditValue(e.target.value)}
                  placeholder="0"
                  className="h-11 bg-white text-sm"
                />
                <span className="text-sm text-gray-500 whitespace-nowrap">
                  {legacyEditing?.unit === "₱" ? "" : legacyEditing?.unit}
                </span>
              </div>
            </div>
          </div>
          <DialogFooter className="gap-2">
            <Button
              variant="outline"
              className="h-11 w-full sm:w-auto"
              onClick={closeLegacyEdit}
            >
              Cancel
            </Button>
            <Button
              variant="primary"
              data-primary-action
              className="h-11 w-full sm:w-auto"
              onClick={() => setShowLegacySaveConfirm(true)}
            >
              <Edit2 className="w-4 h-4" /> Save Changes
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Save Legacy Rate Confirmation */}
      {showLegacySaveConfirm && legacyEditing && (
        <ConfirmationDialog
          open
          onOpenChange={setShowLegacySaveConfirm}
          onConfirm={handleLegacySave}
          title="Update Legacy Rate?"
          description={`Set "${legacyEditing.label}" to ₱${legacyEditValue}? The standard document flow uses this rate.`}
          confirmLabel="Save Changes"
          cancelLabel="Go Back"
          destructive={false}
        />
      )}

      {/* Edit Payment Window Duration Dialog */}
      <Dialog
        open={!!durationTarget}
        onOpenChange={(open) => {
          if (!open) closeDurationEdit();
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="text-[#10316B]">
              Edit {durationTarget?.label}
            </DialogTitle>
            <DialogDescription>{durationTarget?.description}</DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="space-y-2">
              <Label>Set the payment window by</Label>
              <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-slate-100">
                {(Object.keys(DURATION_UNIT_MULTIPLIER) as DurationUnit[]).map(
                  (unit) => (
                    <button
                      key={unit}
                      type="button"
                      onClick={() => setDurUnit(unit)}
                      className={`h-9 rounded-lg text-sm font-semibold transition-all ${
                        durUnit === unit
                          ? "bg-white text-[#2F6FD6] shadow-sm"
                          : "text-gray-500 hover:text-gray-700"
                      }`}
                    >
                      {DURATION_UNIT_LABELS[unit]}
                    </button>
                  )
                )}
              </div>
              <Label htmlFor="duration-window-value">
                {DURATION_UNIT_LABELS[durUnit]}
              </Label>
              <div className="flex items-center gap-2">
                <Input
                  id="duration-window-value"
                  type="number"
                  min="0"
                  step="1"
                  value={durValue}
                  onChange={(e) => setDurValue(e.target.value)}
                  placeholder="0"
                  className="h-11 bg-white text-sm"
                />
                <span className="text-sm text-gray-500 whitespace-nowrap">
                  {DURATION_UNIT_LABELS[durUnit].toLowerCase()}
                </span>
              </div>
              <p className="text-sm text-gray-500">
                Total window:{" "}
                <span className="font-semibold text-[#10316B]">
                  {formatPaymentWindow(durationTotalSeconds())}
                </span>
              </p>
              <p className="text-xs text-gray-500">
                Set 0 so the shop's closing time is the deadline. A window can
                only shorten that day's deadline, never extend it.
              </p>
            </div>
          </div>
          <DialogFooter className="gap-2">
            <Button
              variant="outline"
              className="h-11 w-full sm:w-auto"
              onClick={closeDurationEdit}
            >
              Cancel
            </Button>
            <Button
              variant="primary"
              data-primary-action
              className="h-11 w-full sm:w-auto"
              onClick={() => setShowDurationSaveConfirm(true)}
            >
              <Edit2 className="w-4 h-4" /> Save Changes
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Save Payment Window Confirmation */}
      {showDurationSaveConfirm && durationTarget && (
        <ConfirmationDialog
          open
          onOpenChange={setShowDurationSaveConfirm}
          onConfirm={handleDurationSave}
          title="Update Payment Window?"
          description={`Set "${durationTarget.label}" to ${formatPaymentWindow(durationTotalSeconds())}? Awaiting-payment orders are cancelled at their deadline — the earlier of this window and the shop's closing time.`}
          confirmLabel="Save Changes"
          cancelLabel="Go Back"
          destructive={false}
        />
      )}

      {/* Edit Payment Threshold Dialog */}
      <Dialog
        open={!!thresholdTarget}
        onOpenChange={(open) => {
          if (!open) closeThresholdEdit();
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="text-[#10316B]">
              Edit {thresholdTarget?.label}
            </DialogTitle>
            <DialogDescription>{thresholdTarget?.description}</DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="space-y-2">
              <Label htmlFor="threshold-value">Amount (₱)</Label>
              <div className="flex items-center gap-2">
                <span className="text-lg font-semibold text-gray-500">₱</span>
                <Input
                  id="threshold-value"
                  type="number"
                  min="0"
                  step="1"
                  value={thresholdValue}
                  onChange={(e) => setThresholdValue(e.target.value)}
                  placeholder="0"
                  className="h-11 bg-white text-sm"
                />
              </div>
              <p className="text-xs text-gray-500">
                The Down Payment threshold must stay below the Full Payment
                threshold. New orders are classified with these amounts
                immediately.
              </p>
            </div>
          </div>
          <DialogFooter className="gap-2">
            <Button
              variant="outline"
              className="h-11 w-full sm:w-auto"
              onClick={closeThresholdEdit}
            >
              Cancel
            </Button>
            <Button
              variant="primary"
              data-primary-action
              className="h-11 w-full sm:w-auto"
              onClick={() => setShowThresholdSaveConfirm(true)}
            >
              <Edit2 className="w-4 h-4" /> Save Changes
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Save Payment Threshold Confirmation */}
      {showThresholdSaveConfirm && thresholdTarget && (
        <ConfirmationDialog
          open
          onOpenChange={setShowThresholdSaveConfirm}
          onConfirm={handleThresholdSave}
          title="Update Payment Threshold?"
          description={`Set "${thresholdTarget.label}" to ₱${thresholdValue}? New orders are classified with this amount immediately.`}
          confirmLabel="Save Changes"
          cancelLabel="Go Back"
          destructive={false}
        />
      )}

      {/* Reset Confirm */}
      {showResetConfirm && (
        <ConfirmationDialog
          open
          onOpenChange={() => {
            if (!editing && !legacyEditing) setShowResetConfirm(false);
          }}
          onConfirm={confirmReset}
          title="Reset Pricing to Defaults?"
          description="Every service price and legacy rate returns to its default. This cannot be undone."
          confirmLabel="Reset Pricing"
          cancelLabel="Cancel"
          destructive
          requirePhrase
        />
      )}
    </Layout>
  );
}
