import { useEffect, useState, useRef } from "react";
import axios from "axios";
import { Link } from "react-router-dom";
import html2canvas from "html2canvas";
import jsPDF from "jspdf";
import "./Checks.css";

const API_URL = "https://abdbac2-10.onrender.com/checks";
const ARCHIVE_API_URL = "https://abdbac2-10.onrender.com/archivedChecks";
const DAILY_API_URL = "https://abdbac2-10.onrender.com/daily";
const DEBTS_API_URL = "https://abdbac2-10.onrender.com/debts";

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

const removeCommas = (value) => String(value || "").replace(/,/g, "");

const toNumber = (value) => {
  const cleaned = removeCommas(value);
  if (cleaned === "") return 0;
  const number = Number(cleaned);
  return Number.isNaN(number) ? 0 : number;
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
    items: [
      {
        productType: check.productType || "",
        specifications: check.specifications || "",
        quantity: check.quantity ?? "",
        priceUsd: check.price ?? "",
        priceSyp: check.priceSyp ?? "",
      },
    ],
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
    return (
      total +
      calculateTotalUsd(normalized.items || []) * getCheckSign(normalized)
    );
  }, 0);

const calculateCustomerTotalSyp = (customerChecks = []) =>
  customerChecks.reduce((total, check) => {
    const normalized = normalizeCheck(check);
    return (
      total +
      calculateTotalSyp(normalized.items || []) * getCheckSign(normalized)
    );
  }, 0);

// =====================================================
// أرشفة الكشوف عند الحذف (/archivedChecks)
// =====================================================

const archiveCheckToArchive = async (check, salt = 0) => {
  const normalized = normalizeCheck(check);
  const now = new Date();
  const totalAmountUsd = Number(
    calculateTotalUsd(normalized.items || []).toFixed(2)
  );
  const totalAmountSyp = Number(
    calculateTotalSyp(normalized.items || []).toFixed(0)
  );

  const archivePayload = {
    id: `archive-${normalized.id ?? Date.now()}-${now.getTime()}-${salt}`,
    originalId: String(normalized.id ?? ""),
    customerName: normalized.customerName || "",
    phone: normalized.phone || "",
    residence: normalized.residence || "",
    date: normalized.date || "",
    checkNumber: normalized.checkNumber || "",
    bookNumber: normalized.bookNumber || "",
    exchangeRate: toNumber(normalized.exchangeRate),
    type: getCheckTypeValue(normalized.type) || normalized.type || "",
    paymentStatus:
      normalized.paymentStatus || getDefaultPaymentStatus(normalized.type),
    returnForCheckId: normalized.returnForCheckId || "",
    returnForCheckNumber: normalized.returnForCheckNumber || "",
    totalAmountUsd,
    totalAmountSyp,
    items: (normalized.items || []).map((item) => ({
      productType: item.productType || "",
      specifications: item.specifications || "",
      quantity: toNumber(item.quantity),
      priceUsd: toNumber(item.priceUsd),
      priceSyp: toNumber(item.priceSyp),
    })),
    notes: normalized.notes || "",
    archivedAt: now.toISOString(),
    archivedYear: now.getFullYear(),
  };

  await axios.post(ARCHIVE_API_URL, archivePayload);
};

// =====================================================
// مزامنة الكشوف مع اليوميات (/daily)
// =====================================================

const mapCheckToDailyPayload = (check, checkId) => {
  const normalizedType = getCheckTypeValue(check.type);
  const transactionType = normalizedType === "شراء" ? "شراء" : "بيع";

  const isPaid =
    check.paymentStatus === "مقبوض" || check.paymentStatus === "مدفوع";

  const paymentStatus =
    transactionType === "شراء"
      ? isPaid
        ? "مدفوع"
        : "غير مدفوع"
      : isPaid
      ? "مقبوض"
      : "غير مقبوض";

  const summaryParts = [
    `كشف #${check.checkNumber || "-"}`,
    check.bookNumber ? `دفتر ${check.bookNumber}` : "",
    normalizedType === "مرتجع"
      ? `مرتجع عن #${check.returnForCheckNumber || "-"}`
      : "",
    `$${formatNumber(Number(check.totalAmountUsd || 0).toFixed(2))}`,
    `${formatNumber(Number(check.totalAmountSyp || 0).toFixed(0))} ل.س`,
    check.notes ? check.notes : "",
  ].filter(Boolean);

  return {
    customerName: check.customerName || "",
    date: check.date || new Date().toISOString().split("T")[0],
    transactionType,
    paymentStatus,
    notes: summaryParts.join(" | "),
    sourceCheckId: String(checkId),
    sourceCheckNumber: check.checkNumber || "",
  };
};

