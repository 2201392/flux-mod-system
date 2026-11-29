"use client";
import { useState } from "react";
import { Plus, TicketPercent, X, Copy, Check } from "lucide-react";
import { supabase } from "../lib/supabase";
import { Customer } from "./CustomersView";

export interface DiscountCard {
  id: string;
  code: string;
  customer_id: string | null;
  card_price?: number;
  issued_at: string;
  activates_at?: string | null;
  expires_at: string;
  max_items_allowed?: number;
  items_used?: number;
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
  const [cardPrice, setCardPrice] = useState(50);
  const [daysValid, setDaysValid] = useState(50);
  const [notes, setNotes] = useState("");
  const [copiedId, setCopiedId] = useState<string | null>(null);

  function generateCode() {
    const rand = Math.random().toString(36).substring(2, 6).toUpperCase();
    return `FLUX-${rand}`;
  }

  function openNewCardModal() {
    setCustomCode(generateCode());
    setCustomerId(customers[0]?.id || "");
    setCardPrice(50);
    setDaysValid(50);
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
        name: "باقة FLUX 50 (50 ج.م · 50 يوم · خصم 50%)",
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
      alert("يرجى اختيار العميل أولاً.");
      return;
    }
    setLoading(true);
    const campaignId = await ensureDefaultCampaign();
    if (!campaignId) {
      setLoading(false);
      return;
    }

    const issuedAt = new Date();
    const activatesAt = new Date(issuedAt);
    activatesAt.setDate(issuedAt.getDate() + 1); // يتفعل تاني يوم

    const expiresAt = new Date(activatesAt);
    expiresAt.setDate(activatesAt.getDate() + Number(daysValid));

    // توليد حد أقصى عشوائي بين 10 و 35 قطعة
    const randomLimit = Math.floor(Math.random() * (35 - 10 + 1)) + 10;

    const { error } = await supabase.from("discount_cards").insert({
      campaign_id: campaignId,
      code: customCode.trim().toUpperCase(),
      customer_id: customerId,
      card_price: Number(cardPrice),
      issued_at: issuedAt.toISOString(),
      activates_at: activatesAt.toISOString(),
      expires_at: expiresAt.toISOString(),
      max_items_allowed: randomLimit,
      items_used: 0,
      status: "active",
      notes: notes.trim() || null,
    });

    setLoading(false);
    if (error) {
      alert("خطأ في إصدار الكارت: " + error.message);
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
    const now = new Date();
    const isExpired = new Date(card.expires_at) < now;
    const isPending = card.activates_at && new Date(card.activates_at) > now;

    if (card.status === "blocked") return <span className="badge red">موقوف</span>;
    if (isExpired || card.status === "expired")
      return <span className="badge red">منتهي الصلاحية</span>;
    if (isPending) return <span className="badge purple">يتفعل غداً</span>;
    return <span className="badge green">نشط (خصم 50%)</span>;
  }

  const totalCardsRevenue = cards.reduce((sum, c) => sum + Number(c.card_price ?? 50), 0);

  return (
    <div className="panel">
      <div className="panel-head" style={{ flexWrap: "wrap", gap: "12px" }}>
        <div>
          <h3>
            بطاقات FLUX 50 ({cards.length}) · إجمالي مبيعات الكروت: {totalCardsRevenue} ج.م
          </h3>
          <p>سعر البطاقة 50 ج.م — تمنح خصم 50% لمدة 50 يوماً (بحد أقصى قطعة يومياً)</p>
        </div>
        <button className="primary-btn" onClick={openNewCardModal}>
          <Plus size={16} /> إصدار بطاقة (50 ج.م)
        </button>
      </div>

      {cards.length === 0 ? (
        <div className="empty-state" style={{ minHeight: "220px" }}>
          <TicketPercent size={30} />
          <b>لا توجد بطاقات خصم مُصدرة بعد</b>
          <span>أصدر أول بطاقة FLUX بقيمة 50 ج.م واربطها بأحد العملاء.</span>
        </div>
      ) : (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>كود البطاقة</th>
                <th>العميل</th>
                <th>سعر الكارت</th>
                <th>الاستخدام (الحد العشوائي)</th>
                <th>تاريخ الانتهاء</th>
                <th>المتبقي</th>
                <th>الحالة</th>
              </tr>
            </thead>
            <tbody>
              {cards.map((card) => {
                const diffDays = Math.max(
                  0,
                  Math.ceil(
                    (new Date(card.expires_at).getTime() - Date.now()) / (1000 * 60 * 60 * 24)
                  )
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
                      <b>{card.customers?.full_name || "بانتظار التفعيل"}</b>
                      {card.customers?.phone && (
                        <small style={{ display: "block", color: "var(--muted)", fontSize: "10px" }}>
                          {card.customers.phone}
                        </small>
                      )}
                    </td>
                    <td>
                      <b>{card.card_price ?? 50} ج.م</b>
                    </td>
                    <td>
                      <span className="badge gray">
                        {card.items_used ?? 0} / {card.max_items_allowed ?? 35} قطعة
                      </span>
                    </td>
                    <td style={{ fontSize: "11px" }}>
                      {new Date(card.expires_at).toLocaleDateString("ar-EG")}
                    </td>
                    <td style={{ fontSize: "11px", fontWeight: 700 }}>{diffDays} يوم</td>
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
                <h2>إصدار بطاقة FLUX (50/50/50)</h2>
                <p>سعر 50 ج.م · خصم 50% · لمدة 50 يوماً بدءاً من الغد</p>
              </div>
              <button className="icon-btn" onClick={() => setShowModal(false)}>
                <X />
              </button>
            </div>
            <form onSubmit={handleIssueCard}>
              <label>اختيار العميل *</label>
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

              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "10px" }}>
                <div>
                  <label>سعر البطاقة (ج.م)</label>
                  <input
                    type="number"
                    min="0"
                    value={cardPrice}
                    onChange={(e) => setCardPrice(Number(e.target.value))}
                  />
                </div>
                <div>
                  <label>مدة الصلاحية (يوم)</label>
                  <input
                    type="number"
                    min="1"
                    max="365"
                    value={daysValid}
                    onChange={(e) => setDaysValid(Number(e.target.value))}
                  />
                </div>
              </div>

              <label>ملاحظات</label>
              <input
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="مثال: تم تحصيل 50 ج.م كاش"
              />

              <button
                type="submit"
                disabled={loading}
                className="primary-btn full"
                style={{ marginTop: "18px" }}
              >
                {loading ? "جاري الإصدار..." : "إصدار البطاقة وتفعيلها غداً"}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}