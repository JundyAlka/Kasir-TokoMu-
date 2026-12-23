"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useSession } from "@/lib/auth-client";
import { emptyAppState } from "@/lib/empty-state";
import { AppState, Debt, DebtDraft, PaymentMethod, Product, ProductDraft, Settings, Transaction } from "@/lib/types";

type CartLine = {
  product: Product;
  quantity: number;
  lineTotal: number;
};

type AppStateContextValue = AppState & {
  dataState: "loading" | "ready" | "error";
  cartLines: CartLine[];
  cartTotal: number;
  lowStockProducts: Product[];
  addToCart: (productId: string) => void;
  updateCartQuantity: (productId: string, quantity: number) => void;
  removeFromCart: (productId: string) => void;
  setPaymentMethod: (method: PaymentMethod) => void;
  checkout: (paidAmount?: number, idempotencyKey?: string) => Promise<Transaction | null>;
  deleteTransaction: (transactionId: string) => Promise<void>;
  addProduct: (draft: ProductDraft) => Promise<Product>;
  updateProduct: (productId: string, draft: ProductDraft) => Promise<void>;
  deleteProduct: (productId: string) => Promise<void>;
  deleteProducts: (productIds: string[]) => Promise<void>;
  restockProduct: (productId: string, quantity: number) => Promise<void>;
  addDebt: (draft: DebtDraft) => Promise<void>;
  markDebtPaid: (debtId: string) => Promise<void>;
  sendDebtReminder: (debtId: string) => Promise<Debt | null>;
  updateSettings: (settings: Partial<Settings>) => Promise<void>;
  resetWorkspace: () => Promise<void>;
  refreshWorkspace: () => Promise<void>;
  retryWorkspace: () => void;
};

const AppStateContext = createContext<AppStateContextValue | null>(null);

async function requestJson<T>(input: RequestInfo, init?: RequestInit): Promise<T> {
  const response = await fetch(input, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(init?.headers ?? {}),
    },
  });

  const data = (await response.json().catch(() => null)) as T & { error?: string } | null;

  if (!response.ok) {
    if (response.status === 401) {
      throw new Error("UNAUTHORIZED");
    }

    throw new Error(typeof data?.error === "string" ? data.error : "Permintaan ke server gagal.");
  }

  return data as T;
}

