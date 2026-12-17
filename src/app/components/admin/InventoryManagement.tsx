import React, { useState, useEffect, useMemo, useRef } from "react";
import {
  Boxes,
  AlertTriangle,
  PackagePlus,
  PackageMinus,
  Pencil,
  Archive,
  RotateCcw,
  Plus,
  Search,
  X,
  Inbox,
  FileText,
  LayoutDashboard,
  BarChart3,
  ArrowDownToLine,
  ArrowUpFromLine,
  TrendingUp,
  Calendar,
  ChevronDown,
  CheckCircle,
  ChevronLeft,
  ChevronRight,
  Download,
} from "lucide-react";
import { toast } from "sonner";
import Layout from "../Layout";
import { adminMenuItems } from "../../utils/adminMenuItems";
import { useAuth } from "../../contexts/AuthContext";
import {
  inventoryStore,
  type InventoryItem,
  type InventoryStatus,
  type StockMovement,
} from "../../utils/inventoryStore";
import { formatNumber } from "../../utils/formatNumber";
import { Card } from "../ui/card";
import { DateRangeFilter } from "../ui/date-range-filter";
import { SummaryCard } from "../ui/summary-card";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import { Label } from "../ui/label";
import { Badge } from "../ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../ui/select";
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
import { useClickOutsideClose } from "../../hooks/useClickOutsideClose";
import { ZoomSafeDropdown, ZoomSafeActionDropdown } from "../ui/zoom-safe-dropdown";
import { ReportExportDialog } from "../ui/report-export-dialog";
import type { ReportBlock, ReportSpec } from "../../utils/reportDocument";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from "recharts";

const CATEGORIES = [
  "Paper",
  "Ink",
  "Add-ons",
  "Vellum",
  "Sticker",
  "Photo paper",
  "Other",
];

// Print-material categories that carry a paper/material size (their stock shows
// up in the customer's paper size options). Price for Add-ons is the sell price.
const MATERIAL_CATEGORIES = ["Paper", "Vellum", "Sticker", "Photo paper"];

const UNIT_OPTIONS = ["ream", "piece", "box", "bottle", "pack", "roll"];

// Menu items + page title are configurable so the same full-featured inventory
// module can be served to both admin and staff (staff get identical access).
interface InventoryManagementProps {
  menuItems?: { label: string; path: string; icon: React.ReactNode }[];
  title?: string;
}

type StockDialogState =
  | { type: "in" | "out"; item: InventoryItem }
  | null;

// ─── Reports helpers ──────────────────────────────────────────────────────────
const REPORT_RANGES = [
  { id: "today", label: "Today" },
  { id: "this-week", label: "This Week" },
  { id: "this-month", label: "This Month" },
  { id: "last-month", label: "Last Month" },
  { id: "custom", label: "Custom Range" },
] as const;

function reportRange(id: string, customStart?: string, customEnd?: string) {
  const now = new Date();
  const y = now.getFullYear();
  const m = now.getMonth();
  let start: Date;
  let end: Date;
  let label: string;

  switch (id) {
    case "today":
      start = new Date(y, m, now.getDate());
      end = new Date(y, m, now.getDate(), 23, 59, 59, 999);
      label = now.toLocaleDateString("en-PH", { month: "short", day: "numeric", year: "numeric" });
      break;
    case "this-week": {
      const wStart = new Date(now);
      wStart.setDate(now.getDate() - now.getDay());
      start = new Date(wStart.getFullYear(), wStart.getMonth(), wStart.getDate());
      end = now;
      label = `${start.toLocaleDateString("en-PH", { month: "short", day: "numeric" })} – ${now.toLocaleDateString("en-PH", { month: "short", day: "numeric", year: "numeric" })}`;
      break;
    }
    case "last-month": {
      const lm = m === 0 ? 11 : m - 1;
      const ly = m === 0 ? y - 1 : y;
      start = new Date(ly, lm, 1);
      end = new Date(ly, lm + 1, 0, 23, 59, 59, 999);
      label = `${start.toLocaleDateString("en-PH", { month: "short", day: "numeric", year: "numeric" })} – ${end.toLocaleDateString("en-PH", { month: "short", day: "numeric", year: "numeric" })}`;
      break;
    }
    case "custom": {
      const s = customStart ? new Date(customStart) : new Date(y, m, 1);
      const e = customEnd ? new Date(customEnd + "T23:59:59") : now;
      start = s;
      end = e;
      label = `${start.toLocaleDateString("en-PH", { month: "short", day: "numeric", year: "numeric" })} – ${end.toLocaleDateString("en-PH", { month: "short", day: "numeric", year: "numeric" })}`;
      break;
    }
    default:
      start = new Date(y, m, 1);
      end = new Date(y, m + 1, 0, 23, 59, 59, 999);
      label = `${start.toLocaleDateString("en-PH", { month: "short", day: "numeric", year: "numeric" })} – ${end.toLocaleDateString("en-PH", { month: "short", day: "numeric", year: "numeric" })}`;
      break;
  }
  return { start, end, label };
}

function recentRangeStart(): Date {
  const now = new Date();
  const range = reportRange("this-month");
  return range.start;
}

function fmtQty(value: number): string {
  return formatNumber(value, value % 1 !== 0 ? 2 : 0);
}

function fmtMovementDate(iso: string): string {
  const d = new Date(iso);
  if (isNaN(d.getTime())) return "—";
  return d.toLocaleDateString("en-PH", { month: "short", day: "numeric", year: "numeric" }) +
    " · " + d.toLocaleTimeString("en-PH", { hour: "numeric", minute: "2-digit", hour12: true });
}

function fmtMovementDateOnly(iso: string): string {
  const d = new Date(iso);
  if (isNaN(d.getTime())) return "—";
  return d.toLocaleDateString("en-PH", { month: "short", day: "numeric", year: "numeric" });
}

function fmtMovementTime(iso: string): string {
  const d = new Date(iso);
  if (isNaN(d.getTime())) return "—";
  return d.toLocaleTimeString("en-PH", { hour: "numeric", minute: "2-digit", hour12: true });
}

// The word an export uses for an item's stock state. It comes from
// inventoryStore.getInventoryStatus — the same helper behind the Low Stock and
// Out of Stock summary cards and the overview status filter — so a downloaded
// row can never contradict the card that counted it.
const STOCK_STATUS_LABEL: Record<InventoryStatus, string> = {
  ok: "In Stock",
  low: "Low Stock",
  out: "Out of Stock",
};

// One Export menu for the whole Reports tab instead of an export button per
// card: seven datasets, each opening the same shared CSV/PDF chooser. Separating
// them keeps each file a single column set (a spreadsheet of only stock levels
// sums; one that mixes stock, movements and usage does not).
const EXPORT_DATASETS = [
  { value: "current-stock", label: "Current stock levels" },
  { value: "movement", label: "Stock movement by day" },
  { value: "usage", label: "Material usage" },
  { value: "stock-in", label: "Stock-in history" },
  { value: "stock-out", label: "Stock-out history" },
  { value: "alerts", label: "Inventory alerts" },
  { value: "full", label: "Entire report (all sections)" },
];

function ReportSection({ title, subtitle, children }: { title: string; subtitle?: string; children: React.ReactNode }) {
  return (
    <Card className="p-6 bg-white border border-slate-100 shadow-sm">
      <div className="mb-4">
        <h3 className="text-base font-bold text-slate-800">{title}</h3>
        {subtitle && <p className="text-xs text-slate-500 mt-0.5">{subtitle}</p>}
      </div>
      {children}
    </Card>
  );
}

