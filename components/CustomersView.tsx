"use client";
import { useState } from "react";
import { Plus, Search, Users, X, Phone, MapPin } from "lucide-react";
import { supabase } from "../lib/supabase";

export interface Customer {
  id: string;
  full_name: string;
  phone: string | null;
  address: string | null;
  notes: string | null;
  created_at: string;
}

export default function CustomersView({
  customers,
  onRefresh,
}: {
  customers: Customer[];
  onRefresh: () => void;
}) {
  const [search, setSearch] = useState("");
  const [showModal, setShowModal] = useState(false);
  const [loading, setLoading] = useState(false);
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [address, setAddress] = useState("");
  const [notes, setNotes] = useState("");

  const filtered = customers.filter(
    (c) =>
      c.full_name.toLowerCase().includes(search.toLowerCase()) ||
      (c.phone && c.phone.includes(search))
  );

  async function handleAddCustomer(e: React.FormEvent) {
    e.preventDefault();
    if (!fullName.trim()) return;
    setLoading(true);
    const { error } = await supabase.from("customers").insert({
      full_name: fullName.trim(),
      phone: phone.trim() || null,
      address: address.trim() || null,
      notes: notes.trim() || null,
    });
    setLoading(false);
    if (error) {
      alert("حدث خطأ أثناء حفظ العميل: " + error.message);
      return;
    }
    setFullName("");
    setPhone("");
    setAddress("");
    setNotes("");
    setShowModal(false);
    onRefresh();
  }

  return (
    <div className="panel">
      <div className="panel-head" style={{ flexWrap: "wrap", gap: "12px" }}>
        <div>
          <h3>قاعدة بيانات العملاء ({customers.length})</h3>
          <p>سجّل بيانات العملاء لربطهم بكروت خصم FLUX والطلبات</p>
        </div>
        <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
          <div style={{ position: "relative" }}>
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="بحث بالاسم أو الموبايل..."
              style={{
                border: "1px solid var(--line)",
                borderRadius: "8px",
                padding: "8px 12px",
                fontSize: "11px",
                width: "210px",
              }}
            />
          </div>
          <button className="primary-btn" onClick={() => setShowModal(true)}>
            <Plus size={16} /> إضافة عميل جديد
          </button>
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="empty-state" style={{ minHeight: "220px" }}>
          <Users size={30} />
          <b>لا يوجد عملاء مطابقون</b>
          <span>أضف أول عميل للبراند للبدء في إصدار كروت الخصم والطلبات.</span>
        </div>
      ) : (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>اسم العميل</th>
                <th>رقم الموبايل</th>
                <th>العنوان</th>
                <th>ملاحظات</th>
                <th>تاريخ التسجيل</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((c) => (
                <tr key={c.id}>
                  <td>
                    <b>{c.full_name}</b>
                  </td>
                  <td dir="ltr" style={{ textAlign: "right" }}>
                    {c.phone ? (
                      <span style={{ display: "inline-flex", alignItems: "center", gap: "4px" }}>
                        <Phone size={12} color="#6655d9" /> {c.phone}
                      </span>
                    ) : (
                      "—"
                    )}
                  </td>
                  <td>
                    {c.address ? (
                      <span style={{ display: "inline-flex", alignItems: "center", gap: "4px" }}>
                        <MapPin size={12} color="#8790a2" /> {c.address}
                      </span>
                    ) : (
                      "—"
                    )}
                  </td>
                  <td>{c.notes || "—"}</td>
                  <td style={{ color: "var(--muted)", fontSize: "11px" }}>
                    {new Date(c.created_at).toLocaleDateString("ar-EG")}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {showModal && (
        <div className="modal-backdrop" onMouseDown={() => setShowModal(false)}>
          <div className="modal" onMouseDown={(e) => e.stopPropagation()}>
            <div className="modal-head">
              <div>
                <h2>إضافة عميل جديد</h2>
                <p>سيتم حفظ العميل مباشرة في قاعدة بيانات FLUX MOD</p>
              </div>
              <button className="icon-btn" onClick={() => setShowModal(false)}>
                <X />
              </button>
            </div>
            <form onSubmit={handleAddCustomer}>
              <label>اسم العميل بالكامل *</label>
              <input
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="مثال: أحمد محمود"
              />
              <label>رقم الموبايل *</label>
              <input
                required
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="010xxxxxxxx"
              />
              <label>العنوان / المحافظة</label>
              <input
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="مثال: القاهرة - مدينة نصر"
              />
              <label>ملاحظات</label>
              <input
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="أي ملاحظات إضافية..."
              />
              <button
                type="submit"
                disabled={loading}
                className="primary-btn full"
                style={{ marginTop: "18px" }}
              >
                {loading ? "جاري الحفظ..." : "حفظ العميل"}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}