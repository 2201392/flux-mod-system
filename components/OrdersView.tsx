"use client";
import { useState } from "react";
import { Plus, ShoppingCart, X, CheckCircle2, AlertCircle } from "lucide-react";
import { supabase } from "../lib/supabase";
import { Customer } from "./CustomersView";
import { DiscountCard } from "./DiscountCardsView";

export interface Order {
  id: string;
  order_no: string;
  customer_id: string | null;
  channel: "online" | "event";
  status: string;
  order_date: string;
  subtotal: number;
  discount_total: number;
  shipping_fee: number;
  total: number;
  amount_paid: number;
  notes: string | null;
  customers?: { full_name: string; phone: string | null } | null;
}

const money = (n: number) =>
  new Intl.NumberFormat("ar-EG", { maximumFractionDigits: 0 }).format(n) + " ج.م";

export default function OrdersView({
  orders,
  customers,
  cards,
  onRefresh,
}: {
  orders: Order[];
  customers: Customer[];
  cards: DiscountCard[];
  onRefresh: () => void;
}) {
  const [showModal, setShowModal] = useState(false);
  const [loading, setLoading] = useState(false);

  const [customerId, setCustomerId] = useState("");
  const [channel, setChannel] = useState<"online" | "event">("online");
  const [subtotal, setSubtotal] = useState("");
  const [shippingFee, setShippingFee] = useState("0");
  const [amountPaid, setAmountPaid] = useState("");
  const [promoCode, setPromoCode] = useState("");
  const [isCustomOrder, setIsCustomOrder] = useState(false);
  const [notes, setNotes] = useState("");

  const matchedCard = cards.find(
    (c) => c.code.toUpperCase() === promoCode.trim().toUpperCase()
  );

  let discountPercent = 0;
  let cardMessage: { type: "ok" | "err"; text: string } | null = null;

  if (promoCode.trim() !== "") {
    const now = new Date();
    const isNotActiveYet =
      matchedCard?.activates_at && now < new Date(matchedCard.activates_at);
    const used = matchedCard?.items_used ?? 0;
    const maxAllowed = matchedCard?.max_items_allowed ?? 35;

    // التحقق هل العميل استخدم الكارت النهاردة بالفعل
    const usedToday = orders.some(
      (o) =>
        o.customer_id === customerId &&
        Number(o.discount_total) > 0 &&
        new Date(o.order_date).toDateString() === now.toDateString()
    );

    if (!matchedCard) {
      cardMessage = { type: "err", text: "كود البطاقة غير موجود في النظام." };
    } else if (!customerId) {
      cardMessage = { type: "err", text: "اختر العميل أولاً للتحقق من ملكية الكارت." };
    } else if (matchedCard.customer_id !== customerId) {
      cardMessage = {
        type: "err",
        text: "هذا الكارت مربوط بعميل آخر ولا يمكن استخدامه هنا!",
      };
    } else if (isNotActiveYet) {
      cardMessage = {
        type: "err",
        text: "البطاقة لا تُفعّل في نفس يوم الإصدار، يبدأ الخصم من الغد.",
      };
    } else if (
      matchedCard.status !== "active" ||
      new Date(matchedCard.expires_at) < now
    ) {
      cardMessage = { type: "err", text: "عذراً، انتهت مدة صلاحية البطاقة (50 يوم)." };
    } else if (usedToday) {
      cardMessage = {
        type: "err",
        text: "تم استخدام بطاقة الخصم اليوم بالفعل (الحد الأقصى قطعة واحدة يومياً).",
      };
    } else if (used >= maxAllowed) {
      cardMessage = {
        type: "err",
        text: `تم استهلاك الحد الأقصى المسموح لهذه البطاقة (${maxAllowed} قطعة).`,
      };
    } else if (isCustomOrder) {
      cardMessage = {
        type: "err",
        text: "خصم FLUX لا يطبق على الطلبات الخاصة (Custom Orders).",
      };
    } else {
      discountPercent = 50;
      cardMessage = {
        type: "ok",
        text: `تم تطبيق خصم FLUX (50%)! المتبقي بالكارت: ${maxAllowed - used - 1} قطعة (بحد أقصى قطعة اليوم).`,
      };
    }
  }

  const subNum = Number(subtotal) || 0;
  const shipNum = Number(shippingFee) || 0;
  const discountVal = Math.round((subNum * discountPercent) / 100);
  const finalTotal = Math.max(subNum - discountVal + shipNum, 0);

  async function handleCreateOrder(e: React.FormEvent) {
    e.preventDefault();
    if (subNum <= 0) {
      alert("أدخل قيمة المنتجات بشكل صحيح.");
      return;
    }
    setLoading(true);

    const paidNum = amountPaid === "" ? finalTotal : Number(amountPaid);
    const status =
      paidNum >= finalTotal ? "paid" : paidNum > 0 ? "partially_paid" : "confirmed";

    const { data: newOrder, error } = await supabase
      .from("orders")
      .insert({
        customer_id: customerId || null,
        channel,
        status,
        subtotal: subNum,
        discount_total: discountVal,
        shipping_fee: shipNum,
        amount_paid: paidNum,
        notes: notes.trim() || null,
      })
      .select("id")
      .single();

    if (error) {
      setLoading(false);
      alert("خطأ في تسجيل الطلب: " + error.message);
      return;
    }

    if (discountPercent > 0 && matchedCard && newOrder) {
      await supabase.from("discount_redemptions").insert({
        card_id: matchedCard.id,
        order_id: newOrder.id,
        discount_amount: discountVal,
      });

      // زيادة عدّاد القطع المستخدمة في البطاقة بمقدار 1
      await supabase
        .from("discount_cards")
        .update({ items_used: (matchedCard.items_used ?? 0) + 1 })
        .eq("id", matchedCard.id);
    }

    setLoading(false);
    setCustomerId("");
    setSubtotal("");
    setShippingFee("0");
    setAmountPaid("");
    setPromoCode("");
    setIsCustomOrder(false);
    setNotes("");
    setShowModal(false);
    onRefresh();
  }

  return (
    <div className="panel">
      <div className="panel-head" style={{ flexWrap: "wrap", gap: "12px" }}>
        <div>
          <h3>سجل المبيعات والطلبات ({orders.length})</h3>
          <p>تسجيل طلبات الأونلاين والفعاليات مع التحقق التلقائي من كروت FLUX</p>
        </div>
        <button className="primary-btn" onClick={() => setShowModal(true)}>
          <Plus size={16} /> تسجيل طلب جديد
        </button>
      </div>

      {orders.length === 0 ? (
        <div className="empty-state" style={{ minHeight: "220px" }}>
          <ShoppingCart size={30} />
          <b>لا توجد طلبات مسجلة بعد</b>
          <span>سجل أول طلب للبراند وجرّب تطبيق كود خصم FLUX عليه.</span>
        </div>
      ) : (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>رقم الطلب</th>
                <th>العميل</th>
                <th>القناة</th>
                <th>قبل الخصم</th>
                <th>الخصم (50%)</th>
                <th>الشحن</th>
                <th>الإجمالي</th>
                <th>الحالة</th>
              </tr>
            </thead>
            <tbody>
              {orders.map((o) => (
                <tr key={o.id}>
                  <td>
                    <span className="code-pill" style={{ fontSize: "11px" }}>
                      {o.order_no}
                    </span>
                  </td>
                  <td>
                    <b>{o.customers?.full_name || "عميل مباشر"}</b>
                  </td>
                  <td>
                    <span className="badge purple">
                      {o.channel === "online" ? "أونلاين" : "فعاليات / بازار"}
                    </span>
                  </td>
                  <td>{money(Number(o.subtotal))}</td>
                  <td style={{ color: Number(o.discount_total) > 0 ? "#15966b" : "inherit" }}>
                    {Number(o.discount_total) > 0 ? `- ${money(Number(o.discount_total))}` : "—"}
                  </td>
                  <td>{money(Number(o.shipping_fee))}</td>
                  <td>
                    <b>{money(Number(o.total))}</b>
                  </td>
                  <td>
                    <span className={`badge ${o.status === "paid" ? "green" : "gray"}`}>
                      {o.status === "paid"
                        ? "مدفوع بالكامل"
                        : o.status === "partially_paid"
                        ? "مدفوع جزئياً"
                        : "مؤكد"}
                    </span>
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
                <h2>تسجيل طلب بيع جديد</h2>
                <p>سيتم احتساب خصم FLUX (50%) والتحقق من الصلاحية تلقائياً</p>
              </div>
              <button className="icon-btn" onClick={() => setShowModal(false)}>
                <X />
              </button>
            </div>

            <form onSubmit={handleCreateOrder}>
              <label>قناة البيع</label>
              <div className="segmented">
                <button
                  type="button"
                  className={channel === "online" ? "active" : ""}
                  onClick={() => setChannel("online")}
                >
                  مبيعات أونلاين
                </button>
                <button
                  type="button"
                  className={channel === "event" ? "active" : ""}
                  onClick={() => setChannel("event")}
                >
                  بازار / فعالية
                </button>
              </div>

              <label>العميل</label>
              <select value={customerId} onChange={(e) => setCustomerId(e.target.value)}>
                <option value="">-- عميل مباشر (بدون حساب) --</option>
                {customers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.full_name} {c.phone ? `(${c.phone})` : ""}
                  </option>
                ))}
              </select>

              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "10px" }}>
                <div>
                  <label>قيمة القطعة / المنتجات (ج.م) *</label>
                  <input
                    required
                    type="number"
                    min="1"
                    value={subtotal}
                    onChange={(e) => setSubtotal(e.target.value)}
                    placeholder="0"
                  />
                </div>
                <div>
                  <label>مصاريف الشحن (ج.م)</label>
                  <input
                    type="number"
                    min="0"
                    value={shippingFee}
                    onChange={(e) => setShippingFee(e.target.value)}
                    placeholder="0"
                  />
                </div>
              </div>

              <label>كود بطاقة خصم FLUX (اختياري)</label>
              <input
                value={promoCode}
                onChange={(e) => setPromoCode(e.target.value)}
                placeholder="مثال: FLUX-1001"
                style={{ fontFamily: "monospace", direction: "ltr" }}
              />

              <label
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "8px",
                  fontWeight: 500,
                  cursor: "pointer",
                  marginTop: "8px",
                }}
              >
                <input
                  type="checkbox"
                  checked={isCustomOrder}
                  onChange={(e) => setIsCustomOrder(e.target.checked)}
                  style={{ width: "auto" }}
                />
                هذا الطلب تفصيل خاص (مستثنى من خصم FLUX)
              </label>

              {cardMessage && (
                <div
                  style={{
                    marginTop: "8px",
                    padding: "8px 10px",
                    borderRadius: "7px",
                    fontSize: "11px",
                    display: "flex",
                    alignItems: "center",
                    gap: "6px",
                    background: cardMessage.type === "ok" ? "#e6f7f1" : "#fdecec",
                    color: cardMessage.type === "ok" ? "#15966b" : "#d9434e",
                  }}
                >
                  {cardMessage.type === "ok" ? (
                    <CheckCircle2 size={15} />
                  ) : (
                    <AlertCircle size={15} />
                  )}
                  <span>{cardMessage.text}</span>
                </div>
              )}

              <div
                style={{
                  background: "#f8f9fc",
                  border: "1px solid var(--line)",
                  borderRadius: "9px",
                  padding: "11px 13px",
                  marginTop: "14px",
                  fontSize: "12px",
                }}
              >
                <div style={{ display: "flex", justifyContent: "space-between", marginBottom: "4px" }}>
                  <span>الخصم المطبق (50%):</span>
                  <b style={{ color: "#15966b" }}>- {money(discountVal)}</b>
                </div>
                <div style={{ display: "flex", justifyContent: "space-between", fontSize: "14px" }}>
                  <b>الإجمالي المستحق:</b>
                  <b style={{ color: "var(--purple)" }}>{money(finalTotal)}</b>
                </div>
              </div>

              <label>المبلغ المدفوع فعلياً (اتركه فارغاً إذا دُفع بالكامل)</label>
              <input
                type="number"
                min="0"
                value={amountPaid}
                onChange={(e) => setAmountPaid(e.target.value)}
                placeholder={String(finalTotal)}
              />

              <label>تفاصيل الطلب / ملاحظات</label>
              <input
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="مثال: 1 مج أو قطعتين"
              />

              <button
                type="submit"
                disabled={loading}
                className="primary-btn full"
                style={{ marginTop: "16px" }}
              >
                {loading ? "جاري حفظ الطلب..." : "تأكيد وحفظ الطلب"}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}