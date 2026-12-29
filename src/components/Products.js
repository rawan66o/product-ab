
import { useEffect, useState } from "react";
import axios from "axios";
import { Link } from "react-router-dom";
import "./Products.css";
import gh from "./images/photo_2026-12-26_12-20-23.jpg";
import offer2 from "./images/photo_2026-12-26_12-20-31.jpg";
function Products() {
  const API_URL = "https://abdbac2-11.onrender.com";

  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [sortOrder, setSortOrder] = useState("default");

  const [exchangeRate, setExchangeRate] = useState("");
  const [savingRate, setSavingRate] = useState(false);
  const [rateMessage, setRateMessage] = useState("");

  const [showAddForm, setShowAddForm] = useState(false);
  const [editId, setEditId] = useState(null);

  const emptyForm = {
    name: "",
    type: "",
    size: "",
    color: "",
    price_usd_input: "",
    quantity: "",
  };

  const [formData, setFormData] = useState(emptyForm);

  const user = localStorage.getItem("user");

  // =========================
  // العروض الثابتة
  // =========================

  // const offers = [
  //   {
  //     id: 1,
  //     name: "أكياس خسارة",
  //     description:
  //       "اشتري 150 كيلو واحصل على هدية عبارة عن تخفيض بالسعر.",
  //     image: "/offers/khasara.jpg",
  //     badge: "عرض خاص 🎁",
  //   },
  //   {
  //     id: 2,
  //     name: "أكياس غنى",
  //     description:
  //       "استمتع بعروضنا المميزة على منتجات أكياس غنى.",
  //     image: "/offers/ghina.jpg",
  //     badge: "عرض مميز ✨",
  //   },
  // ];

  // =========================
  // جلب المنتجات
  // =========================

  const getProducts = async () => {
    try {
      setLoading(true);
      setError("");

      const response = await axios.get(
        `${API_URL}/products`,
        { timeout: 20000 }
      );

      if (!Array.isArray(response.data)) {
        setProducts([]);
        setError("بيانات المنتجات غير صحيحة");
        return;
      }

      const productsData = response.data;
      setProducts(productsData);

      const productWithRate = productsData.find(
        (product) =>
          product.price_syp !== undefined &&
          product.price_syp !== null &&
          product.price_syp !== "" &&
          Number(product.price_syp) > 0
      );

      if (productWithRate) {
        setExchangeRate(Number(productWithRate.price_syp));
      } else {
        setExchangeRate("");
      }

    } catch (error) {
      console.log("GET PRODUCTS ERROR:", error);

      if (error.response) {
        setError(
          `حدث خطأ أثناء جلب المنتجات (${error.response.status})`
        );
      } else if (error.code === "ECONNABORTED") {
        setError("السيرفر تأخر بالاستجابة");
      } else {
        setError("تعذر الاتصال بالسيرفر");
      }

    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    getProducts();
  }, []);

  // =========================
  // ترتيب المنتجات
  // =========================

  const sortedProducts = [...products].sort((a, b) => {
    const nameA = String(a.name || "").trim();
    const nameB = String(b.name || "").trim();

    if (sortOrder === "asc") {
      return nameA.localeCompare(nameB, "ar");
    }

    if (sortOrder === "desc") {
      return nameB.localeCompare(nameA, "ar");
    }

    return 0;
  });

  // =========================
  // تنسيق الأسعار
  // =========================

  const getUsdPrice = (priceUsd) => {
    const usd = Number(priceUsd);

    if (
      priceUsd === undefined ||
      priceUsd === null ||
      priceUsd === "" ||
      !Number.isFinite(usd) ||
      usd < 0
    ) {
      return "غير محدد";
    }

    return usd.toLocaleString("en-US", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
  };

  const getSyrianPrice = (priceUsd) => {
    const usd = Number(priceUsd);
    const rate = Number(exchangeRate);

    if (
      priceUsd === undefined ||
      priceUsd === null ||
      priceUsd === "" ||
      !Number.isFinite(usd) ||
      !Number.isFinite(rate) ||
      usd < 0 ||
      rate <= 0
    ) {
      return "غير محدد";
    }

    return (usd * rate).toLocaleString("en-US", {
      maximumFractionDigits: 0,
    });
  };

  // =========================
  // تغيير سعر الصرف
  // =========================

  const handleExchangeRateChange = (e) => {
    setExchangeRate(e.target.value);
    setRateMessage("");
  };

  // =========================
  // حفظ سعر الصرف
  // =========================

  const saveExchangeRate = async () => {
    const rate = Number(exchangeRate);

    if (
      exchangeRate === "" ||
      !Number.isFinite(rate) ||
      rate <= 0
    ) {
      setRateMessage("يرجى إدخال سعر تحويل صحيح");
      return;
    }

    if (products.length === 0) {
      setRateMessage("لا يوجد منتجات في قاعدة البيانات");
      return;
    }

    try {
      setSavingRate(true);
      setRateMessage("");

      const rateProduct =
        products.find(
          (product) =>
            product.price_syp !== undefined &&
            product.price_syp !== null &&
            product.price_syp !== ""
        ) || products[0];

      await axios.patch(
        `${API_URL}/products/${rateProduct.id}`,
        { price_syp: rate },
        { timeout: 20000 }
      );

      setProducts((prevProducts) =>
        prevProducts.map((product) =>
          String(product.id) === String(rateProduct.id)
            ? { ...product, price_syp: rate }
            : product
        )
      );

      setRateMessage("تم حفظ سعر التحويل بنجاح ✓");

    } catch (error) {
      console.log("SAVE RATE ERROR:", error);

      if (error.code === "ECONNABORTED") {
        setRateMessage("السيرفر تأخر بالاستجابة ❌");
      } else if (error.response) {
        setRateMessage(
          `فشل الحفظ ❌ (${error.response.status})`
        );
      } else {
        setRateMessage("تعذر الاتصال بالسيرفر ❌");
      }

    } finally {
      setSavingRate(false);
    }
  };

  // =========================
  // تغيير حقول النموذج
  // =========================

  const handleChange = (e) => {
    const { name, value } = e.target;

    if (name === "size") {
      const cleanedValue = value.replace(
        /[^\d×xX*()\-]/g,
        ""
      );

      setFormData((prev) => ({
        ...prev,
        size: cleanedValue,
      }));

      return;
    }

    if (name === "quantity") {
      const cleanedValue = value.replace(
        /[^\d-]/g,
        ""
      );

      setFormData((prev) => ({
        ...prev,
        quantity: cleanedValue,
      }));

      return;
    }

    setFormData((prev) => ({
      ...prev,
      [name]: value,
    }));
  };

  // =========================
  // التحقق من السعر
  // =========================

  const validatePrice = () => {
    const rate = Number(exchangeRate);
    const price = Number(formData.price_usd_input);

    if (!Number.isFinite(rate) || rate <= 0) {
      alert("يرجى تحديد سعر التحويل وحفظه أولاً");
      return false;
    }

    if (
      formData.price_usd_input === "" ||
      !Number.isFinite(price) ||
      price < 0
    ) {
      alert("يرجى إدخال سعر صحيح بالدولار");
      return false;
    }

    return true;
  };

  // =========================
  // فتح وإغلاق النموذج
  // =========================

  const openAddForm = () => {
    setFormData({ ...emptyForm });
    setEditId(null);
    setShowAddForm(true);
  };

  const closeForm = () => {
    setShowAddForm(false);
    setEditId(null);
    setFormData({ ...emptyForm });
  };

  // =========================
  // إضافة منتج
  // =========================

  const handleAdd = async (e) => {
    e.preventDefault();

    if (!validatePrice()) return;

    try {
      const newProduct = {
        name: formData.name,
        type: formData.type,
        size: formData.size,
        color: formData.color,
        price_usd: Number(formData.price_usd_input),
        price_syp: Number(exchangeRate),
        quantity: formData.quantity,
      };

      const response = await axios.post(
        `${API_URL}/products`,
        newProduct,
        { timeout: 20000 }
      );

      setProducts((prev) => [
        ...prev,
        response.data,
      ]);

      closeForm();
      alert("تمت إضافة المنتج بنجاح ✓");

    } catch (error) {
      console.log("ADD PRODUCT ERROR:", error);
      alert("حدث خطأ أثناء إضافة المنتج ❌");
    }
  };

  // =========================
  // حذف منتج
  // =========================

  const handleDelete = async (id) => {
    const confirmDelete = window.confirm(
      "هل أنت متأكد من حذف هذا المنتج؟"
    );

    if (!confirmDelete) return;

    try {
      await axios.delete(
        `${API_URL}/products/${id}`,
        { timeout: 20000 }
      );

      setProducts((prevProducts) =>
        prevProducts.filter(
          (product) => String(product.id) !== String(id)
        )
      );

      alert("تم حذف المنتج بنجاح ✓");

    } catch (error) {
      console.log("DELETE PRODUCT ERROR:", error);
      alert("حدث خطأ أثناء حذف المنتج ❌");
    }
  };

  // =========================
  // تعديل منتج
  // =========================

  const handleEdit = (product) => {
    setEditId(product.id);

    setFormData({
      name: product.name || "",
      type: product.type || "",

      size:
        product.size !== undefined &&
        product.size !== null
          ? String(product.size)
          : "",

      color: product.color || "",

      price_usd_input:
        product.price_usd !== undefined &&
        product.price_usd !== null
          ? String(product.price_usd)
          : "",

      quantity:
        product.quantity !== undefined &&
        product.quantity !== null
          ? String(product.quantity)
          : "",
    });

    setShowAddForm(true);
  };

  // =========================
  // حفظ التعديل
  // =========================

  const handleUpdate = async (e) => {
    e.preventDefault();

    if (!validatePrice()) return;

    try {
      const updatedProduct = {
        name: formData.name,
        type: formData.type,
        size: formData.size,
        color: formData.color,
        price_usd: Number(formData.price_usd_input),
        price_syp: Number(exchangeRate),
        quantity: formData.quantity,
      };

      const response = await axios.put(
        `${API_URL}/products/${editId}`,
        updatedProduct,
        { timeout: 20000 }
      );

      setProducts((prevProducts) =>
        prevProducts.map((product) =>
          String(product.id) === String(editId)
            ? response.data
            : product
        )
      );

      closeForm();
      alert("تم تعديل المنتج بنجاح ✓");

    } catch (error) {
      console.log("UPDATE PRODUCT ERROR:", error);
      alert("حدث خطأ أثناء تعديل المنتج ❌");
    }
  };

  // =========================
  // شاشة التحميل
  // =========================

  if (loading) {
    return (
      <div className="loading" dir="rtl">
        جاري تحميل المنتجات...
      </div>
    );
  }

  // =========================
  // الصفحة الرئيسية
  // =========================

  return (
    <div className="store-page" dir="rtl">

      {/* NAVBAR */}

      <nav className="store-navbar">

        <div className="store-logo">
          متجري
        </div>

        <div className="store-links">

          <Link to="/products">
            المنتجات
          </Link>

          <Link to="/checks">
            الشيكات
          </Link>

          <a
            href="https://wa.me/963967227179"
            target="_blank"
            rel="noopener noreferrer"
            className="whatsapp-link"
          >
            للتواصل
          </a>

          {user ? (
            <Link
              to="/dashboard"
              className="admin-login-btn"
            >
              لوحة التحكم
            </Link>
          ) : (
            <Link
              to="/login"
              className="admin-login-btn"
            >
              🔐 الأدمن
            </Link>
          )}

        </div>

      </nav>

      {/* CONTENT */}

      <main className="store-content">

        <div className="store-title">
          <h1>منتجاتنا</h1>
          <p>تصفح جميع المنتجات المتوفرة لدينا</p>
        </div>

        {error && (
          <div className="products-error">
            {error}
          </div>
        )}

        {/* =========================
            قسم العروضات
        ========================= */}

     {/* قسم العروضات */}
{/* <section className="offers-section">

  <h2 className="offers-title">🎁  عروضنا المميزة   </h2>

  <div className="offers-container">

   

    <div className="offer-item"> <h2>🎁 عروضنا المميزة</h2>
    <p>استفد من عروضنا الخاصة والهدايا المميزة</p>
 
      <img
        src={gh}
        alt="عرض أكياس خسارة"
      />
    </div>

    <div className="offer-item">
       <h2>🎁  عروضنا المميزة    </h2>
    <p>استفد من عروضنا الخاصة والهدايا المميزة</p>
 
      <img
        src={offer2}
        alt="عرض أكياس غنى"
      />
    </div>

  </div>

</section> */}
        {/* =========================
            سعر الصرف
        ========================= */}

        {user && (
          <div className="exchange-rate-box">

            <div className="exchange-rate-content">

              <span className="exchange-rate-label">
                سعر التحويل إلى الليرة السورية
              </span>

              <div className="exchange-rate-edit">

                <input
                  type="number"
                  min="1"
                  value={exchangeRate}
                  onChange={handleExchangeRateChange}
                  placeholder="أدخل سعر التحويل"
                />

                <span>ل.س</span>

                <button
                  type="button"
                  className="save-rate-btn"
                  onClick={saveExchangeRate}
                  disabled={savingRate}
                >
                  {savingRate ? "جاري الحفظ..." : "حفظ"}
                </button>

                {rateMessage && (
                  <div
                    className={
                      rateMessage.includes("بنجاح")
                        ? "rate-success"
                        : "rate-error"
                    }
                  >
                    {rateMessage}
                  </div>
                )}

              </div>

            </div>

          </div>
        )}

        {/* إضافة منتج */}

        {user && (
          <button
            className="add-product-btn"
            onClick={openAddForm}
          >
            + إضافة منتج
          </button>
        )}

        {/* ترتيب المنتجات */}

        <div className="products-sort">

          <label htmlFor="sortProducts">
            ترتيب المنتجات:
          </label>

          <select
            id="sortProducts"
            value={sortOrder}
            onChange={(e) => setSortOrder(e.target.value)}
          >
            <option value="default">
              الترتيب الافتراضي
            </option>

            <option value="asc">
              أبجدياً من أ → ي
            </option>

            <option value="desc">
              أبجدياً من ي → أ
            </option>

          </select>

        </div>

        {/* جدول المنتجات */}

        <div className="products-table-container">

          <table className="products-table">

            <thead>
              <tr>
                <th>الاسم</th>
                <th>النوع</th>
                <th>القياس</th>
                <th>اللون</th>

                {user && <th>السعر بالدولار</th>}

                <th>السعر بالليرة السورية</th>
                <th>الكمية</th>

                {user && <th>الإجراءات</th>}
              </tr>
            </thead>

            <tbody>

              {sortedProducts.map((product) => (
                <tr key={product.id}>

                  <td data-label="الاسم">
                    {product.name}
                  </td>

                  <td data-label="النوع">
                    {product.type}
                  </td>

                  <td data-label="القياس">
                    {product.size}
                  </td>

                  <td data-label="اللون">
                    {product.color}
                  </td>

                  {user && (
                    <td
                      data-label="السعر بالدولار"
                      className="price-cell price-usd-cell"
                    >
                      {getUsdPrice(product.price_usd)}
                      {getUsdPrice(product.price_usd) !== "غير محدد"
                        ? " $"
                        : ""}
                    </td>
                  )}

                  <td
                    data-label="السعر بالليرة السورية"
                    className="price-cell price-syp-cell"
                  >
                    {getSyrianPrice(product.price_usd)}
                    {getSyrianPrice(product.price_usd) !== "غير محدد"
                      ? " ل.س"
                      : ""}
                  </td>

                  <td data-label="الكمية">
                    {product.quantity}
                  </td>

                  {user && (
                    <td data-label="الإجراءات">

                      <div className="table-actions">

                        <button
                          className="edit-btn"
                          onClick={() => handleEdit(product)}
                        >
                          تعديل
                        </button>

                        <button
                          className="delete-btn"
                          onClick={() => handleDelete(product.id)}
                        >
                          حذف
                        </button>

                      </div>

                    </td>
                  )}

                </tr>
              ))}

              {sortedProducts.length === 0 && (
                <tr>
                  <td
                    colSpan={user ? 8 : 6}
                    className="empty-products"
                  >
                    لا يوجد منتجات
                  </td>
                </tr>
              )}

            </tbody>

          </table>

        </div>

      </main>

      {/* =========================
          نافذة الإضافة والتعديل
      ========================= */}

      {(showAddForm || editId !== null) && user && (

        <div className="modal-overlay">

          <div className="modal">

            <button
              type="button"
              className="close-modal"
              onClick={closeForm}
            >
              ×
            </button>

            <h2>
              {editId !== null
                ? "تعديل المنتج"
                : "إضافة منتج"}
            </h2>

            <form
              onSubmit={
                editId !== null
                  ? handleUpdate
                  : handleAdd
              }
            >

              <input
                type="text"
                name="name"
                placeholder="اسم المنتج"
                value={formData.name}
                onChange={handleChange}
                required
              />

              <input
                type="text"
                name="type"
                placeholder="النوع"
                value={formData.type}
                onChange={handleChange}
                required
              />

              <input
                type="text"
                name="size"
                placeholder="القياس مثال: 25-30 أو (25)-(30)"
                value={formData.size}
                onChange={handleChange}
                required
              />

              <small className="input-hint">
                يمكنك إدخال أكثر من قياس باستخدام -
                أو الأقواس، مثل: 25-30-35 أو (25)-(30)
                أو (25-30)-(35-40)
              </small>

              <input
                type="text"
                name="color"
                placeholder="اللون"
                value={formData.color}
                onChange={handleChange}
                required
              />

              <input
                type="number"
                min="0"
                step="0.01"
                name="price_usd_input"
                placeholder="سعر المنتج بالدولار"
                value={formData.price_usd_input}
                onChange={handleChange}
                required
              />

              <small className="input-hint">
                السعر السوري يُحسب تلقائياً حسب سعر الصرف.
              </small>

              <input
                type="text"
                inputMode="text"
                name="quantity"
                placeholder="الكمية مثال: 10-20"
                value={formData.quantity}
                onChange={handleChange}
              />

              <button
                type="submit"
                className="save-btn"
              >
                {editId !== null
                  ? "حفظ التعديل"
                  : "إضافة المنتج"}
              </button>

            </form>

          </div>

        </div>
      )}

    </div>
  );
}

export default Products;
