import { useCallback, useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, User } from 'firebase/auth';
import { ShoppingBag } from 'lucide-react';
import {
  Book,
  CartItem,
  OrderRecord,
  OrderStatus,
  PaymentMethod,
  PickupPoint,
  StoreConfig,
  UserLocationSetting,
  computeShippingQuote,
} from './types/bookstore';
import {
  DEFAULT_GUEST_LOCATION,
  DEFAULT_STORE_CONFIG,
  STARTER_BOOKS,
  STARTER_PICKUP_POINTS,
} from './data/starterCatalog';
import {
  auth,
  signInWithGoogle,
  signOutUser,
  testFirestoreConnection,
} from './lib/firebase';
import {
  cancelPendingOrder,
  checkIsAdmin,
  fetchAllOrders,
  fetchBooks,
  fetchPickupPoints,
  fetchStoreConfig,
  fetchUserLocation,
  fetchUserOrders,
  placeBookOrder,
  removeBook,
  removePickupPoint,
  saveBook,
  savePickupPoint,
  saveStoreConfig,
  saveUserLocation,
  seedStarterStoreData,
  updateOrderStatus,
} from './lib/firestoreService';
import { ErrorBoundary } from './components/ErrorBoundary';
import { BookStage3D } from './components/BookStage3D';
import { CatalogSection } from './components/CatalogSection';
import { BookDetailModal } from './components/BookDetailModal';
import { LocationPointPanel } from './components/LocationPointPanel';
import { CartDrawer } from './components/CartDrawer';
import { OrdersSection } from './components/OrdersSection';
import { AdminDashboard } from './components/AdminDashboard';

const LOCAL_LOCATION_KEY = 'artvault_location_v1';
const LOCAL_CART_KEY = 'artvault_bag_v1';

function readStoredLocation(): UserLocationSetting {
  try {
    const raw = localStorage.getItem(LOCAL_LOCATION_KEY);
    if (!raw) return DEFAULT_GUEST_LOCATION;
    const parsed = JSON.parse(raw) as Partial<UserLocationSetting>;
    if (typeof parsed.lat === 'number' && typeof parsed.lng === 'number') {
      return { ...DEFAULT_GUEST_LOCATION, ...parsed };
    }
  } catch {
    // Ignore storage parse failure
  }
  return DEFAULT_GUEST_LOCATION;
}