const syncCheckToDaily = async (check, checkId) => {
  const payload = mapCheckToDailyPayload(check, checkId);
  const response = await axios.get(DAILY_API_URL);
  const dailyList = Array.isArray(response.data) ? response.data : [];

  const existing = dailyList.find(
    (entry) => String(entry.sourceCheckId) === String(checkId)
  );

  if (existing) {
    await axios.put(`${DAILY_API_URL}/${existing.id}`, {
      ...existing,
      ...payload,
      id: existing.id,
    });
  } else {
    await axios.post(DAILY_API_URL, {
      id: `check-${checkId}`,
      ...payload,
    });
  }
};

const deleteCheckFromDaily = async (checkId) => {
  const response = await axios.get(DAILY_API_URL);
  const dailyList = Array.isArray(response.data) ? response.data : [];

  const matches = dailyList.filter(
    (entry) => String(entry.sourceCheckId) === String(checkId)
  );

  await Promise.all(
    matches.map((entry) => axios.delete(`${DAILY_API_URL}/${entry.id}`))
  );
};

// =====================================================
// مزامنة الكشوف مع الديون (/debts)
// =====================================================

const getDebtTypeFromCheck = (check) => {
  const type = getCheckTypeValue(check.type);
  if (type === "بيع" && check.paymentStatus === "غير مقبوض") return "customer";
  if (type === "شراء" && check.paymentStatus === "غير مدفوع") return "supplier";
  return null;
};

const deleteCheckFromDebts = async (checkId) => {
  const response = await axios.get(DEBTS_API_URL);
  const debtsList = Array.isArray(response.data) ? response.data : [];

  const matches = debtsList.filter(
    (debt) => String(debt.linkedCheckId) === String(checkId)
  );

  await Promise.all(
    matches.map((debt) => axios.delete(`${DEBTS_API_URL}/${debt.id}`))
  );
};

