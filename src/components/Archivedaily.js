import { useEffect, useMemo, useState } from "react";
import axios from "axios";
import "./Daily.css";
import { Link } from "react-router-dom";

// ========================================
// API
// ========================================

const DAILY_API_URL = "https://abdbac2-10.onrender.com/daily";
const ARCHIVE_API_URL = "https://abdbac2-11.onrender.com/archivedDaily";

function Archivedaily() {
  const [archivedDaily, setArchivedDaily] = useState([]);
  const [loading, setLoading] = useState(false);
  const [busyId, setBusyId] = useState(null);

  const [search, setSearch] = useState("");
  const [filterType, setFilterType] = useState("الكل");
  const [filterBatch, setFilterBatch] = useState("الكل");

  const fetchArchive = async () => {
    try {
      setLoading(true);
      const response = await axios.get(ARCHIVE_API_URL);
      const data = Array.isArray(response.data) ? response.data : [];

      const sorted = [...data].sort(
        (a, b) =>
          new Date(b.archivedAt || b.date) - new Date(a.archivedAt || a.date)
      );

      setArchivedDaily(sorted);
    } catch (error) {
      console.error("Error fetching archive:", error);
      if (error.response) {
        alert(`حدث خطأ أثناء جلب الأرشيف (${error.response.status})`);
      } else {
        alert("تعذر الاتصال بالسيرفر، تأكدي من Render أو مسار الأرشيف");
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchArchive();
  }, []);

  const batches = useMemo(() => {
    const unique = new Set(
      archivedDaily.map((item) => item.archivedBatchId).filter(Boolean)
    );
    return Array.from(unique);
  }, [archivedDaily]);

  const handleRestore = async (item) => {
    const confirmed = window.confirm(
      "هل تريد استعادة هذه الحركة إلى قائمة اليوميات النشطة؟"
    );
    if (!confirmed) return;

    try {
      setBusyId(item.id);

      const restoredPayload = {
        id: item.originalId || Date.now().toString(),
        customerName: item.customerName || "",
        date: item.date || new Date().toISOString().split("T")[0],
        transactionType: item.transactionType || "بيع",
        paymentStatus:
          item.paymentStatus ||
          (item.transactionType === "شراء" ? "غير مدفوع" : "غير مقبوض"),
        notes: item.notes || "",
      };

      await axios.post(DAILY_API_URL, restoredPayload);
      await axios.delete(`${ARCHIVE_API_URL}/${item.id}`);

      setArchivedDaily((prev) => prev.filter((row) => row.id !== item.id));
      alert("تمت استعادة الحركة إلى اليوميات بنجاح");
    } catch (error) {
      console.error("Error restoring daily item:", error);
      alert("حدث خطأ أثناء استعادة الحركة");
    } finally {
      setBusyId(null);
    }
  };

  const handlePermanentDelete = async (id) => {
    const confirmed = window.confirm(
      "تحذير: سيتم حذف هذه الحركة نهائياً من الأرشيف ولا يمكن التراجع. هل أنت متأكد؟"
    );
    if (!confirmed) return;

    try {
      setBusyId(id);
      await axios.delete(`${ARCHIVE_API_URL}/${id}`);
      setArchivedDaily((prev) => prev.filter((row) => row.id !== id));
      alert("تم الحذف النهائي من الأرشيف");
    } catch (error) {
      console.error("Error deleting archived item:", error);
      alert("حدث خطأ أثناء الحذف النهائي");
    } finally {
      setBusyId(null);
    }
  };

  const filteredArchive = archivedDaily.filter((item) => {
    const name = (item.customerName || "").toLowerCase();
    const type = item.transactionType || "بيع";

    const matchesSearch = name.includes(search.toLowerCase().trim());
    const matchesType = filterType === "الكل" || type === filterType;
    const matchesBatch =
      filterBatch === "الكل" || item.archivedBatchId === filterBatch;

    return matchesSearch && matchesType && matchesBatch;
  });

  const totalArchived = archivedDaily.length;
  const salesArchived = archivedDaily.filter(
    (item) => (item.transactionType || "بيع") === "بيع"
  ).length;
  const purchasesArchived = archivedDaily.filter(
    (item) => item.transactionType === "شراء"
  ).length;

  return (
    <div className="daily-page" dir="rtl">
      <nav className="store-navbar">
        <div className="store-logo">متجري</div>

        <div className="store-links">
          <Link to="/daily">اليوميات</Link>
          <Link to="/products">المنتجات</Link>
          <Link to="/checks">الكشوف</Link>
          <Link to="/dashboard">الداشبورد</Link>
        </div>
      </nav>

      <div className="daily-header">
        <div>
          <h1 style={{ color: "white" }}>🗄️ أرشيف اليوميات</h1>
          <p>عرض الحركات المؤرشفة، استعادتها، أو حذفها نهائياً</p>
        </div>
      </div>

      <div className="daily-stats">
        <div className="daily-stat-card">
          <span className="stat-icon">🗄️</span>
          <div>
            <h3>إجمالي المؤرشف</h3>
            <strong>{totalArchived}</strong>
          </div>
        </div>

        <div className="daily-stat-card">
          <span className="stat-icon">🛒</span>
          <div>
            <h3>مبيعات مؤرشفة</h3>
            <strong>{salesArchived}</strong>
          </div>
        </div>

        <div className="daily-stat-card">
          <span className="stat-icon">📦</span>
          <div>
            <h3>مشتريات مؤرشفة</h3>
            <strong>{purchasesArchived}</strong>
          </div>
        </div>
      </div>

      <div className="daily-tools">
        <div className="daily-search">
          <span>🔎</span>
          <input
            type="text"
            placeholder="ابحث باسم الزبون أو المورد في الأرشيف..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>

        <select
          className="daily-filter"
          value={filterType}
          onChange={(e) => setFilterType(e.target.value)}
        >
          <option value="الكل">كل الحركات</option>
          <option value="بيع">البيع فقط</option>
          <option value="شراء">الشراء فقط</option>
        </select>

        <select
          className="daily-filter"
          value={filterBatch}
          onChange={(e) => setFilterBatch(e.target.value)}
        >
          <option value="الكل">كل الدُفعات</option>
          {batches.map((batch) => (
            <option key={batch} value={batch}>
              {batch}
            </option>
          ))}
        </select>
      </div>

      <div className="daily-table-card">
        <div className="daily-table-wrapper">
          <table className="daily-table">
            <thead>
              <tr>
                <th>#</th>
                <th>نوع الحركة</th>
                <th>اسم الزبون / المورد</th>
                <th>التاريخ</th>
                <th>الحالة</th>
                <th>تاريخ الأرشفة</th>
                <th>الملاحظات</th>
                <th>الإجراءات</th>
              </tr>
            </thead>

            <tbody>
              {loading ? (
                <tr>
                  <td colSpan="8" className="daily-empty">
                    جاري تحميل الأرشيف...
                  </td>
                </tr>
              ) : filteredArchive.length === 0 ? (
                <tr>
                  <td colSpan="8" className="daily-empty">
                    لا توجد حركات في الأرشيف
                  </td>
                </tr>
              ) : (
                filteredArchive.map((item, index) => {
                  const isPurchase = (item.transactionType || "بيع") === "شراء";
                  const status =
                    item.paymentStatus ||
                    (isPurchase ? "غير مدفوع" : "غير مقبوض");
                  const isPaid = status === "مقبوض" || status === "مدفوع";

                  return (
                    <tr key={item.id}>
                      <td>{index + 1}</td>
                      <td>
                        <span
                          className={`payment-badge ${
                            isPurchase ? "purchase-badge" : "sale-badge"
                          }`}
                        >
                          {isPurchase ? "📦 شراء" : "🛒 بيع"}
                        </span>
                      </td>
                      <td className="customer-name">{item.customerName || "-"}</td>
                      <td>{item.date || "-"}</td>
                      <td>
                        <span
                          className={`payment-badge ${
                            isPaid ? "paid-badge" : "unpaid-badge"
                          }`}
                        >
                          {status}
                        </span>
                      </td>
                      <td>
                        {item.archivedAt
                          ? new Date(item.archivedAt).toLocaleDateString("ar-SY")
                          : "-"}
                      </td>
                      <td className="notes-cell">
                        {item.notes || "لا توجد ملاحظات"}
                      </td>
                      <td>
                        <div className="daily-actions">
                          <button
                            type="button"
                            className="edit-daily-btn"
                            disabled={busyId === item.id}
                            onClick={() => handleRestore(item)}
                            title="استعادة إلى اليوميات"
                          >
                            ♻️
                          </button>

                          <button
                            type="button"
                            className="delete-daily-btn"
                            disabled={busyId === item.id}
                            onClick={() => handlePermanentDelete(item.id)}
                            title="حذف نهائي"
                          >
                            🗑️
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

export default Archivedaily;
