
import { useEffect, useState, useRef } from "react";
import axios from "axios";
import { Link } from "react-router-dom";
import html2canvas from "html2canvas";
import jsPDF from "jspdf";
import "./Checks.css";

const API_URL = "https://abdbac2-10.onrender.com/checks";

const emptyItem = {
  productType: "",
  specifications: "",
  quantity: "",
  priceUsd: "",
  priceSyp: "",
};

const getDefaultPaymentStatus = (type) => {
  if (type === "بيع" || type === "sale") return "غير مقبوض";
  if (type === "شراء" || type === "purchase") return "غير مدفوع";
  if (type === "مرتجع" || type === "return") return "لا ينطبق";
  return "";
};

const emptyForm = {
  customerName: "",
  phone: "",
  residence: "",
  date: "",
  checkNumber: "",
  bookNumber: "",
  exchangeRate: "",
  type: "شراء",
  paymentStatus: "غير مدفوع",
  returnForCheckId: "",
  returnForCheckNumber: "",
  notes: "",
  items: [{ ...emptyItem }],
};

const formatNumber = (value) => {
  if (value === null || value === undefined || value === "") return "";

  const cleanValue = String(value).replace(/,/g, "");
  if (!/^\d*\.?\d*$/.test(cleanValue)) return String(value);

  const parts = cleanValue.split(".");
  const integerPart = parts[0] || "0";
  const decimalPart = parts[1];
  const formattedInteger = Number(integerPart).toLocaleString("en-US");

  return decimalPart !== undefined
    ? `${formattedInteger}.${decimalPart}`
    : formattedInteger;
};

const removeCommas = (value) =>
  String(value || "").replace(/,/g, "");

const toNumber = (value) => {
  const cleaned = removeCommas(value);
  if (cleaned === "") return 0;
  const number = Number(cleaned);
  return isNaN(number) ? 0 : number;
};

const calculateTotalUsd = (items = []) =>
  items.reduce(
    (total, item) =>
      total + toNumber(item.quantity) * toNumber(item.priceUsd),
    0
  );

const calculateTotalSyp = (items = []) =>
  items.reduce(
    (total, item) =>
      total + toNumber(item.quantity) * toNumber(item.priceSyp),
    0
  );

const normalizeCheck = (check) => {
  if (!check) return check;

  const defaultStatus = getDefaultPaymentStatus(check.type);

  const common = {
    ...check,
    customerName: check.customerName || check.recipientName || "",
    phone: check.phone || "",
    residence: check.residence || "",
    checkNumber: check.checkNumber || "",
    bookNumber: check.bookNumber || "",
    exchangeRate:
      check.exchangeRate ?? check.dollarRate ?? check.usdRate ?? "",
    paymentStatus: check.paymentStatus || defaultStatus,
    returnForCheckId: check.returnForCheckId || "",
    returnForCheckNumber: check.returnForCheckNumber || "",
  };

  if (Array.isArray(check.items)) {
    return {
      ...common,
      items: check.items.map((item) => ({
        productType: item.productType || "",
        specifications: item.specifications || "",
        quantity: item.quantity ?? "",
        priceUsd: item.priceUsd ?? item.price ?? "",
        priceSyp: item.priceSyp ?? "",
      })),
    };
  }

  return {
    ...common,
    items: [{
      productType: check.productType || "",
      specifications: check.specifications || "",
      quantity: check.quantity ?? "",
      priceUsd: check.price ?? "",
      priceSyp: check.priceSyp ?? "",
    }],
  };
};

const getCheckTypeValue = (type) => {
  const value = String(type || "").trim().toLowerCase();

  if (value === "شراء" || value === "purchase") return "شراء";
  if (value === "بيع" || value === "sale") return "بيع";
  if (value === "مرتجع" || value === "return") return "مرتجع";

  return type || "";
};

const getCheckSign = (check) =>
  getCheckTypeValue(check?.type) === "مرتجع" ? -1 : 1;

const calculateCustomerTotalUsd = (customerChecks = []) =>
  customerChecks.reduce((total, check) => {
    const normalized = normalizeCheck(check);
    return total +
      calculateTotalUsd(normalized.items || []) *
      getCheckSign(normalized);
  }, 0);

const calculateCustomerTotalSyp = (customerChecks = []) =>
  customerChecks.reduce((total, check) => {
    const normalized = normalizeCheck(check);
    return total +
      calculateTotalSyp(normalized.items || []) *
      getCheckSign(normalized);
  }, 0);

// =====================================================
// فورم الكشف
// =====================================================

