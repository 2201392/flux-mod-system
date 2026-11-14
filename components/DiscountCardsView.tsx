"use client";
import { useState } from "react";
import { Plus, TicketPercent, X, Copy, Check } from "lucide-react";
import { supabase } from "../lib/supabase";
import { Customer } from "./CustomersView";

export interface DiscountCard {
  id: string;
  code: string;
  customer_id: string | null;
  issued_at: string;
  expires_at: string;
  status: "active" | "redeemed" | "expired" | "blocked";
  notes: string | null;
  customers?: { full_name: string; phone: string | null } | null;
}

export default function DiscountCardsView({
  cards,
  customers,
  onRefresh,
}: {
  cards: DiscountCard[];
  customers: Customer[];
  onRefresh: () => void;
}) {
  const [showModal, setShowModal] = useState(false);
  const [loading, setLoading] = useState(false);
  const [customerId, setCustomerId] = useState("");
  const [customCode, setCustomCode] = useState("");
  const [daysValid, setDaysValid] = useState(30);
  const [notes, setNotes] = useState("");
  const [copiedId, setCopiedId] = useState<string | null>(null);

  function generateCode() {
    const rand = Math.random().toString(36).substring(2, 6).toUpperCase();
    return `FLUX-${rand}`;
  }

  function openNewCardModal() {
    setCustomCode(generateCode());
    setCustomerId(customers[0]?.id || "");
    setDaysValid(30);
    setNotes("");
    setShowModal(true);
  }

  async function ensureDefaultCampaign(): Promise<string | null> {
    const { data: existing } = await supabase
      .from("discount_campaigns")
      .select("id")
      .eq("is_active", true)
      .limit(1);

    if (existing && existing.length > 0) return existing[0].id;

    const now = new Date();
    const nextYear = new Date(now);
    nextYear.setFullYear(now.getFullYear() + 1);

    const { data: created, error } = await supabase
      .from("discount_campaigns")
      .insert({
        name: "حملة كروت FLUX خصم 50%",
        discount_percent: 50,
        scope: "all_except_custom",
        starts_at: now.toISOString(),
        ends_at: nextYear.toISOString(),
        is_active: true,
      })
      .select("id")
      .single();

    if (error) {
      alert("خطأ في إنشاء الحملة الأساسية: " + error.message);
      return null;
    }
    return created.id;
  }

  async function handleIssueCard(e: React.FormEvent) {
    e.preventDefault();
    if (!customerId) {
      alert("يرجى اختيار العميل أولاً (أو إضافة عميل من قسم العملاء).");
      return;
    }
    setLoading(true);
    const campaignId = await ensureDefaultCampaign();
    if (!campaignId) {
      setLoading(false);
      return;
    }

    const issuedAt = new Date();
    const expiresAt = new Date(issuedAt);
    expiresAt.setDate(issuedAt.getDate() + Number(daysValid));

    const { error } = await supabase.from("discount_cards").insert({
      campaign_id: campaignId,
      code: customCode.trim().toUpperCase(),
      customer_id: customerId,
      issued_at: issuedAt.toISOString(),
      expires_at: expiresAt.toISOString(),
      status: "active",
      notes: notes.trim() || null,
    });

    setLoading(false);
    if (error) {
      alert("خطأ في إصدار الكارت (تأكد أن الكود غير مكرر): " + error.message);
      return;
    }
    setShowModal(false);
    onRefresh();
  }

  function copyCode(id: string, code: string) {
    navigator.clipboard.writeText(code);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 1500);
  }

  function getCardBadge(card: DiscountCard) {
    const isExpired = new Date(card.expires_at) < new Date();
    if (card.status === "blocked") return <span className="badge red">موقوف</span>;
    if (card.status === "redeemed") return <span className="badge gray">مُستخدم</span>;
    if (isExpired || card.status === "expired")
      return <span className="badge red">منتهي الصلاحية</span>;
    return <span className="badge green">نشط (خصم 50%)</span>;
  }

  return (
    <div className="panel">
      <div className="panel-head" style={{ flexWrap: "wrap", gap: "12px" }}>
        <div>
          <h3>بطاقات خصم FLUX ({cards.length})</h3>
          <p>كل بطاقة مربوطة بعميل واحد وصلاحيتها 30 يوماً بخصم 50% (باستثناء الطلبات الخاصة)</p>
        </div>
        <button className="primary-btn" onClick={openNewCardModal}>
          <Plus size={16} /> إصدار بطاقة FLUX جديدة
        </button>
      </div>

      {cards.length === 0 ? (
        <div className="empty-state" style={{ minHeight: "220px" }}>
          <TicketPercent size={30} />
          <b>لا توجد بطاقات خصم مُصدرة بعد</b>
          <span>أصدر أول بطاقة FLUX واربطها بأحد العملاء لتفعيل خصم الـ 50%.</span>
        </div>
      ) : (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>كود البطاقة</th>
                <th>العميل المربوط</th>
                <th>تاريخ الإصدار</th>
                <th>تاريخ الانتهاء</th>
                <th>الأيام المتبقية</th>
                <th>الحالة</th>
              </tr>
            </thead>
            <tbody>
              {cards.map((card) => {
                const diffDays = Math.ceil(
                  (new Date(card.expires_at).getTime() - Date.now()) / (1000 * 60 * 60 * 24)
                );
                return (
                  <tr key={card.id}>
                    <td>
                      <div style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}>
                        <span className="code-pill">{card.code}</span>
                        <button
                          className="icon-btn"
                          title="نسخ الكود"
                          onClick={() => copyCode(card.id, card.code)}
                        >
                          {copiedId === card.id ? (
                            <Check size={14} color="#15966b" />
                          ) : (
                            <Copy size={14} />
                          )}
                        </button>
                      </div>
                    </td>
                    <td>
                      <b>{card.customers?.full_name || "غير محدد"}</b>
                      {card.customers?.phone && (
                        <small style={{ display: "block", color: "var(--muted)", fontSize: "10px" }}>
                          {card.customers.phone}
                        </small>
                      )}
                    </td>
                    <td style={{ fontSize: "11px" }}>
                      {new Date(card.issued_at).toLocaleDateString("ar-EG")}
                    </td>
                    <td style={{ fontSize: "11px" }}>
                      {new Date(card.expires_at).toLocaleDateString("ar-EG")}
                    </td>
                    <td style={{ fontSize: "11px", fontWeight: 700 }}>
                      {diffDays > 0 ? `${diffDays} يوم` : "0 يوم"}
                    </td>
                    <td>{getCardBadge(card)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {showModal && (
        <div className="modal-backdrop" onMouseDown={() => setShowModal(false)}>
          <div className="modal" onMouseDown={(e) => e.stopPropagation()}>
            <div className="modal-head">
              <div>
                <h2>إصدار بطاقة خصم FLUX</h2>
                <p>تمنح خصم 50% للعميل المحدد لمدة 30 يوماً من تاريخ الإصدار</p>
              </div>
              <button className="icon-btn" onClick={() => setShowModal(false)}>
                <X />
              </button>
            </div>
            <form onSubmit={handleIssueCard}>
              <label>اختيار العميل (إلزامي لربط الكارت) *</label>
              <select
                required
                value={customerId}
                onChange={(e) => setCustomerId(e.target.value)}
              >
                <option value="">-- اختر العميل --</option>
                {customers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.full_name} {c.phone ? `(${c.phone})` : ""}
                  </option>
                ))}
              </select>

              <label>كود البطاقة</label>
              <div style={{ display: "flex", gap: "8px" }}>
                <input
                  required
                  value={customCode}
                  onChange={(e) => setCustomCode(e.target.value)}
                  style={{ fontFamily: "monospace", direction: "ltr" }}
                />
                <button
                  type="button"
                  className="secondary-btn"
                  style={{ marginTop: 0, whiteSpace: "nowrap" }}
                  onClick={() => setCustomCode(generateCode())}
                >
                  توليد كود
                </button>
              </div>

              <label>مدة الصلاحية (بالأيام)</label>
              <input
                type="number"
                min="1"
                max="365"
                value={daysValid}
                onChange={(e) => setDaysValid(Number(e.target.value))}
              />

              <label>ملاحظات</label>
              <input
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="مثال: كارت ترويجي للعميل..."
              />

              <button
                type="submit"
                disabled={loading}
                className="primary-btn full"
                style={{ marginTop: "18px" }}
              >
                {loading ? "جاري الإصدار..." : "إصدار وتفعيل البطاقة"}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}