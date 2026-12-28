import { useEffect, useState } from "react";
import axios from "axios";
import "./Debts.css";
import { Link } from "react-router-dom";

const API_URL = "https://abdbac2-10.onrender.com/debts";
const getToday = () => new Date().toISOString().split("T")[0];

const emptyDebt = {
  personName: "",
  date: getToday(),
  checkNumber: "",
  debtType: "customer",
  amountUsd: "",
  amountSyp: "",
};

const debtTypeNames = {
  customer: "دين زبون",
  supplier: "دين مورد",
  personal: "دين شخصي",
};

function Debts() {
  const [debts, setDebts] = useState([]);
  const [formData, setFormData] = useState(emptyDebt);
  const [editingId, setEditingId] = useState(null);
  const [showForm, setShowForm] = useState(false);
  const [search, setSearch] = useState("");
  const [debtFilter, setDebtFilter] = useState("all");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const fetchDebts = async () => {
    try {
      setLoading(true);
      const response = await axios.get(API_URL);
      setDebts(Array.isArray(response.data) ? response.data : []);
    } catch (error) {
      console.error("Error fetching debts:", error);
      alert("حدث خطأ أثناء تحميل الديون");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDebts();
  }, []);

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  const handleAddNew = () => {
    setEditingId(null);
    setFormData({ ...emptyDebt, date: getToday() });
    setShowForm(true);
  };

  const handleEdit = (debt) => {
    setEditingId(debt.id);
    setFormData({
      personName: debt.personName || "",
      date: debt.date || getToday(),
      checkNumber: debt.checkNumber || "",
      debtType: debt.debtType || "customer",
      amountUsd: debt.amountUsd ?? "",
      amountSyp: debt.amountSyp ?? "",
    });
    setShowForm(true);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleCloseForm = () => {
    setShowForm(false);
    setEditingId(null);
    setFormData({ ...emptyDebt, date: getToday() });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!formData.personName.trim()) return alert("يرجى إدخال الاسم");
    if (!formData.date) return alert("يرجى اختيار التاريخ");
    if (!formData.checkNumber.trim()) return alert("يرجى إدخال رقم الكشف أو الشيك");
    if (formData.amountUsd === "" && formData.amountSyp === "") {
      return alert("يرجى إدخال مبلغ الدين");
    }

    const amountUsd = Number(formData.amountUsd || 0);
    const amountSyp = Number(formData.amountSyp || 0);
    if (!Number.isFinite(amountUsd) || !Number.isFinite(amountSyp) || amountUsd < 0 || amountSyp < 0) {
      return alert("يرجى إدخال مبالغ صحيحة");
    }

    const debtData = {
      personName: formData.personName.trim(),
      date: formData.date,
      checkNumber: formData.checkNumber.trim(),
      debtType: formData.debtType,
      amountUsd,
      amountSyp,
    };

    try {
      setSaving(true);
      if (editingId !== null) {
        // لا نغيّر رابط الكشف عند تعديل دين مرتبط بكشف
        const existing = debts.find((d) => String(d.id) === String(editingId));
        await axios.patch(`${API_URL}/${editingId}`, {
          ...debtData,
          ...(existing?.linkedCheckId ? { linkedCheckId: existing.linkedCheckId, source: existing.source || "check" } : {}),
        });
        alert("تم تعديل الدين بنجاح");
      } else {
        await axios.post(API_URL, { id: Date.now().toString(), ...debtData });
        alert("تمت إضافة الدين بنجاح");
      }
      handleCloseForm();
      await fetchDebts();
    } catch (error) {
      console.error("Error saving debt:", error);
      alert("حدث خطأ أثناء حفظ الدين");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (debt) => {
    if (debt.linkedCheckId) {
      alert("هذا الدين مرتبط بكشف. عدّلي حالة الدفع أو احذفي الكشف من صفحة الكشوف حتى تتم مزامنته تلقائياً.");
      return;
    }
    if (!window.confirm("هل أنت متأكد من حذف هذا الدين؟")) return;
    try {
      await axios.delete(`${API_URL}/${debt.id}`);
      setDebts((prev) => prev.filter((item) => String(item.id) !== String(debt.id)));
      alert("تم حذف الدين بنجاح");
    } catch (error) {
      console.error("Error deleting debt:", error);
      alert("حدث خطأ أثناء حذف الدين");
    }
  };

  const formatNumber = (number) => Number(number || 0).toLocaleString("en-US", { maximumFractionDigits: 2 });
  const formatDate = (date) => {
    if (!date) return "-";
    const parts = String(date).split("-");
    return parts.length === 3 ? `${parts[2]}-${parts[1]}-${parts[0]}` : date;
  };
  const getDebtTypeName = (debt) => debtTypeNames[debt.debtType || "customer"] || "دين زبون";
  const getDebtTypeClass = (debt) => `${debt.debtType || "customer"}-badge`;

  const filteredDebts = debts.filter((debt) => {
    const text = search.trim().toLowerCase();
    const matchesSearch =
      String(debt.personName || "").toLowerCase().includes(text) ||
      String(debt.checkNumber || "").toLowerCase().includes(text);
    const type = debt.debtType || "customer";
    return matchesSearch && (debtFilter === "all" || type === debtFilter);
  });

  const totalUsd = filteredDebts.reduce((sum, debt) => sum + Number(debt.amountUsd || 0), 0);
  const totalSyp = filteredDebts.reduce((sum, debt) => sum + Number(debt.amountSyp || 0), 0);

  return (
    <div className="debts-page" dir="rtl">
      <nav className="store-navbar">
        <div className="store-logo">متجري</div>
        <div className="store-links">
          <Link to="/products">المنتجات</Link>
          <Link to="/checks">الكشوف</Link>
          <Link to="/dashboard">الداشبورد</Link>
        </div>
      </nav>
      <div><br /></div>

      <div className="debts-header">
        <div>
          <h1>إدارة الديون</h1>
          <p>متابعة ديون الزبائن والموردين والديون الشخصية</p>
        </div>
        <button className="add-debt-btn" onClick={handleAddNew}>+ إضافة دين جديد</button>
      </div>

      <div className="debts-summary">
        <div className="debt-summary-card"><span>عدد الديون</span><strong>{filteredDebts.length}</strong></div>
        <div className="debt-summary-card usd-card"><span>إجمالي الديون بالدولار</span><strong>{formatNumber(totalUsd)} $</strong></div>
        <div className="debt-summary-card syp-card"><span>إجمالي الديون بالليرة السورية</span><strong>{formatNumber(totalSyp)} ل.س</strong></div>
      </div>

      <div className="debts-search">
        <input type="text" placeholder="ابحث بالاسم أو رقم الكشف/الشيك..." value={search} onChange={(e) => setSearch(e.target.value)} />
      </div>

      <div className="debts-filter">
        <button className={debtFilter === "all" ? "active" : ""} onClick={() => setDebtFilter("all")}>كل الديون</button>
        <button className={debtFilter === "customer" ? "active" : ""} onClick={() => setDebtFilter("customer")}>ديون الزبائن</button>
        <button className={debtFilter === "supplier" ? "active" : ""} onClick={() => setDebtFilter("supplier")}>ديون الموردين</button>
        <button className={debtFilter === "personal" ? "active" : ""} onClick={() => setDebtFilter("personal")}>الديون الشخصية</button>
      </div>

      {showForm && (
        <div className="debt-form-container">
          <div className="debt-form-header">
            <h2>{editingId !== null ? "تعديل الدين" : "إضافة دين جديد"}</h2>
            <button type="button" className="debt-close-btn" onClick={handleCloseForm}>×</button>
          </div>
          <form onSubmit={handleSubmit}>
            <div className="debt-form-grid">
              <div className="debt-field">
                <label>نوع الدين</label>
                <select name="debtType" value={formData.debtType} onChange={handleChange}>
                  <option value="customer">دين زبون</option>
                  <option value="supplier">دين مورد</option>
                  <option value="personal">دين شخصي</option>
                </select>
              </div>
              <div className="debt-field">
                <label>اسم الشخص / المورد</label>
                <input type="text" name="personName" value={formData.personName} onChange={handleChange} placeholder="أدخل الاسم" required />
              </div>
              <div className="debt-field">
                <label>التاريخ</label>
                <input type="date" name="date" value={formData.date} onChange={handleChange} required />
              </div>
              <div className="debt-field">
                <label>رقم الكشف أو الشيك</label>
                <input type="text" name="checkNumber" value={formData.checkNumber} onChange={handleChange} placeholder="مثال: 002036" required />
              </div>
              <div className="debt-field">
                <label>المبلغ بالدولار ($)</label>
                <input type="number" name="amountUsd" value={formData.amountUsd} onChange={handleChange} placeholder="0.00" min="0" step="any" />
              </div>
              <div className="debt-field">
                <label>المبلغ بالليرة السورية (ل.س)</label>
                <input type="number" name="amountSyp" value={formData.amountSyp} onChange={handleChange} placeholder="0" min="0" step="any" />
              </div>
            </div>
            <div className="debt-form-actions">
              <button type="submit" className="save-debt-btn" disabled={saving}>{saving ? "جاري الحفظ..." : editingId !== null ? "حفظ التعديلات" : "إضافة الدين"}</button>
              <button type="button" className="cancel-debt-btn" onClick={handleCloseForm}>إلغاء</button>
            </div>
          </form>
        </div>
      )}

      <div className="debts-table-container">
        {loading ? <div className="debts-message">جاري تحميل الديون...</div> : filteredDebts.length === 0 ? (
          <div className="debts-message"><h3>لا توجد ديون</h3><p>ما في بيانات مطابقة للبحث أو الفلترة الحالية</p></div>
        ) : <>
          <table className="debts-table">
            <thead><tr><th>#</th><th>نوع الدين</th><th>اسم الشخص</th><th>التاريخ</th><th>رقم الكشف/الشيك</th><th>المبلغ بالدولار</th><th>المبلغ بالليرة</th><th>الإجراءات</th></tr></thead>
            <tbody>
              {filteredDebts.map((debt, index) => (
                <tr key={debt.id}>
                  <td>{index + 1}</td>
                  <td><span className={`debt-type-badge ${getDebtTypeClass(debt)}`}>{getDebtTypeName(debt)}</span></td>
                  <td className="debt-person">{debt.personName}</td>
                  <td>{formatDate(debt.date)}</td>
                  <td className="debt-check-number">{debt.checkNumber}</td>
                  <td className="debt-usd">{formatNumber(debt.amountUsd)} $</td>
                  <td className="debt-syp">{formatNumber(debt.amountSyp)} ل.س</td>
                  <td><div className="debt-actions">
                    <button className="edit-debt-btn" onClick={() => handleEdit(debt)}>✏️ تعديل</button>
                    <button className="delete-debt-btn" onClick={() => handleDelete(debt)}>🗑️ حذف</button>
                  </div></td>
                </tr>
              ))}
            </tbody>
            <tfoot><tr><td colSpan="5">الإجمالي</td><td className="debt-usd">{formatNumber(totalUsd)} $</td><td className="debt-syp">{formatNumber(totalSyp)} ل.س</td><td>-</td></tr></tfoot>
          </table>

          <div className="debts-mobile-cards">
            {filteredDebts.map((debt, index) => (
              <div className="debt-card" key={debt.id}>
                <div className="debt-card-header"><span className="debt-card-number">دين #{index + 1}</span><span className="debt-card-date">{formatDate(debt.date)}</span></div>
                <div className="debt-card-row"><span>نوع الدين</span><strong className={getDebtTypeClass(debt)}>{getDebtTypeName(debt)}</strong></div>
                <div className="debt-card-person"><span>اسم الشخص</span><strong>{debt.personName}</strong></div>
                <div className="debt-card-row"><span>رقم الكشف/الشيك</span><strong className="mobile-check-number">{debt.checkNumber}</strong></div>
                <div className="debt-card-row"><span>المبلغ بالدولار</span><strong className="mobile-usd">{formatNumber(debt.amountUsd)} $</strong></div>
                <div className="debt-card-row"><span>المبلغ بالليرة</span><strong className="mobile-syp">{formatNumber(debt.amountSyp)} ل.س</strong></div>
                <div className="debt-card-actions">
                  <button className="edit-debt-btn" onClick={() => handleEdit(debt)}>✏️ تعديل</button>
                  <button className="delete-debt-btn" onClick={() => handleDelete(debt)}>🗑️ حذف</button>
                </div>
              </div>
            ))}
            <div className="mobile-total-card">
              <div><span>إجمالي الديون بالدولار</span><strong>{formatNumber(totalUsd)} $</strong></div>
              <div><span>إجمالي الديون بالليرة</span><strong>{formatNumber(totalSyp)} ل.س</strong></div>
            </div>
          </div>
        </>}
      </div>
    </div>
  );
}

export default Debts;