function CheckForm({
  formData,
  handleChange,
  handleItemChange,
  addItem,
  removeItem,
  handleSubmit,
  closeForm,
  editMode,
  selectedCustomer,
}) {
  const totalUsd = calculateTotalUsd(formData.items);
  const totalSyp = calculateTotalSyp(formData.items);

  return (
    <div className="modal-overlay">
      <div className="modal check-form-modal">
        <div className="modal-header">
          <div>
            <h2>
              {editMode
                ? "تعديل الكشف"
                : selectedCustomer
                ? `كشف جديد لـ ${selectedCustomer}`
                : "إضافة كشف جديد"}
            </h2>
            {!editMode && selectedCustomer && (
              <small>يمكنك إنشاء كشف جديد لنفس الزبون</small>
            )}
          </div>

          <button
            type="button"
            className="close-modal"
            onClick={closeForm}
          >
            ×
          </button>
        </div>

        <form className="check-form" onSubmit={handleSubmit}>
          <div className="form-section-title">بيانات الزبون</div>

          <div className="form-group">
            <label>اسم الزبون</label>
            <input
              type="text"
              name="customerName"
              value={formData.customerName}
              onChange={handleChange}
              placeholder="أدخل اسم الزبون"
              required
              disabled={!!selectedCustomer && !editMode}
            />
          </div>

          <div className="form-group">
            <label>رقم التليفون</label>
            <input
              type="tel"
              name="phone"
              value={formData.phone || ""}
              onChange={handleChange}
              placeholder="أدخل رقم التليفون"
            />
          </div>

          <div className="form-group">
            <label>مكان الإقامة</label>
            <input
              type="text"
              name="residence"
              value={formData.residence}
              onChange={handleChange}
              placeholder="مثال: حلب - الحمدانية"
              required
            />
          </div>

          <div className="form-section-title">بيانات الكشف</div>

          <div className="form-group">
            <label>رقم الكشف</label>
            <input
              type="text"
              name="checkNumber"
              value={formData.checkNumber}
              onChange={handleChange}
              placeholder="أدخل رقم الكشف"
              required
            />
          </div>

          <div className="form-group">
            <label>رقم الدفتر</label>
            <input
              type="text"
              name="bookNumber"
              value={formData.bookNumber}
              onChange={handleChange}
              placeholder="أدخل رقم الدفتر"
              required
            />
          </div>

          <div className="form-group">
            <label>التاريخ</label>
            <input
              type="date"
              name="date"
              value={formData.date}
              onChange={handleChange}
              required
            />
          </div>

          <div className="form-group">
            <label>نوع الكشف</label>
            <select name="type" value={formData.type} onChange={handleChange}>
              <option value="شراء">شراء</option>
              <option value="بيع">بيع</option>
              <option value="مرتجع">مرتجع</option>
            </select>
          </div>

          {formData.type === "مرتجع" && (
            <div className="return-info-box">
              <strong>مرتجع عن الكشف:</strong>{" "}
              #{formData.returnForCheckNumber || "-"}
              <small>قيمة هذا الكشف ستُطرح من حساب الزبون.</small>
            </div>
          )}

          <div className="form-group payment-status-group">
            <label>حالة الدفع</label>

            {formData.type === "مرتجع" ? (
              <input type="text" value="لا ينطبق" disabled />
            ) : (
              <select
                name="paymentStatus"
                value={formData.paymentStatus}
                onChange={handleChange}
              >
                {formData.type === "بيع" ? (
                  <>
                    <option value="غير مقبوض">غير مقبوض</option>
                    <option value="مقبوض">مقبوض</option>
                  </>
                ) : (
                  <>
                    <option value="غير مدفوع">غير مدفوع</option>
                    <option value="مدفوع">مدفوع</option>
                  </>
                )}
              </select>
            )}
          </div>

          <div className="form-group exchange-rate-group">
            <label>سعر الدولار وقت إنشاء الكشف</label>
            <input
              type="text"
              inputMode="decimal"
              name="exchangeRate"
              value={formData.exchangeRate}
              onChange={handleChange}
              placeholder="مثال: 13,333"
              required
            />
            <small>يتم حفظ سعر الدولار مع هذا الكشف</small>
          </div>

          <div className="form-section-title items-title">
            <span>مواد الكشف</span>
            <button
              type="button"
              className="add-item-btn"
              onClick={addItem}
            >
              + إضافة مادة
            </button>
          </div>

          <div className="items-container">
            {formData.items.map((item, index) => (
              <div className="item-box" key={index}>
                <div className="item-box-header">
                  <strong>المادة {index + 1}</strong>
                  {formData.items.length > 1 && (
                    <button
                      type="button"
                      className="remove-item-btn"
                      onClick={() => removeItem(index)}
                    >
                      حذف المادة
                    </button>
                  )}
                </div>

                <div className="item-grid">
                  <div className="form-group">
                    <label>نوع البضاعة</label>
                    <input
                      type="text"
                      value={item.productType}
                      onChange={(e) =>
                        handleItemChange(index, "productType", e.target.value)
                      }
                      placeholder="مثال: أكياس شيال"
                      required
                    />
                  </div>

                  <div className="form-group">
                    <label>المواصفات</label>
                    <input
                      type="text"
                      value={item.specifications}
                      onChange={(e) =>
                        handleItemChange(index, "specifications", e.target.value)
                      }
                      placeholder="النوع - القياس - اللون"
                    />
                  </div>

                  <div className="form-group">
                    <label>العدد</label>
                    <input
                      type="text"
                      inputMode="numeric"
                      value={item.quantity}
                      onChange={(e) =>
                        handleItemChange(index, "quantity", e.target.value)
                      }
                      placeholder="مثال: 1,000"
                      required
                    />
                  </div>

                  <div className="form-group">
                    <label>السعر بالدولار</label>
                    <input
                      type="text"
                      inputMode="decimal"
                      value={item.priceUsd}
                      onChange={(e) =>
                        handleItemChange(index, "priceUsd", e.target.value)
                      }
                      placeholder="مثال: 1.7"
                      required
                    />
                  </div>

                  <div className="form-group">
                    <label>السعر بالسوري</label>
                    <input
                      type="text"
                      inputMode="decimal"
                      value={item.priceSyp}
                      onChange={(e) =>
                        handleItemChange(index, "priceSyp", e.target.value)
                      }
                      placeholder="مثال: 13,333"
                      required
                    />
                  </div>
                </div>
              </div>
            ))}
          </div>

          <div className="total-preview">
            <div>
              <span>القيمة الإجمالية بالدولار</span>
              <strong>$ {formatNumber(totalUsd.toFixed(2))}</strong>
            </div>
            <div>
              <span>القيمة الإجمالية بالسوري</span>
              <strong>{formatNumber(totalSyp.toFixed(0))} ل.س</strong>
            </div>
          </div>

          <div className="form-section-title">ملاحظات</div>

          <div className="form-group full-width">
            <label>الملاحظات</label>
            <textarea
              name="notes"
              value={formData.notes}
              onChange={handleChange}
              placeholder="أدخل الملاحظات..."
            />
          </div>

          <div className="form-actions">
            <button type="submit" className="btn btn-save">
              {editMode ? "حفظ التعديل" : "إضافة الكشف"}
            </button>
            <button
              type="button"
              className="btn btn-cancel"
              onClick={closeForm}
            >
              إلغاء
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

// =====================================================
// الصفحة الرئيسية
// =====================================================

function Checks() {
  const [checks, setChecks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [filterType, setFilterType] = useState("all");
  const [showAddForm, setShowAddForm] = useState(false);
  const [editId, setEditId] = useState(null);
  const [formData, setFormData] = useState(emptyForm);
  const [selectedCustomer, setSelectedCustomer] = useState("");
  const [openedCheck, setOpenedCheck] = useState(null);

  // مرجع تفاصيل الكشف التي سيتم تحويلها إلى PDF
  const checkPdfRef = useRef(null);
  const [downloadingPdf, setDownloadingPdf] = useState(false);

  // =====================================================
  // تنزيل الكشف PDF
  // =====================================================

  const handleDownloadPdf = async () => {
    if (!checkPdfRef.current || downloadingPdf) return;

    try {
      setDownloadingPdf(true);

      const element = checkPdfRef.current;

      const canvas = await html2canvas(element, {
        scale: 2,
        useCORS: true,
        backgroundColor: "#ffffff",
        logging: false,
        scrollY: 0,
        windowWidth: element.scrollWidth,
      });

      const pdf = new jsPDF("p", "mm", "a4");
      const margin = 10;
      const pageWidth = 210 - margin * 2;
      const pageHeight = 297 - margin * 2;

      const pxPerMm = canvas.width / pageWidth;
      const pageCanvasHeight = Math.floor(pageHeight * pxPerMm);

      let position = 0;
      let pageNumber = 0;

      while (position < canvas.height) {
        const currentHeight = Math.min(
          pageCanvasHeight,
          canvas.height - position
        );

        const pageCanvas = document.createElement("canvas");
        pageCanvas.width = canvas.width;
        pageCanvas.height = currentHeight;

        const context = pageCanvas.getContext("2d");

        context.fillStyle = "#ffffff";
        context.fillRect(0, 0, pageCanvas.width, pageCanvas.height);

        context.drawImage(
          canvas,
          0,
          position,
          canvas.width,
          currentHeight,
          0,
          0,
          canvas.width,
          currentHeight
        );

        const imageData = pageCanvas.toDataURL("image/png");

        if (pageNumber > 0) pdf.addPage();

        const imageHeight = currentHeight / pxPerMm;

        pdf.addImage(
          imageData,
          "PNG",
          margin,
          margin,
          pageWidth,
          imageHeight
        );

        position += currentHeight;
        pageNumber++;
      }

      const checkNumber = openedCheck?.checkNumber || "بدون-رقم";
      pdf.save(`كشف-${checkNumber}.pdf`);
    } catch (err) {
      console.error("PDF download error:", err);
      alert("حدث خطأ أثناء تنزيل ملف PDF");
    } finally {
      setDownloadingPdf(false);
    }
  };

  // =====================================================
  // جلب الكشوف
  // =====================================================

  const getChecks = async () => {
    try {
      setLoading(true);
      setError("");

      const response = await axios.get(API_URL);

      if (Array.isArray(response.data)) {
        setChecks(response.data.map(normalizeCheck));
      } else {
        setChecks([]);
      }
    } catch (err) {
      console.error(err);
      setError("حدث خطأ أثناء جلب الكشوف");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    getChecks();
  }, []);

  // =====================================================
  // تغيير بيانات الفورم
  // =====================================================

  const handleChange = (e) => {
    const { name, value } = e.target;

    if (name === "type") {
      setFormData((prev) => ({
        ...prev,
        type: value,
        paymentStatus: editId
          ? value === "مرتجع"
            ? "لا ينطبق"
            : prev.paymentStatus
          : getDefaultPaymentStatus(value),
      }));
      return;
    }

    if (name === "paymentStatus") {
      setFormData((prev) => ({ ...prev, paymentStatus: value }));
      return;
    }

    if (name === "exchangeRate") {
      let cleanValue = value.replace(/[^\d.]/g, "");
      const parts = cleanValue.split(".");

      if (parts.length > 2) {
        cleanValue = parts[0] + "." + parts.slice(1).join("");
      }

      setFormData((prev) => ({
        ...prev,
        exchangeRate: formatNumber(cleanValue),
      }));
      return;
    }

    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  // =====================================================
  // تغيير مادة
  // =====================================================

  const handleItemChange = (index, field, value) => {
    const numberFields = ["quantity", "priceUsd", "priceSyp"];

    if (numberFields.includes(field)) {
      let cleanValue = value.replace(/[^\d.]/g, "");
      const parts = cleanValue.split(".");

      if (parts.length > 2) {
        cleanValue = parts[0] + "." + parts.slice(1).join("");
      }

      cleanValue = formatNumber(cleanValue);

      setFormData((prev) => {
        const newItems = [...prev.items];
        newItems[index] = { ...newItems[index], [field]: cleanValue };
        return { ...prev, items: newItems };
      });
      return;
    }

    setFormData((prev) => {
      const newItems = [...prev.items];
      newItems[index] = { ...newItems[index], [field]: value };
      return { ...prev, items: newItems };
    });
  };

  const addItem = () => {
    setFormData((prev) => ({
      ...prev,
      items: [...prev.items, { ...emptyItem }],
    }));
  };

  const removeItem = (index) => {
    setFormData((prev) => ({
      ...prev,
      items: prev.items.filter((_, i) => i !== index),
    }));
  };

  // =====================================================
  // فتح فورم الإضافة
  // =====================================================

  const openAddForm = (customerName = "", residence = "") => {
    setSelectedCustomer(customerName);

    const previousCustomerCheck = checks.find(
      (check) =>
        String(check.customerName || "").trim() ===
          String(customerName || "").trim() &&
        check.phone
    );

    const defaultType = "شراء";

    setFormData({
      ...emptyForm,
      customerName,
      phone: previousCustomerCheck?.phone || "",
      residence,
      date: new Date().toISOString().split("T")[0],
      type: defaultType,
      paymentStatus: getDefaultPaymentStatus(defaultType),
      returnForCheckId: "",
      returnForCheckNumber: "",
      items: [{ ...emptyItem }],
    });

    setEditId(null);
    setShowAddForm(true);
  };

  const closeForm = () => {
    setShowAddForm(false);
    setEditId(null);
    setSelectedCustomer("");
    setFormData({ ...emptyForm, items: [{ ...emptyItem }] });
  };

  const generateId = () => {
    const numericIds = checks
      .map((check) => Number(check.id))
      .filter((id) => !isNaN(id));

    return numericIds.length > 0
      ? String(Math.max(...numericIds) + 1)
      : String(Date.now());
  };

  // =====================================================
  // إنشاء مرتجع
  // =====================================================

  const openReturnForm = (originalCheck) => {
    const normalized = normalizeCheck(originalCheck);

    setSelectedCustomer(normalized.customerName || "");
    setEditId(null);

    setFormData({
      ...emptyForm,
      customerName: normalized.customerName || "",
      phone: normalized.phone || "",
      residence: normalized.residence || "",
      date: new Date().toISOString().split("T")[0],
      checkNumber: "",
      bookNumber: normalized.bookNumber || "",
      exchangeRate:
        normalized.exchangeRate !== ""
          ? formatNumber(normalized.exchangeRate)
          : "",
      type: "مرتجع",
      paymentStatus: "لا ينطبق",
      returnForCheckId: String(normalized.id || ""),
      returnForCheckNumber: normalized.checkNumber || "",
      notes: `مرتجع عن الكشف رقم #${normalized.checkNumber || "-"}`,
      items: normalized.items?.length
        ? normalized.items.map((item) => ({
            productType: item.productType || "",
            specifications: item.specifications || "",
            quantity: formatNumber(item.quantity),
            priceUsd: formatNumber(item.priceUsd),
            priceSyp: formatNumber(item.priceSyp),
          }))
        : [{ ...emptyItem }],
    });

    setShowAddForm(true);
  };

  // =====================================================
  // تجهيز بيانات الحفظ
  // =====================================================

  const prepareCheckData = () => {
    const totalAmountUsd = calculateTotalUsd(formData.items);
    const totalAmountSyp = calculateTotalSyp(formData.items);

    return {
      customerName: formData.customerName.trim(),
      phone: (formData.phone || "").trim(),
      residence: formData.residence.trim(),
      date: formData.date,
      checkNumber: formData.checkNumber.trim(),
      bookNumber: formData.bookNumber.trim(),
      exchangeRate: toNumber(formData.exchangeRate),
      type: formData.type,
      paymentStatus:
        formData.paymentStatus || getDefaultPaymentStatus(formData.type),
      returnForCheckId: formData.returnForCheckId || "",
      returnForCheckNumber: formData.returnForCheckNumber || "",
      totalAmountUsd: Number(totalAmountUsd.toFixed(2)),
      totalAmountSyp: Number(totalAmountSyp.toFixed(0)),
      items: formData.items.map((item) => ({
        productType: item.productType.trim(),
        specifications: item.specifications.trim(),
        quantity: toNumber(item.quantity),
        priceUsd: toNumber(item.priceUsd),
        priceSyp: toNumber(item.priceSyp),
      })),
      notes: formData.notes.trim(),
    };
  };

  // =====================================================
  // إضافة كشف
  // =====================================================

  const handleAdd = async (e) => {
    e.preventDefault();

    try {
      const newCheck = {
        id: generateId(),
        ...prepareCheckData(),
      };

      const response = await axios.post(API_URL, newCheck);

      setChecks((prev) => [...prev, normalizeCheck(response.data)]);
      closeForm();
      alert("تمت إضافة الكشف بنجاح");
    } catch (err) {
      console.error(err);
      alert("حدث خطأ أثناء إضافة الكشف");
    }
  };

  // =====================================================
  // حذف كشف
  // =====================================================

  const handleDelete = async (id) => {
    if (!window.confirm("هل أنت متأكد من حذف هذا الكشف؟")) return;

    try {
      await axios.delete(`${API_URL}/${id}`);

      setChecks((prev) =>
        prev.filter((check) => String(check.id) !== String(id))
      );

      if (openedCheck && String(openedCheck.id) === String(id)) {
        setOpenedCheck(null);
      }

      alert("تم حذف الكشف بنجاح");
    } catch (err) {
      console.error(err);
      alert("حدث خطأ أثناء حذف الكشف");
    }
  };

  // =====================================================
  // فتح التعديل
  // =====================================================

  const handleEdit = (check) => {
    const normalized = normalizeCheck(check);

    setEditId(check.id);
    setSelectedCustomer(normalized.customerName || "");

    setFormData({
      customerName: normalized.customerName || "",
      phone: normalized.phone || "",
      residence: normalized.residence || "",
      date: normalized.date || "",
      checkNumber: normalized.checkNumber || "",
      bookNumber: normalized.bookNumber || "",
      exchangeRate:
        normalized.exchangeRate !== ""
          ? formatNumber(normalized.exchangeRate)
          : "",
      type: normalized.type || "شراء",
      paymentStatus:
        normalized.paymentStatus ||
        getDefaultPaymentStatus(normalized.type || "شراء"),
      returnForCheckId: normalized.returnForCheckId || "",
      returnForCheckNumber: normalized.returnForCheckNumber || "",
      notes: normalized.notes || "",
      items: normalized.items?.length
        ? normalized.items.map((item) => ({
            productType: item.productType || "",
            specifications: item.specifications || "",
            quantity: formatNumber(item.quantity),
            priceUsd: formatNumber(item.priceUsd),
            priceSyp: formatNumber(item.priceSyp),
          }))
        : [{ ...emptyItem }],
    });

    setShowAddForm(true);
  };

  // =====================================================
  // تعديل كشف
  // =====================================================

  const handleUpdate = async (e) => {
    e.preventDefault();

    try {
      const updatedCheck = prepareCheckData();

      const response = await axios.put(
        `${API_URL}/${editId}`,
        updatedCheck
      );

      setChecks((prev) =>
        prev.map((check) =>
          String(check.id) === String(editId)
            ? normalizeCheck(response.data)
            : check
        )
      );

      closeForm();
      alert("تم تعديل الكشف بنجاح");
    } catch (err) {
      console.error(err);
      alert("حدث خطأ أثناء تعديل الكشف");
    }
  };

  const getCheckType = (type) => getCheckTypeValue(type);

  // =====================================================
  // الفلترة
  // =====================================================

  const filteredChecks = checks.filter((check) => {
    if (filterType === "all") return true;

    const checkType = getCheckType(check.type);

    if (filterType === "purchase" && checkType === "شراء") return true;
    if (filterType === "sale" && checkType === "بيع") return true;
    if (filterType === "return" && checkType === "مرتجع") return true;

    return false;
  });

  // =====================================================
  // الإجماليات العامة
  // =====================================================

  const saleChecks = checks.filter(
    (check) => getCheckType(check.type) === "بيع"
  );

  const purchaseChecks = checks.filter(
    (check) => getCheckType(check.type) === "شراء"
  );

  const returnChecks = checks.filter(
    (check) => getCheckType(check.type) === "مرتجع"
  );

  const totalSalesUsd = saleChecks.reduce(
    (total, check) =>
      total + calculateTotalUsd(normalizeCheck(check).items || []),
    0
  );

  const totalSalesSyp = saleChecks.reduce(
    (total, check) =>
      total + calculateTotalSyp(normalizeCheck(check).items || []),
    0
  );

  const totalPurchasesUsd = purchaseChecks.reduce(
    (total, check) =>
      total + calculateTotalUsd(normalizeCheck(check).items || []),
    0
  );

  const totalPurchasesSyp = purchaseChecks.reduce(
    (total, check) =>
      total + calculateTotalSyp(normalizeCheck(check).items || []),
    0
  );

  const totalReturnsUsd = returnChecks.reduce(
    (total, check) =>
      total + calculateTotalUsd(normalizeCheck(check).items || []),
    0
  );

  const totalReturnsSyp = returnChecks.reduce(
    (total, check) =>
      total + calculateTotalSyp(normalizeCheck(check).items || []),
    0
  );

  // =====================================================
  // الزبائن
  // =====================================================

  const customers = Array.from(
    new Set(
      filteredChecks
        .map((check) => check.customerName?.trim())
        .filter(Boolean)
    )
  );

  const getCustomerChecks = (customerName) =>
    filteredChecks.filter(
      (check) =>
        String(check.customerName || "").trim() ===
        String(customerName).trim()
    );

  const getCustomerResidence = (customerName) => {
    const customerCheck = checks.find(
      (check) =>
        String(check.customerName || "").trim() ===
        String(customerName).trim()
    );

    return customerCheck?.residence || "";
  };

  const getCustomerPhone = (customerName) => {
    const customerCheck = checks.find(
      (check) =>
        String(check.customerName || "").trim() ===
          String(customerName).trim() &&
        check.phone
    );

    return customerCheck?.phone || "";
  };

  const openCheck = (check) => {
    setOpenedCheck(normalizeCheck(check));
  };

  // =====================================================
  // JSX
  // =====================================================

  return (
    <div className="checks-page">
      <style>{`
        .btn-print {
          background: #4a2f20;
          color: #fff;
          border: none;
          padding: 10px 18px;
          border-radius: 8px;
          cursor: pointer;
          font-size: 14px;
        }

        .btn-print:disabled {
          opacity: 0.6;
          cursor: wait;
        }

        .check-view-modal {
          direction: rtl;
        }

        .pdf-content {
          background: #fff;
          color: #222;
        }
      `}</style>

      <nav className="store-navbar">
        <div className="store-logo">متجري</div>
        <div className="store-links">
          <Link to="/products">المنتجات</Link>
          <Link to="/checks">الكشوف</Link>
          <Link to="/dashboard">الداشبورد</Link>
        </div>
      </nav>

      <main className="checks-container">
        <div className="checks-header">
          <div>
            <h1>كشوف الزبائن</h1>
            <p>يمكن للزبون الواحد امتلاك عدة كشوف</p>
          </div>

          <button
            className="btn btn-add"
            onClick={() => openAddForm("")}
          >
            + إضافة كشف
          </button>
        </div>

        {error && <div className="error-message">{error}</div>}

        <div className="checks-filter">
          <span>فلترة الكشوف:</span>

          <button
            type="button"
            className={`filter-btn ${filterType === "all" ? "active" : ""}`}
            onClick={() => setFilterType("all")}
          >
            الكل
          </button>

          <button
            type="button"
            className={`filter-btn ${filterType === "sale" ? "active" : ""}`}
            onClick={() => setFilterType("sale")}
          >
            كشوف البيع
          </button>

          <button
            type="button"
            className={`filter-btn ${filterType === "purchase" ? "active" : ""}`}
            onClick={() => setFilterType("purchase")}
          >
            كشوف الشراء
          </button>

          <button
            type="button"
            className={`filter-btn ${filterType === "return" ? "active" : ""}`}
            onClick={() => setFilterType("return")}
          >
            المرتجعات
          </button>
        </div>

        {!loading && (
          <div className="checks-total-summary">
            <div className="summary-box sale-summary">
              <div className="summary-box-header">
                <span>💰</span>
                <h3>إجمالي كشوف البيع</h3>
              </div>
              <div className="summary-values">
                <div className="summary-value">
                  <span>بالدولار</span>
                  <strong>$ {formatNumber(totalSalesUsd.toFixed(2))}</strong>
                </div>
                <div className="summary-value">
                  <span>بالسوري</span>
                  <strong>{formatNumber(totalSalesSyp.toFixed(0))} ل.س</strong>
                </div>
              </div>
              <small>عدد الكشوف: {saleChecks.length}</small>
            </div>

            <div className="summary-box purchase-summary">
              <div className="summary-box-header">
                <span>🛒</span>
                <h3>إجمالي كشوف الشراء</h3>
              </div>
              <div className="summary-values">
                <div className="summary-value">
                  <span>بالدولار</span>
                  <strong>$ {formatNumber(totalPurchasesUsd.toFixed(2))}</strong>
                </div>
                <div className="summary-value">
                  <span>بالسوري</span>
                  <strong>{formatNumber(totalPurchasesSyp.toFixed(0))} ل.س</strong>
                </div>
              </div>
              <small>عدد الكشوف: {purchaseChecks.length}</small>
            </div>

            <div className="summary-box return-summary">
              <div className="summary-box-header">
                <span>↩️</span>
                <h3>إجمالي المرتجعات</h3>
              </div>
              <div className="summary-values">
                <div className="summary-value">
                  <span>بالدولار</span>
                  <strong>$ {formatNumber(totalReturnsUsd.toFixed(2))}</strong>
                </div>
                <div className="summary-value">
                  <span>بالسوري</span>
                  <strong>{formatNumber(totalReturnsSyp.toFixed(0))} ل.س</strong>
                </div>
              </div>
              <small>عدد المرتجعات: {returnChecks.length}</small>
            </div>
          </div>
        )}

        {!loading && (
          <div className="filter-result-info">
            {filterType === "all" && <>جميع الكشوف: <strong>{filteredChecks.length}</strong></>}
            {filterType === "sale" && <>كشوف البيع: <strong>{filteredChecks.length}</strong></>}
            {filterType === "purchase" && <>كشوف الشراء: <strong>{filteredChecks.length}</strong></>}
            {filterType === "return" && <>المرتجعات: <strong>{filteredChecks.length}</strong></>}
          </div>
        )}

        {loading ? (
          <div className="loading">جاري تحميل الكشوف...</div>
        ) : customers.length === 0 ? (
          <div className="empty-state">
            <div className="empty-state-icon">🧾</div>
            <h3>لا يوجد كشوف</h3>
            <p>لا يوجد كشوف ضمن الفلترة المحددة</p>

            {filterType !== "all" && (
              <button
                className="btn btn-add"
                onClick={() => setFilterType("all")}
              >
                عرض كل الكشوف
              </button>
            )}
          </div>
        ) : (
          <div className="customers-checks">
            {customers.map((customerName) => {
              const customerChecks = getCustomerChecks(customerName);
              const residence = getCustomerResidence(customerName);
              const phone = getCustomerPhone(customerName);

              const customerTotalUsd =
                calculateCustomerTotalUsd(customerChecks);

              const customerTotalSyp =
                calculateCustomerTotalSyp(customerChecks);

              return (
                <div className="customer-section" key={customerName}>
                  <div className="customer-section-header">
                    <div className="customer-info">
                      <div className="customer-icon">👤</div>
                      <div>
                        <h2>{customerName}</h2>

                        {residence && (
                          <p className="customer-residence">📍 {residence}</p>
                        )}

                        {phone && (
                          <p className="customer-residence">📞 {phone}</p>
                        )}

                        <span>{customerChecks.length} كشف</span>
                      </div>
                    </div>

                    <button
                      className="add-check-small"
                      onClick={() => openAddForm(customerName, residence)}
                      title="إضافة كشف جديد لهذا الزبون"
                    >
                      +
                    </button>
                  </div>

                  <div className="customer-total-box">
                    <div className="customer-total-title">
                      {filterType === "all"
                        ? "إجمالي جميع كشوف الزبون"
                        : filterType === "sale"
                        ? "إجمالي كشوف البيع"
                        : filterType === "return"
                        ? "إجمالي مرتجعات الزبون"
                        : "إجمالي كشوف الشراء"}
                    </div>

                    <div className="customer-total-values">
                      <div className="customer-total-item usd-total">
                        <span>الإجمالي بالدولار</span>
                        <strong>$ {formatNumber(customerTotalUsd.toFixed(2))}</strong>
                      </div>

                      <div className="customer-total-item syp-total">
                        <span>الإجمالي بالسوري</span>
                        <strong>{formatNumber(customerTotalSyp.toFixed(0))} ل.س</strong>
                      </div>
                    </div>
                  </div>

                  <div className="customer-checks-grid">
                    {customerChecks.map((check) => {
                      const normalized = normalizeCheck(check);
                      const totalUsd = calculateTotalUsd(normalized.items || []);
                      const totalSyp = calculateTotalSyp(normalized.items || []);
                      const type = getCheckType(check.type);

                      return (
                        <div className="check-card" key={check.id}>
                          <div className="check-card-top">
                            <div className="check-number">
                              <span>رقم الكشف</span>
                              <strong>#{check.checkNumber || "-"}</strong>
                              <small>رقم الدفتر: {check.bookNumber || "-"}</small>
                            </div>

                            <span
                              className={`check-type ${
                                type === "شراء"
                                  ? "purchase"
                                  : type === "مرتجع"
                                  ? "return"
                                  : "sale"
                              }`}
                            >
                              {type}
                            </span>
                          </div>

                          {type === "مرتجع" && (
                            <div className="return-reference">
                              ↩️ مرتجع عن الكشف رقم #{check.returnForCheckNumber || "-"}
                            </div>
                          )}

                          <div className="payment-status-display">
                            <span>حالة الدفع :</span>
                            <strong
                              className={
                                type === "مرتجع"
                                  ? "return-status"
                                  : check.paymentStatus === "مقبوض" ||
                                    check.paymentStatus === "مدفوع"
                                  ? "paid"
                                  : "unpaid"
                              }
                            >
                              {type === "مرتجع"
                                ? "لا ينطبق"
                                : check.paymentStatus ||
                                  getDefaultPaymentStatus(check.type)}
                            </strong>
                          </div>

                          <div className="check-card-extra">
                            <div>
                              <span>التاريخ</span>
                              <strong>{check.date || "-"}</strong>
                            </div>
                            <div>
                              <span>سعر الدولار</span>
                              <strong>
                                {check.exchangeRate
                                  ? formatNumber(check.exchangeRate)
                                  : "-"}{" "}
                                ل.س
                              </strong>
                            </div>
                          </div>

                          <div className="check-amount">
                            <div>
                              <span>الإجمالي بالدولار</span>
                              <strong>$ {formatNumber(totalUsd.toFixed(2))}</strong>
                            </div>
                            <div>
                              <span>الإجمالي بالسوري</span>
                              <strong>{formatNumber(totalSyp.toFixed(0))} ل.س</strong>
                            </div>
                          </div>

                          <div className="check-details">
                            <div>
                              <span>عدد المواد</span>
                              <strong>{normalized.items?.length || 0}</strong>
                            </div>
                            <div>
                              <span>مكان الإقامة</span>
                              <strong>{check.residence || "-"}</strong>
                            </div>
                          </div>

                          <div className="card-products">
                            {normalized.items?.slice(0, 2).map((item, index) => (
                              <div className="card-product-row" key={index}>
                                <strong>{item.productType || "-"}</strong>
                                <span>
                                  العدد: {formatNumber(item.quantity) || "-"}
                                </span>
                              </div>
                            ))}

                            {normalized.items?.length > 2 && (
                              <small>
                                +{normalized.items.length - 2} مواد أخرى
                              </small>
                            )}
                          </div>

                          <div className="check-card-actions">
                            <button
                              className="view-btn"
                              onClick={() => openCheck(check)}
                            >
                              👁 عرض
                            </button>

                            {type !== "مرتجع" && (
                              <button
                                className="return-btn"
                                onClick={() => openReturnForm(check)}
                              >
                                ↩️ مرتجع
                              </button>
                            )}

                            <button
                              className="edit-btn"
                              onClick={() => handleEdit(check)}
                            >
                              ✏ تعديل
                            </button>

                            <button
                              className="delete-btn"
                              onClick={() => handleDelete(check.id)}
                            >
                              🗑 حذف
                            </button>
                          </div>
                        </div>
                      );
                    })}

                    <button
                      className="new-check-card"
                      onClick={() => openAddForm(customerName, residence)}
                    >
                      <span>+</span>
                      <strong>كشف جديد</strong>
                      <small>إضافة كشف لنفس الزبون</small>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </main>

      {showAddForm && (
        <CheckForm
          formData={formData}
          handleChange={handleChange}
          handleItemChange={handleItemChange}
          addItem={addItem}
          removeItem={removeItem}
          handleSubmit={editId ? handleUpdate : handleAdd}
          closeForm={closeForm}
          editMode={!!editId}
          selectedCustomer={selectedCustomer}
        />
      )}

      {/* نافذة عرض الكشف */}
      {openedCheck && (
        <div className="modal-overlay">
          <div className="modal check-view-modal">
            {/* محتوى الكشف فقط هو الذي يتحول إلى PDF */}
            <div className="pdf-content" ref={checkPdfRef}>
              <div className="modal-header">
                <div>
                  <h2>كشف رقم #{openedCheck.checkNumber || "-"}</h2>
                  <span>{getCheckType(openedCheck.type)}</span>
                </div>
                <button
                  type="button"
                  className="close-modal"
                  data-html2canvas-ignore="true"
                  onClick={() => setOpenedCheck(null)}
                >
                  ×
                </button>
              </div>

              <div className="check-view">
                <div className="view-row">
                  <span>اسم الزبون</span>
                  <strong>{openedCheck.customerName || "-"}</strong>
                </div>

                <div className="view-row">
                  <span>رقم التليفون</span>
                  <strong>{openedCheck.phone || "-"}</strong>
                </div>

                <div className="view-row">
                  <span>مكان الإقامة</span>
                  <strong>{openedCheck.residence || "-"}</strong>
                </div>

                <div className="view-row">
                  <span>رقم الكشف</span>
                  <strong>{openedCheck.checkNumber || "-"}</strong>
                </div>

                <div className="view-row">
                  <span>رقم الدفتر</span>
                  <strong>{openedCheck.bookNumber || "-"}</strong>
                </div>

                <div className="view-row">
                  <span>التاريخ</span>
                  <strong>{openedCheck.date || "-"}</strong>
                </div>

                <div className="view-row">
                  <span>نوع الكشف</span>
                  <strong>{getCheckType(openedCheck.type)}</strong>
                </div>

                {getCheckType(openedCheck.type) === "مرتجع" && (
                  <div className="view-row return-reference-view">
                    <span>مرتجع عن الكشف</span>
                    <strong>#{openedCheck.returnForCheckNumber || "-"}</strong>
                  </div>
                )}

                <div className="view-row payment-status-view">
                  <span>حالة الدفع :</span>
                  <strong
                    className={
                      getCheckType(openedCheck.type) === "مرتجع"
                        ? "return-status"
                        : openedCheck.paymentStatus === "مقبوض" ||
                          openedCheck.paymentStatus === "مدفوع"
                        ? "paid"
                        : "unpaid"
                    }
                  >
                    {getCheckType(openedCheck.type) === "مرتجع"
                      ? "لا ينطبق"
                      : openedCheck.paymentStatus ||
                        getDefaultPaymentStatus(openedCheck.type)}
                  </strong>
                </div>

                <div className="view-row exchange-rate-view">
                  <span>سعر الدولار وقت إنشاء الكشف</span>
                  <strong>
                    {openedCheck.exchangeRate
                      ? formatNumber(openedCheck.exchangeRate)
                      : "-"}{" "}
                    ل.س
                  </strong>
                </div>

                <div className="view-items">
                  <h3>مواد الكشف</h3>

                  {openedCheck.items?.map((item, index) => (
                    <div className="view-item" key={index}>
                      <div className="view-item-header">
                        <strong>المادة {index + 1}</strong>
                        <span>{item.productType || "-"}</span>
                      </div>

                      <div className="view-item-grid">
                        <div>
                          <span>المواصفات</span>
                          <strong>{item.specifications || "-"}</strong>
                        </div>

                        <div>
                          <span>العدد</span>
                          <strong>{formatNumber(item.quantity) || "-"}</strong>
                        </div>

                        <div>
                          <span>السعر بالدولار</span>
                          <strong>$ {formatNumber(item.priceUsd) || "-"}</strong>
                        </div>

                        <div>
                          <span>السعر بالسوري</span>
                          <strong>
                            {formatNumber(item.priceSyp) || "-"} ل.س
                          </strong>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>

                <div className="view-total">
                  <div>
                    <span>القيمة الإجمالية بالدولار</span>
                    <strong>
                      ${" "}
                      {formatNumber(
                        calculateTotalUsd(openedCheck.items || []).toFixed(2)
                      )}
                    </strong>
                  </div>

                  <div>
                    <span>القيمة الإجمالية بالسوري</span>
                    <strong>
                      {formatNumber(
                        calculateTotalSyp(openedCheck.items || []).toFixed(0)
                      )}{" "}
                      ل.س
                    </strong>
                  </div>
                </div>

                <div className="view-row notes-row">
                  <span>الملاحظات</span>
                  <strong>{openedCheck.notes || "-"}</strong>
                </div>
              </div>
            </div>

            {/* الأزرار خارج محتوى PDF */}
            <div className="view-actions" data-html2canvas-ignore="true">
              {getCheckType(openedCheck.type) !== "مرتجع" && (
                <button
                  className="btn btn-return"
                  onClick={() => {
                    const original = openedCheck;
                    setOpenedCheck(null);
                    openReturnForm(original);
                  }}
                >
                  ↩️ إنشاء مرتجع
                </button>
              )}

              <button
                className="btn btn-edit"
                onClick={() => {
                  setOpenedCheck(null);
                  handleEdit(openedCheck);
                }}
              >
                ✏ تعديل الكشف
              </button>

              <button
                type="button"
                className="btn btn-print"
                onClick={handleDownloadPdf}
                disabled={downloadingPdf}
              >
                {downloadingPdf
                  ? "جاري تجهيز الملف..."
                  : "📥 تنزيل PDF"}
              </button>

              <button
                className="btn btn-cancel"
                onClick={() => setOpenedCheck(null)}
              >
                إغلاق
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default Checks;