function InventoryReports() {
  const [rangeId, setRangeId] = useState("this-month");
  const [customStart, setCustomStart] = useState("");
  const [customEnd, setCustomEnd] = useState("");
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);
  useClickOutsideClose(dropdownRef, dropdownOpen, () => setDropdownOpen(false));
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [itemFilter, setItemFilter] = useState("all");

  const [items, setItems] = useState<InventoryItem[]>(inventoryStore.getActiveItems());
  const [movements, setMovements] = useState<StockMovement[]>(inventoryStore.getMovements());

  useEffect(() => {
    const refresh = () => {
      setItems(inventoryStore.getActiveItems());
      setMovements(inventoryStore.getMovements());
    };
    refresh();
    const unsub = inventoryStore.subscribe(refresh);
    return unsub;
  }, []);

  const range = useMemo(
    () => reportRange(rangeId, customStart, customEnd),
    [rangeId, customStart, customEnd]
  );

  const inRange = (movement: StockMovement) => {
    const d = new Date(movement.createdAt);
    return d >= range.start && d <= range.end;
  };

  const categories = useMemo(() => {
    const set = new Set(items.map((i) => i.category).filter(Boolean));
    return ["all", ...Array.from(set)];
  }, [items]);

  const itemOptions = useMemo(() => {
    const filtered = categoryFilter === "all" ? items : items.filter((i) => i.category === categoryFilter);
    return filtered.map((i) => i.id);
  }, [items, categoryFilter]);

  // Scope movements by filters (category + item) and date range
  const itemById = (id: string) => items.find((i) => i.id === id);

  const scopedMovements = useMemo(() => {
    const filteredItems = itemFilter !== "all" ? [itemFilter] : itemOptions;
    if (categoryFilter === "all" && itemFilter === "all") {
      return movements.filter(inRange);
    }
    const union = new Set<string>();
    if (categoryFilter !== "all") {
      items.filter((i) => i.category === categoryFilter).forEach((i) => union.add(i.id));
    }
    if (itemFilter !== "all") union.add(itemFilter);
    // If only category filter, use all items of that category; if only item filter, that item
    const allowedIds = itemFilter !== "all" ? [itemFilter] : Array.from(union);
    return movements.filter((mv) => allowedIds.includes(mv.itemId) && inRange(mv));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [movements, range, categoryFilter, itemFilter, itemOptions]);

  const scopedIn = scopedMovements.filter((m) => m.type === "in");
  const scopedOut = scopedMovements.filter((m) => m.type === "out");

  const totalStockIn = scopedIn.reduce((s, m) => s + m.quantity, 0);
  const totalStockOut = scopedOut.reduce((s, m) => s + m.quantity, 0);

  const activeItems = items.filter((i) => !i.archived);
  const lowStockItems = activeItems.filter((i) => i.currentStock > 0 && i.currentStock <= i.minimumStock);
  const outOfStockItems = activeItems.filter((i) => i.currentStock === 0);

  // Most used materials (consumption by item, from scoped-out movements)
  const usageMap = useMemo(() => {
    const map = new Map<string, { name: string; qty: number }>();
    for (const mv of scopedOut) {
      const prev = map.get(mv.itemId) || { name: mv.itemName, qty: 0 };
      prev.qty += mv.quantity;
      map.set(mv.itemId, prev);
    }
    return [...map.entries()].map(([id, v]) => ({ id, ...v })).sort((a, b) => b.qty - a.qty);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scopedOut]);

  const totalUsage = usageMap.reduce((s, u) => s + u.qty, 0);

  // Stock movement aggregated per calendar day, oldest first. The day key is the
  // local midnight timestamp rather than the "Nov 2" label, so the series sorts
  // chronologically — sorting the labels as text put 1 Nov before 2 Oct and made
  // the chart read the wrong order across a month boundary.
  const movementDaily = useMemo(() => {
    const map = new Map<number, { time: number; label: string; in: number; out: number }>();
    for (const mv of scopedMovements) {
      const d = new Date(mv.createdAt);
      if (isNaN(d.getTime())) continue;
      const day = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
      const entry = map.get(day) || {
        time: day,
        label: d.toLocaleDateString("en-PH", { month: "short", day: "numeric" }),
        in: 0,
        out: 0,
      };
      if (mv.type === "in") entry.in += mv.quantity;
      else entry.out += mv.quantity;
      map.set(day, entry);
    }
    return [...map.values()].sort((a, b) => a.time - b.time);
  }, [scopedMovements]);

  // The chart stays on the most recent fortnight; the export uses all of them.
  const movementChart = useMemo(() => movementDaily.slice(-14), [movementDaily]);

  const currentReportItems = useMemo(() => {
    let list = activeItems;
    if (categoryFilter !== "all") list = list.filter((i) => i.category === categoryFilter);
    if (itemFilter !== "all") list = list.filter((i) => i.id === itemFilter);
    return list;
  }, [activeItems, categoryFilter, itemFilter]);

  const alerts = [...outOfStockItems, ...lowStockItems];

  const { user } = useAuth();
  const [exportDataset, setExportDataset] = useState<string | null>(null);

  // Every dataset the tab shows, as a report spec. Each one reads the FULL
  // array behind its card — currentReportItems, scopedIn/scopedOut, usageMap,
  // alerts, movementDaily — never the .slice() the page caps to, so a download
  // holds the whole period rather than only the first eight rows on screen.
  const reportSpecs = useMemo<Record<string, ReportSpec>>(() => {
    const filterNames = [
      { label: "Period", value: range.label },
      {
        label: "Category",
        value: categoryFilter === "all" ? "All categories" : categoryFilter,
      },
      {
        label: "Item",
        value:
          itemFilter === "all"
            ? "All items"
            : items.find((i) => i.id === itemFilter)?.name || itemFilter,
      },
    ];

    const stockBlock: ReportBlock = {
      kind: "table",
      title: "Current Stock Levels",
      subtitle:
        "Pieces in Stock converts each item through its pieces-per-unit (one ream = 500 sheets).",
      columns: ["Item", "Category", "Unit", "Current Stock", "Pieces in Stock", "Min Stock", "Status"],
      align: ["left", "left", "left", "right", "right", "right", "left"],
      unitLabel: "item",
      emptyMessage: "No inventory items match the current filters.",
      rows: currentReportItems.map((item) => [
        item.name,
        item.category,
        item.unit,
        item.currentStock,
        inventoryStore.getItemPieces(item),
        item.minimumStock,
        STOCK_STATUS_LABEL[inventoryStore.getInventoryStatus(item)],
      ]),
    };

    const movementBlock: ReportBlock = {
      kind: "table",
      title: "Stock Movement by Day",
      subtitle: "Stock In and Stock Out totals for each day in the period.",
      columns: ["Date", "Stock In", "Stock Out", "Net Change"],
      align: ["left", "right", "right", "right"],
      unitLabel: "day",
      emptyMessage: "No stock movement recorded for this period.",
      rows: movementDaily.map((day) => [
        new Date(day.time).toLocaleDateString("en-PH", {
          month: "short",
          day: "numeric",
          year: "numeric",
        }),
        day.in,
        day.out,
        day.in - day.out,
      ]),
    };

    const usageBlock: ReportBlock = {
      kind: "table",
      title: "Material Usage",
      subtitle: "Quantity consumed per item during the period, highest first.",
      columns: ["Item", "Unit", "Quantity Used", "Share of Usage (%)"],
      align: ["left", "left", "right", "right"],
      unitLabel: "material",
      emptyMessage: "No material usage recorded for this period.",
      rows: usageMap.map((u) => [
        u.name,
        itemById(u.id)?.unit || "units",
        u.qty,
        totalUsage > 0 ? Number(((u.qty / totalUsage) * 100).toFixed(1)) : 0,
      ]),
    };

    const movementRows = (list: StockMovement[]) =>
      list.map((m) => [
        fmtMovementDateOnly(m.createdAt),
        fmtMovementTime(m.createdAt),
        m.itemName,
        m.quantity,
        m.unit,
        m.reason || "",
        m.person || "",
      ]);

    const stockInBlock: ReportBlock = {
      kind: "table",
      title: "Stock-In History",
      subtitle: "Every item added during the period.",
      columns: ["Date", "Time", "Item", "Quantity", "Unit", "Reason", "Recorded By"],
      align: ["left", "left", "left", "right", "left", "left", "left"],
      unitLabel: "stock-in record",
      emptyMessage: "No stock-in records for this period.",
      rows: movementRows(scopedIn),
    };

    const stockOutBlock: ReportBlock = {
      kind: "table",
      title: "Stock-Out History",
      subtitle: "Every item removed or consumed during the period.",
      columns: ["Date", "Time", "Item", "Quantity", "Unit", "Reason", "Recorded By"],
      align: ["left", "left", "left", "right", "left", "left", "left"],
      unitLabel: "stock-out record",
      emptyMessage: "No stock-out records for this period.",
      rows: movementRows(scopedOut),
    };

    const alertBlock: ReportBlock = {
      kind: "table",
      title: "Inventory Alerts",
      subtitle: "Out of Stock and Low Stock items, counted the same way the summary cards count them.",
      columns: ["Item", "Category", "Unit", "Current Stock", "Min Stock", "Status"],
      align: ["left", "left", "left", "right", "right", "left"],
      unitLabel: "alert",
      emptyMessage: "All inventory levels are currently healthy.",
      rows: alerts.map((item) => [
        item.name,
        item.category,
        item.unit,
        item.currentStock,
        item.minimumStock,
        STOCK_STATUS_LABEL[inventoryStore.getInventoryStatus(item)],
      ]),
    };

    const summaryBlock: ReportBlock = {
      kind: "summary",
      title: "Period Summary",
      items: [
        { label: "Total Items", value: String(activeItems.length) },
        { label: "Low Stock", value: String(lowStockItems.length) },
        { label: "Out of Stock", value: String(outOfStockItems.length) },
        { label: "Stock In", value: fmtQty(totalStockIn) },
        { label: "Stock Out", value: fmtQty(totalStockOut) },
        { label: "Materials Used", value: String(usageMap.length) },
      ],
    };

    const fullCount =
      stockBlock.rows.length +
      movementBlock.rows.length +
      usageBlock.rows.length +
      stockInBlock.rows.length +
      stockOutBlock.rows.length +
      alertBlock.rows.length;

    const periodLabel = `Covering ${range.label}`;
    const preparedBy = user?.name;

    return {
      "current-stock": {
        title: "Inventory — Current Stock Levels",
        subtitle: periodLabel,
        filters: filterNames,
        blocks: [stockBlock],
        fileStem: "inventory-current-stock",
        unitLabel: "item",
        rowCount: stockBlock.rows.length,
        preparedBy,
      },
      movement: {
        title: "Inventory — Stock Movement by Day",
        subtitle: periodLabel,
        filters: filterNames,
        blocks: [movementBlock],
        fileStem: "inventory-stock-movement",
        unitLabel: "day",
        rowCount: movementBlock.rows.length,
        preparedBy,
      },
      usage: {
        title: "Inventory — Material Usage",
        subtitle: periodLabel,
        filters: filterNames,
        blocks: [usageBlock],
        fileStem: "inventory-material-usage",
        unitLabel: "material",
        rowCount: usageBlock.rows.length,
        preparedBy,
      },
      "stock-in": {
        title: "Inventory — Stock-In History",
        subtitle: periodLabel,
        filters: filterNames,
        blocks: [stockInBlock],
        fileStem: "inventory-stock-in",
        unitLabel: "stock-in record",
        rowCount: stockInBlock.rows.length,
        preparedBy,
      },
      "stock-out": {
        title: "Inventory — Stock-Out History",
        subtitle: periodLabel,
        filters: filterNames,
        blocks: [stockOutBlock],
        fileStem: "inventory-stock-out",
        unitLabel: "stock-out record",
        rowCount: stockOutBlock.rows.length,
        preparedBy,
      },
      alerts: {
        title: "Inventory — Alerts",
        subtitle: "Items below their minimum stock right now",
        filters: filterNames.slice(1),
        blocks: [alertBlock],
        fileStem: "inventory-alerts",
        unitLabel: "alert",
        rowCount: alertBlock.rows.length,
        preparedBy,
      },
      full: {
        title: "Inventory Report",
        subtitle: periodLabel,
        filters: filterNames,
        blocks: [
          summaryBlock,
          stockBlock,
          movementBlock,
          usageBlock,
          stockInBlock,
          stockOutBlock,
          alertBlock,
        ],
        fileStem: "inventory-full-report",
        unitLabel: "row",
        rowCount: fullCount,
        preparedBy,
      },
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    range,
    categoryFilter,
    itemFilter,
    items,
    currentReportItems,
    movementDaily,
    usageMap,
    totalUsage,
    scopedIn,
    scopedOut,
    alerts,
    activeItems,
    lowStockItems,
    outOfStockItems,
    totalStockIn,
    totalStockOut,
    user?.name,
  ]);

  return (
    <div className="space-y-6">
      {/* Report Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Inventory Reports</h2>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {categoryFilter !== "all" && (
            <ZoomSafeDropdown
              label="Category filter"
              value={categoryFilter}
              onChange={setCategoryFilter}
              placeholder="All Categories"
              className="min-w-[140px]"
              options={categories.map((c) => ({ value: c, label: c === "all" ? "All Categories" : c }))}
            />
          )}
          <div className="relative" ref={dropdownRef}>
            <button
              onClick={() => setDropdownOpen(!dropdownOpen)}
              className="flex items-center gap-2 px-4 py-2 bg-white border border-slate-200 rounded-lg text-sm font-medium text-slate-700 hover:border-[#2F6FD6] transition-colors shadow-sm"
            >
              <Calendar className="w-4 h-4 text-[#2F6FD6]" />
              <span>{REPORT_RANGES.find((r) => r.id === rangeId)?.label}</span>
              <ChevronDown className={`w-4 h-4 text-slate-500 transition-transform ${dropdownOpen ? "rotate-180" : ""}`} />
            </button>
            {dropdownOpen && (
              <div className="absolute right-0 top-full mt-1 w-60 bg-white border border-slate-200 rounded-lg shadow-lg z-50 py-1">
                {REPORT_RANGES.map((r) => (
                  <button
                    key={r.id}
                    onClick={() => { setRangeId(r.id); if (r.id !== "custom") setDropdownOpen(false); }}
                    className={`w-full text-left px-4 py-2 text-sm transition-colors ${rangeId === r.id ? "bg-blue-50 text-[#2F6FD6] font-semibold" : "text-slate-700 hover:bg-slate-50"}`}
                  >
                    {r.label}
                  </button>
                ))}
                {rangeId === "custom" && (
                  <div className="px-4 py-3 border-t border-slate-100 space-y-2">
                    <DateRangeFilter
                      value={{ from: customStart, to: customEnd }}
                      onChange={(next) => {
                        setCustomStart(next.from);
                        setCustomEnd(next.to);
                      }}
                      fromLabel="From"
                      toLabel="To"
                      compact
                    />
                    <Button variant="primary" size="sm" onClick={() => setDropdownOpen(false)} className="w-full">Apply</Button>
                  </div>
                )}
              </div>
            )}
          </div>
          <ZoomSafeDropdown
            label="Category filter"
            value={categoryFilter}
            onChange={(v) => { setCategoryFilter(v); if (v === "all") setItemFilter("all"); }}
            placeholder="All Categories"
            className="min-w-[150px]"
            options={categories.map((c) => ({ value: c, label: c === "all" ? "All Categories" : c }))}
          />
          <ZoomSafeDropdown
            label="Item filter"
            value={itemFilter}
            onChange={setItemFilter}
            placeholder="All Items"
            className="min-w-[160px]"
            options={[
              { value: "all", label: "All Items" },
              ...(categoryFilter === "all" ? items : items.filter((i) => i.category === categoryFilter)).map((i) => ({ value: i.id, label: i.name })),
            ]}
          />
          <ZoomSafeActionDropdown
            label="Export report"
            placeholder="Export"
            icon={<Download className="w-4 h-4 text-[#2F6FD6]" />}
            options={EXPORT_DATASETS}
            onSelect={(v) => setExportDataset(v)}
            className="min-w-[170px]"
          />
        </div>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-2 @min-[1000px]:grid-cols-5 gap-3 sm:gap-4">
        <SummaryCard icon={Boxes} label="Total Items" value={activeItems.length} iconBg="bg-blue-100" iconColor="text-[#2F6FD6]" />
        <SummaryCard icon={AlertTriangle} label="Low Stock" value={lowStockItems.length} iconBg="bg-amber-100" iconColor="text-amber-600" valueColor="text-amber-600" />
        <SummaryCard icon={PackageMinus} label="Out of Stock" value={outOfStockItems.length} iconBg="bg-red-100" iconColor="text-red-600" valueColor="text-red-600" />
        <SummaryCard icon={ArrowDownToLine} label="Stock In" value={fmtQty(totalStockIn)} iconBg="bg-green-100" iconColor="text-green-600" valueColor="text-green-600" />
        <SummaryCard icon={ArrowUpFromLine} label="Stock Out" value={fmtQty(totalStockOut)} iconBg="bg-blue-100" iconColor="text-[#2F6FD6]" valueColor="text-[#2F6FD6]" />
      </div>

      {/* Most Used Materials + Stock Movement */}
      <div className="grid grid-cols-1 @min-[820px]:grid-cols-2 gap-6">
        <ReportSection title="Most Used Materials" subtitle="Consumption during the selected period">
          {usageMap.length === 0 ? (
            <div className="flex flex-col items-center py-10 text-slate-500">
              <TrendingUp className="w-8 h-8 mb-2 text-slate-300" />
              <p className="text-sm font-medium text-slate-500">No material usage recorded for this period.</p>
            </div>
          ) : (
            <div className="space-y-3">
              {usageMap.slice(0, 8).map((u, i) => {
                const pct = totalUsage > 0 ? (u.qty / totalUsage) * 100 : 0;
                const item = itemById(u.id);
                return (
                  <div key={u.id} className="flex items-center gap-3">
                    <div className="w-7 h-7 rounded-full bg-blue-50 flex items-center justify-center shrink-0">
                      <span className="text-sm font-bold text-[#2F6FD6]">{i + 1}</span>
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-semibold text-slate-800 truncate">{u.name}</p>
                      <p className="text-xs text-slate-500">{fmtQty(u.qty)} {item?.unit || "units"}</p>
                    </div>
                    <p className="text-sm font-bold text-slate-900 shrink-0">{pct.toFixed(0)}%</p>
                  </div>
                );
              })}
            </div>
          )}
        </ReportSection>

        <ReportSection title="Stock Movement" subtitle="Stock In vs Stock Out over time">
          {movementChart.length === 0 ? (
            <div className="flex flex-col items-center py-10 text-slate-500">
              <BarChart3 className="w-8 h-8 mb-2 text-slate-300" />
              <p className="text-sm font-medium text-slate-500">No stock movement data for this period.</p>
            </div>
          ) : (
            <ResponsiveContainer width="100%" height={240}>
              <BarChart data={movementChart} margin={{ top: 5, right: 5, left: -10, bottom: 0 }}>
                <CartesianGrid strokeDasharray="4 4" vertical={false} stroke="#f1f5f9" />
                <XAxis dataKey="label" axisLine={false} tickLine={false} tick={{ fill: "#94a3b8", fontSize: 10, fontWeight: 600 }} />
                <YAxis axisLine={false} tickLine={false} tick={{ fill: "#94a3b8", fontSize: 10 }} allowDecimals={false} />
                <Tooltip contentStyle={{ borderRadius: 8, border: "1px solid #e2e8f0" }} />
                <Bar dataKey="in" name="Stock In" fill="#22c55e" radius={[4, 4, 0, 0]} isAnimationActive={false} />
                <Bar dataKey="out" name="Stock Out" fill="#2F6FD6" radius={[4, 4, 0, 0]} isAnimationActive={false} />
              </BarChart>
            </ResponsiveContainer>
          )}
          <div className="flex items-center gap-5 mt-2 text-xs text-slate-500">
            <span className="inline-flex items-center gap-1.5"><span className="w-3 h-3 rounded-sm bg-green-500 inline-block" /> Stock In</span>
            <span className="inline-flex items-center gap-1.5"><span className="w-3 h-3 rounded-sm bg-[#2F6FD6] inline-block" /> Stock Out</span>
          </div>
        </ReportSection>
      </div>

      {/* Inventory Alerts */}
      <ReportSection title="Inventory Alerts" subtitle="Items that require attention">
        {alerts.length === 0 ? (
          <div className="flex items-center gap-3 p-4 bg-green-50 rounded-xl border border-green-100">
            <CheckCircle className="w-5 h-5 text-green-600" />
            <p className="text-sm font-medium text-green-700">All inventory levels are currently healthy.</p>
          </div>
        ) : (
          <div className="space-y-2">
            {alerts.slice(0, 8).map((item) => {
              const isOut = item.currentStock <= 0;
              return (
                <div key={item.id} className="flex items-center justify-between p-3 rounded-lg bg-slate-50">
                  <div className="flex items-center gap-3 min-w-0">
                    <AlertTriangle className={`w-4 h-4 shrink-0 ${isOut ? "text-red-500" : "text-amber-500"}`} />
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-800 truncate">{item.name}</p>
                      <p className="text-xs text-slate-500">
                        {fmtQty(item.currentStock)} {item.unit}(s) remaining · Min: {fmtQty(item.minimumStock)} {item.unit}(s)
                      </p>
                    </div>
                  </div>
                  <span className={`text-xs font-bold px-2 py-0.5 rounded-full shrink-0 ml-2 ${isOut ? "bg-red-100 text-red-600" : "bg-amber-100 text-amber-700"}`}>
                    {isOut ? "Out of Stock" : item.currentStock <= item.minimumStock ? "Critical" : "Low Stock"}
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </ReportSection>

      {/* Histories */}
      <div className="grid grid-cols-1 @min-[820px]:grid-cols-2 gap-6">
        <ReportSection title="Stock-In History" subtitle="Items added during the selected period">
          {scopedIn.length === 0 ? (
            <p className="py-8 text-center text-sm text-slate-500">No stock-in records for this period.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-100 bg-slate-50/60 text-left">
                    <th className="px-4 py-2.5 text-xs font-bold text-slate-500 uppercase">Date</th>
                    <th className="px-4 py-2.5 text-xs font-bold text-slate-500 uppercase">Item</th>
                    <th className="px-4 py-2.5 text-xs font-bold text-slate-500 uppercase text-right">Qty</th>
                    <th className="px-4 py-2.5 text-xs font-bold text-slate-500 uppercase">Reason</th>
                  </tr>
                </thead>
                <tbody>
                  {scopedIn.slice(0, 20).map((m) => (
                    <tr key={m.id} className="border-b border-slate-50 hover:bg-slate-50/50">
                      <td className="px-4 py-2.5 text-slate-500 whitespace-nowrap">{fmtMovementDateOnly(m.createdAt)}</td>
                      <td className="px-4 py-2.5 font-medium text-slate-800">{m.itemName}</td>
                      <td className="px-4 py-2.5 text-right text-green-600 font-semibold whitespace-nowrap">+{fmtQty(m.quantity)} {m.unit}</td>
                      <td className="px-4 py-2.5 text-slate-500">{m.reason || m.person || "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </ReportSection>

        <ReportSection title="Stock-Out History" subtitle="Items removed/consumed during the selected period">
          {scopedOut.length === 0 ? (
            <p className="py-8 text-center text-sm text-slate-500">No stock-out records for this period.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-100 bg-slate-50/60 text-left">
                    <th className="px-4 py-2.5 text-xs font-bold text-slate-500 uppercase">Date</th>
                    <th className="px-4 py-2.5 text-xs font-bold text-slate-500 uppercase">Item</th>
                    <th className="px-4 py-2.5 text-xs font-bold text-slate-500 uppercase text-right">Qty</th>
                    <th className="px-4 py-2.5 text-xs font-bold text-slate-500 uppercase">Reason</th>
                  </tr>
                </thead>
                <tbody>
                  {scopedOut.slice(0, 20).map((m) => (
                    <tr key={m.id} className="border-b border-slate-50 hover:bg-slate-50/50">
                      <td className="px-4 py-2.5 text-slate-500 whitespace-nowrap">{fmtMovementDateOnly(m.createdAt)}</td>
                      <td className="px-4 py-2.5 font-medium text-slate-800">{m.itemName}</td>
                      <td className="px-4 py-2.5 text-right text-[#2F6FD6] font-semibold whitespace-nowrap">-{fmtQty(m.quantity)} {m.unit}</td>
                      <td className="px-4 py-2.5 text-slate-500">{m.reason || m.person || "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </ReportSection>
      </div>

      {/* Current Inventory Report */}
      <ReportSection title="Current Inventory Report">
        {currentReportItems.length === 0 ? (
          <p className="py-8 text-center text-sm text-slate-500">No inventory items match the current filters.</p>
) : (
            <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50/60 text-left">
                  <th className="px-4 py-2.5 text-xs font-bold text-slate-500 uppercase">Item</th>
                  <th className="px-4 py-2.5 text-xs font-bold text-slate-500 uppercase">Category</th>
                  <th className="px-4 py-2.5 text-xs font-bold text-slate-500 uppercase">Unit</th>
                  <th className="px-4 py-2.5 text-xs font-bold text-slate-500 uppercase text-right">Current Stock</th>
                  <th className="px-4 py-2.5 text-xs font-bold text-slate-500 uppercase text-right">Min Stock</th>
                  <th className="px-4 py-2.5 text-xs font-bold text-slate-500 uppercase">Status</th>
                </tr>
              </thead>
              <tbody>
                {currentReportItems.map((item) => {
                  const isOut = item.currentStock <= 0;
                  const isLow = item.currentStock > 0 && item.currentStock <= item.minimumStock;
                  return (
                    <tr key={item.id} className="border-b border-slate-50 hover:bg-slate-50/50">
                      <td className="px-4 py-2.5 font-medium text-slate-800">{item.name}</td>
                      <td className="px-4 py-2.5 text-slate-500">{item.category}</td>
                      <td className="px-4 py-2.5 text-slate-500 capitalize">{item.unit}</td>
                      <td className="px-4 py-2.5 text-right font-bold text-slate-900">
                        {fmtQty(item.currentStock)}
                        {item.category === "Paper" && (
                          <span className="ml-1 text-[10px] font-medium text-slate-500">
                            ({formatNumber(inventoryStore.getItemPieces(item), 0)} pcs)
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-2.5 text-right text-slate-500">{fmtQty(item.minimumStock)}</td>
                      <td className="px-4 py-2.5">
                        {isOut && <span className="text-[10px] font-bold text-red-600 bg-red-50 px-2 py-0.5 rounded-full">Out of Stock</span>}
                        {isLow && <span className="text-[10px] font-bold text-amber-600 bg-amber-50 px-2 py-0.5 rounded-full">Low Stock</span>}
                        {!isOut && !isLow && <span className="text-[10px] font-bold text-green-600 bg-green-50 px-2 py-0.5 rounded-full">In Stock</span>}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </ReportSection>

      <ReportExportDialog
        open={exportDataset !== null}
        onOpenChange={(open) => {
          if (!open) setExportDataset(null);
        }}
        spec={exportDataset ? reportSpecs[exportDataset] ?? null : null}
      />
    </div>
  );
}

// Loading placeholder for the inventory table: the real seven-column header
// (Item, Category, Unit, Stock, Min Stock, Status, Actions), rows shaped like
// the real ones, and the pagination strip.
function InventoryTableSkeleton() {
  const headers = ["w-16", "w-20", "w-12", "w-14", "w-20", "w-16", "w-16"];
  return (
    <div role="status" aria-live="polite" aria-busy="true" aria-label="Loading inventory">
      <span className="sr-only">Loading inventory…</span>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-slate-100 bg-slate-50/60 text-left">
              {headers.map((w, i) => (
                <th key={i} className={`px-5 py-3 ${i === 6 ? "text-right" : ""}`}>
                  <Skeleton className={`inline-block h-3 ${w} rounded-full`} />
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {Array.from({ length: 8 }).map((_, row) => (
              <tr key={row} className="border-b border-slate-50">
                <td className="px-5 py-3">
                  <div className="space-y-1.5">
                    <Skeleton className="h-3.5 w-32 rounded-full" />
                    <Skeleton className="h-3 w-20 rounded-full" />
                  </div>
                </td>
                <td className="px-5 py-3"><Skeleton className="h-5 w-16 rounded-full" /></td>
                <td className="px-5 py-3"><Skeleton className="h-3.5 w-12 rounded-full" /></td>
                <td className="px-5 py-3"><Skeleton className="h-4 w-16 rounded-full" /></td>
                <td className="px-5 py-3"><Skeleton className="h-3.5 w-10 rounded-full" /></td>
                <td className="px-5 py-3"><Skeleton className="h-5 w-16 rounded-full" /></td>
                <td className="px-5 py-3">
                  <div className="flex items-center justify-end gap-1">
                    {Array.from({ length: 4 }).map((__, i) => (
                      <Skeleton key={i} className="h-8 w-8 rounded-lg" />
                    ))}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="flex items-center justify-between gap-3 px-5 py-4 border-t border-slate-100">
        <Skeleton className="h-3.5 w-36 rounded-full" />
      </div>
    </div>
  );
}

export default function InventoryManagement({
  menuItems = adminMenuItems,
  title = "Inventory Management",
}: InventoryManagementProps) {
  const { user } = useAuth();
  const [view, setView] = useState<"overview" | "reports">("overview");
  const [items, setItems] = useState<InventoryItem[]>([]);
  const [showArchived, setShowArchived] = useState(false);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<InventoryStatus | "all">("all");
  const [categoryFilter, setCategoryFilter] = useState("all");

  // Table pagination
  const PAGE_SIZE = 8;
  const [page, setPage] = useState(1);

  const [showAddDialog, setShowAddDialog] = useState(false);
  const [editItem, setEditItem] = useState<InventoryItem | null>(null);
  const [stockDialog, setStockDialog] = useState<StockDialogState>(null);
  const [confirmType, setConfirmType] = useState<
    "save" | "stockIn" | "stockOut" | "archive" | "restore" | null
  >(null);
  const [archiveTarget, setArchiveTarget] = useState<InventoryItem | null>(null);

  // Add / edit form state
  const [form, setForm] = useState<any>({
    name: "",
    category: "Paper" as any,
    brand: "",
    unit: "ream",
    currentStock: 0,
    minimumStock: 0,
    paperSize: "",
    pcsPerUnit: 500,
    price: 0,
  });

  // Stock dialog state
  const [stockQty, setStockQty] = useState<number>(1);
  const [stockNote, setStockNote] = useState("");

  const loadItems = () => {
    setItems(
      showArchived
        ? inventoryStore.getArchivedItems()
        : inventoryStore.getActiveItems(),
    );
  };

  useEffect(() => {
    loadItems();
    const unsubscribe = inventoryStore.subscribe(loadItems);
    return unsubscribe;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [showArchived]);

  const lowStockCount = inventoryStore.getLowStockItems().length;
  const paperItems = inventoryStore.getPaperItems();
  const papersLeftReams = paperItems.reduce(
    (sum, item) => sum + item.currentStock,
    0,
  );
  const papersLeftPieces = paperItems.reduce(
    (sum, item) => sum + inventoryStore.getItemPieces(item),
    0,
  );

  const hydrating = useHydrating();

  // Categories come from what is actually on the shelf (archived or active), in
  // the shop's own order, so the filter never offers an empty option.
  const categoryOptions = useMemo(() => {
    const present = new Set(items.map((item) => item.category).filter(Boolean));
    const known = CATEGORIES.filter((category) => present.has(category));
    const extra = [...present]
      .filter((category) => !CATEGORIES.includes(category))
      .sort((a, b) => a.localeCompare(b));
    return ["all", ...known, ...extra];
  }, [items]);

  const statusCounts = useMemo(() => {
    const counts = { out: 0, low: 0, ok: 0 };
    for (const item of items) counts[inventoryStore.getInventoryStatus(item)] += 1;
    return counts;
  }, [items]);

  const filtersActive =
    search.trim() !== "" || statusFilter !== "all" || categoryFilter !== "all";

  const clearFilters = () => {
    setSearch("");
    setStatusFilter("all");
    setCategoryFilter("all");
  };

  const filteredItems = items.filter((item) => {
    if (categoryFilter !== "all" && item.category !== categoryFilter) return false;
    if (statusFilter !== "all" && inventoryStore.getInventoryStatus(item) !== statusFilter) {
      return false;
    }
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      item.name.toLowerCase().includes(q) ||
      (item.brand || "").toLowerCase().includes(q)
    );
  });


  // Pagination derived values
  const pageCount = Math.max(1, Math.ceil(filteredItems.length / PAGE_SIZE));
  const pageItems = filteredItems.slice(
    (page - 1) * PAGE_SIZE,
    page * PAGE_SIZE,
  );

  // Jump back to page 1 when the result set changes (search / filters / source)
  useEffect(() => {
    setPage(1);
  }, [search, statusFilter, categoryFilter, showArchived, filteredItems.length]);

  const openAdd = () => {
    setForm({
      name: "",
      category: "Paper",
      brand: "",
      unit: "ream",
      currentStock: 0,
      minimumStock: 0,
      paperSize: "",
      price: 0,
    });
    setShowAddDialog(true);
  };

  const openEdit = (item: InventoryItem) => {
    setForm({
      name: item.name,
      category: item.category,
      brand: item.brand || "",
      unit: item.unit,
      currentStock: item.currentStock,
      minimumStock: item.minimumStock,
      paperSize: item.paperSize || "",
      price: item.price || 0,
    });
    setEditItem(item);
  };

  const openStock = (type: "in" | "out", item: InventoryItem) => {
    setStockQty(1);
    setStockNote("");
    setStockDialog({ type, item });
  };

  const saveItem = async () => {
    if (!form.name.trim()) {
      toast.error("Item name is required.");
      return;
    }
    const currentStock = Math.max(0, Number(form.currentStock) || 0);
    const minimumStock = Math.max(0, Number(form.minimumStock) || 0);
    const price =
      form.category === "Add-ons" ? Math.max(0, Number(form.price) || 0) : 0;
    const paperSize = MATERIAL_CATEGORIES.includes(form.category)
      ? form.paperSize.trim()
      : "";
    const pcsPerUnit =
      form.category === "Paper"
        ? form.unit === "ream"
          ? 500
          : editItem?.pcsPerUnit || 1
        : undefined;

    if (editItem) {
      inventoryStore.updateItem(editItem.id, {
        name: form.name.trim(),
        category: form.category,
        brand: form.brand.trim(),
        unit: form.unit || "piece",
        currentStock,
        minimumStock,
        price,
        paperSize,
        pcsPerUnit,
      });
      toast.success("Item updated successfully.");
    } else {
      // addItem is async — the store applies locally, inserts to Supabase and
      // adopts the server-assigned id. Callers with aliases (down-payment type)
      // pass an explicit id; otherwise the store mints one.
      await inventoryStore.addItem({
        name: form.name.trim(),
        category: form.category,
        brand: form.brand.trim(),
        unit: form.unit || "piece",
        currentStock,
        minimumStock,
        price,
        paperSize,
        pcsPerUnit,
      });
      toast.success("Item added to inventory.");
    }

    setShowAddDialog(false);
    setEditItem(null);
  };

  const submitStock = () => {
    if (!stockDialog) return;
    const { type, item } = stockDialog;
    const qty = Math.floor(Number(stockQty)) || 0;

    if (qty <= 0) {
      toast.error("Enter a quantity greater than zero.");
      return;
    }

    if (type === "in") {
      inventoryStore.stockIn(item.id, qty, {
        reason: stockNote.trim() || "Restock",
        person: user?.name,
      });
      toast.success(
        `Stocked in ${qty} ${item.unit}(s) to ${item.name}.`,
      );
    } else {
      const result = inventoryStore.stockOut(item.id, qty, {
        reason: stockNote.trim() || "Usage",
        person: user?.name,
      });
      if (result.success) {
        toast.success(`Stocked out ${qty} ${item.unit}(s) from ${item.name}.`);
      } else {
        toast.error(result.message);
      }
    }

    setStockDialog(null);
  };

  const toggleArchive = (item: InventoryItem) => {
    if (item.archived) {
      inventoryStore.unarchiveItem(item.id);
      toast.success(`${item.name} restored.`);
    } else {
      inventoryStore.archiveItem(item.id);
      toast.success(`${item.name} archived.`);
    }
  };

  const statusBadge = (item: InventoryItem) => {
    if (item.currentStock <= 0) {
      return <Badge variant="destructive">Out of Stock</Badge>;
    }
    if (item.currentStock <= item.minimumStock) {
      return (
        <span className="inline-flex items-center gap-1 rounded-md border border-amber-200 bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-800">
          <AlertTriangle className="w-3 h-3" /> Low Stock
        </span>
      );
    }
    return (
      <span className="inline-flex items-center rounded-md border border-green-200 bg-green-100 px-2 py-0.5 text-xs font-medium text-green-700">
        In Stock
      </span>
    );
  };

  const lowStockItems = inventoryStore.getLowStockItems();

  return (
    <Layout menuItems={menuItems} title={title || "Inventory Management"}>
      <div className="space-y-6">
        {/* Module Navigation */}
        <div className="border-b border-slate-200">
          <div className="flex gap-0 -mb-px">
            <button
              onClick={() => setView("overview")}
              className={`px-5 py-3 text-sm font-semibold border-b-2 transition-colors ${view === "overview" ? "border-[#2F6FD6] text-[#2F6FD6]" : "border-transparent text-slate-500 hover:text-slate-600"}`}
            >
              Inventory Overview
            </button>
            <button
              onClick={() => setView("reports")}
              className={`px-5 py-3 text-sm font-semibold border-b-2 transition-colors ${view === "reports" ? "border-[#2F6FD6] text-[#2F6FD6]" : "border-transparent text-slate-500 hover:text-slate-600"}`}
            >
              Reports
            </button>
          </div>
        </div>

        {view === "reports" && <InventoryReports />}

        {view === "overview" && (
        <>
        {/* Low Stock Banner */}
        {lowStockItems.length > 0 && (
          <div className="flex flex-col sm:flex-row sm:items-center gap-3 rounded-xl border border-amber-300 bg-amber-50 p-4">
            <div className="flex items-start gap-3 flex-1">
              <div className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-lg bg-amber-200 text-amber-700">
                <AlertTriangle className="h-5 w-5" />
              </div>
              <div>
                <p className="text-sm font-bold text-amber-900">
                  Low Stock Alert
                </p>
                <p className="text-xs text-amber-700">
                  {lowStockItems.length} item
                  {lowStockItems.length > 1 ? "s" : ""} at or below the minimum
                  reorder level. Consider restocking.
                </p>
              </div>
            </div>
            <div className="flex flex-wrap gap-2 sm:justify-end">
              {lowStockItems.slice(0, 4).map((item) => (
                <Badge
                  key={item.id}
                  className="bg-white text-amber-800 border border-amber-300"
                >
                  {item.name}: {item.currentStock} {item.unit}
                </Badge>
              ))}
              {lowStockItems.length > 4 && (
                <Badge className="bg-white text-amber-800 border border-amber-300">
                  +{lowStockItems.length - 4} more
                </Badge>
              )}
            </div>
          </div>
        )}

        {/* Summary Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 @min-[1000px]:grid-cols-4 gap-3 sm:gap-4">
          <SummaryCard
            icon={FileText}
            label="Papers Left"
            value={`${formatNumber(papersLeftPieces, 0)} pcs`}
            subtitle={`${formatNumber(papersLeftReams, 2)} reams`}
            iconBg="bg-blue-100"
            iconColor="text-[#2F6FD6]"
          />
          <SummaryCard
            icon={Boxes}
            label="Total Items"
            value={inventoryStore.getActiveItems().length}
            iconBg="bg-blue-100"
            iconColor="text-[#2F6FD6]"
          />
          <SummaryCard
            icon={AlertTriangle}
            label="Low Stock"
            value={lowStockCount}
            iconBg="bg-amber-100"
            iconColor="text-amber-600"
            valueColor="text-amber-600"
          />
          <SummaryCard
            icon={Inbox}
            label="Out of Stock"
            value={inventoryStore.getOutOfStockItems().length}
            iconBg="bg-red-100"
            iconColor="text-red-600"
            valueColor="text-red-600"
          />
        </div>

        {/* Toolbar */}
        <div className="flex flex-col sm:flex-row sm:items-center gap-3 sm:justify-between">
          <div className="flex w-full flex-col gap-2 sm:max-w-3xl sm:flex-row sm:flex-wrap sm:items-center">
            <div className="group relative w-full sm:min-w-[180px] sm:flex-1">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#98A2B3] transition-colors group-focus-within:text-[#2F6FD6]" />
              <Input
                aria-label="Search inventory items by name or brand"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search item or brand..."
                className="pl-10"
              />
            </div>
            <ZoomSafeDropdown
              label="Filter by stock status"
              value={statusFilter}
              onChange={(v) => setStatusFilter(v as InventoryStatus | "all")}
              applied={statusFilter !== "all"}
              className="w-full sm:w-[165px]"
              options={[
                { value: "all", label: "All statuses" },
                { value: "ok", label: `In stock (${statusCounts.ok})` },
                { value: "low", label: `Low stock (${statusCounts.low})` },
                { value: "out", label: `Out of stock (${statusCounts.out})` },
              ]}
            />
            <ZoomSafeDropdown
              label="Filter by category"
              value={categoryFilter}
              onChange={setCategoryFilter}
              applied={categoryFilter !== "all"}
              className="w-full sm:w-[165px]"
              options={categoryOptions.map((category) => ({
                value: category,
                label: category === "all" ? "All categories" : category,
              }))}
            />
            {filtersActive && (
              <button
                type="button"
                onClick={clearFilters}
                className="inline-flex h-9 items-center justify-center gap-1.5 rounded-[10px] border border-[#D5DCE6] bg-white px-3 text-xs font-semibold text-slate-600 transition-colors hover:border-[#B7C3D4] hover:text-slate-800"
              >
                <X className="h-3.5 w-3.5" /> Clear
              </button>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant={!showArchived ? "primary" : "outline"}
              onClick={() => setShowArchived(false)}
            >
              Active
            </Button>
            <Button
              type="button"
              variant={showArchived ? "primary" : "outline"}
              onClick={() => setShowArchived(true)}
            >
              Archived
            </Button>
            <Button
              variant="primary"
              onClick={openAdd}
            >
              <Plus className="h-4 w-4" /> Add Item
            </Button>
          </div>
        </div>

        {/* Items Table */}
        <Card className="bg-white border border-slate-100 shadow-sm overflow-hidden">
          {hydrating ? (
            // The local mirror paints first and the server rows replace it, so an
            // empty list is ambiguous. The skeleton claims the loading case and
            // leaves the empty state meaning what it says.
            <InventoryTableSkeleton />
          ) : filteredItems.length === 0 ? (
            <div className="p-10 text-center">
              <Boxes className="mx-auto h-10 w-10 text-gray-300" />
              <p className="mt-3 text-sm font-medium text-gray-600">
                {filtersActive
                  ? "No items match these filters."
                  : showArchived
                    ? "No archived items."
                    : "No inventory items yet. Add your first item."}
              </p>
              {filtersActive && (
                <button
                  type="button"
                  onClick={clearFilters}
                  className="mt-2 text-xs font-semibold text-[#2F6FD6] hover:underline"
                >
                  Clear filters
                </button>
              )}
            </div>
          ) : (
            <>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-100 bg-slate-50/60 text-left">
                    <th className="px-5 py-3 text-xs font-bold text-slate-500 uppercase">
                      Item
                    </th>
                    <th className="px-5 py-3 text-xs font-bold text-slate-500 uppercase">
                      Category
                    </th>
                    <th className="px-5 py-3 text-xs font-bold text-slate-500 uppercase">
                      Unit
                    </th>
                    <th className="px-5 py-3 text-xs font-bold text-slate-500 uppercase">
                      Stock
                    </th>
                    <th className="px-5 py-3 text-xs font-bold text-slate-500 uppercase">
                      Min Stock
                    </th>
                    <th className="px-5 py-3 text-xs font-bold text-slate-500 uppercase">
                      Status
                    </th>
                    <th className="px-5 py-3 text-xs font-bold text-slate-500 uppercase text-right">
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {pageItems.map((item) => (
                    <tr
                      key={item.id}
                      className="border-b border-slate-50 hover:bg-slate-50/50"
                    >
                      <td className="px-5 py-3">
                        <p className="font-semibold text-slate-800">
                          {item.name}
                        </p>
                        {item.brand && (
                          <p className="text-xs text-slate-500">{item.brand}</p>
                        )}
                      </td>
                      <td className="px-5 py-3">
                        <Badge variant="outline">{item.category}</Badge>
                      </td>
                      <td className="px-5 py-3 text-slate-600 capitalize">
                        {item.unit}
                      </td>
                      <td className="px-5 py-3">
                        {item.category === "Paper" && item.pcsPerUnit ? (
                          <>
                            <span className="font-bold text-slate-900">
                              {formatNumber(
                                inventoryStore.getItemPieces(item),
                                0,
                              )}
                            </span>
                            <span className="ml-1 text-xs text-slate-500">
                              pcs ({formatNumber(item.currentStock, 2)}{" "}
                              {item.unit}s)
                            </span>
                          </>
                        ) : (
                          <span className="font-bold text-slate-900">
                            {formatNumber(item.currentStock, 2)}
                          </span>
                        )}
                        {item.currentStock <= item.minimumStock && (
                          <span className="ml-1 text-amber-600">
                            <AlertTriangle className="inline h-3.5 w-3.5" />
                          </span>
                        )}
                      </td>
                      <td className="px-5 py-3 text-slate-500">
                        {item.minimumStock}
                      </td>
                      <td className="px-5 py-3">{statusBadge(item)}</td>
                      <td className="px-5 py-3">
                        <div className="flex items-center justify-end gap-1">
                          <Button
                            type="button"
                            variant="primary"
                            size="icon"
                            title="Stock In"
                            onClick={() => openStock("in", item)}
                          >
                            <PackagePlus className="h-4 w-4" />
                          </Button>
                          <Button
                            type="button"
                            variant="outline"
                            size="icon"
                            title="Stock Out"
                            onClick={() => openStock("out", item)}
                          >
                            <PackageMinus className="h-4 w-4" />
                          </Button>
                          <Button
                            type="button"
                            variant="outline"
                            size="icon"
                            title="Edit"
                            onClick={() => openEdit(item)}
                          >
                            <Pencil className="h-4 w-4" />
                          </Button>
                          <Button
                            type="button"
                            variant={item.archived ? "outline" : "destructive-outline"}
                            size="icon"
                            title={item.archived ? "Restore" : "Archive"}
                            onClick={() => { setArchiveTarget(item); setConfirmType(item.archived ? "restore" : "archive"); }}
                          >
                            {item.archived ? (
                              <RotateCcw className="h-4 w-4" />
                            ) : (
                              <Archive className="h-4 w-4" />
                            )}
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {/* Pagination */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-5 py-4 border-t border-slate-100">
              <p className="text-sm text-slate-500">
                Showing {filteredItems.length} item{filteredItems.length === 1 ? "" : "s"}
              </p>
              {pageCount > 1 && (
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    disabled={page === 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    className="h-9 px-3"
                  >
                    <ChevronLeft className="h-4 w-4" /> Previous
                  </Button>
                  <Button
                    type="button"
                    variant="primary"
                    size="icon"
                  >
                    {page}
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    disabled={page === pageCount}
                    onClick={() => setPage((p) => Math.min(pageCount, p + 1))}
                    className="h-9 px-3"
                  >
                    Next <ChevronRight className="h-4 w-4" />
                  </Button>
                </div>
              )}
            </div>
            </>
          )}
        </Card>
        </>
        )}
      </div>

      {/* Add / Edit Item Dialog */}
      <Dialog open={showAddDialog || editItem !== null} onOpenChange={(open) => { if (!open) { setShowAddDialog(false); setEditItem(null); } }}>
        <DialogContent className="max-w-lg bg-white">
          <DialogHeader>
            <DialogTitle className="text-xl font-bold text-slate-800">
              {editItem ? "Edit Item" : "Add New Item"}
            </DialogTitle>
            <DialogDescription>
              {editItem
                ? "Update the details of this inventory item."
                : "Add a new supply or consumable item."}
            </DialogDescription>
          </DialogHeader>
          <div className="mt-4 space-y-4">
            <div className="space-y-2">
              <Label className="text-sm font-medium">Item / Supply Name</Label>
              <Input
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="e.g. Bond Paper (A4)"
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label className="text-sm font-medium">Category</Label>
                <Select
                  value={form.category}
                  onValueChange={(value) => setForm({ ...form, category: value })}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {CATEGORIES.map((c) => (
                      <SelectItem key={c} value={c}>
                        {c}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label className="text-sm font-medium">Brand (optional)</Label>
                <Input
                  value={form.brand}
                  onChange={(e) => setForm({ ...form, brand: e.target.value })}
                  placeholder="e.g. Epson"
                />
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label className="text-sm font-medium">Unit</Label>
                <Select
                  value={form.unit}
                  onValueChange={(value) => setForm({ ...form, unit: value })}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {UNIT_OPTIONS.map((u) => (
                      <SelectItem key={u} value={u} className="capitalize">
                        {u}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              {MATERIAL_CATEGORIES.includes(form.category) ? (
                <div className="space-y-2">
                  <Label className="text-sm font-medium">Paper / Material Size</Label>
                  <Select
                    value={form.paperSize}
                    onValueChange={(value) => setForm({ ...form, paperSize: value })}
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Select size" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="a4">A4</SelectItem>
                      <SelectItem value="short">Short</SelectItem>
                      <SelectItem value="legal">Legal</SelectItem>
                      <SelectItem value="long">Long</SelectItem>
                      <SelectItem value="folio">Folio</SelectItem>
                      <SelectItem value="a3">A3</SelectItem>
                      <SelectItem value="2R">2R</SelectItem>
                      <SelectItem value="3R">3R</SelectItem>
                      <SelectItem value="4R">4R</SelectItem>
                      <SelectItem value="5R">5R</SelectItem>
                      <SelectItem value="6R">6R</SelectItem>
                      <SelectItem value="A4photo">A4 (Photo)</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              ) : form.category === "Add-ons" ? (
                <div className="space-y-2">
                  <Label className="text-sm font-medium">Sell Price (₱)</Label>
                <Input
                  type="text"
                  moneyOnly
                  value={String(form.price ?? '')}
                  onChange={(e) => setForm({ ...form, price: e.target.value })}
                  placeholder="0.00"
                />
                </div>
              ) : null}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label className="text-sm font-medium">Current Stock</Label>
                <Input
                  type="number"
                  integersOnly
                  min="0"
                  value={String(form.currentStock ?? '')}
                  onChange={(e) => setForm({ ...form, currentStock: e.target.value })}
                />
              </div>
              <div className="space-y-2">
                <Label className="text-sm font-medium">
                  Minimum Stock / Reorder Level
                </Label>
                <Input
                  type="number"
                  integersOnly
                  min="0"
                  value={String(form.minimumStock ?? '')}
                  onChange={(e) => setForm({ ...form, minimumStock: e.target.value })}
                />
              </div>
            </div>
          </div>
          <DialogFooter className="mt-6">
            <Button
              variant="outline"
              onClick={() => {
                setShowAddDialog(false);
                setEditItem(null);
              }}
            >
              Cancel
            </Button>
            <Button
              variant="primary"
              data-primary-action
              onClick={() => setConfirmType("save")}
            >
              {editItem ? "Save Changes" : "Add Item"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Save / Add Item Confirmation */}
      {confirmType === "save" && editItem && (
        <ConfirmationDialog
          open
          onOpenChange={() => setConfirmType(null)}
          onConfirm={saveItem}
          loadingText="Saving..."
          title="Save Changes?"
          description={`Save "${form.name.trim()}" with ${Math.max(0, Number(form.currentStock) || 0)} ${form.unit}(s) in stock?`}
          confirmLabel="Save Changes"
          cancelLabel="Go Back"
          destructive={false}
        />
      )}
      {confirmType === "save" && !editItem && (
        <ConfirmationDialog
          open
          onOpenChange={() => setConfirmType(null)}
          onConfirm={saveItem}
          loadingText="Adding..."
          title="Add Item?"
          description={`Add "${form.name.trim()}" with ${Math.max(0, Number(form.currentStock) || 0)} ${form.unit}(s) in stock?`}
          confirmLabel="Add Item"
          cancelLabel="Go Back"
          destructive={false}
        />
      )}

      {/* Stock In / Out Dialog */}
      <Dialog open={stockDialog !== null} onOpenChange={(open) => { if (!open) setStockDialog(null); }}>
        <DialogContent className="max-w-md bg-white">
          {stockDialog && (
            <>
              <DialogHeader>
                <DialogTitle className="text-xl font-bold text-slate-800">
                  {stockDialog.type === "in" ? "Stock In" : "Stock Out"} —{" "}
                  {stockDialog.item.name}
                </DialogTitle>
                <DialogDescription>
                  {stockDialog.type === "in" ? "Add stock." : "Deduct stock."}
                </DialogDescription>
              </DialogHeader>
          <div className="mt-4 space-y-4">
            <div className="rounded-lg bg-slate-50 p-3 text-sm">
              <p className="text-slate-600">
                Current stock:{" "}
                <span className="font-bold text-slate-900">
                  {stockDialog?.item.category === "Paper" &&
                  stockDialog?.item.pcsPerUnit
                    ? `${formatNumber(
                        inventoryStore.getItemPieces(stockDialog?.item),
                        0,
                      )} pcs (${formatNumber(
                        stockDialog?.item.currentStock,
                        2,
                      )} ${stockDialog?.item.unit}s)`
                    : `${formatNumber(
                        stockDialog?.item.currentStock,
                        2,
                      )} ${stockDialog?.item.unit}(s)`}
                </span>
              </p>
              <p className="text-slate-500">
                Minimum stock: {stockDialog?.item.minimumStock}{" "}
                {stockDialog?.item.unit}(s)
              </p>
            </div>
            <div className="space-y-2">
              <Label className="text-sm font-medium">
                Quantity to {stockDialog?.type === "in" ? "add" : "deduct"}
              </Label>
              <Input
                type="number"
                min="1"
                value={stockQty}
                onChange={(e) => setStockQty(Number(e.target.value))}
              />
            </div>
            <div className="space-y-2">
              <Label className="text-sm font-medium">Note (optional)</Label>
              <Input
                value={stockNote}
                onChange={(e) => setStockNote(e.target.value)}
                placeholder={
                  stockDialog?.type === "in"
                    ? "e.g. Restocked from supplier"
                    : "e.g. Used for customer order"
                }
              />
            </div>
          </div>
              <DialogFooter className="mt-6">
                <Button variant="outline" onClick={() => setStockDialog(null)}>
                  Cancel
                </Button>
                <Button
                  variant={stockDialog.type === "in" ? "primary" : "outline"}
                  data-primary-action
                  onClick={() => setConfirmType(stockDialog.type === "in" ? "stockIn" : "stockOut")}
                >
                  {stockDialog.type === "in" ? "Stock In" : "Stock Out"}
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>

      {/* Stock In Confirmation */}
      {confirmType === "stockIn" && stockDialog && (
        <ConfirmationDialog
          open
          onOpenChange={() => setConfirmType(null)}
          onConfirm={submitStock}
          loadingText="Stocking In..."
          title="Stock In Item?"
          description={`Add ${Math.floor(Number(stockQty)) || 0} ${stockDialog.item.unit}(s) to "${stockDialog.item.name}"?`}
          confirmLabel="Stock In"
          cancelLabel="Go Back"
          destructive={false}
        />
      )}
      {confirmType === "stockOut" && stockDialog && (
        <ConfirmationDialog
          open
          onOpenChange={() => setConfirmType(null)}
          onConfirm={submitStock}
          loadingText="Stocking Out..."
          title="Stock Out Item?"
          description={`Deduct ${Math.floor(Number(stockQty)) || 0} ${stockDialog.item.unit}(s) from "${stockDialog.item.name}"? This is logged as a stock-out.`}
          confirmLabel="Stock Out"
          cancelLabel="Go Back"
          destructive
        />
      )}

      {/* Archive / Restore Confirmation */}
      {confirmType === "archive" && archiveTarget && (
        <ConfirmationDialog
          open
          onOpenChange={() => { setConfirmType(null); setArchiveTarget(null); }}
          onConfirm={() => { toggleArchive(archiveTarget); setArchiveTarget(null); }}
          title="Archive Item?"
          description={`Archive "${archiveTarget.name}"? It leaves active inventory and stops counting toward orders.`}
          confirmLabel="Archive"
          cancelLabel="Keep Item"
          destructive
        />
      )}
      {confirmType === "restore" && archiveTarget && (
        <ConfirmationDialog
          open
          onOpenChange={() => { setConfirmType(null); setArchiveTarget(null); }}
          onConfirm={() => { toggleArchive(archiveTarget); setArchiveTarget(null); }}
          title="Restore Item?"
          description={`Restore "${archiveTarget.name}" to active inventory?`}
          confirmLabel="Restore"
          cancelLabel="Go Back"
          destructive={false}
        />
      )}
    </Layout>
  );
}
