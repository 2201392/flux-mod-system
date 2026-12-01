"use client";
import { useState } from "react";
import {
  Plus,
  TicketPercent,
  X,
  Copy,
  Check,
  QrCode,
  ExternalLink,
  Download,
  History,
  Layers,
  Printer,
  Archive,
} from "lucide-react";
import QRCode from "qrcode";
import JSZip from "jszip";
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
  scan_count?: number;
  last_scanned_at?: string | null;
  scan_logs?: string[];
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
  const [showBulkModal, setShowBulkModal] = useState(false);
  const [loading, setLoading] = useState(false);
  const [bulkProgress, setBulkProgress] = useState("");

  // حقول الكارت الفردي
  const [customerId, setCustomerId] = useState("");
  const [customCode, setCustomCode] = useState("");
  const [cardPrice, setCardPrice] = useState(50);
  const [daysValid, setDaysValid] = useState(50);
  const [notes, setNotes] = useState("");
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // حقول التوليد الجماعي
  const [bulkCount, setBulkCount] = useState(50);
  const [bulkPrefix, setBulkPrefix] = useState("FLUX");
  const [bulkNotes, setBulkNotes] = useState("دفعة طباعة");

  const [qrModal, setQrModal] = useState<{
    code: string;
    dataUrl: string;
    link: string;
  } | null>(null);

  const [logsModal, setLogsModal] = useState<DiscountCard | null>(null);

  function generateCode(prefix = "FLUX") {
    const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    let rand = "";
    for (let i = 0; i < 6; i++) {
      rand += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    return `${prefix.toUpperCase()}-${rand}`;
  }

  function getCardPortalUrl(code: string) {
    const origin =
      typeof window !== "undefined"
        ? window.location.origin
        : "https://flux-mod-system.vercel.app";
    return `${origin}/card?code=${encodeURIComponent(code)}`;
  }

  async function openQrModal(code: string) {
    const link = getCardPortalUrl(code);
    const dataUrl = await QRCode.toDataURL(link, {
      width: 320,
      margin: 2,
      color: { dark: "#151a2b", light: "#ffffff" },
    });
    setQrModal({ code, dataUrl, link });
  }

  function openNewCardModal() {
    setCustomCode(generateCode());
    setCustomerId("");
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

  // إصدار كارت فردي
  async function handleIssueCard(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    const campaignId = await ensureDefaultCampaign();
    if (!campaignId) {
      setLoading(false);
      return;
    }

    const issuedAt = new Date();
    const activatesAt = new Date(issuedAt);
    activatesAt.setDate(issuedAt.getDate() + 1);

    const expiresAt = new Date(activatesAt);
    expiresAt.setDate(activatesAt.getDate() + Number(daysValid));

    const randomLimit = Math.floor(Math.random() * (35 - 10 + 1)) + 10;
    const finalCode = customCode.trim().toUpperCase();

    const { error } = await supabase.from("discount_cards").insert({
      campaign_id: campaignId,
      code: finalCode,
      customer_id: customerId || null,
      card_price: Number(cardPrice),
      issued_at: issuedAt.toISOString(),
      activates_at: activatesAt.toISOString(),
      expires_at: expiresAt.toISOString(),
      max_items_allowed: randomLimit,
      items_used: 0,
      scan_count: 0,
      scan_logs: [],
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
    openQrModal(finalCode);
  }

  // التوليد الجماعي لـ N كارت بأكواد عشوائية مختلفة
  async function handleBulkGenerate(e: React.FormEvent) {
    e.preventDefault();
    const count = Math.min(Math.max(1, Number(bulkCount)), 2000);
    setLoading(true);
    setBulkProgress("جاري تجهيز الحملة...");

    const campaignId = await ensureDefaultCampaign();
    if (!campaignId) {
      setLoading(false);
      setBulkProgress("");
      return;
    }

    const existingCodes = new Set(cards.map((c) => c.code.toUpperCase()));
    const newRecords: any[] = [];

    const issuedAt = new Date();
    const activatesAt = new Date(issuedAt);
    activatesAt.setDate(issuedAt.getDate() + 1);

    const expiresAt = new Date(activatesAt);
    expiresAt.setDate(activatesAt.getDate() + 50);

    while (newRecords.length < count) {
      const code = generateCode(bulkPrefix.trim() || "FLUX");
      if (existingCodes.has(code)) continue;
      existingCodes.add(code);

      const randomLimit = Math.floor(Math.random() * (35 - 10 + 1)) + 10;

      newRecords.push({
        campaign_id: campaignId,
        code,
        customer_id: null,
        card_price: 50,
        issued_at: issuedAt.toISOString(),
        activates_at: activatesAt.toISOString(),
        expires_at: expiresAt.toISOString(),
        max_items_allowed: randomLimit,
        items_used: 0,
        scan_count: 0,
        scan_logs: [],
        status: "active",
        notes: bulkNotes.trim() || null,
      });
    }

    // إدخال البيانات على دفعات (كل دفعة 250 كارت) لضمان السرعة وعدم التحميل الزائد
    const batchSize = 250;
    for (let i = 0; i < newRecords.length; i += batchSize) {
      const chunk = newRecords.slice(i, i + batchSize);
      setBulkProgress(`جاري حفظ ${Math.min(i + batchSize, count)} من ${count} كارت...`);
      const { error } = await supabase.from("discount_cards").insert(chunk);
      if (error) {
        setLoading(false);
        setBulkProgress("");
        alert("حدث خطأ أثناء التوليد: " + error.message);
        return;
      }
    }

    setLoading(false);
    setBulkProgress("");
    setShowBulkModal(false);
    onRefresh();
    alert(`تم توليد ${count} بطاقة بأكواد QR مختلفة بنجاح!`);
  }

  // تنزيل جميع صور الـ QR للكروت غير المفعلة في ملف ZIP واحد للمطبعة
  async function handleDownloadAllQrZip() {
    const targetCards = cards.filter((c) => !c.customer_id);
    const listToExport = targetCards.length > 0 ? targetCards : cards;

    if (listToExport.length === 0) {
      alert("لا توجد بطاقات لتصديرها.");
      return;
    }

    setLoading(true);
    setBulkProgress(`جاري تجهيز ملف ZIP لـ ${listToExport.length} صورة QR...`);

    try {
      const zip = new JSZip();
      const folder = zip.folder("FLUX-MOD-QRCodes");

      for (let i = 0; i < listToExport.length; i++) {
        const card = listToExport[i];
        const link = getCardPortalUrl(card.code);
        const dataUrl = await QRCode.toDataURL(link, {
          width: 400,
          margin: 2,
          color: { dark: "#151a2b", light: "#ffffff" },
        });
        const base64Data = dataUrl.split(",")[1];
        folder?.file(`${card.code}.png`, base64Data, { base64: true });
      }

      const blob = await zip.generateAsync({ type: "blob" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `FLUX-QRCodes-${listToExport.length}.zip`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err: any) {
      alert("خطأ أثناء إنشاء ملف ZIP: " + err.message);
    } finally {
      setLoading(false);
      setBulkProgress("");
    }
  }

  // فتح صفحة طباعة شبكة QR Codes جاهزة (Save as PDF / Print)
  async function handlePrintSheet() {
    const targetCards = cards.filter((c) => !c.customer_id);
    const listToPrint = targetCards.length > 0 ? targetCards : cards;

    if (listToPrint.length === 0) {
      alert("لا توجد بطاقات للطباعة.");
      return;
    }

    setLoading(true);
    setBulkProgress(`جاري تجهيز صفحة الطباعة لـ ${listToPrint.length} كارت...`);

    try {
      const itemsHtml: string[] = [];
      for (const card of listToPrint) {
        const link = getCardPortalUrl(card.code);
        const dataUrl = await QRCode.toDataURL(link, {
          width: 240,
          margin: 1,
          color: { dark: "#151a2b", light: "#ffffff" },
        });
        itemsHtml.push(`
          <div class="qr-item">
            <img src="${dataUrl}" alt="${card.code}" />
            <div class="code">${card.code}</div>
            <div class="brand">FLUX MOD · 50% OFF</div>
          </div>
        `);
      }

      const printWin = window.open("", "_blank");
      if (printWin) {
        printWin.document.write(`
          <html dir="rtl">
            <head>
              <title>طباعة كروت FLUX MOD (${listToPrint.length} كارت)</title>
              <style>
                body { font-family: sans-serif; padding: 16px; background: #fff; }
                .top-bar { display: flex; justify-content: space-between; align-items: center; margin-bottom: 16px; border-bottom: 1px solid #ddd; padding-bottom: 10px; }
                .grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 14px; }
                .qr-item { border: 1px dashed #bbb; border-radius: 10px; padding: 12px; text-align: center; page-break-inside: avoid; }
                .qr-item img { width: 140px; height: 140px; }
                .code { font-family: monospace; font-weight: 800; font-size: 14px; margin-top: 6px; letter-spacing: 1px; }
                .brand { font-size: 10px; color: #555; margin-top: 2px; }
                @media print { .no-print { display: none; } }
              </style>
            </head>
            <body>
              <div class="top-bar no-print">
                <b>جاهز للطباعة (${listToPrint.length} بطاقة FLUX MOD)</b>
                <button onclick="window.print()" style="padding: 8px 18px; background: #7464ed; color: #fff; border: 0; border-radius: 8px; font-weight: bold; cursor: pointer;">
                  طباعة / حفظ PDF
                </button>
              </div>
              <div class="grid">${itemsHtml.join("")}</div>
            </body>
          </html>
        `);
        printWin.document.close();
      }
    } finally {
      setLoading(false);
      setBulkProgress("");
    }
  }

  function copyCode(id: string, code: string) {
    navigator.clipboard.writeText(code);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 1500);
  }

  function getCardBadge(card: DiscountCard) {
    const now = new Date();
    const isTimeExpired = new Date(card.expires_at) < now;
    const isQuotaFinished = (card.items_used ?? 0) >= (card.max_items_allowed ?? 35);
    const isPending = card.activates_at && new Date(card.activates_at) > now;

    if (!card.customer_id) return <span className="badge gray">جاهز للمسح (QR)</span>;
    if (card.status === "blocked") return <span className="badge red">موقوف</span>;
    if (isTimeExpired || isQuotaFinished || card.status === "expired")
      return <span className="badge red">منتهي الصلاحية</span>;
    if (isPending) return <span className="badge purple">قيد التفعيل (غداً)</span>;
    return <span className="badge green">نشط (خصم 50%)</span>;
  }

  const totalCardsRevenue = cards.reduce((sum, c) => sum + Number(c.card_price ?? 50), 0);

  return (
    <div className="panel">
      <div className="panel-head" style={{ flexWrap: "wrap", gap: "12px" }}>
        <div>
          <h3>
            بطاقات FLUX 50 ({cards.length}) · إجمالي قيمة الكروت: {totalCardsRevenue} ج.م
          </h3>
          <p>توليد دفعات كروت بأكواد QR مختلفة للطباعة + تتبع المسح والاستخدام</p>
        </div>
        <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
          <button
            className="secondary-btn"
            onClick={() => setShowBulkModal(true)}
            disabled={loading}
          >
            <Layers size={15} /> توليد دفعة كروت (100 / 1000...)
          </button>
          <button
            className="secondary-btn"
            onClick={handleDownloadAllQrZip}
            disabled={loading || cards.length === 0}
            title="تنزيل جميع صور الـ QR Codes في ملف مضغوط ZIP للمطبعة"
          >
            <Archive size={15} /> تنزيل الكل ZIP
          </button>
          <button
            className="secondary-btn"
            onClick={handlePrintSheet}
            disabled={loading || cards.length === 0}
            title="عرض صفحة طباعة أو حفظ PDF لكل الـ QR Codes"
          >
            <Printer size={15} /> طباعة الكل PDF
          </button>
          <button className="primary-btn" onClick={openNewCardModal} disabled={loading}>
            <Plus size={16} /> كارت واحد
          </button>
        </div>
      </div>

      {bulkProgress && (
        <div
          style={{
            background: "#f1effd",
            color: "#5342d6",
            padding: "10px 14px",
            borderRadius: "10px",
            fontSize: "12px",
            fontWeight: 700,
            marginBottom: "14px",
          }}
        >
          ⏳ {bulkProgress}
        </div>
      )}

      {cards.length === 0 ? (
        <div className="empty-state" style={{ minHeight: "220px" }}>
          <TicketPercent size={30} />
          <b>لا توجد بطاقات خصم مُصدرة بعد</b>
          <span>اضغط على &quot;توليد دفعة كروت&quot; لإصدار أي عدد (مثل 1000 كارت) بأكواد QR مختلفة للطباعة.</span>
        </div>
      ) : (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>كود البطاقة</th>
                <th>العميل</th>
                <th>مسح الـ QR</th>
                <th>الاستخدام (المتبقي)</th>
                <th>المدة المتبقية</th>
                <th>الحالة</th>
                <th>إجراءات</th>
              </tr>
            </thead>
            <tbody>
              {cards.map((card) => {
                const maxAllowed = card.max_items_allowed ?? 35;
                const used = card.items_used ?? 0;
                const remaining = Math.max(0, maxAllowed - used);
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
                      <b>{card.customers?.full_name || "بانتظار مسح العميل للـ QR"}</b>
                      {card.customers?.phone && (
                        <small style={{ display: "block", color: "var(--muted)", fontSize: "10px" }}>
                          {card.customers.phone}
                        </small>
                      )}
                    </td>
                    <td>
                      <button
                        className="secondary-btn"
                        style={{ padding: "4px 9px", fontSize: "11px" }}
                        onClick={() => setLogsModal(card)}
                        title="عرض سجل تواريخ مسح الـ QR"
                      >
                        <History size={13} /> {card.scan_count ?? 0} مرة
                      </button>
                    </td>
                    <td>
                      <span className="badge gray">
                        {used} / {maxAllowed} (متبقي {remaining})
                      </span>
                    </td>
                    <td style={{ fontSize: "11px", fontWeight: 700 }}>{diffDays} يوم</td>
                    <td>{getCardBadge(card)}</td>
                    <td>
                      <div style={{ display: "flex", gap: "6px", alignItems: "center" }}>
                        <button
                          className="secondary-btn"
                          style={{ padding: "6px 10px", fontSize: "11px" }}
                          onClick={() => openQrModal(card.code)}
                          title="عرض وتحميل الـ QR Code"
                        >
                          <QrCode size={14} /> QR
                        </button>
                        <a
                          href={getCardPortalUrl(card.code)}
                          target="_blank"
                          rel="noreferrer"
                          className="secondary-btn"
                          style={{
                            padding: "6px 10px",
                            fontSize: "11px",
                            textDecoration: "none",
                          }}
                          title="فتح صفحة العميل الخاصة بهذا الكارت"
                        >
                          <ExternalLink size={14} /> صفحة العميل
                        </a>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* نافذة التوليد الجماعي (100 / 500 / 1000 كارت) */}
      {showBulkModal && (
        <div className="modal-backdrop" onMouseDown={() => !loading && setShowBulkModal(false)}>
          <div className="modal" onMouseDown={(e) => e.stopPropagation()}>
            <div className="modal-head">
              <div>
                <h2>توليد دفعة كروت بأكواد QR مختلفة</h2>
                <p>سيقوم السيستم بتوليد العدد المطلوب بأكواد عشوائية فريدة جاهزة للطباعة</p>
              </div>
              <button className="icon-btn" onClick={() => !loading && setShowBulkModal(false)}>
                <X />
              </button>
            </div>
            <form onSubmit={handleBulkGenerate}>
              <label>عدد الكروت المطلوب توليدها (مثلاً: 100 أو 500 أو 1000) *</label>
              <input
                required
                type="number"
                min="1"
                max="2000"
                value={bulkCount}
                onChange={(e) => setBulkCount(Number(e.target.value))}
              />

              <div style={{ display: "flex", gap: "6px", marginTop: "8px" }}>
                {[50, 100, 500, 1000].map((num) => (
                  <button
                    key={num}
                    type="button"
                    className="secondary-btn"
                    style={{ padding: "5px 10px", fontSize: "11px" }}
                    onClick={() => setBulkCount(num)}
                  >
                    {num} كارت
                  </button>
                ))}
              </div>

              <label>بادئة الكود (Prefix)</label>
              <input
                required
                value={bulkPrefix}
                onChange={(e) => setBulkPrefix(e.target.value)}
                placeholder="FLUX"
                style={{ fontFamily: "monospace", direction: "ltr" }}
              />

              <label>ملاحظة الدفعة</label>
              <input
                value={bulkNotes}
                onChange={(e) => setBulkNotes(e.target.value)}
                placeholder="مثال: طبعة نوفمبر 2026"
              />

              <button
                type="submit"
                disabled={loading}
                className="primary-btn full"
                style={{ marginTop: "18px" }}
              >
                {loading ? bulkProgress || "جاري التوليد..." : `توليد ${bulkCount} بطاقة بـ QR مختلف`}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* نافذة سجل مرات مسح الـ QR Code بالتاريخ */}
      {logsModal && (
        <div className="modal-backdrop" onMouseDown={() => setLogsModal(null)}>
          <div
            className="modal"
            style={{ maxWidth: "400px" }}
            onMouseDown={(e) => e.stopPropagation()}
          >
            <div className="modal-head">
              <div>
                <h2>سجل مسح QR ({logsModal.code})</h2>
                <p>إجمالي مرات المسح: {logsModal.scan_count ?? 0} مرة</p>
              </div>
              <button className="icon-btn" onClick={() => setLogsModal(null)}>
                <X />
              </button>
            </div>

            {!logsModal.scan_logs || logsModal.scan_logs.length === 0 ? (
              <p style={{ fontSize: "12px", color: "var(--muted)", textAlign: "center", padding: "20px 0" }}>
                لم يتم مسح هذا الـ QR Code بعد.
              </p>
            ) : (
              <div style={{ maxHeight: "260px", overflowY: "auto", display: "grid", gap: "6px" }}>
                {logsModal.scan_logs.map((iso, idx) => (
                  <div
                    key={idx}
                    style={{
                      background: "#f8f9fc",
                      border: "1px solid var(--line)",
                      borderRadius: "8px",
                      padding: "8px 12px",
                      fontSize: "12px",
                      display: "flex",
                      justifyContent: "space-between",
                    }}
                  >
                    <b>مسحة #{(logsModal.scan_logs?.length || 0) - idx}</b>
                    <span dir="ltr">{new Date(iso).toLocaleString("ar-EG")}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* نافذة إصدار بطاقة فردية */}
      {showModal && (
        <div className="modal-backdrop" onMouseDown={() => setShowModal(false)}>
          <div className="modal" onMouseDown={(e) => e.stopPropagation()}>
            <div className="modal-head">
              <div>
                <h2>إصدار بطاقة FLUX + توليد QR Code</h2>
                <p>يمكنك ترك العميل فارغاً ليقوم العميل بتسجيل بياناته بنفسه عند مسح الـ QR</p>
              </div>
              <button className="icon-btn" onClick={() => setShowModal(false)}>
                <X />
              </button>
            </div>
            <form onSubmit={handleIssueCard}>
              <label>العميل (اختياري — يُملأ تلقائياً عند مسح العميل للـ QR)</label>
              <select value={customerId} onChange={(e) => setCustomerId(e.target.value)}>
                <option value="">-- كارت غير مربوط (يُسجّله العميل عبر الـ QR) --</option>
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
                placeholder="مثال: دفعة كروت رقم 1"
              />

              <button
                type="submit"
                disabled={loading}
                className="primary-btn full"
                style={{ marginTop: "18px" }}
              >
                {loading ? "جاري الإصدار..." : "إصدار البطاقة وتوليد QR Code"}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* نافذة عرض وتحميل الـ QR Code الفردي */}
      {qrModal && (
        <div className="modal-backdrop" onMouseDown={() => setQrModal(null)}>
          <div
            className="modal"
            style={{ maxWidth: "380px", textAlign: "center" }}
            onMouseDown={(e) => e.stopPropagation()}
          >
            <div className="modal-head">
              <div style={{ textAlign: "right" }}>
                <h2>QR Code بطاقة {qrModal.code}</h2>
                <p>يمسحه العميل بكاميرا الموبايل للتسجيل والمتابعة</p>
              </div>
              <button className="icon-btn" onClick={() => setQrModal(null)}>
                <X />
              </button>
            </div>

            <div
              style={{
                background: "#fff",
                padding: "16px",
                borderRadius: "14px",
                border: "1px solid var(--line)",
                display: "inline-block",
                margin: "10px auto",
              }}
            >
              <img
                src={qrModal.dataUrl}
                alt={`QR ${qrModal.code}`}
                style={{ width: "220px", height: "220px", display: "block" }}
              />
              <strong
                style={{
                  display: "block",
                  marginTop: "8px",
                  fontFamily: "monospace",
                  fontSize: "15px",
                  letterSpacing: "1px",
                }}
              >
                {qrModal.code}
              </strong>
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "8px", marginTop: "12px" }}>
              <a
                href={qrModal.dataUrl}
                download={`${qrModal.code}-QR.png`}
                className="primary-btn"
                style={{ textDecoration: "none", justifyContent: "center" }}
              >
                <Download size={15} /> تحميل الصورة
              </a>
              <a
                href={qrModal.link}
                target="_blank"
                rel="noreferrer"
                className="secondary-btn"
                style={{ textDecoration: "none", justifyContent: "center" }}
              >
                <ExternalLink size={15} /> فتح صفحة العميل
              </a>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}