export default function App() {
  const [activeView, setActiveView] = useState<'storefront' | 'admin'>(
    'storefront',
  );
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);

  const [books, setBooks] = useState<Book[]>(STARTER_BOOKS);
  const [hasFirestoreBooks, setHasFirestoreBooks] = useState(false);
  const [pickupPoints, setPickupPoints] = useState<PickupPoint[]>(
    STARTER_PICKUP_POINTS,
  );
  const [storeConfig, setStoreConfig] = useState<StoreConfig>(
    DEFAULT_STORE_CONFIG,
  );
  const [selectedBookId, setSelectedBookId] = useState<string>(
    STARTER_BOOKS[0].id,
  );
  const [detailBook, setDetailBook] = useState<Book | null>(null);

  const [userLocation, setUserLocation] =
    useState<UserLocationSetting>(readStoredLocation);
  const [cart, setCart] = useState<CartItem[]>(() => {
    try {
      const raw = localStorage.getItem(LOCAL_CART_KEY);
      if (raw) return JSON.parse(raw) as CartItem[];
    } catch {
      // Ignore cart storage failure
    }
    return [];
  });
  const [cartOpen, setCartOpen] = useState(false);
  const [userOrders, setUserOrders] = useState<OrderRecord[]>([]);
  const [adminOrders, setAdminOrders] = useState<OrderRecord[]>([]);
  const [ordersLoading, setOrdersLoading] = useState(false);

  const loadPublicStoreData = useCallback(async () => {
    try {
      const [cloudBooks, cloudPoints, cloudConfig] = await Promise.all([
        fetchBooks(),
        fetchPickupPoints(),
        fetchStoreConfig(),
      ]);
      if (cloudBooks.length > 0) {
        setBooks(cloudBooks);
        setHasFirestoreBooks(true);
      } else {
        setBooks(STARTER_BOOKS);
        setHasFirestoreBooks(false);
      }
      if (cloudPoints.length > 0) {
        setPickupPoints(cloudPoints);
      }
      if (cloudConfig) {
        setStoreConfig(cloudConfig);
      }
    } catch (err) {
      console.error('Public catalog load fallback active:', err);
    }
  }, []);

  const loadSignedInData = useCallback(
    async (signedUser: User, adminFlag: boolean) => {
      setOrdersLoading(true);
      try {
        const [savedLoc, myOrders] = await Promise.all([
          fetchUserLocation(signedUser.uid),
          fetchUserOrders(signedUser.uid),
        ]);
        if (savedLoc) {
          setUserLocation(savedLoc);
          localStorage.setItem(LOCAL_LOCATION_KEY, JSON.stringify(savedLoc));
        }
        setUserOrders(myOrders);
        if (adminFlag) {
          const allOrds = await fetchAllOrders();
          setAdminOrders(allOrds);
        } else {
          setAdminOrders([]);
        }
      } catch (err) {
        console.error('User data load notice:', err);
      } finally {
        setOrdersLoading(false);
      }
    },
    [],
  );

  useEffect(() => {
    testFirestoreConnection();
    loadPublicStoreData();

    const unsubscribe = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      if (nextUser) {
        const adminStatus = await checkIsAdmin(nextUser);
        setIsAdmin(adminStatus);
        await loadSignedInData(nextUser, adminStatus);
      } else {
        setIsAdmin(false);
        setUserOrders([]);
        setAdminOrders([]);
      }
      setAuthReady(true);
    });

    return unsubscribe;
  }, [loadPublicStoreData, loadSignedInData]);

  useEffect(() => {
    try {
      localStorage.setItem(LOCAL_CART_KEY, JSON.stringify(cart));
    } catch {
      // Ignore storage quota errors
    }
  }, [cart]);

  const selectedBook = useMemo(
    () => books.find((b) => b.id === selectedBookId) ?? books[0] ?? STARTER_BOOKS[0],
    [books, selectedBookId],
  );

  const stageBooks = useMemo(() => {
    const featured = books.filter((b) => b.featured);
    return featured.length > 0 ? featured : books;
  }, [books]);

  const cartCount = useMemo(
    () => cart.reduce((sum, item) => sum + item.quantity, 0),
    [cart],
  );

  const cartSubtotal = useMemo(
    () => cart.reduce((sum, item) => sum + item.book.price * item.quantity, 0),
    [cart],
  );

  const handleAddToBag = (book: Book) => {
    if (book.stock <= 0) return;
    setCart((prev) => {
      const existing = prev.find((i) => i.book.id === book.id);
      if (existing) {
        return prev.map((i) =>
          i.book.id === book.id
            ? { ...i, quantity: Math.min(book.stock, i.quantity + 1) }
            : i,
        );
      }
      return [...prev, { book, quantity: 1 }];
    });
    setCartOpen(true);
  };

  const handleUpdateQty = (bookId: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((item) =>
          item.book.id === bookId
            ? {
                ...item,
                quantity: Math.min(item.book.stock, item.quantity + delta),
              }
            : item,
        )
        .filter((item) => item.quantity > 0),
    );
  };

  const handleRemoveFromBag = (bookId: string) => {
    setCart((prev) => prev.filter((item) => item.book.id !== bookId));
  };

  const handleInspectIn3D = (book: Book) => {
    setSelectedBookId(book.id);
    setActiveView('storefront');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSaveLocation = async (next: UserLocationSetting) => {
    const normalized: UserLocationSetting = {
      ...next,
      userId: user?.uid || 'guest',
    };
    setUserLocation(normalized);
    localStorage.setItem(LOCAL_LOCATION_KEY, JSON.stringify(normalized));
    if (user && user.emailVerified) {
      await saveUserLocation(user.uid, normalized);
    }
  };

  const handleSubmitOrder = async (details: {
    customerName: string;
    customerPhone: string;
    paymentMethod: PaymentMethod;
  }): Promise<OrderRecord> => {
    if (!user) {
      throw new Error('Please sign in first.');
    }
    const quote = computeShippingQuote(
      cartSubtotal,
      userLocation,
      storeConfig,
      pickupPoints,
    );
    const fee = cart.length > 0 ? quote.fee : 0;
    const total = Math.round((cartSubtotal + fee) * 100) / 100;

    const order = await placeBookOrder({
      userId: user.uid,
      customerName: details.customerName,
      customerEmail: user.email || 'reader@artvault.local',
      customerPhone: details.customerPhone,
      location: userLocation,
      paymentMethod: details.paymentMethod,
      items: cart.map((c) => ({
        bookId: c.book.id,
        title: c.book.title,
        price: c.book.price,
        quantity: c.quantity,
      })),
      subtotal: cartSubtotal,
      shippingFee: fee,
      total,
    });

    setCart([]);
    setUserOrders((prev) => [order, ...prev]);
    if (isAdmin) {
      setAdminOrders((prev) => [order, ...prev]);
    }
    return order;
  };

  const handleCancelOrder = async (orderId: string) => {
    await cancelPendingOrder(orderId);
    setUserOrders((prev) =>
      prev.map((o) => (o.id === orderId ? { ...o, status: 'cancelled' } : o)),
    );
    if (isAdmin) {
      setAdminOrders((prev) =>
        prev.map((o) =>
          o.id === orderId ? { ...o, status: 'cancelled' } : o,
        ),
      );
    }
  };

  const handleAdminSignIn = async () => {
    await signInWithGoogle();
  };

  const navigateToSection = (sectionId: string) => {
    setActiveView('storefront');
    requestAnimationFrame(() => {
      document.getElementById(sectionId)?.scrollIntoView({ behavior: 'smooth' });
    });
  };

  return (
    <ErrorBoundary>
      <div className="min-h-screen flex flex-col bg-[#F6F6F4] text-[#141413]">
        {/* Three-Zone Top Bar Contract */}
        <header className="sticky top-0 z-40 bg-[#F6F6F4]/95 border-b border-[#DCDCD6]">
          <div className="max-w-[1280px] mx-auto px-6 py-4 flex items-center justify-between gap-8">
            {/* Zone 1: Single text element wordmark */}
            <button
              type="button"
              onClick={() => {
                setActiveView('storefront');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              className="font-serif text-2xl font-semibold tracking-tight text-[#141413] whitespace-nowrap shrink-0 cursor-pointer"
            >
              ArtVault
            </button>

            {/* Zone 2: 5 concise single-line text nav links */}
            <nav
              aria-label="Primary Navigation"
              className="hidden md:flex items-center gap-7 text-sm font-medium text-[#4A4A46]"
            >
              <button
                type="button"
                onClick={() => navigateToSection('showcase')}
                className="hover:text-[#141413] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Showcase
              </button>
              <button
                type="button"
                onClick={() => navigateToSection('catalog')}
                className="hover:text-[#141413] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Catalog
              </button>
              <button
                type="button"
                onClick={() => navigateToSection('location-point')}
                className="hover:text-[#141413] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Location Point
              </button>
              <button
                type="button"
                onClick={() => navigateToSection('my-orders')}
                className="hover:text-[#141413] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                My Orders
              </button>
              <button
                type="button"
                onClick={() => {
                  setActiveView('admin');
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                className={`hover:text-[#141413] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  activeView === 'admin' ? 'text-[#1D3557] font-semibold' : ''
                }`}
              >
                Admin
              </button>
            </nav>

            {/* Zone 3: 1 primary action */}
            <div className="shrink-0">
              <button
                type="button"
                onClick={() => setCartOpen(true)}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium bg-[#1D3557] text-white rounded-lg hover:bg-[#152842] transition-colors cursor-pointer whitespace-nowrap shrink-0 tabular-nums"
              >
                <ShoppingBag className="w-3.5 h-3.5" />
                Bag ({cartCount})
              </button>
            </div>
          </div>
        </header>

        {/* Mobile Quick Navigation Row (keeps mobile sticky header compact) */}
        <div className="md:hidden border-b border-[#DCDCD6] bg-white px-4 py-2 flex items-center gap-4 overflow-x-auto text-xs font-medium text-[#4A4A46]">
          <button
            type="button"
            onClick={() => navigateToSection('showcase')}
            className="whitespace-nowrap shrink-0"
          >
            Showcase
          </button>
          <button
            type="button"
            onClick={() => navigateToSection('catalog')}
            className="whitespace-nowrap shrink-0"
          >
            Catalog
          </button>
          <button
            type="button"
            onClick={() => navigateToSection('location-point')}
            className="whitespace-nowrap shrink-0"
          >
            Location Point
          </button>
          <button
            type="button"
            onClick={() => navigateToSection('my-orders')}
            className="whitespace-nowrap shrink-0"
          >
            My Orders
          </button>
          <button
            type="button"
            onClick={() => setActiveView('admin')}
            className="whitespace-nowrap shrink-0 text-[#1D3557]"
          >
            Admin
          </button>
        </div>

        <main className="flex-1">
          {!authReady ? (
            <div className="py-32 text-center text-sm text-[#6E6E68]">
              Preparing reading room...
            </div>
          ) : activeView === 'admin' ? (
            <AdminDashboard
              user={user}
              isAdmin={isAdmin}
              books={books}
              orders={adminOrders}
              pickupPoints={pickupPoints}
              storeConfig={storeConfig}
              hasFirestoreBooks={hasFirestoreBooks}
              onSignIn={handleAdminSignIn}
              onSignOut={signOutUser}
              onSeedStarter={async () => {
                await seedStarterStoreData();
                await loadPublicStoreData();
              }}
              onSaveBook={async (b, isNew) => {
                await saveBook(b, isNew);
                await loadPublicStoreData();
              }}
              onDeleteBook={async (bookId) => {
                await removeBook(bookId);
                await loadPublicStoreData();
              }}
              onUpdateOrderStatus={async (orderId: string, status: OrderStatus) => {
                await updateOrderStatus(orderId, status);
                setAdminOrders((prev) =>
                  prev.map((o) => (o.id === orderId ? { ...o, status } : o)),
                );
              }}
              onSaveStoreConfig={async (cfg) => {
                await saveStoreConfig(cfg);
                setStoreConfig({ ...cfg });
              }}
              onSavePickupPoint={async (pt, isNew) => {
                await savePickupPoint(pt, isNew);
                await loadPublicStoreData();
              }}
              onDeletePickupPoint={async (pointId) => {
                await removePickupPoint(pointId);
                await loadPublicStoreData();
              }}
              onBackToStore={() => setActiveView('storefront')}
            />
          ) : (
            <>
              <BookStage3D
                books={stageBooks}
                selectedBook={selectedBook}
                onSelectBook={(b) => setSelectedBookId(b.id)}
                onAddToBag={handleAddToBag}
                onOpenDetails={(b) => setDetailBook(b)}
              />

              <CatalogSection
                books={books}
                selectedBookId={selectedBook.id}
                onInspectIn3D={handleInspectIn3D}
                onAddToBag={handleAddToBag}
                onOpenDetails={(b) => setDetailBook(b)}
              />

              <LocationPointPanel
                location={userLocation}
                storeConfig={storeConfig}
                pickupPoints={pickupPoints}
                subtotal={cartSubtotal}
                isSignedIn={Boolean(user)}
                onSaveLocation={handleSaveLocation}
              />

              <OrdersSection
                user={user}
                orders={userOrders}
                loading={ordersLoading}
                onSignIn={handleAdminSignIn}
                onCancelOrder={handleCancelOrder}
              />
            </>
          )}
        </main>

        {/* Clean Editorial Footer */}
        <footer className="border-t border-[#DCDCD6] bg-white">
          <div className="max-w-[1200px] mx-auto px-6 py-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs text-[#6E6E68]">
            <div>
              <span className="font-serif text-base font-semibold text-[#141413]">
                ArtVault
              </span>
              <span className="mx-2" aria-hidden="true">
                ·
              </span>
              <span>
                {storeConfig.hubAddress}, {storeConfig.hubCity}
              </span>
            </div>

            <div className="flex items-center gap-5">
              <button
                type="button"
                onClick={() => navigateToSection('catalog')}
                className="hover:text-[#141413] cursor-pointer"
              >
                Catalog
              </button>
              <button
                type="button"
                onClick={() => navigateToSection('location-point')}
                className="hover:text-[#141413] cursor-pointer"
              >
                Delivery Points
              </button>
              <button
                type="button"
                onClick={() => {
                  setActiveView('admin');
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                className="hover:text-[#141413] cursor-pointer"
              >
                Admin Login
              </button>
              <a
                href="/artvault-git-ready.zip"
                download="artvault-git-ready.zip"
                className="hover:text-[#141413] underline underline-offset-4"
              >
                Download Git ZIP
              </a>
            </div>
          </div>
        </footer>

        <BookDetailModal
          book={detailBook}
          onClose={() => setDetailBook(null)}
          onInspectIn3D={handleInspectIn3D}
          onAddToBag={handleAddToBag}
        />

        <CartDrawer
          open={cartOpen}
          onClose={() => setCartOpen(false)}
          items={cart}
          user={user}
          location={userLocation}
          storeConfig={storeConfig}
          pickupPoints={pickupPoints}
          onUpdateQty={handleUpdateQty}
          onRemoveItem={handleRemoveFromBag}
          onSignIn={handleAdminSignIn}
          onJumpToLocation={() => navigateToSection('location-point')}
          onSubmitOrder={handleSubmitOrder}
        />
      </div>
    </ErrorBoundary>
  );
}