export function AppStateProvider({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const router = useRouter();
  const pathname = usePathname();
  const [state, setState] = useState<AppState>(emptyAppState);
  const [dataState, setDataState] = useState<"loading" | "ready" | "error">("loading");
  const { data: session, isPending } = useSession();
  const sessionUserId = session?.user?.id ?? null;
  const isCheckingOutRef = useRef(false);

  const loadWorkspace = useCallback(async (isRetry = false) => {
    setDataState("loading");
    try {
      const response = await requestJson<{ appState: AppState }>("/api/bootstrap");
      setState((current) => ({
        ...response.appState,
        cart: current.cart,
        paymentMethod: response.appState.settings.enabledPayments.includes(current.paymentMethod)
          ? current.paymentMethod
          : response.appState.paymentMethod,
      }));
      setDataState("ready");
    } catch (error) {
      if (error instanceof Error && error.message === "UNAUTHORIZED") {
        setState(emptyAppState);
        router.replace("/auth");
        throw error;
      }

      // Auto-retry once after 1s for transient network blips or cold start connection delay
      if (!isRetry) {
        await new Promise((resolve) => setTimeout(resolve, 1000));
        try {
          const response = await requestJson<{ appState: AppState }>("/api/bootstrap");
          setState((current) => ({
            ...response.appState,
            cart: current.cart,
            paymentMethod: response.appState.settings.enabledPayments.includes(current.paymentMethod)
              ? current.paymentMethod
              : response.appState.paymentMethod,
          }));
          setDataState("ready");
          return;
        } catch {
          // fall through to error state
        }
      }

      setDataState("error");
      throw error;
    }
  }, [router]);

  const retryWorkspace = useCallback(() => {
    setDataState("loading");
    void loadWorkspace(true).catch(() => undefined);
  }, [loadWorkspace]);

  useEffect(() => {
    if (isPending) {
      setDataState("loading");
      return;
    }

    if (!sessionUserId) {
      return;
    }

    void loadWorkspace().catch(() => undefined);
  }, [isPending, loadWorkspace, sessionUserId]);

  // Auto-recover when navigating between pages or returning to tab if previous fetch failed
  useEffect(() => {
    if (dataState === "error" && sessionUserId) {
      void loadWorkspace(true).catch(() => undefined);
    }
  }, [pathname, dataState, sessionUserId, loadWorkspace]);

  useEffect(() => {
    const handleFocus = () => {
      if (dataState === "error" && sessionUserId) {
        void loadWorkspace(true).catch(() => undefined);
      }
    };
    window.addEventListener("focus", handleFocus);
    return () => window.removeEventListener("focus", handleFocus);
  }, [dataState, sessionUserId, loadWorkspace]);

  const productById = useMemo(() => {
    const map = new Map<string, Product>();
    for (const product of state.products) {
      map.set(product.id, product);
    }
    return map;
  }, [state.products]);

  const productByIdRef = useRef(productById);
  productByIdRef.current = productById;

  const cartLines = useMemo(() => {
    return state.cart.flatMap((line) => {
      const product = productById.get(line.productId);
      if (!product) {
        return [];
      }

      return [
        {
          product,
          quantity: line.quantity,
          lineTotal: product.sellPrice * line.quantity,
        },
      ];
    });
  }, [state.cart, productById]);

  const cartTotal = useMemo(() => {
    return cartLines.reduce((sum, line) => sum + line.lineTotal, 0);
  }, [cartLines]);

  const lowStockProducts = useMemo(() => {
    return state.products.filter(
      (product) => product.stock <= Math.max(product.minimumStock, state.settings.stockAlertThreshold)
    );
  }, [state.products, state.settings.stockAlertThreshold]);

  const addToCart = useCallback((productId: string) => {
    setState((current) => {
      const product = productByIdRef.current.get(productId) ?? current.products.find((item) => item.id === productId);
      if (!product || product.stock <= 0) {
        return current;
      }

      const existing = current.cart.find((item) => item.productId === productId);
      const nextCart = existing
        ? current.cart.map((item) =>
            item.productId === productId
              ? {
                  ...item,
                  quantity: Math.min(item.quantity + 1, product.stock),
                }
              : item
          )
        : [...current.cart, { productId, quantity: 1 }];

      return {
        ...current,
        cart: nextCart,
      };
    });
  }, []);

  const updateCartQuantity = useCallback((productId: string, quantity: number) => {
    setState((current) => {
      const product = productByIdRef.current.get(productId) ?? current.products.find((item) => item.id === productId);
      if (!product) {
        return current;
      }

      const nextQuantity = Math.max(0, Math.min(quantity, product.stock));
      return {
        ...current,
        cart:
          nextQuantity === 0
            ? current.cart.filter((item) => item.productId !== productId)
            : current.cart.map((item) =>
                item.productId === productId ? { ...item, quantity: nextQuantity } : item
              ),
      };
    });
  }, []);

  const removeFromCart = useCallback((productId: string) => {
    setState((current) => ({
      ...current,
      cart: current.cart.filter((item) => item.productId !== productId),
    }));
  }, []);

  const setPaymentMethod = useCallback((method: PaymentMethod) => {
    setState((current) => ({
      ...current,
      paymentMethod: method,
    }));
  }, []);

  async function checkout(paidAmount?: number, idempotencyKey?: string) {
    if (state.cart.length === 0) {
      return null;
    }

    if (isCheckingOutRef.current) {
      return null;
    }
    isCheckingOutRef.current = true;

    try {
      const clientRef =
        idempotencyKey ||
        `pos_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;

      const response = await requestJson<{
        transaction: Transaction;
        products: Product[];
      }>("/api/transactions", {
        method: "POST",
        body: JSON.stringify({
          paymentMethod: state.paymentMethod,
          paidAmount,
          externalRef: clientRef,
          items: state.cart.map((item) => ({
            productId: item.productId,
            quantity: item.quantity,
          })),
        }),
      });

      setState((current) => ({
        ...current,
        cart: [],
        transactions: [response.transaction, ...current.transactions.filter((t) => t.id !== response.transaction.id)],
        products: response.products,
      }));

      const transaction = response.transaction;
      return transaction;
    } finally {
      isCheckingOutRef.current = false;
    }
  }

  async function deleteTransaction(transactionId: string) {
    const response = await requestJson<{
      deletedTransactionId: string;
      products: Product[];
    }>(`/api/transactions/${transactionId}`, {
      method: "DELETE",
    });

    setState((current) => ({
      ...current,
      transactions: current.transactions.filter((t) => t.id !== transactionId),
      products: response.products,
    }));

    window.dispatchEvent(new CustomEvent("pcm-reports-updated", { detail: { action: "transaction_deleted" } }));
    window.dispatchEvent(new CustomEvent("cashier-shift-updated"));
    window.dispatchEvent(new CustomEvent("tokomu-daily-closing-updated"));
  }

  async function addProduct(draft: ProductDraft) {
    const response = await requestJson<{ product: Product }>("/api/products", {
      method: "POST",
      body: JSON.stringify(draft),
    });

    setState((current) => ({
      ...current,
      products: [response.product, ...current.products],
    }));

    return response.product;
  }

  async function updateProduct(productId: string, draft: ProductDraft) {
    const response = await requestJson<{ product: Product }>(`/api/products/${productId}`, {
      method: "PATCH",
      body: JSON.stringify(draft),
    });

    setState((current) => ({
      ...current,
      products: current.products.map((product) =>
        product.id === productId ? response.product : product
      ),
    }));
  }

  async function deleteProduct(productId: string) {
    await requestJson<{ product: Product }>(`/api/products/${productId}`, {
      method: "DELETE",
    });

    setState((current) => ({
      ...current,
      products: current.products.filter((product) => product.id !== productId),
      cart: current.cart.filter((item) => item.productId !== productId),
    }));
  }

  async function deleteProducts(productIds: string[]) {
    if (productIds.length === 0) return;
    const response = await requestJson<{ deletedIds: string[]; count: number }>("/api/products", {
      method: "DELETE",
      body: JSON.stringify({ ids: productIds }),
    });

    const deletedSet = new Set(response.deletedIds);
    setState((current) => ({
      ...current,
      products: current.products.filter((product) => !deletedSet.has(product.id)),
      cart: current.cart.filter((item) => !deletedSet.has(item.productId)),
    }));
  }

  async function restockProduct(productId: string, quantity: number) {
    const response = await requestJson<{ product: Product }>(
      `/api/products/${productId}/restock`,
      {
        method: "POST",
        body: JSON.stringify({ quantity }),
      }
    );

    setState((current) => ({
      ...current,
      products: current.products.map((product) =>
        product.id === productId ? response.product : product
      ),
    }));
  }

  async function addDebt(draft: DebtDraft) {
    const response = await requestJson<{ debt: Debt }>("/api/debts", {
      method: "POST",
      body: JSON.stringify(draft),
    });

    setState((current) => ({
      ...current,
      debts: [response.debt, ...current.debts],
    }));
  }

  async function markDebtPaid(debtId: string) {
    const response = await requestJson<{ debt: Debt }>(`/api/debts/${debtId}`, {
      method: "PATCH",
      body: JSON.stringify({ isPaid: true }),
    });

    setState((current) => ({
      ...current,
      debts: current.debts.map((debt) =>
        debt.id === debtId ? response.debt : debt
      ),
    }));
  }

  async function sendDebtReminder(debtId: string) {
    const response = await requestJson<{ debt: Debt }>(`/api/debts/${debtId}/remind`, {
      method: "POST",
    });

    setState((current) => ({
      ...current,
      debts: current.debts.map((debt) =>
        debt.id === debtId ? response.debt : debt
      ),
    }));

    return response.debt;
  }

  async function updateSettings(settings: Partial<Settings>) {
    const response = await requestJson<{ settings: Settings }>("/api/settings", {
      method: "PATCH",
      body: JSON.stringify(settings),
    });

    setState((current) => ({
      ...current,
      paymentMethod: response.settings.enabledPayments.includes(current.paymentMethod)
        ? current.paymentMethod
        : response.settings.enabledPayments[0] ?? "Tunai",
      settings: response.settings,
    }));
  }

  async function resetWorkspace() {
    const response = await requestJson<{ appState: AppState }>("/api/bootstrap/reset", {
      method: "POST",
    });
    setState((current) => ({
      ...response.appState,
      cart: [],
      paymentMethod: response.appState.settings.enabledPayments.includes(current.paymentMethod)
        ? current.paymentMethod
        : response.appState.paymentMethod,
    }));
  }

  async function refreshWorkspace() {
    await loadWorkspace();
  }

  return (
    <AppStateContext.Provider
      value={{
        ...state,
        dataState,
        cartLines,
        cartTotal,
        lowStockProducts,
        addToCart,
        updateCartQuantity,
        removeFromCart,
        setPaymentMethod,
        checkout,
        deleteTransaction,
        addProduct,
        updateProduct,
        deleteProduct,
        deleteProducts,
        restockProduct,
        addDebt,
        markDebtPaid,
        sendDebtReminder,
        updateSettings,
        resetWorkspace,
        refreshWorkspace,
        retryWorkspace,
      }}
    >
      {children}
    </AppStateContext.Provider>
  );
}

export function useAppState() {
  const value = useContext(AppStateContext);
  if (!value) {
    throw new Error("useAppState harus dipakai di dalam AppStateProvider.");
  }

  return value;
}
