"use client";

import { useCallback, useEffect, useMemo, useState } from "react";

const API_URL =
  process.env.NEXT_PUBLIC_API_URL || "http://127.0.0.1:8000";

type Product = {
  item_id: number;
  item: {
    name: string;
    Uk: number;
    description?: string;
    price: number;
    stock: number;
    reject?: number;
  };
};

type ProductForm = {
  item_id: string;
  name: string;
  Uk: string;
  description: string;
  price: string;
  stock: string;
  reject: string;
};

const emptyForm: ProductForm = {
  item_id: "",
  name: "",
  Uk: "39",
  description: "",
  price: "",
  stock: "",
  reject: "0",
};

export default function Home() {
  const [products, setProducts] = useState<Product[]>([]);
  const [token, setToken] = useState("");
  const [authReady, setAuthReady] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [idMessage, setIdMessage] = useState("");
  const [foundProduct, setFoundProduct] = useState(false);

  const [search, setSearch] = useState("");
  const [activePage, setActivePage] = useState<"dashboard" | "inventory">(
    "dashboard"
  );

  const [form, setForm] = useState<ProductForm>(emptyForm);
  const [selectedId, setSelectedId] = useState<number | null>(null);

  // =====================================
  // JWT AUTHENTICATION
  // =====================================

  const getToken = useCallback(async (): Promise<string> => {
    const savedToken = localStorage.getItem("solestock_token");

    if (savedToken) {
      try {
        const check = await fetch(`${API_URL}/me`, {
          headers: {
            Authorization: `Bearer ${savedToken}`,
          },
        });

        if (check.ok) {
          setToken(savedToken);
          return savedToken;
        }
      } catch {
        // Login ulang jika token tidak dapat diperiksa.
      }

      localStorage.removeItem("solestock_token");
    }

    const response = await fetch(`${API_URL}/login`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        username: "admin",
        password: "agung123",
      }),
    });

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.detail || "Gagal mendapatkan JWT.");
    }

    localStorage.setItem("solestock_token", data.access_token);
    setToken(data.access_token);

    return data.access_token;
  }, []);

  // =====================================
  // GET ALL PRODUCTS
  // =====================================

  const loadProducts = useCallback(async () => {
    try {
      setLoading(true);

      const response = await fetch(`${API_URL}/items`);

      if (!response.ok) {
        throw new Error("Gagal mengambil data produk.");
      }

      const data: Product[] = await response.json();

      setProducts(data);

      setSelectedId((previous) => {
        if (
          previous !== null &&
          data.some((product) => product.item_id === previous)
        ) {
          return previous;
        }

        return data.length > 0 ? data[0].item_id : null;
      });
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Terjadi kesalahan."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  // =====================================
  // INITIALIZATION
  // =====================================

  useEffect(() => {
    let cancelled = false;

    async function initialize() {
      try {
        await getToken();

        if (!cancelled) {
          await loadProducts();
        }
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof Error
              ? err.message
              : "Gagal menghubungkan API."
          );
        }
      } finally {
        if (!cancelled) {
          setAuthReady(true);
        }
      }
    }

    initialize();

    return () => {
      cancelled = true;
    };
  }, [getToken, loadProducts]);

  // =====================================
  // AUTHORIZED REQUEST WITH JWT
  // =====================================

  const authorizedRequest = async (
    url: string,
    options: RequestInit = {}
  ): Promise<Response> => {
    let currentToken =
      token || localStorage.getItem("solestock_token");

    if (!currentToken) {
      currentToken = await getToken();
    }

    const makeRequest = (jwt: string) =>
      fetch(url, {
        ...options,
        headers: {
          "Content-Type": "application/json",
          ...options.headers,
          Authorization: `Bearer ${jwt}`,
        },
      });

    let response = await makeRequest(currentToken);

    if (response.status === 401) {
      localStorage.removeItem("solestock_token");
      currentToken = await getToken();
      response = await makeRequest(currentToken);
    }

    return response;
  };

  // =====================================
  // FORM HANDLING
  // =====================================

  const updateForm = (key: keyof ProductForm, value: string) => {
    setForm((previous) => ({
      ...previous,
      [key]: value,
    }));
  };

  const resetForm = () => {
    setForm(emptyForm);
    setFoundProduct(false);
    setIdMessage("");
  };

  // =====================================
  // AUTO GET PRODUCT BY ID
  // =====================================

  useEffect(() => {
    const id = Number(form.item_id);

    if (!form.item_id || !Number.isInteger(id) || id <= 0) {
      setFoundProduct(false);
      setIdMessage("");
      return;
    }

    let cancelled = false;

    const timer = setTimeout(async () => {
      try {
        const response = await fetch(`${API_URL}/items/${id}`);

        if (cancelled) return;

        if (response.status === 404) {
          setFoundProduct(false);
          setIdMessage(
            `ID ${id} belum ditemukan. Silakan gunakan tombol Tambah.`
          );
          return;
        }

        if (!response.ok) {
          setFoundProduct(false);
          setIdMessage("Gagal mengambil data produk.");
          return;
        }

        const data: Product = await response.json();

        if (cancelled) return;

        setForm({
          item_id: String(data.item_id),
          name: data.item.name,
          Uk: String(data.item.Uk),
          description: data.item.description || "",
          price: String(data.item.price),
          stock: String(data.item.stock),
          reject: String(data.item.reject ?? 0),
        });

        setFoundProduct(true);
        setIdMessage(`Produk ID ${data.item_id} berhasil ditemukan.`);
      } catch {
        if (!cancelled) {
          setFoundProduct(false);
          setIdMessage("Tidak dapat terhubung ke server.");
        }
      }
    }, 500);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [form.item_id]);

  // =====================================
  // VALIDATE FORM
  // =====================================

  const getPayload = () => {
    const productId = Number(form.item_id);

    if (!Number.isInteger(productId) || productId <= 0) {
      throw new Error("ID produk harus berupa angka lebih dari 0.");
    }

    const payload = {
      name: form.name.trim(),
      Uk: Number(form.Uk),
      description: form.description.trim(),
      price: Number(form.price),
      stock: Number(form.stock),
      reject: Number(form.reject || 0),
    };

    if (
      !payload.name ||
      !Number.isInteger(payload.Uk) ||
      payload.Uk < 35 ||
      payload.Uk > 42 ||
      !Number.isFinite(payload.price) ||
      payload.price < 0 ||
      !Number.isInteger(payload.stock) ||
      payload.stock < 0 ||
      !Number.isInteger(payload.reject) ||
      payload.reject < 0
    ) {
      throw new Error("Periksa kembali data produk.");
    }

    return { productId, payload };
  };

  // =====================================
  // POST - ADD PRODUCT
  // =====================================

  const handleAdd = async () => {
    setError("");
    setSuccess("");

    try {
      const { productId, payload } = getPayload();

      if (foundProduct) {
        throw new Error(
          "ID produk sudah terdaftar. Gunakan tombol Update."
        );
      }

      setSaving(true);

      const response = await authorizedRequest(
        `${API_URL}/items/${productId}`,
        {
          method: "POST",
          body: JSON.stringify(payload),
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          typeof data.detail === "string"
            ? data.detail
            : "Gagal menambahkan produk."
        );
      }

      setSuccess(`Produk ID ${productId} berhasil ditambahkan.`);
      setSelectedId(productId);

      resetForm();

      // Ambil ulang data produk dari backend.
      await loadProducts();

      // Scroll otomatis ke produk yang baru ditambahkan.
      setTimeout(() => {
        document
          .getElementById(`product-row-${productId}`)
          ?.scrollIntoView({
            behavior: "smooth",
            block: "center",
          });
      }, 400);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Gagal menambahkan produk."
      );
    } finally {
      setSaving(false);
    }
  };

  // =====================================
  // PUT - UPDATE PRODUCT
  // =====================================

  const handleUpdate = async () => {
    setError("");
    setSuccess("");

    try {
      if (!foundProduct) {
        throw new Error("Pilih atau cari produk terlebih dahulu.");
      }

      const { productId, payload } = getPayload();

      setSaving(true);

      const response = await authorizedRequest(
        `${API_URL}/items/${productId}`,
        {
          method: "PUT",
          body: JSON.stringify(payload),
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          typeof data.detail === "string"
            ? data.detail
            : "Gagal memperbarui produk."
        );
      }

      setSuccess(`Produk ID ${productId} berhasil diperbarui.`);
      setSelectedId(productId);

      await loadProducts();

      setTimeout(() => {
        document
          .getElementById(`product-row-${productId}`)
          ?.scrollIntoView({
            behavior: "smooth",
            block: "center",
          });
      }, 400);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Gagal memperbarui produk."
      );
    } finally {
      setSaving(false);
    }
  };

  // =====================================
  // DELETE PRODUCT
  // =====================================

  const handleDelete = async (productId: number) => {
    setError("");
    setSuccess("");

    if (
      !window.confirm(
        `Yakin ingin menghapus produk ID ${productId}?`
      )
    ) {
      return;
    }

    try {
      setSaving(true);

      const response = await authorizedRequest(
        `${API_URL}/items/${productId}`,
        {
          method: "DELETE",
        }
      );

      if (!response.ok) {
        const data = await response.json();
        throw new Error(data.detail || "Gagal menghapus produk.");
      }

      setSuccess(`Produk ID ${productId} berhasil dihapus.`);

      if (selectedId === productId) {
        setSelectedId(null);
      }

      if (Number(form.item_id) === productId) {
        resetForm();
      }

      await loadProducts();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Gagal menghapus produk."
      );
    } finally {
      setSaving(false);
    }
  };

  // =====================================
  // EDIT BUTTON - OPEN FORM AND SCROLL
  // =====================================

  const openUpdateForm = (product: Product) => {
    setForm({
      item_id: String(product.item_id),
      name: product.item.name,
      Uk: String(product.item.Uk),
      description: product.item.description || "",
      price: String(product.item.price),
      stock: String(product.item.stock),
      reject: String(product.item.reject ?? 0),
    });

    setFoundProduct(true);
    setIdMessage(`Produk ID ${product.item_id} berhasil ditemukan.`);
    setError("");
    setSuccess("");
    setActivePage("inventory");

    setTimeout(() => {
      document.getElementById("inventory-form")?.scrollIntoView({
        behavior: "smooth",
        block: "start",
      });
    }, 200);
  };

  // =====================================
  // SELECT PRODUCT
  // =====================================

  const selectProduct = (product: Product) => {
    setSelectedId(product.item_id);
  };

  // =====================================
  // STATISTICS
  // =====================================

  const totalProducts = products.length;

  const totalStock = products.reduce(
    (total, product) => total + product.item.stock,
    0
  );

  const totalValue = products.reduce(
    (total, product) =>
      total + product.item.price * product.item.stock,
    0
  );

  const lowStock = products.filter(
    (product) => product.item.stock <= 5
  ).length;

  const totalReject = products.reduce(
    (total, product) => total + (product.item.reject ?? 0),
    0
  );

  // =====================================
  // SEARCH
  // =====================================

  const filteredProducts = useMemo(() => {
    const keyword = search.toLowerCase();

    return products.filter(
      (product) =>
        product.item.name.toLowerCase().includes(keyword) ||
        String(product.item_id).includes(keyword) ||
        String(product.item.Uk).includes(keyword)
    );
  }, [products, search]);

  // =====================================
  // JSON PREVIEW
  // =====================================

  const selectedProduct =
    products.find((product) => product.item_id === selectedId) ||
    products[0] ||
    null;

  const selectedJSON = selectedProduct
    ? {
        item_id: selectedProduct.item_id,
        ...selectedProduct.item,
      }
    : null;

  // =====================================
  // FORMAT RUPIAH
  // =====================================

  const formatRupiah = (value: number) =>
    new Intl.NumberFormat("id-ID", {
      style: "currency",
      currency: "IDR",
      maximumFractionDigits: 0,
    }).format(value);

  // =====================================
  // LOADING SCREEN
  // =====================================

  if (!authReady) {
    return (
      <main className="loading-screen">
        <div className="loading-logo">S.</div>
        <h2>SOLESTOCK</h2>
        <p>Connecting to inventory system...</p>
      </main>
    );
  }

  // =====================================
  // MAIN UI
  // =====================================

  return (
    <main className="app-shell">
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-logo">S.</div>
          <div>
            <h2>SOLESTOCK</h2>
            <span>SHOE INVENTORY</span>
          </div>
        </div>

        <div className="sidebar-label">WORKSPACE</div>

        <button
          className={`nav-item ${
            activePage === "dashboard" ? "active" : ""
          }`}
          onClick={() => setActivePage("dashboard")}
        >
          <span>▦</span>
          Dashboard
        </button>

        <button
          className={`nav-item ${
            activePage === "inventory" ? "active" : ""
          }`}
          onClick={() => setActivePage("inventory")}
        >
          <span>▤</span>
          Inventory
        </button>

        <div className="sidebar-bottom">
          <div className="connection-indicator">
            <span className="connection-dot" />
            <div>
              <strong>System Connected</strong>
              <small>FastAPI · JWT Protected</small>
            </div>
          </div>

          <div className="sidebar-footer">
            SOLESTOCK © 2026
          </div>
        </div>
      </aside>

      <section className="main-content">
        <header className="topbar">
          <div>
            <span className="breadcrumb">Workspace / </span>
            <strong>
              {activePage === "dashboard" ? "Dashboard" : "Inventory"}
            </strong>
          </div>

          <div className="topbar-right">
            <div className="admin-avatar">A</div>
            <div className="admin-info">
              <strong>Administrator</strong>
              <span>Inventory Manager</span>
            </div>
          </div>
        </header>

        {/* Tema kuning (dari hafizh) hanya aktif di halaman Inventory,
          supaya Dashboard (dari salwa) tidak ikut berubah. */}
        <div
          className={`page-content ${
            activePage === "inventory" ? "inventory-theme" : ""
          }`}
        >
          {error && (
            <div className="alert alert-error">
              <span>!</span>
              {error}
              <button onClick={() => setError("")}>×</button>
            </div>
          )}

          {success && (
            <div className="alert alert-success">
              <span>✓</span>
              {success}
              <button onClick={() => setSuccess("")}>×</button>
            </div>
          )}

          <div className="page-heading">
            <div>
              <span className="eyebrow">
                {activePage === "dashboard"
                  ? "INVENTORY MANAGEMENT SYSTEM"
                  : "PRODUCT MANAGEMENT"}
              </span>

              <h1>
                {activePage === "dashboard"
                  ? "Dashboard Overview"
                  : "Product Inventory"}
              </h1>

              <p>
                {activePage === "dashboard"
                  ? "Kelola dan pantau seluruh produk sepatu dalam satu tempat."
                  : "Tambah, cari, perbarui, dan hapus produk melalui satu form."}
              </p>
            </div>
          </div>

          {activePage === "dashboard" && (
            <div className="stats-grid">
              <div className="stats-row stats-row-top">
                <div className="stat-card">
                  <div className="stat-top">
                    <span>Total Products</span>
                    <div className="stat-icon orange">▤</div>
                  </div>
                  <h2>{totalProducts}</h2>
                  <p>Produk terdaftar</p>
                </div>

                <div className="stat-card">
                  <div className="stat-top">
                    <span>Total Stock</span>
                    <div className="stat-icon blue">▦</div>
                  </div>
                  <h2>{totalStock}</h2>
                  <p>Unit tersedia</p>
                </div>

                <div className="stat-card stat-reject-card">
                  <div className="stat-top">
                    <span>Rejected Items</span>
                    <div className="stat-icon red stat-reject-badge">×</div>
                  </div>
                  <h2>{totalReject}</h2>
                  <p>Barang reject / rusak</p>
                </div>
              </div>

              <div className="stats-row stats-row-bottom">
                <div className="stat-card">
                  <div className="stat-top">
                    <span>Low Stock</span>
                    <div className="stat-icon red">!</div>
                  </div>
                  <h2>{lowStock}</h2>
                  <p>Produk stok ≤ 5</p>
                </div>

                <div className="stat-card stat-value-card">
                  <div className="stat-top">
                    <span>Inventory Value</span>
                    <div className="stat-icon green">Rp</div>
                  </div>
                  <h2 className="value-number">
                    {formatRupiah(totalValue)}
                  </h2>
                  <p>Estimasi nilai stok</p>
                </div>
              </div>
            </div>
          )}

          {/* INVENTORY TABLE */}

          <div className="inventory-panel">
            <div className="panel-heading">
              <div>
                <h2>
                  {activePage === "dashboard"
                    ? "Recent Inventory"
                    : "All Products"}
                </h2>
                <p>Daftar produk dan informasi inventaris.</p>
              </div>

              <div className="table-tools">
                <div className="search-box">
                  <span>⌕</span>
                  <input
                    type="text"
                    placeholder="Cari ID atau nama produk..."
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                  />
                </div>

                <button
                  className="refresh-button"
                  onClick={loadProducts}
                  title="Refresh data"
                >
                  ↻
                </button>
              </div>
            </div>

            <div className="table-wrapper">
              <table>
                <thead>
                  <tr>
                    <th>PRODUCT ID</th>
                    <th>PRODUCT</th>
                    <th>SIZE</th>
                    <th>PRICE</th>
                    <th>STOCK</th>
                    <th>STATUS</th>
                    <th>ACTION</th>
                  </tr>
                </thead>

                <tbody>
                  {loading ? (
                    <tr>
                      <td colSpan={7} className="empty-state">
                        Loading product data...
                      </td>
                    </tr>
                  ) : filteredProducts.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="empty-state">
                        Belum ada produk yang ditemukan.
                      </td>
                    </tr>
                  ) : (
                    filteredProducts.map((product) => (
                      <tr
                        id={`product-row-${product.item_id}`}
                        key={product.item_id}
                        onClick={() => selectProduct(product)}
                        className={
                          selectedId === product.item_id
                            ? "selected-row"
                            : ""
                        }
                        style={{ cursor: "pointer" }}
                      >
                        <td>
                          <span className="product-id">
                            #{product.item_id}
                          </span>
                        </td>

                        <td>
                          <div className="product-cell">
                            <div className="product-thumbnail">
                              {product.item.name
                                .charAt(0)
                                .toUpperCase()}
                            </div>

                            <div>
                              <strong>{product.item.name}</strong>
                              <small>
                                {product.item.description ||
                                  "No description"}
                              </small>
                            </div>
                          </div>
                        </td>

                        <td>EU {product.item.Uk}</td>

                        <td className="price-cell">
                          {formatRupiah(product.item.price)}
                        </td>

                        <td>{product.item.stock} unit</td>

                        <td>
                          <span
                            className={`stock-status ${
                              product.item.stock === 0
                                ? "out"
                                : product.item.stock <= 5
                                ? "low"
                                : "available"
                            }`}
                          >
                            {product.item.stock === 0
                              ? "Out of Stock"
                              : product.item.stock <= 5
                              ? "Low Stock"
                              : "Available"}
                          </span>
                        </td>

                        <td>
                          <div className="action-buttons">
                            <button
                              type="button"
                              className="edit-button"
                              title="Update produk"
                              onClick={(e) => {
                                e.stopPropagation();
                                openUpdateForm(product);
                              }}
                            >
                              ✎
                            </button>

                            <button
                              type="button"
                              className="delete-button"
                              title="Hapus produk"
                              disabled={saving}
                              onClick={(e) => {
                                e.stopPropagation();
                                handleDelete(product.item_id);
                              }}
                            >
                              ×
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            <div className="table-footer">
              <span>
                Showing {filteredProducts.length} of {totalProducts} products
              </span>
              <span>SOLESTOCK Inventory</span>
            </div>
          </div>

          {/* JSON PREVIEW */}

          {activePage === "dashboard" && (
            <div className="json-preview-panel">
              <div className="json-preview-header">
                <div>
                  <h2>JSON Preview</h2>
                  <p>
                    {selectedProduct
                      ? `Preview JSON selected item (ID ${selectedProduct.item_id})`
                      : "Belum ada data produk."}
                  </p>
                </div>

                <span className="json-badge">JSON</span>
              </div>

              <pre className="json-content">
                {selectedJSON
                  ? JSON.stringify(selectedJSON, null, 2)
                  : "Tidak ada data untuk ditampilkan."}
              </pre>
            </div>
          )}

          {/* INVENTORY FORM */}

          {activePage === "inventory" && (
            <div
              className="product-form-container"
              id="inventory-form"
            >
              <div className="form-heading">
                <div>
                  <span className="eyebrow">PRODUCT MANAGEMENT</span>
                  <h2>Product Form</h2>
                </div>

                <span className="json-badge"></span>
              </div>

              <form
                className="product-form"
                onSubmit={(e) => e.preventDefault()}
              >
                <div className="form-section-title">
                  <div className="section-icon">▤</div>
                  <div>
                    <h3>Product Information</h3>
                    <p>Lengkapi informasi produk sepatu.</p>
                  </div>
                </div>

                <div className="form-grid">
                  <div className="form-group">
                    <label>Product ID</label>
                    <input
                      type="number"
                      placeholder="Contoh: 1001"
                      value={form.item_id}
                      min="1"
                      onChange={(e) => {
                        const newId = e.target.value;

                        setForm({
                          ...emptyForm,
                          item_id: newId,
                        });

                        setFoundProduct(false);
                        setIdMessage("");
                        setError("");
                        setSuccess("");
                      }}
                    />

                    <small>
                      Ketik ID untuk mencari data produk secara otomatis.
                    </small>

                    {idMessage && (
                      <small className="id-message">
                        {idMessage}
                      </small>
                    )}
                  </div>

                  <div className="form-group">
                    <label>Product Name</label>
                    <input
                      type="text"
                      placeholder="Contoh: Nike Air Force 1"
                      value={form.name}
                      onChange={(e) =>
                        updateForm("name", e.target.value)
                      }
                    />
                  </div>

                  <div className="form-group">
                    <label>Shoe Size</label>
                    <select
                      value={form.Uk}
                      onChange={(e) =>
                        updateForm("Uk", e.target.value)
                      }
                    >
                      {Array.from(
                        { length: 8 },
                        (_, i) => i + 35
                      ).map((size) => (
                        <option key={size} value={size}>
                          EU {size}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="form-group">
                    <label>Price (IDR)</label>
                    <input
                      type="number"
                      placeholder="Contoh: 850000"
                      value={form.price}
                      min="0"
                      onChange={(e) =>
                        updateForm("price", e.target.value)
                      }
                    />
                  </div>

                  <div className="form-group">
                    <label>Stock Quantity</label>
                    <input
                      type="number"
                      placeholder="Contoh: 20"
                      value={form.stock}
                      min="0"
                      onChange={(e) =>
                        updateForm("stock", e.target.value)
                      }
                    />
                  </div>

                  <div className="form-group">
                    <label>Reject Quantity</label>
                    <input
                      type="number"
                      placeholder="Contoh: 2"
                      value={form.reject}
                      min="0"
                      onChange={(e) =>
                        updateForm("reject", e.target.value)
                      }
                    />
                  </div>

                  <div className="form-group full-width">
                    <label>Product Description</label>
                    <textarea
                      placeholder="Masukkan deskripsi produk..."
                      value={form.description}
                      onChange={(e) =>
                        updateForm("description", e.target.value)
                      }
                      rows={4}
                    />
                  </div>
                </div>

                {/* THREE CRUD BUTTONS */}

                <div className="form-actions crud-actions">
                  <button
                    type="button"
                    className="button-primary"
                    onClick={handleAdd}
                    disabled={saving}
                  >
                    ＋ {saving ? "Processing..." : "Tambah"}
                  </button>

                  <button
                    type="button"
                    className="button-update"
                    onClick={handleUpdate}
                    disabled={saving || !foundProduct}
                  >
                    ✎ Update
                  </button>

                  <button
                    type="button"
                    className="button-delete"
                    onClick={() => {
                      const id = Number(form.item_id);

                      if (
                        Number.isInteger(id) &&
                        id > 0 &&
                        foundProduct
                      ) {
                        handleDelete(id);
                      }
                    }}
                    disabled={saving || !foundProduct}
                  >
                    × Delete
                  </button>
                </div>
              </form>
            </div>
          )}
        </div>
      </section>
    </main>
  );
}
