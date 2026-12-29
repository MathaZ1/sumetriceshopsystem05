import { useState, useEffect } from 'react';
import Sidebar from './components/Sidebar';
import Header from './components/Header';
import POSView from './components/POSView';
import ProductsView from './components/ProductsView';
import ReportsView from './components/ReportsView';
import ReceiptView from './components/ReceiptView';
import CustomersView from './components/CustomersView';
import PurchaseHistoryView from './components/PurchaseHistoryView';
import LoginView from './components/LoginView';
import ConfirmModal from './components/ConfirmModal';
import { seedInitialData, auth, db, handleFirestoreError, OperationType } from './firebase';
import { onAuthStateChanged, User } from 'firebase/auth';
import { doc, getDoc, setDoc, collection, onSnapshot } from 'firebase/firestore';
import { CartItem, Sale, Customer, Product } from './types';
import { findMatchedCustomer } from './utils/customerMatch';

// รายชื่ออีเมลที่มีสิทธิ์เข้าถึงในฐานะแอดมิน (Admin)
// คุณสามารถแก้ไข คัดแยก หรือเพิ่มอีเมลอื่นๆ ของผู้ใช้งานที่ต้องการให้เป็นแอดมินในอาเรย์นี้ได้เลย
const ADMIN_EMAILS = [
  'mathaza8@gmail.com', // อีเมลแอดมินหลักของคุณ
  'Namsitang@gmail.com', // อีเมลแอดมินร่วม
  'namsitang@gmail.com',
  'sumat3292@gmail.com',
  'sumethsumeth06@gmail.com',
  'sumethkhakhaw3@gmail.com',
];

// รายชื่ออีเมลที่มีสิทธิ์เข้าถึงในฐานะพนักงาน (Employee)
// 💡 คำแนะนำ:
// 1. หากต้องการให้ใครก็ได้ที่ล็อกอินด้วย Gmail เข้าเป็นพนักงานได้เลย -> ปล่อยเป็นค่าว่าง []
// 2. หากต้องการจำกัดสิทธิ์เฉพาะพนักงานบางคนเท่านั้น -> ใส่รายชื่ออีเมลที่อนุญาตในอาเรย์นี้ เช่น ['staff1@gmail.com', 'staff2@gmail.com']
const EMPLOYEE_EMAILS = [
  // 'namwhandmt2543@gmail.com', // ใส่เมลพนักงานคนที่ 1 ที่นี่
  // 'employee2@gmail.com', // ใส่เมลพนักงานคนที่ 2 ที่นี่
];

const checkIsAdminEmail = (email?: string | null) => {
  if (!email) return false;
  return ADMIN_EMAILS.some(e => e.toLowerCase() === email.toLowerCase());
};

