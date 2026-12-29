import React, { useState, useEffect, useMemo } from 'react';
import { auth, db, handleFirestoreError, OperationType } from '../firebase';
import { collection, onSnapshot, doc, setDoc, deleteDoc, query, orderBy } from 'firebase/firestore';
import { Customer, Sale } from '../types';
import { Users, Plus, Search, Edit2, Trash2, Phone, MapPin, FileText, Check, X, History } from 'lucide-react';
import ConfirmModal from './ConfirmModal';
import { doesSaleMatchCustomer } from '../utils/customerMatch';
import { roundSatang } from '../utils/calculations';

interface CustomersViewProps {
  customers?: Customer[];
  customersLoading?: boolean;
  sales?: Sale[];
  onViewHistory?: (customer: Customer) => void;
}

export default function CustomersView({
  customers: propCustomers,
  customersLoading: propCustomersLoading,
  sales = [],
  onViewHistory,
}: CustomersViewProps) {
  const [localCustomers, setLocalCustomers] = useState<Customer[]>([]);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [localLoading, setLocalLoading] = useState<boolean>(propCustomers === undefined);
  const customers = propCustomers !== undefined ? propCustomers : localCustomers;
  const loading = propCustomers !== undefined ? Boolean(propCustomersLoading) : localLoading;

  // Form states
  const [isModalOpen, setIsModalOpen] = useState<boolean>(false);
  const [editingCustomer, setEditingCustomer] = useState<Customer | null>(null);
  const [name, setName] = useState<string>('');
  const [phone, setPhone] = useState<string>('');
  const [address, setAddress] = useState<string>('');
  const [taxId, setTaxId] = useState<string>('');
  const [saving, setSaving] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  // Delete confirm states
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [deleteName, setDeleteName] = useState<string>('');
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState<boolean>(false);

  // Alert modal states
  const [alertOpen, setAlertOpen] = useState<boolean>(false);
  const [alertTitle, setAlertTitle] = useState<string>('');
  const [alertMessage, setAlertMessage] = useState<string>('');

  // Fallback listener only when parent does not provide customers
  useEffect(() => {
    if (propCustomers !== undefined) {
      return;
    }
    if (!auth.currentUser) {
      setLocalLoading(false);
      return;
    }
    const customersCol = collection(db, 'customers');
    const q = query(customersCol, orderBy('name', 'asc'));

    const unsubscribe = onSnapshot(q, (snapshot) => {
      const list: Customer[] = [];
      snapshot.forEach((docSnap) => {
        list.push({ id: docSnap.id, ...docSnap.data() } as Customer);
      });
      setLocalCustomers(list);
      setLocalLoading(false);
    }, (error) => {
      setLocalLoading(false);
      handleFirestoreError(error, OperationType.GET, 'customers');
    });

    return () => unsubscribe();
  }, [propCustomers !== undefined]);

  const handleOpenAdd = () => {
    setEditingCustomer(null);
    setName('');
    setPhone('');
    setAddress('');
    setTaxId('');
    setError(null);
    setIsModalOpen(true);
  };

  const handleOpenEdit = (c: Customer) => {
    setEditingCustomer(c);
    setName(c.name || '');
    setPhone(c.phone || '');
    setAddress(c.address || '');
    setTaxId(c.taxId || '');
    setError(null);
    setIsModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setError('กรุณากรอกชื่อลูกค้า');
      return;
    }

    setSaving(true);
    setError(null);
    try {
      const id = editingCustomer ? editingCustomer.id : 'CUST-' + Math.floor(10000 + Math.random() * 90000);
      const customerData: Customer = {
        id: id.slice(0, 128),
        name: name.trim().slice(0, 200),
        phone: phone.trim().slice(0, 50),
        address: address.trim().slice(0, 500),
        taxId: taxId.trim().slice(0, 32)
      };

      await setDoc(doc(db, 'customers', id), customerData);
      setIsModalOpen(false);
    } catch (error) {
      console.error('Failed to save customer:', error);
      setError('เกิดข้อผิดพลาดในการบันทึกข้อมูลลูกค้า');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteClick = (id: string, customerName: string) => {
    setDeleteId(id);
    setDeleteName(customerName);
    setConfirmDeleteOpen(true);
  };

  const handleConfirmDelete = async () => {
    if (!deleteId) return;
    try {
      await deleteDoc(doc(db, 'customers', deleteId));
    } catch (error) {
      console.error('Failed to delete customer:', error);
      setAlertTitle('เกิดข้อผิดพลาด');
      setAlertMessage('เกิดข้อผิดพลาดในการลบข้อมูลลูกค้า');
      setAlertOpen(true);
    } finally {
      setDeleteId(null);
      setDeleteName('');
    }
  };

  // Precompute bill counts and cumulative spend once per customers/sales update
  const customerStatsMap = useMemo(() => {
    const map = new Map<string, { count: number; totalSpent: number }>();
    if (!onViewHistory) return map;
    const completedSales = sales.filter((s) => s.status === 'สำเร็จ');
    for (const c of customers) {
      let count = 0;
      let totalSpent = 0;
      for (const s of completedSales) {
        if (doesSaleMatchCustomer(s, c)) {
          count += 1;
          totalSpent = roundSatang(totalSpent + (Number(s.total) || 0));
        }
      }
      map.set(c.id, { count, totalSpent });
    }
    return map;
  }, [customers, sales, onViewHistory]);

  // Filter list (null-safe)
  const filteredCustomers = useMemo(() => {
    const normalizedQuery = searchQuery.trim().toLowerCase();
    if (!normalizedQuery) return customers;
    return customers.filter((c) => {
      return (
        (c.name || '').toLowerCase().includes(normalizedQuery) ||
        (c.phone || '').toLowerCase().includes(normalizedQuery) ||
        (c.address || '').toLowerCase().includes(normalizedQuery) ||
        (c.taxId || '').toLowerCase().includes(normalizedQuery)
      );
    });
  }, [customers, searchQuery]);

  return (
    <div className="flex-1 overflow-y-auto bg-slate-50 p-4 md:p-6 xl:p-8">
      <div className="max-w-7xl mx-auto space-y-6">
        
        {/* Header Block */}
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-end gap-4">
          <div>
            <h2 className="text-2xl font-extrabold text-slate-900">ข้อมูลสมาชิกลูกค้า</h2>
            <p className="text-base text-slate-600 mt-1 font-medium">บันทึกและจัดการรายชื่อ ข้อมูลการติดต่อ และเลขผู้เสียภาษีของลูกค้า</p>
          </div>
          <button
            onClick={handleOpenAdd}
            className="w-full sm:w-auto flex items-center justify-center gap-1.5 bg-slate-950 text-white rounded-xl px-4.5 py-2.5 hover:bg-slate-850 font-bold text-sm cursor-pointer shadow-sm transition-colors"
          >
            <Plus className="w-4 h-4" />
            <span>เพิ่มรายชื่อลูกค้า</span>
          </button>
        </div>

        {/* Filter / Search Bar */}
        <div className="relative bg-white border border-slate-100 rounded-2xl p-4 shadow-sm flex items-center gap-3">
          <div className="relative flex-1">
            <Search className="w-5 h-5 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-11 pr-4 py-3 rounded-xl border border-slate-200 text-base text-slate-800 placeholder-slate-400 focus:border-slate-900 focus:ring-1 focus:ring-slate-900 outline-none transition-all duration-200"
              placeholder="ค้นหาลูกค้าด้วย ชื่อ, เบอร์โทรศัพท์, ที่อยู่ หรือเลขประจำตัวผู้เสียภาษี..."
            />
          </div>
        </div>

        {/* Members Grid / List */}
        {loading ? (
          <div className="bg-white border border-slate-100 rounded-2xl p-12 text-center shadow-sm">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-slate-950 mx-auto"></div>
            <p className="text-sm text-slate-500 mt-4 font-semibold">กำลังโหลดข้อมูลลูกค้า...</p>
          </div>
        ) : filteredCustomers.length === 0 ? (
          <div className="bg-white border border-slate-100 rounded-2xl p-16 text-center shadow-sm flex flex-col items-center">
            <Users className="w-12 h-12 text-slate-300 stroke-[1.5] mb-3" />
            <p className="text-base font-bold text-slate-700">ไม่พบข้อมูลลูกค้า</p>
            <p className="text-sm text-slate-500 mt-1">คุณสามารถเพิ่มรายชื่อลูกค้าสมาชิกใหม่ได้โดยคลิกปุ่ม "เพิ่มรายชื่อลูกค้า"</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {filteredCustomers.map((c) => {
              const stats = customerStatsMap.get(c.id) || { count: 0, totalSpent: 0 };
              return (
              <div key={c.id} className="bg-white border border-slate-100 rounded-2xl p-5 shadow-sm hover:shadow-md transition-all duration-200 flex flex-col justify-between gap-4">
                <div>
                  <div className="flex justify-between items-start gap-2 border-b border-slate-100 pb-3 mb-3">
                    <div>
                      <h4 className="font-extrabold text-slate-900 text-lg leading-snug">{c.name}</h4>
                      <span className="text-xs text-slate-400 font-mono font-bold uppercase tracking-wider">{c.id}</span>
                    </div>
                    <div className="flex gap-1 shrink-0">
                      <button
                        onClick={() => handleOpenEdit(c)}
                        className="p-2 hover:bg-slate-50 text-slate-500 hover:text-slate-900 rounded-lg transition-colors cursor-pointer"
                        title="แก้ไขข้อมูล"
                      >
                        <Edit2 className="w-4 h-4" />
                      </button>
                      <button
                        onClick={() => handleDeleteClick(c.id, c.name)}
                        className="p-2 hover:bg-red-50 text-slate-400 hover:text-red-600 rounded-lg transition-colors cursor-pointer"
                        title="ลบข้อมูล"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  <div className="space-y-2.5 text-sm font-semibold text-slate-700">
                    <div className="flex items-center gap-2">
                      <Phone className="w-4 h-4 text-slate-400 shrink-0" />
                      <span className="tabular-nums">{c.phone || '-'}</span>
                    </div>

                    {c.taxId && (
                      <div className="flex items-center gap-2">
                        <FileText className="w-4 h-4 text-slate-400 shrink-0" />
                        <span>เลขผู้เสียภาษี: <span className="font-mono text-slate-900 tabular-nums">{c.taxId}</span></span>
                      </div>
                    )}

                    {c.address && (
                      <div className="flex items-start gap-2">
                        <MapPin className="w-4 h-4 text-slate-400 mt-0.5 shrink-0" />
                        <span className="line-clamp-2 text-slate-600">{c.address}</span>
                      </div>
                    )}
                  </div>
                </div>

                {onViewHistory && (
                  <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
                    <div className="text-xs text-slate-600 font-semibold tabular-nums">
                      <span>{stats.count.toLocaleString('th-TH')} บิล</span>
                      <span className="mx-1.5 text-slate-300">·</span>
                      <span className="font-mono font-bold text-slate-900">
                        ฿{stats.totalSpent.toLocaleString('th-TH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => onViewHistory(c)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-900 text-slate-800 hover:text-white text-xs font-bold transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <History className="w-3.5 h-3.5" />
                      <span>ดูประวัติการซื้อ</span>
                    </button>
                  </div>
                )}
              </div>
              );
            })}
          </div>
        )}

        {/* Modal Editor Form */}
        {isModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm animate-in fade-in duration-150">
            <div className="bg-white rounded-2xl w-full max-w-md shadow-xl overflow-hidden animate-in fade-in zoom-in-95 duration-150">
              <div className="px-6 py-4 border-b border-slate-100 flex justify-between items-center bg-slate-50">
                <h3 className="text-lg font-bold text-slate-900">
                  {editingCustomer ? 'แก้ไขข้อมูลลูกค้า' : 'เพิ่มรายชื่อลูกค้าสมาชิก'}
                </h3>
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="p-1.5 hover:bg-slate-200 text-slate-500 rounded-lg transition-colors cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <form onSubmit={handleSubmit} className="p-6 flex flex-col gap-5">
                {error && (
                  <div className="bg-red-50 border border-red-200 text-red-700 text-sm font-bold px-4 py-2.5 rounded-xl">
                    {error}
                  </div>
                )}
                {/* Name */}
                <div>
                  <label className="block text-sm font-bold text-slate-700 mb-1.5">
                    ชื่อลูกค้า *
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={200}
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-base text-slate-900 focus:border-slate-950 focus:ring-1 focus:ring-slate-950 outline-none transition-all"
                    placeholder="กรอกชื่อ-นามสกุล หรือชื่อร้านค้า..."
                  />
                </div>

                {/* Phone */}
                <div>
                  <label className="block text-sm font-bold text-slate-700 mb-1.5">
                    เบอร์โทรศัพท์
                  </label>
                  <input
                    type="tel"
                    maxLength={50}
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-base text-slate-900 focus:border-slate-950 focus:ring-1 focus:ring-slate-950 outline-none transition-all"
                    placeholder="เช่น 089-XXXXXXX"
                  />
                </div>

                {/* Tax ID */}
                <div>
                  <label className="block text-sm font-bold text-slate-700 mb-1.5">
                    เลขประจำตัวผู้เสียภาษี
                  </label>
                  <input
                    type="text"
                    maxLength={32}
                    value={taxId}
                    onChange={(e) => setTaxId(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-base text-slate-900 focus:border-slate-950 focus:ring-1 focus:ring-slate-950 outline-none transition-all"
                    placeholder="13 หลัก เช่น 084351001529"
                  />
                </div>

                {/* Address */}
                <div>
                  <label className="block text-sm font-bold text-slate-700 mb-1.5">
                    ที่อยู่สำหรับออกบิล
                  </label>
                  <textarea
                    maxLength={500}
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-base text-slate-900 focus:border-slate-950 focus:ring-1 focus:ring-slate-950 outline-none transition-all resize-none h-24"
                    placeholder="กรอกที่อยู่ของลูกค้า..."
                  />
                </div>

                {/* Buttons */}
                <div className="flex gap-3 justify-end pt-2 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => setIsModalOpen(false)}
                    className="px-4.5 py-2.5 bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 text-sm font-semibold rounded-xl transition-colors cursor-pointer"
                  >
                    ยกเลิก
                  </button>
                  <button
                    type="submit"
                    disabled={saving}
                    className="px-5.5 py-2.5 bg-slate-950 hover:bg-slate-850 disabled:bg-slate-300 text-white text-sm font-semibold rounded-xl flex items-center gap-1.5 transition-all shadow-sm cursor-pointer"
                  >
                    {saving ? (
                      <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white"></div>
                    ) : (
                      <>
                        <Check className="w-4 h-4" />
                        <span>บันทึกข้อมูล</span>
                      </>
                    )}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Spacer for mobile menu */}
        <div className="h-16 lg:hidden"></div>
      </div>

      {/* Confirm Delete Customer Modal */}
      <ConfirmModal
        isOpen={confirmDeleteOpen}
        onClose={() => setConfirmDeleteOpen(false)}
        onConfirm={handleConfirmDelete}
        title="ลบรายชื่อลูกค้าสมาชิก"
        message={`คุณแน่ใจหรือไม่ว่าต้องการลบรายชื่อลูกค้า "${deleteName}"? การดำเนินการนี้ไม่สามารถย้อนกลับได้`}
        confirmText="ลบข้อมูล"
        cancelText="ยกเลิก"
        isDanger={true}
      />

      {/* Alert Modal */}
      <ConfirmModal
        isOpen={alertOpen}
        onClose={() => setAlertOpen(false)}
        onConfirm={() => setAlertOpen(false)}
        title={alertTitle}
        message={alertMessage}
        confirmText="ตกลง"
        showCancel={false}
      />
    </div>
  );
}