const syncCheckToDebts = async (check, checkId) => {
  const debtType = getDebtTypeFromCheck(check);
  const response = await axios.get(DEBTS_API_URL);
  const debtsList = Array.isArray(response.data) ? response.data : [];

  const existing = debtsList.find(
    (debt) => String(debt.linkedCheckId) === String(checkId)
  );

  if (!debtType) {
    if (existing) {
      await axios.delete(`${DEBTS_API_URL}/${existing.id}`);
    }
    return;
  }

  const debtPayload = {
    personName: check.customerName || "",
    date: check.date || new Date().toISOString().split("T")[0],
    checkNumber: check.checkNumber || "",
    debtType,
    amountUsd: Number(check.totalAmountUsd || 0),
    amountSyp: Number(check.totalAmountSyp || 0),
    linkedCheckId: String(checkId),
    source: "check",
  };

  if (existing) {
    await axios.patch(`${DEBTS_API_URL}/${existing.id}`, debtPayload);
  } else {
    await axios.post(DEBTS_API_URL, {
      id: `debt-check-${checkId}`,
      ...debtPayload,
    });
  }
};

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

          <button type="button" className="close-modal" onClick={closeForm}>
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
              <strong>مرتجع عن الكشف:</strong> #
              {formData.returnForCheckNumber || "-"}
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
            <button type="button" className="add-item-btn" onClick={addItem}>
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
                        handleItemChange(
                          index,
                          "specifications",
                          e.target.value
                        )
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
            <button type="button" className="btn btn-cancel" onClick={closeForm}>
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
  const [deletingAll, setDeletingAll] = useState(false);
  const [error, setError] = useState("");
  const [filterType, setFilterType] = useState("all");
  const [showAddForm, setShowAddForm] = useState(false);
  const [editId, setEditId] = useState(null);
  const [formData, setFormData] = useState(emptyForm);
  const [selectedCustomer, setSelectedCustomer] = useState("");
  const [openedCheck, setOpenedCheck] = useState(null);

  const checkPdfRef = useRef(null);
  const pdfWrapperRef = useRef(null);
  const [downloadingPdf, setDownloadingPdf] = useState(false);
  const [pdfScale, setPdfScale] = useState(1);

  useEffect(() => {
    if (!openedCheck || !pdfWrapperRef.current) return;

    const PDF_BASE_WIDTH = 794;
    const updateScale = () => {
      const containerWidth = pdfWrapperRef.current?.clientWidth || PDF_BASE_WIDTH;
      const availableWidth = Math.max(260, containerWidth - 24);
      setPdfScale(Math.min(1, availableWidth / PDF_BASE_WIDTH));
    };

    updateScale();
    const observer = new ResizeObserver(updateScale);
    observer.observe(pdfWrapperRef.current);

    return () => observer.disconnect();
  }, [openedCheck]);

  const handleDownloadPdf = async () => {
    if (!checkPdfRef.current || downloadingPdf) return;

    const element = checkPdfRef.current;
    const prevTransform = element.style.transform;
    const prevTransformOrigin = element.style.transformOrigin;
    const prevMarginBottom = element.style.marginBottom;

    try {
      setDownloadingPdf(true);

      element.style.transform = "none";
      element.style.transformOrigin = "top right";
      element.style.marginBottom = "0px";

      const canvas = await html2canvas(element, {
        scale: 2,
        useCORS: true,
        backgroundColor: "#ffffff",
        logging: false,
        scrollX: 0,
        scrollY: 0,
        width: element.scrollWidth,
        windowWidth: element.scrollWidth,
      });

      const pdf = new jsPDF("p", "mm", "a4");
      const pageWidthMm = 210;
      const pageHeightMm = 297;

      const pxPerMm = canvas.width / pageWidthMm;
      const pageCanvasHeight = Math.floor(pageHeightMm * pxPerMm);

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

        const imageHeightMm = currentHeight / pxPerMm;
        pdf.addImage(imageData, "PNG", 0, 0, pageWidthMm, imageHeightMm);

        position += currentHeight;
        pageNumber++;
      }

      const checkNumber = openedCheck?.checkNumber || "بدون-رقم";
      pdf.save(`كشف-${checkNumber}.pdf`);
    } catch (err) {
      console.error("PDF download error:", err);
      alert("حدث خطأ أثناء تنزيل ملف PDF");
    } finally {
      element.style.transform = prevTransform;
      element.style.transformOrigin = prevTransformOrigin;
      element.style.marginBottom = prevMarginBottom;
      setDownloadingPdf(false);
    }
  };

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
        cleanValue = `${parts[0]}.${parts.slice(1).join("")}`;
      }

      setFormData((prev) => ({
        ...prev,
        exchangeRate: formatNumber(cleanValue),
      }));
      return;
    }

    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  const handleItemChange = (index, field, value) => {
    const numberFields = ["quantity", "priceUsd", "priceSyp"];

    if (numberFields.includes(field)) {
      let cleanValue = value.replace(/[^\d.]/g, "");
      const parts = cleanValue.split(".");

      if (parts.length > 2) {
        cleanValue = `${parts[0]}.${parts.slice(1).join("")}`;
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

  const openAddForm = (customerName = "", residence = "") => {
    setSelectedCustomer(customerName);

    const previousCustomerCheck = checks.find(
      (check) =>
        String(check.customerName || "").trim() ===
          String(customerName || "").trim() && check.phone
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
      .filter((id) => !Number.isNaN(id));

    return numericIds.length > 0
      ? String(Math.max(...numericIds) + 1)
      : String(Date.now());
  };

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

  const handleAdd = async (e) => {
    e.preventDefault();

    try {
      const prepared = prepareCheckData();
      const newCheck = {
        id: generateId(),
        ...prepared,
      };

      const response = await axios.post(API_URL, newCheck);
      const savedCheck = normalizeCheck(response.data);
      const savedId = savedCheck?.id ?? newCheck.id;

      setChecks((prev) => [...prev, savedCheck]);

      const syncErrors = [];
      try {
        await syncCheckToDaily(savedCheck, savedId);
      } catch (dailyErr) {
        console.error("Daily sync error:", dailyErr);
        syncErrors.push("اليوميات");
      }

      try {
        await syncCheckToDebts(savedCheck, savedId);
      } catch (debtErr) {
        console.error("Debts sync error:", debtErr);
        syncErrors.push("الديون");
      }

      closeForm();
      if (syncErrors.length > 0) {
        alert(`تمت إضافة الكشف، لكن تعذر مزامنته مع: ${syncErrors.join(" و ")}`);
      } else {
        alert("تمت إضافة الكشف وربطه باليوميات والديون بنجاح");
      }
    } catch (err) {
      console.error(err);
      alert("حدث خطأ أثناء إضافة الكشف");
    }
  };

  const handleDelete = async (id) => {
    if (!window.confirm("هل أنت متأكد من حذف هذا الكشف ونقله إلى الأرشيف؟")) {
      return;
    }

    const targetCheck = checks.find((check) => String(check.id) === String(id));

    try {
      if (targetCheck) {
        await archiveCheckToArchive(targetCheck);
      }

      await axios.delete(`${API_URL}/${id}`);

      try {
        await deleteCheckFromDaily(id);
      } catch (dailyErr) {
        console.error("Daily delete error:", dailyErr);
      }

      try {
        await deleteCheckFromDebts(id);
      } catch (debtErr) {
        console.error("Debts delete error:", debtErr);
      }

      setChecks((prev) =>
        prev.filter((check) => String(check.id) !== String(id))
      );

      if (openedCheck && String(openedCheck.id) === String(id)) {
        setOpenedCheck(null);
      }

      alert("تم نقل الكشف إلى الأرشيف وحذفه من الكشوف الحالية بنجاح");
    } catch (err) {
      console.error(err);
      alert("تعذر أرشفة الكشف أو حذفه؛ لم يتم حذف الكشف حفاظاً على البيانات");
    }
  };

  const handleDeleteAll = async () => {
    if (checks.length === 0 || deletingAll) return;

    const firstConfirm = window.confirm(
      `هل أنت متأكد من نقل جميع الكشوف (${checks.length} كشف) إلى الأرشيف وحذفها من الكشوف الحالية؟`
    );
    if (!firstConfirm) return;

    const secondConfirm = window.confirm(
      "تأكيد نهائي: سيتم أرشفة كافة الكشوف وحذف سجلاتها المرتبطة من اليوميات والديون. هل تريد المتابعة؟"
    );
    if (!secondConfirm) return;

    setDeletingAll(true);
    const snapshot = [...checks];
    const deletedIds = new Set();
    let archiveFailedCount = 0;

    try {
      for (let i = 0; i < snapshot.length; i++) {
        const check = snapshot[i];
        try {
          await archiveCheckToArchive(check, i);
        } catch (archiveErr) {
          console.error(`Archive error for check ${check.id}:`, archiveErr);
          archiveFailedCount++;
          continue;
        }

        try {
          await axios.delete(`${API_URL}/${check.id}`);
          deletedIds.add(String(check.id));

          try {
            await deleteCheckFromDaily(check.id);
          } catch (dailyErr) {
            console.error(`Daily delete error for check ${check.id}:`, dailyErr);
          }

          try {
            await deleteCheckFromDebts(check.id);
          } catch (debtErr) {
            console.error(`Debts delete error for check ${check.id}:`, debtErr);
          }
        } catch (deleteErr) {
          console.error(`Delete error for check ${check.id}:`, deleteErr);
        }
      }

      setChecks((prev) =>
        prev.filter((check) => !deletedIds.has(String(check.id)))
      );

      if (openedCheck && deletedIds.has(String(openedCheck.id))) {
        setOpenedCheck(null);
      }

      if (archiveFailedCount > 0 || deletedIds.size < snapshot.length) {
        alert(
          `تمت أرشفة وحذف ${deletedIds.size} من أصل ${snapshot.length} كشف. تعذر معالجة ${
            snapshot.length - deletedIds.size
          } كشف حفاظاً على البيانات.`
        );
      } else {
        alert(
          `تم نقل جميع الكشوف (${deletedIds.size}) إلى الأرشيف وحذفها بنجاح`
        );
      }
    } finally {
      setDeletingAll(false);
    }
  };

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

  const handleUpdate = async (e) => {
    e.preventDefault();

    try {
      const updatedCheck = prepareCheckData();

      const response = await axios.put(`${API_URL}/${editId}`, updatedCheck);
      const normalizedUpdated = normalizeCheck(response.data);

      setChecks((prev) =>
        prev.map((check) =>
          String(check.id) === String(editId) ? normalizedUpdated : check
        )
      );

      if (openedCheck && String(openedCheck.id) === String(editId)) {
        setOpenedCheck(normalizedUpdated);
      }

      const syncErrors = [];
      try {
        await syncCheckToDaily(normalizedUpdated, editId);
      } catch (dailyErr) {
        console.error("Daily update sync error:", dailyErr);
        syncErrors.push("اليوميات");
      }

      try {
        await syncCheckToDebts(normalizedUpdated, editId);
      } catch (debtErr) {
        console.error("Debts update sync error:", debtErr);
        syncErrors.push("الديون");
      }

      closeForm();
      if (syncErrors.length > 0) {
        alert(`تم تعديل الكشف، لكن تعذر تحديث: ${syncErrors.join(" و ")}`);
      } else {
        alert("تم تعديل الكشف وتحديث اليوميات والديون بنجاح");
      }
    } catch (err) {
      console.error(err);
      alert("حدث خطأ أثناء تعديل الكشف");
    }
  };

  const getCheckType = (type) => getCheckTypeValue(type);

  const filteredChecks = checks.filter((check) => {
    if (filterType === "all") return true;

    const checkType = getCheckType(check.type);

    if (filterType === "purchase" && checkType === "شراء") return true;
    if (filterType === "sale" && checkType === "بيع") return true;
    if (filterType === "return" && checkType === "مرتجع") return true;

    return false;
  });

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
        String(check.customerName || "").trim() === String(customerName).trim()
    );

  const getCustomerResidence = (customerName) => {
    const customerCheck = checks.find(
      (check) =>
        String(check.customerName || "").trim() === String(customerName).trim()
    );

    return customerCheck?.residence || "";
  };

  const getCustomerPhone = (customerName) => {
    const customerCheck = checks.find(
      (check) =>
        String(check.customerName || "").trim() ===
          String(customerName).trim() && check.phone
    );

    return customerCheck?.phone || "";
  };

  const openCheck = (check) => {
    setOpenedCheck(normalizeCheck(check));
  };

  return (
    <div className="checks-page">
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

          <div style={{ display: "flex", gap: "10px", flexWrap: "wrap" }}>
            <button
              type="button"
              className="btn btn-add"
              onClick={() => openAddForm("")}
              disabled={deletingAll}
            >
              + إضافة كشف
            </button>

            {!loading && checks.length > 0 && (
              <button
                type="button"
                className="btn delete-btn"
                onClick={handleDeleteAll}
                disabled={deletingAll}
              >
                {deletingAll ? "جاري الأرشفة والحذف..." : "🗑 حذف جميع الكشوف"}
              </button>
            )}
          </div>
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
            className={`filter-btn ${
              filterType === "purchase" ? "active" : ""
            }`}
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
            {filterType === "all" && (
              <>
                جميع الكشوف: <strong>{filteredChecks.length}</strong>
              </>
            )}
            {filterType === "sale" && (
              <>
                كشوف البيع: <strong>{filteredChecks.length}</strong>
              </>
            )}
            {filterType === "purchase" && (
              <>
                كشوف الشراء: <strong>{filteredChecks.length}</strong>
              </>
            )}
            {filterType === "return" && (
              <>
                المرتجعات: <strong>{filteredChecks.length}</strong>
              </>
            )}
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
                        <strong>
                          $ {formatNumber(customerTotalUsd.toFixed(2))}
                        </strong>
                      </div>

                      <div className="customer-total-item syp-total">
                        <span>الإجمالي بالسوري</span>
                        <strong>
                          {formatNumber(customerTotalSyp.toFixed(0))} ل.س
                        </strong>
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
                              ↩️ مرتجع عن الكشف رقم #
                              {check.returnForCheckNumber || "-"}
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
                              <strong>
                                $ {formatNumber(totalUsd.toFixed(2))}
                              </strong>
                            </div>
                            <div>
                              <span>الإجمالي بالسوري</span>
                              <strong>
                                {formatNumber(totalSyp.toFixed(0))} ل.س
                              </strong>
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
                            {normalized.items
                              ?.slice(0, 2)
                              .map((item, index) => (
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

      {openedCheck && (
        <div className="modal-overlay">
          <div className="modal check-view-modal">
            <div className="modal-header">
              <div>
                <h2>كشف رقم #{openedCheck.checkNumber || "-"}</h2>
                <span>{getCheckType(openedCheck.type)}</span>
              </div>
              <button
                type="button"
                className="close-modal"
                onClick={() => setOpenedCheck(null)}
              >
                ×
              </button>
            </div>

            <div className="pdf-wrapper" ref={pdfWrapperRef}>
              <div
                className="pdf-scale-box"
                style={{
                  width: `${794 * pdfScale}px`,
                  height: `${
                    checkPdfRef.current
                      ? checkPdfRef.current.scrollHeight * pdfScale
                      : 1000 * pdfScale
                  }px`,
                }}
              >
                <div
                  className="pdf-statement"
                  ref={checkPdfRef}
                  style={{
                    transform: `scale(${pdfScale})`,
                    transformOrigin: "top right",
                  }}
                >
                  <div className="pdf-top-bar"></div>

                  <h1 className="pdf-title">كشف حساب</h1>

                  <table className="pdf-info-table">
                    <tbody>
                      <tr>
                        <td className="pdf-label">اسم الزبون:</td>
                        <td colSpan="5" className="pdf-value">
                          {openedCheck.customerName || "-"}
                        </td>
                      </tr>
                      <tr>
                        <td className="pdf-label">رقم الكشف:</td>
                        <td className="pdf-value">
                          {openedCheck.checkNumber || "-"}
                        </td>
                        <td className="pdf-label">التاريخ:</td>
                        <td className="pdf-value">{openedCheck.date || "-"}</td>
                        <td className="pdf-label">لكشف:</td>
                        <td className="pdf-value">
                          {getCheckType(openedCheck.type)}
                          {getCheckType(openedCheck.type) === "مرتجع" &&
                          openedCheck.returnForCheckNumber
                            ? ` (#${openedCheck.returnForCheckNumber})`
                            : ""}
                        </td>
                      </tr>
                    </tbody>
                  </table>

                  <table className="pdf-items-table">
                    <thead>
                      <tr>
                        <th className="col-type">نوع المادة</th>
                        <th className="col-qty">العدد</th>
                        <th className="col-unit-price">السعر الإفرادي</th>
                        <th className="col-total-price">مجموع السعر</th>
                        <th className="col-status">
                          حالة الدفع
                          <br />
                          <small>(مقبوض / غير مقبوض)</small>
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {openedCheck.items?.map((item, index) => {
                        const qty = toNumber(item.quantity);
                        const priceUsd = toNumber(item.priceUsd);
                        const priceSyp = toNumber(item.priceSyp);
                        const totalUsd = qty * priceUsd;
                        const totalSyp = qty * priceSyp;

                        const statusText =
                          getCheckType(openedCheck.type) === "مرتجع"
                            ? "لا ينطبق"
                            : openedCheck.paymentStatus ||
                              getDefaultPaymentStatus(openedCheck.type);

                        return (
                          <tr key={index}>
                            <td>
                              <strong>{item.productType || "-"}</strong>
                              {item.specifications && (
                                <div className="pdf-item-spec">
                                  {item.specifications}
                                </div>
                              )}
                            </td>
                            <td>{formatNumber(item.quantity) || "-"}</td>
                            <td>
                              {priceUsd > 0 && (
                                <div>$ {formatNumber(priceUsd)}</div>
                              )}
                              {priceSyp > 0 && (
                                <div>{formatNumber(priceSyp)} ل.س</div>
                              )}
                            </td>
                            <td>
                              {totalUsd > 0 && (
                                <div>$ {formatNumber(totalUsd.toFixed(2))}</div>
                              )}
                              {totalSyp > 0 && (
                                <div>{formatNumber(totalSyp.toFixed(0))} ل.س</div>
                              )}
                            </td>
                            <td>{statusText}</td>
                          </tr>
                        );
                      })}

                      {Array.from({
                        length: Math.max(
                          0,
                          12 - (openedCheck.items?.length || 0)
                        ),
                      }).map((_, i) => (
                        <tr key={`empty-${i}`} className="pdf-empty-row">
                          <td>&nbsp;</td>
                          <td>&nbsp;</td>
                          <td>&nbsp;</td>
                          <td>&nbsp;</td>
                          <td>&nbsp;</td>
                        </tr>
                      ))}

                      <tr className="pdf-total-row">
                        <td colSpan="3" className="pdf-total-label">
                          المجموع الإجمالي
                        </td>
                        <td colSpan="2" className="pdf-total-value">
                          <div>
                            ${" "}
                            {formatNumber(
                              calculateTotalUsd(
                                openedCheck.items || []
                              ).toFixed(2)
                            )}
                          </div>
                          <div>
                            {formatNumber(
                              calculateTotalSyp(
                                openedCheck.items || []
                              ).toFixed(0)
                            )}{" "}
                            ل.س
                          </div>
                        </td>
                      </tr>
                    </tbody>
                  </table>

                  {openedCheck.notes && (
                    <div className="pdf-notes">
                      <strong>ملاحظات:</strong> {openedCheck.notes}
                    </div>
                  )}
                </div>
              </div>
            </div>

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
                  const target = openedCheck;
                  setOpenedCheck(null);
                  handleEdit(target);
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
                {downloadingPdf ? "جاري تجهيز الملف..." : "📥 تنزيل PDF"}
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