const checkIsEmployeeEmail = (email?: string | null) => {
  if (!email) return false;
  return EMPLOYEE_EMAILS.some(e => e.toLowerCase() === email.toLowerCase());
};

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState<boolean>(true);
  const [role, setRole] = useState<'admin' | 'employee'>('employee');
  const [roleLoading, setRoleLoading] = useState<boolean>(false);
  const [activeTab, setActiveTab] = useState<string>('pos');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [cart, setCart] = useState<CartItem[]>([]);
  const [receiptItems, setReceiptItems] = useState<CartItem[]>([]);
  const [posDiscount, setPosDiscount] = useState<number>(0);
  const [receiptDiscount, setReceiptDiscount] = useState<number>(0);
  const [receiptInvoiceNumber, setReceiptInvoiceNumber] = useState<string>('');

  // Shared centralized data (single real-time listener per collection)
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [customersLoading, setCustomersLoading] = useState<boolean>(true);
  const [sales, setSales] = useState<Sale[]>([]);
  const [salesLoading, setSalesLoading] = useState<boolean>(true);
  const [products, setProducts] = useState<Product[]>([]);
  const [productsLoading, setProductsLoading] = useState<boolean>(true);
  const [historyCustomerFilter, setHistoryCustomerFilter] = useState<string>('');
  const [selectedCustomerId, setSelectedCustomerId] = useState<string>('');
  const [customerName, setCustomerName] = useState<string>('');
  const [customerPhone, setCustomerPhone] = useState<string>('');
  const [customerAddress, setCustomerAddress] = useState<string>('');
  const [customerTaxId, setCustomerTaxId] = useState<string>('');

  // Load customers, sales, and products once after authentication is ready
  useEffect(() => {
    if (authLoading || !user) {
      setCustomers([]);
      setCustomersLoading(false);
      setSales([]);
      setSalesLoading(false);
      setProducts([]);
      setProductsLoading(false);
      return;
    }

    setCustomersLoading(true);
    const customersCol = collection(db, 'customers');
    const unsubCustomers = onSnapshot(customersCol, (snapshot) => {
      const list: Customer[] = [];
      snapshot.forEach((docSnap) => {
        list.push({ id: docSnap.id, ...docSnap.data() } as Customer);
      });
      list.sort((a, b) => (a.name || '').localeCompare(b.name || '', 'th'));
      setCustomers(list);
      setCustomersLoading(false);
    }, (error) => {
      setCustomersLoading(false);
      handleFirestoreError(error, OperationType.GET, 'customers');
    });

    setSalesLoading(true);
    const salesCol = collection(db, 'sales');
    const unsubSales = onSnapshot(salesCol, (snapshot) => {
      const list: Sale[] = [];
      snapshot.forEach((docSnap) => {
        list.push({ id: docSnap.id, ...docSnap.data() } as Sale);
      });
      list.sort((a, b) => {
        const ta = Date.parse(a.timestamp || '') || 0;
        const tb = Date.parse(b.timestamp || '') || 0;
        if (tb !== ta) return tb - ta;
        return String(b.id || '').localeCompare(String(a.id || ''));
      });
      setSales(list);
      setSalesLoading(false);
    }, (error) => {
      setSalesLoading(false);
      handleFirestoreError(error, OperationType.GET, 'sales');
    });

    setProductsLoading(true);
    const productsCol = collection(db, 'products');
    const unsubProducts = onSnapshot(productsCol, (snapshot) => {
      const list: Product[] = [];
      snapshot.forEach((docSnap) => {
        list.push({ id: docSnap.id, ...docSnap.data() } as Product);
      });
      setProducts(list);
      setProductsLoading(false);
    }, (error) => {
      setProductsLoading(false);
      handleFirestoreError(error, OperationType.GET, 'products');
    });

    return () => {
      unsubCustomers();
      unsubSales();
      unsubProducts();
    };
  }, [user, authLoading]);

  const handleCustomerSelect = (id: string) => {
    setSelectedCustomerId(id);
    if (!id) {
      setCustomerName('');
      setCustomerPhone('');
      setCustomerAddress('');
      setCustomerTaxId('');
    } else {
      const found = customers.find((c) => c.id === id);
      if (found) {
        setCustomerName(found.name || '');
        setCustomerPhone(found.phone || '');
        setCustomerAddress(found.address || '');
        setCustomerTaxId(found.taxId || '');
      }
    }
  };

  // Confirmation Modal states
  const [confirmOpen, setConfirmOpen] = useState<boolean>(false);
  const [confirmTitle, setConfirmTitle] = useState<string>('');
  const [confirmMessage, setConfirmMessage] = useState<string>('');
  const [confirmText, setConfirmText] = useState<string>('ยืนยัน');
  const [pendingAction, setPendingAction] = useState<(() => void) | null>(null);

  // Alert Modal states
  const [alertOpen, setAlertOpen] = useState<boolean>(false);
  const [alertTitle, setAlertTitle] = useState<string>('');
  const [alertMessage, setAlertMessage] = useState<string>('');

  // Track Firebase auth state changes
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
      setAuthLoading(false);
    });
    return () => unsubscribe();
  }, []);

  // Seed initial inventory and sales records only when authenticated as admin
  useEffect(() => {
    if (user && !roleLoading && role === 'admin') {
      seedInitialData();
    }
  }, [user, roleLoading, role]);

  // Load or initialize user profile and role in Firestore
  useEffect(() => {
    if (!user) {
      setRole('employee');
      return;
    }

    const fetchUserRole = async () => {
      setRoleLoading(true);
      try {
        const userDocRef = doc(db, 'users', user.uid);
        const userDoc = await getDoc(userDocRef);
        
        const isAdminEmail = checkIsAdminEmail(user.email);
        const isEmployeeEmail = checkIsEmployeeEmail(user.email);

        // 🛡️ ระบบรักษาความปลอดภัยแบบ Whitelist:
        // หากผู้ดูแลระบบทำการเพิ่มรายชื่อพนักงานใน EMPLOYEE_EMAILS (ไม่เป็นอาเรย์ว่าง)
        // และอีเมลของผู้ใช้งานไม่อยู่ในรายชื่อแอดมินหรือพนักงานที่กำหนดไว้ ระบบจะปฏิเสธการเข้าถึงและล็อกเอาต์ออกทันที
        if (EMPLOYEE_EMAILS.length > 0 && !isAdminEmail && !isEmployeeEmail) {
          setAlertTitle('ปฏิเสธการเข้าใช้งาน');
          setAlertMessage(`ขออภัย อีเมล (${user.email}) ไม่มีสิทธิ์เข้าใช้งานระบบ กรุณาติดต่อแอดมินเพื่อเพิ่มสิทธิ์ให้คุณ`);
          setAlertOpen(true);
          await auth.signOut();
          return;
        }

        if (userDoc.exists()) {
          const fetchedRole = userDoc.data().role as 'admin' | 'employee';
          
          // ระบบความปลอดภัย: ป้องกันไม่ให้อีเมลธรรมดาแอบอ้างสิทธิ์เป็น Admin และอัปเกรดเป็น Admin อัตโนมัติสำหรับแอดมิน
          if (!isAdminEmail && fetchedRole === 'admin') {
            await setDoc(userDocRef, { role: 'employee' }, { merge: true });
            setRole('employee');
          } else if (isAdminEmail && fetchedRole !== 'admin') {
            await setDoc(userDocRef, { role: 'admin' }, { merge: true });
            setRole('admin');
          } else {
            setRole(fetchedRole || 'employee');
          }
        } else {
          // หากเป็นผู้ใช้งานใหม่ กำหนดบทบาทเริ่มต้น: เป็น Admin เฉพาะผู้ที่มีเมลใน ADMIN_EMAILS เท่านั้น คนอื่นเป็น Employee
          const defaultRole = isAdminEmail ? 'admin' : 'employee';
          await setDoc(userDocRef, {
            uid: user.uid,
            email: user.email || '',
            displayName: user.displayName || 'ผู้ใช้งาน Gmail',
            role: defaultRole
          });
          setRole(defaultRole);
        }
      } catch (err) {
        console.error('Error fetching user role:', err);
        const isAdminEmail = checkIsAdminEmail(user.email);
        setRole(isAdminEmail ? 'admin' : 'employee');
      } finally {
        setRoleLoading(false);
      }
    };

    fetchUserRole();
  }, [user]);

  // Restrict navigation for employees: they can see pos, receipt, and history
  useEffect(() => {
    if (role === 'employee' && activeTab !== 'pos' && activeTab !== 'receipt' && activeTab !== 'history') {
      setActiveTab('pos');
    }
  }, [role, activeTab]);

  const handleRoleChange = async (newRole: 'admin' | 'employee') => {
    if (!user) return;

    // ระบบความปลอดภัย: หากผู้ใช้พยายามเปลี่ยนเป็น admin แต่อีเมลไม่อยู่ในรายชื่อที่อนุญาต จะไม่อนุมัติ
    const isAdminEmail = checkIsAdminEmail(user.email);
    if (newRole === 'admin' && !isAdminEmail) {
      setAlertTitle('ปฏิเสธการเข้าถึง');
      setAlertMessage('อีเมลของคุณไม่อยู่ในรายชื่อผู้มีสิทธิ์ใช้งานสิทธิ์แอดมิน (Admin) กรุณาติดต่อผู้ดูแลระบบ');
      setAlertOpen(true);
      return;
    }

    setRoleLoading(true);
    try {
      const userDocRef = doc(db, 'users', user.uid);
      await setDoc(userDocRef, {
        uid: user.uid,
        email: user.email || '',
        displayName: user.displayName || 'ผู้ใช้งาน Gmail',
        role: newRole
      }, { merge: true });
      setRole(newRole);
    } catch (err: any) {
      console.error('Failed to update role in Firestore:', err);
      setAlertTitle('สลับบทบาทล้มเหลว');
      setAlertMessage(`ไม่สามารถบันทึกบทบาทใหม่ลงในระบบรักษาความปลอดภัยได้: ${err.message || err}`);
      setAlertOpen(true);
    } finally {
      setRoleLoading(false);
    }
  };

  // Reset search query when active tab changes
  useEffect(() => {
    setSearchQuery('');
    if (activeTab !== 'receipt') {
      // Clear invoice number when navigating away to keep direct receipts fresh
      setReceiptInvoiceNumber('');
    }
  }, [activeTab]);

  const handleCheckoutSuccess = (sale: Sale, cartItems: CartItem[]) => {
    // Populate the receipt items with the exact sale items and customer data
    setReceiptItems(cartItems);
    setReceiptDiscount(sale.discount || 0);
    setReceiptInvoiceNumber(sale.id);
    setCustomerName(sale.customerName || 'ลูกค้าทั่วไป');
    setCustomerPhone(sale.customerPhone || '');
    setCustomerAddress(sale.customerAddress || '');
    setCustomerTaxId(sale.customerTaxId || '');
    // When checkout succeeds, automatically direct to receipt page!
    setActiveTab('receipt');
    setAlertTitle('สั่งซื้อเสร็จสมบูรณ์');
    setAlertMessage(`การสั่งซื้อรหัส ${sale.id} เสร็จสมบูรณ์แล้ว! กำลังเปิดหน้าพิมพ์ใบเสร็จรับเงิน...`);
    setAlertOpen(true);
  };

  const handleStartNewSale = () => {
    setCart([]);
    setReceiptItems([]);
    setPosDiscount(0);
    setReceiptDiscount(0);
    setReceiptInvoiceNumber('');
    setSelectedCustomerId('');
    setCustomerName('');
    setCustomerPhone('');
    setCustomerAddress('');
    setCustomerTaxId('');
    setActiveTab('pos');
  };

  const handleReceiptSaleSaved = (savedInvoiceId: string, savedItems: CartItem[], savedDiscount: number) => {
    setReceiptItems(savedItems);
    setReceiptDiscount(savedDiscount);
    setReceiptInvoiceNumber(savedInvoiceId);
    setCart([]);
    setPosDiscount(0);
  };

  const handleResetPOS = () => {
    if (cart.length > 0 || receiptInvoiceNumber) {
      setConfirmTitle('ยกเลิกรายการปัจจุบัน');
      setConfirmMessage('คุณต้องการยกเลิกการขายปัจจุบันและล้างตะกร้าสินค้าใช่หรือไม่?');
      setConfirmText('ล้างตะกร้า');
      setPendingAction(() => () => {
        handleStartNewSale();
      });
      setConfirmOpen(true);
    } else {
      handleStartNewSale();
    }
  };

  const handleExportToReceipt = (items: CartItem[], discount: number) => {
    setReceiptItems(items);
    setReceiptDiscount(discount);
    setActiveTab('receipt');
  };

  const handleViewCustomerHistory = (customer: Customer) => {
    setHistoryCustomerFilter(customer.id);
    setActiveTab('history');
  };

  const handleOpenSaleInReceipt = (sale: Sale) => {
    const cartItems: CartItem[] = (sale.items || []).map((item) => ({
      product: {
        id: item.productId,
        name: item.name,
        price: item.price,
        stock: 9999,
        category: 'ข้าวสาร',
        imageUrl: '',
        status: 'พร้อมขาย',
      },
      quantity: item.quantity,
    }));
    setReceiptItems(cartItems);
    setReceiptDiscount(sale.discount || 0);
    setReceiptInvoiceNumber(sale.id);
    setCustomerName(sale.customerName || 'ลูกค้าทั่วไป');
    setCustomerPhone(sale.customerPhone || '');
    setCustomerAddress(sale.customerAddress || '');
    setCustomerTaxId(sale.customerTaxId || '');
    const matched = findMatchedCustomer(sale, customers);
    if (matched) {
      if (!sale.customerAddress) setCustomerAddress(matched.address || '');
      if (!sale.customerTaxId) setCustomerTaxId(matched.taxId || '');
      setSelectedCustomerId(matched.id);
    } else {
      setSelectedCustomerId('');
    }
    setActiveTab('receipt');
  };

  const renderActiveView = () => {
    switch (activeTab) {
      case 'pos':
        return (
          <POSView
            searchQuery={searchQuery}
            cart={cart}
            setCart={setCart}
            onCheckoutSuccess={handleCheckoutSuccess}
            setReceiptItems={setReceiptItems}
            setActiveTab={setActiveTab}
            discount={posDiscount}
            setDiscount={setPosDiscount}
            onExportToReceipt={handleExportToReceipt}
            products={products}
            productsLoading={productsLoading}
            customers={customers}
            selectedCustId={selectedCustomerId}
            onSelectCustomer={handleCustomerSelect}
            customerName={customerName}
            setCustomerName={setCustomerName}
            customerPhone={customerPhone}
            setCustomerPhone={setCustomerPhone}
            customerAddress={customerAddress}
            setCustomerAddress={setCustomerAddress}
            customerTaxId={customerTaxId}
            setCustomerTaxId={setCustomerTaxId}
          />
        );
      case 'products':
        return (
          <ProductsView
            searchQuery={searchQuery}
            products={products}
            productsLoading={productsLoading}
          />
        );
      case 'reports':
        return (
          <ReportsView
            sales={sales}
            salesLoading={salesLoading}
          />
        );
      case 'receipt':
        return (
          <ReceiptView
            items={receiptInvoiceNumber ? receiptItems : cart}
            setItems={receiptInvoiceNumber ? setReceiptItems : setCart}
            discount={receiptInvoiceNumber ? receiptDiscount : posDiscount}
            setDiscount={receiptInvoiceNumber ? setReceiptDiscount : setPosDiscount}
            invoiceId={receiptInvoiceNumber}
            setInvoiceId={setReceiptInvoiceNumber}
            role={role}
            sales={sales}
            salesLoading={salesLoading}
            customers={customers}
            selectedCustId={selectedCustomerId}
            setSelectedCustId={setSelectedCustomerId}
            onSelectCustomer={handleCustomerSelect}
            customerName={customerName}
            setCustomerName={setCustomerName}
            customerPhone={customerPhone}
            setCustomerPhone={setCustomerPhone}
            customerAddress={customerAddress}
            setCustomerAddress={setCustomerAddress}
            customerTaxId={customerTaxId}
            setCustomerTaxId={setCustomerTaxId}
            onStartNewSale={handleStartNewSale}
            onSaleSaved={handleReceiptSaleSaved}
            setActiveTab={setActiveTab}
          />
        );
      case 'history':
        return (
          <PurchaseHistoryView
            sales={sales}
            salesLoading={salesLoading}
            customers={customers}
            initialCustomerFilter={historyCustomerFilter}
            onChangeCustomerFilter={setHistoryCustomerFilter}
            onOpenSaleReceipt={handleOpenSaleInReceipt}
          />
        );
      case 'customers':
        return (
          <CustomersView
            customers={customers}
            customersLoading={customersLoading}
            sales={sales}
            onViewHistory={handleViewCustomerHistory}
          />
        );
      default:
        return (
          <POSView
            searchQuery={searchQuery}
            cart={cart}
            setCart={setCart}
            onCheckoutSuccess={handleCheckoutSuccess}
            setReceiptItems={setReceiptItems}
            setActiveTab={setActiveTab}
            discount={posDiscount}
            setDiscount={setPosDiscount}
            onExportToReceipt={handleExportToReceipt}
            products={products}
            productsLoading={productsLoading}
            customers={customers}
            selectedCustId={selectedCustomerId}
            onSelectCustomer={handleCustomerSelect}
            customerName={customerName}
            setCustomerName={setCustomerName}
            customerPhone={customerPhone}
            setCustomerPhone={setCustomerPhone}
            customerAddress={customerAddress}
            setCustomerAddress={setCustomerAddress}
            customerTaxId={customerTaxId}
            setCustomerTaxId={setCustomerTaxId}
          />
        );
    }
  };

  if (authLoading) {
    return (
      <div className="bg-slate-50 min-h-screen flex flex-col justify-center items-center">
        <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-slate-900 mb-4"></div>
        <p className="text-xs font-bold text-slate-400 uppercase tracking-widest">สุเมธค้าข้าว</p>
        <p className="text-sm font-semibold text-slate-600 mt-2">กำลังโหลดข้อมูลระบบรักษาความปลอดภัย...</p>
      </div>
    );
  }

  if (!user) {
    return <LoginView />;
  }

  return (
    <div className="bg-[#F1F5F9] min-h-screen flex text-slate-800 antialiased selection:bg-slate-900 selection:text-white">
      {/* Sidebar navigation */}
      <Sidebar
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        onResetPOS={handleResetPOS}
        role={role}
      />

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col lg:ml-[272px] min-h-screen min-w-0">
        {/* Top Header */}
        <Header
          searchQuery={searchQuery}
          setSearchQuery={setSearchQuery}
          activeTab={activeTab}
          role={role}
          onRoleChange={handleRoleChange}
          roleLoading={roleLoading}
          isAdminEmail={checkIsAdminEmail(user?.email)}
        />

        {/* Dynamic Inner Viewport */}
        <main className="flex-1 min-w-0 overflow-x-clip">
          {renderActiveView()}
        </main>
      </div>

      <ConfirmModal
        isOpen={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        onConfirm={() => {
          if (pendingAction) pendingAction();
          setConfirmOpen(false);
        }}
        title={confirmTitle}
        message={confirmMessage}
        confirmText={confirmText}
        cancelText="ยกเลิก"
        isDanger={true}
      />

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

