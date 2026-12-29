import React, { useMemo, useState } from 'react';
import { Customer, Sale } from '../types';
import { Search, History, Printer, ChevronDown, ChevronUp, User, Package, X } from 'lucide-react';
import { roundSatang } from '../utils/calculations';
import { doesSaleMatchCustomer, findMatchedCustomer, normalizeText, WALK_IN_LABEL } from '../utils/customerMatch';

interface PurchaseHistoryViewProps {
  sales: Sale[];
  salesLoading: boolean;
  customers: Customer[];
  initialCustomerFilter: string;
  onChangeCustomerFilter: (customerId: string) => void;
  onOpenSaleReceipt: (sale: Sale) => void;
}

const formatCurrency = (amount: number): string =>
  amount.toLocaleString('th-TH', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const formatThaiDateTime = (iso?: string): string => {
  if (!iso) return '-';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('th-TH', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
};

const formatThaiDateShort = (iso?: string): string => {
  if (!iso) return '-';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('th-TH', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
};

export default function PurchaseHistoryView({
  sales,
  salesLoading,
  customers,
  initialCustomerFilter,
  onChangeCustomerFilter,
  onOpenSaleReceipt,
}: PurchaseHistoryViewProps) {
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'สำเร็จ' | 'ยกเลิก'>('all');
  const [expandedSaleIds, setExpandedSaleIds] = useState<string[]>([]);

  const selectedCustomer = useMemo(() => {
    if (!initialCustomerFilter || initialCustomerFilter === '__walkin__') return null;
    return customers.find((c) => c.id === initialCustomerFilter) || null;
  }, [customers, initialCustomerFilter]);

  const filteredSales = useMemo(() => {
    const q = normalizeText(searchQuery);
    return sales.filter((sale) => {
      if (statusFilter !== 'all' && sale.status !== statusFilter) {
        return false;
      }

      if (initialCustomerFilter === '__walkin__') {
        if (findMatchedCustomer(sale, customers)) return false;
      } else if (selectedCustomer) {
        if (!doesSaleMatchCustomer(sale, selectedCustomer)) return false;
      }

      if (!q) return true;

      const matchId = normalizeText(sale.id).includes(q);
      const matchCustomer = normalizeText(sale.customerName || WALK_IN_LABEL).includes(q);
      const matchPhone = normalizeText(sale.customerPhone).includes(q);
      const matchTax = normalizeText(sale.customerTaxId).includes(q);
      const matchItem = (sale.items || []).some((item) => normalizeText(item.name).includes(q));
      return matchId || matchCustomer || matchPhone || matchTax || matchItem;
    });
  }, [sales, statusFilter, initialCustomerFilter, selectedCustomer, customers, searchQuery]);

  const summary = useMemo(() => {
    const completed = filteredSales.filter((s) => s.status === 'สำเร็จ');
    let totalSpent = 0;
    let totalUnits = 0;
    let lastTimestamp = '';
    const productStats = new Map<string, { name: string; qty: number; spend: number; billCount: number }>();

    for (const sale of completed) {
      totalSpent = roundSatang(totalSpent + (Number(sale.total) || 0));
      if (!lastTimestamp) {
        lastTimestamp = sale.timestamp || '';
      }
      const seenInBill = new Set<string>();
      for (const item of sale.items || []) {
        const qty = Number(item.quantity) || 0;
        const subtotal = Number(item.subtotal) || roundSatang((Number(item.price) || 0) * qty);
        totalUnits += qty;
        const key = normalizeText(item.name) || item.productId || 'unknown';
        const prev = productStats.get(key);
        if (prev) {
          prev.qty += qty;
          prev.spend = roundSatang(prev.spend + subtotal);
          if (!seenInBill.has(key)) {
            prev.billCount += 1;
            seenInBill.add(key);
          }
        } else {
          productStats.set(key, {
            name: item.name || 'ไม่ระบุชื่อสินค้า',
            qty,
            spend: subtotal,
            billCount: 1,
          });
          seenInBill.add(key);
        }
      }
    }

    const topProducts = Array.from(productStats.values())
      .sort((a, b) => (b.qty !== a.qty ? b.qty - a.qty : b.spend - a.spend))
      .slice(0, 5);

    return {
      totalSpent,
      completedCount: completed.length,
      cancelledCount: filteredSales.length - completed.length,
      totalUnits,
      lastTimestamp,
      topProducts,
    };
  }, [filteredSales]);

  const toggleExpanded = (saleId: string) => {
    setExpandedSaleIds((prev) =>
      prev.includes(saleId) ? prev.filter((id) => id !== saleId) : [...prev, saleId]
    );
  };

  return (
    <div className="flex-1 overflow-y-auto bg-slate-50 p-4 md:p-6 xl:p-8">
      <div className="max-w-7xl mx-auto space-y-5">
        {/* Heading */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
          <div>
            <h2 className="text-2xl font-extrabold text-slate-900">ประวัติการซื้อ</h2>
            <p className="text-sm sm:text-base text-slate-600 mt-1 font-medium">
              ตรวจสอบรายการซื้อขายย้อนหลัง สรุปยอดซื้อสะสมรายลูกค้า และกดพิมพ์ซ้ำบิลได้ทันที
            </p>
          </div>
          {initialCustomerFilter && (
            <button
              type="button"
              onClick={() => onChangeCustomerFilter('')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 text-sm font-bold cursor-pointer transition-colors self-start sm:self-auto"
            >
              <X className="w-4 h-4" />
              <span>แสดงลูกค้าทั้งหมด</span>
            </button>
          )}
        </div>

        {/* Filter Bar */}
        <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-xs flex flex-col lg:flex-row gap-3">
          <div className="relative flex-1 min-w-0">
            <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="ค้นหาเลขที่บิล, ชื่อลูกค้า, เบอร์โทร, หรือชื่อสินค้า..."
              className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-200 text-sm sm:text-base text-slate-900 placeholder-slate-400 focus:border-slate-900 focus:ring-1 focus:ring-slate-900 outline-none transition-all"
            />
          </div>

          <div className="flex flex-col sm:flex-row gap-2.5 shrink-0">
            <select
              value={initialCustomerFilter}
              onChange={(e) => onChangeCustomerFilter(e.target.value)}
              className="px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white text-sm font-semibold text-slate-800 focus:border-slate-900 focus:ring-1 focus:ring-slate-900 outline-none cursor-pointer min-w-[200px]"
            >
              <option value="">ลูกค้าทั้งหมด ({customers.length} สมาชิก)</option>
              <option value="__walkin__">ลูกค้าทั่วไป (ไม่ได้ผูกสมาชิก)</option>
              {customers.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                  {c.phone ? ` (${c.phone})` : ''}
                </option>
              ))}
            </select>

            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl border border-slate-200 text-xs sm:text-sm font-bold">
              {(['all', 'สำเร็จ', 'ยกเลิก'] as const).map((status) => (
                <button
                  key={status}
                  type="button"
                  onClick={() => setStatusFilter(status)}
                  className={`px-3 py-1.5 rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                    statusFilter === status
                      ? 'bg-white text-slate-950 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {status === 'all' ? 'ทั้งหมด' : status}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Selected Customer Header Banner (clean, unboxed metadata) */}
        {selectedCustomer && (
          <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="flex items-start gap-3 min-w-0">
              <div className="w-10 h-10 rounded-xl bg-slate-900 text-white flex items-center justify-center shrink-0">
                <User className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <h3 className="text-lg font-extrabold text-slate-900 truncate">{selectedCustomer.name}</h3>
                <div className="text-xs sm:text-sm text-slate-600 flex items-center gap-x-2 gap-y-0.5 flex-wrap mt-0.5">
                  <span className="font-mono">{selectedCustomer.id}</span>
                  <span>·</span>
                  <span>โทร {selectedCustomer.phone || '-'}</span>
                  {selectedCustomer.taxId && (
                    <>
                      <span>·</span>
                      <span className="font-mono">เลขภาษี {selectedCustomer.taxId}</span>
                    </>
                  )}
                </div>
                {selectedCustomer.address && (
                  <p className="text-xs text-slate-500 mt-1 break-words">{selectedCustomer.address}</p>
                )}
              </div>
            </div>
          </div>
        )}

        {/* KPI Summary Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
          <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-xs">
            <div className="text-xs font-semibold text-slate-500">ยอดซื้อสะสม (สำเร็จ)</div>
            <div className="text-xl sm:text-2xl font-black text-slate-950 font-mono tabular-nums mt-1">
              ฿{formatCurrency(summary.totalSpent)}
            </div>
          </div>
          <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-xs">
            <div className="text-xs font-semibold text-slate-500">จำนวนบิลสำเร็จ</div>
            <div className="text-xl sm:text-2xl font-black text-slate-950 font-mono tabular-nums mt-1">
              {summary.completedCount.toLocaleString('th-TH')}
              <span className="text-sm font-bold text-slate-500 ml-1">บิล</span>
            </div>
            {summary.cancelledCount > 0 && (
              <div className="text-xs text-slate-500 mt-0.5 tabular-nums">
                ยกเลิก {summary.cancelledCount} บิล
              </div>
            )}
          </div>
          <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-xs">
            <div className="text-xs font-semibold text-slate-500">จำนวนสินค้ารวม</div>
            <div className="text-xl sm:text-2xl font-black text-slate-950 font-mono tabular-nums mt-1">
              {summary.totalUnits.toLocaleString('th-TH')}
              <span className="text-sm font-bold text-slate-500 ml-1">ชิ้น</span>
            </div>
          </div>
          <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-xs">
            <div className="text-xs font-semibold text-slate-500">ซื้อล่าสุด</div>
            <div className="text-base sm:text-lg font-extrabold text-slate-900 mt-1.5 leading-snug">
              {summary.lastTimestamp ? formatThaiDateShort(summary.lastTimestamp) : '-'}
            </div>
          </div>
        </div>

        {/* Top Bought Products */}
        {summary.topProducts.length > 0 && (
          <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 shadow-xs">
            <div className="flex items-center gap-2 mb-3">
              <Package className="w-4 h-4 text-slate-700" />
              <h3 className="text-sm sm:text-base font-extrabold text-slate-900">
                {selectedCustomer ? `สินค้าที่ ${selectedCustomer.name} ซื้อบ่อย` : 'สินค้าที่ซื้อบ่อยสูงสุด'}
              </h3>
            </div>
            <div className="divide-y divide-slate-100">
              {summary.topProducts.map((prod, idx) => (
                <div
                  key={`${prod.name}-${idx}`}
                  className="py-2.5 flex items-center justify-between gap-3 text-sm"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="w-6 text-center font-mono font-bold text-slate-400 shrink-0 tabular-nums">
                      {idx + 1}.
                    </span>
                    <div className="min-w-0">
                      <div className="font-bold text-slate-900 truncate">{prod.name}</div>
                      <div className="text-xs text-slate-500 tabular-nums">
                        ซื้อ {prod.billCount} บิล · รวม {prod.qty.toLocaleString('th-TH')} ชิ้น
                      </div>
                    </div>
                  </div>
                  <div className="font-mono font-bold text-slate-950 tabular-nums shrink-0 whitespace-nowrap">
                    ฿{formatCurrency(prod.spend)}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Sales History List */}
        <div className="bg-white border border-slate-200 rounded-2xl shadow-xs overflow-hidden">
          <div className="px-4 sm:px-5 py-3.5 border-b border-slate-100 bg-slate-50/70 flex items-center justify-between gap-2">
            <h3 className="text-sm sm:text-base font-extrabold text-slate-900">
              รายการบิลทั้งหมด
            </h3>
            <span className="text-xs sm:text-sm font-bold text-slate-600 tabular-nums">
              {filteredSales.length.toLocaleString('th-TH')} รายการ
            </span>
          </div>

          {salesLoading ? (
            <div className="p-12 text-center">
              <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-slate-900 mx-auto"></div>
              <p className="text-sm text-slate-500 mt-3 font-semibold">กำลังโหลดประวัติการซื้อ...</p>
            </div>
          ) : filteredSales.length === 0 ? (
            <div className="p-14 text-center flex flex-col items-center">
              <History className="w-11 h-11 text-slate-300 stroke-[1.5] mb-3" />
              <p className="text-base font-bold text-slate-700">ไม่พบประวัติการซื้อ</p>
              <p className="text-sm text-slate-500 mt-1">ลองเปลี่ยนคำค้นหา ชื่อลูกค้า หรือสถานะบิล</p>
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {filteredSales.map((sale) => {
                const isExpanded = expandedSaleIds.includes(sale.id);
                const itemCount = (sale.items || []).length;
                const qtyCount = (sale.items || []).reduce((sum, item) => sum + (Number(item.quantity) || 0), 0);

                return (
                  <div key={sale.id} className="transition-colors">
                    <div className="px-4 sm:px-5 py-3.5 flex flex-col md:flex-row md:items-center justify-between gap-3 hover:bg-slate-50/70">
                      <button
                        type="button"
                        onClick={() => toggleExpanded(sale.id)}
                        className="flex-1 min-w-0 text-left cursor-pointer flex flex-col gap-1"
                      >
                        <div className="flex items-center gap-x-2 gap-y-0.5 flex-wrap">
                          <span className="font-mono font-black text-slate-950 text-sm sm:text-base tabular-nums">
                            #{sale.id}
                          </span>
                          <span className="text-slate-300">·</span>
                          <span className="font-bold text-slate-900 text-sm sm:text-base truncate">
                            {sale.customerName || WALK_IN_LABEL}
                          </span>
                          <span className="text-slate-300">·</span>
                          <span
                            className={`text-xs font-bold ${
                              sale.status === 'สำเร็จ' ? 'text-emerald-700' : 'text-red-600'
                            }`}
                          >
                            {sale.status}
                          </span>
                        </div>
                        <div className="text-xs sm:text-sm text-slate-500 flex items-center gap-x-2 gap-y-0.5 flex-wrap tabular-nums">
                          <span>{formatThaiDateTime(sale.timestamp)}</span>
                          <span>·</span>
                          <span>
                            {itemCount} รายการ / {qtyCount.toLocaleString('th-TH')} ชิ้น
                          </span>
                        </div>
                      </button>

                      <div className="flex items-center justify-between md:justify-end gap-3 shrink-0">
                        <div className="text-right">
                          <div className="font-mono font-black text-slate-950 text-base tabular-nums whitespace-nowrap">
                            ฿{formatCurrency(Number(sale.total) || 0)}
                          </div>
                          {(sale.discount || 0) > 0 && (
                            <div className="text-[11px] text-amber-700 font-semibold tabular-nums">
                              ส่วนลด ฿{formatCurrency(sale.discount || 0)}
                            </div>
                          )}
                        </div>

                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => onOpenSaleReceipt(sale)}
                            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs sm:text-sm font-bold cursor-pointer transition-colors whitespace-nowrap"
                          >
                            <Printer className="w-3.5 h-3.5 shrink-0" />
                            <span>เปิด/พิมพ์ซ้ำ</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => toggleExpanded(sale.id)}
                            aria-label={isExpanded ? 'ซ่อนรายการสินค้า' : 'ดูรายการสินค้า'}
                            className="p-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-100 text-slate-600 cursor-pointer transition-colors"
                          >
                            {isExpanded ? (
                              <ChevronUp className="w-4 h-4" />
                            ) : (
                              <ChevronDown className="w-4 h-4" />
                            )}
                          </button>
                        </div>
                      </div>
                    </div>

                    {isExpanded && (
                      <div className="px-4 sm:px-5 pb-4 pt-1 bg-slate-50/70 border-t border-slate-100">
                        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                          <div className="divide-y divide-slate-100">
                            {(sale.items || []).map((item, idx) => {
                              const qty = Number(item.quantity) || 0;
                              const price = Number(item.price) || 0;
                              const lineTotal = Number(item.subtotal) || roundSatang(price * qty);
                              return (
                                <div
                                  key={`${sale.id}-item-${item.productId || idx}-${idx}`}
                                  className="px-3.5 py-2 flex items-center justify-between gap-3 text-xs sm:text-sm"
                                >
                                  <div className="flex items-start gap-2 min-w-0 flex-1">
                                    <span className="font-mono text-slate-400 w-5 text-right shrink-0 tabular-nums">
                                      {idx + 1}.
                                    </span>
                                    <div className="min-w-0">
                                      <div className="font-semibold text-slate-900 break-words">
                                        {item.name}
                                      </div>
                                      <div className="text-xs text-slate-500 font-mono tabular-nums">
                                        {qty.toLocaleString('th-TH')} × ฿{formatCurrency(price)}
                                      </div>
                                    </div>
                                  </div>
                                  <div className="font-mono font-bold text-slate-950 tabular-nums shrink-0 whitespace-nowrap">
                                    ฿{formatCurrency(lineTotal)}
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                          {(sale.customerPhone || sale.customerAddress || sale.customerTaxId) && (
                            <div className="px-3.5 py-2.5 bg-slate-50 border-t border-slate-100 text-xs text-slate-600 flex flex-wrap gap-x-3 gap-y-0.5">
                              {sale.customerPhone && <span>โทร {sale.customerPhone}</span>}
                              {sale.customerTaxId && <span className="font-mono">เลขภาษี {sale.customerTaxId}</span>}
                              {sale.customerAddress && <span className="break-words">ที่อยู่: {sale.customerAddress}</span>}
                            </div>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="h-16 lg:hidden"></div>
      </div>
    </div>
  );
}
