"use client";

import { useEffect, useRef, useState } from "react";
import { Html5QrcodeScanner } from "html5-qrcode";
import {
  QrCode,
  Sparkles,
  UserCheck,
  Clock,
  CheckCircle2,
  TicketPercent,
  Phone,
  Calendar,
  ArrowRight,
  ShieldAlert,
  XCircle,
  Lock,
} from "lucide-react";
import { supabase } from "../../lib/supabase";

interface CardDetails {
  id: string;
  code: string;
  customer_id: string | null;
  issued_at: string;
  activates_at: string | null;
  expires_at: string;
  status: string;
  max_items_allowed: number;
  items_used: number;
  scan_count?: number;
  last_scanned_at?: string | null;
  scan_logs?: string[];
  customers?: {
    full_name: string;
    phone: string | null;
  } | null;
}

export default function CardPortalPage() {
  const [step, setStep] = useState<"scan" | "register" | "dashboard" | "expired">("scan");
  const [manualCode, setManualCode] = useState("");
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");

  const [currentCode, setCurrentCode] = useState("");
  const [cardData, setCardData] = useState<CardDetails | null>(null);

  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [issueDate, setIssueDate] = useState(() => new Date().toISOString().split("T")[0]);

  const scannerRef = useRef<Html5QrcodeScanner | null>(null);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const codeFromUrl = params.get("code");
    if (codeFromUrl) {
      handleCheckCode(codeFromUrl);
    }
  }, []);

  useEffect(() => {
    if (step !== "scan") return;

    const scanner = new Html5QrcodeScanner(
      "qr-reader",
      { fps: 10, qrbox: { width: 230, height: 230 } },
      false
    );

    scanner.render(
      (decodedText) => {
        scanner.clear().catch(() => {});
        try {
          const url = new URL(decodedText);
          const codeParam = url.searchParams.get("code");
          if (codeParam) {
            handleCheckCode(codeParam);
            return;
          }
        } catch {}
        handleCheckCode(decodedText);
      },
      () => {}
    );

    scannerRef.current = scanner;

    return () => {
      scanner.clear().catch(() => {});
    };
  }, [step]);

  async function recordScan(card: CardDetails) {
    const nowIso = new Date().toISOString();
    const newCount = (card.scan_count ?? 0) + 1;
    const prevLogs = Array.isArray(card.scan_logs) ? card.scan_logs : [];
    const updatedLogs = [nowIso, ...prevLogs].slice(0, 50);

    await supabase
      .from("discount_cards")
      .update({
        scan_count: newCount,
        last_scanned_at: nowIso,
        scan_logs: updatedLogs,
      })
      .eq("id", card.id);

    return {
      ...card,
      scan_count: newCount,
      last_scanned_at: nowIso,
      scan_logs: updatedLogs,
    };
  }

  async function handleCheckCode(rawCode: string) {
    const cleanCode = rawCode.trim().toUpperCase();
    if (!cleanCode) return;

    setLoading(true);
    setErrorMsg("");
    setCurrentCode(cleanCode);

    const { data, error } = await supabase
      .from("discount_cards")
      .select("*, customers(full_name, phone)")
      .eq("code", cleanCode)
      .maybeSingle();

    setLoading(false);

    if (error) {
      setErrorMsg("حدث خطأ أثناء الاتصال بقاعدة البيانات.");
      return;
    }

    if (data) {
      const trackedCard = await recordScan(data as CardDetails);
      setCardData(trackedCard);

      const now = new Date();
      const isTimeExpired = new Date(trackedCard.expires_at) < now;
      const isQuotaFinished =
        (trackedCard.items_used ?? 0) >= (trackedCard.max_items_allowed ?? 35);

      if (
        trackedCard.status === "expired" ||
        trackedCard.status === "blocked" ||
        isTimeExpired ||
        isQuotaFinished
      ) {
        setStep("expired");
        return;
      }

      if (trackedCard.customer_id) {
        setStep("dashboard");
      } else {
        setStep("register");
      }
    } else {
      setCardData(null);
      setStep("register");
    }
  }

  async function ensureCampaignId(): Promise<string | null> {
    const { data: existing } = await supabase
      .from("discount_campaigns")
      .select("id")
      .eq("is_active", true)
      .limit(1);

    if (existing && existing.length > 0) return existing[0].id;

    const now = new Date();
    const nextYear = new Date(now);
    nextYear.setFullYear(now.getFullYear() + 1);

    const { data: created } = await supabase
      .from("discount_campaigns")
      .insert({
        name: "حملة كروت FLUX خصم 50% (50 يوم)",
        discount_percent: 50,
        scope: "all_except_custom",
        starts_at: now.toISOString(),
        ends_at: nextYear.toISOString(),
        is_active: true,
      })
      .select("id")
      .single();

    return created?.id || null;
  }

  async function handleActivateCard(e: React.FormEvent) {
    e.preventDefault();
    if (!fullName.trim() || !phone.trim()) return;

    setLoading(true);
    setErrorMsg("");

    try {
      const { data: customer, error: custErr } = await supabase
        .from("customers")
        .insert({
          full_name: fullName.trim(),
          phone: phone.trim(),
          notes: `تفعيل عبر QR لكارت ${currentCode}`,
        })
        .select("id")
        .single();

      if (custErr || !customer) throw new Error(custErr?.message || "فشل تسجيل العميل");

      const issued = new Date(issueDate);
      const activates = new Date(issued);
      activates.setDate(issued.getDate() + 1);

      const expires = new Date(activates);
      expires.setDate(activates.getDate() + 50);

      const randomLimit = Math.floor(Math.random() * (35 - 10 + 1)) + 10;
      const nowIso = new Date().toISOString();

      if (cardData?.id) {
        const { data: updated, error: upErr } = await supabase
          .from("discount_cards")
          .update({
            customer_id: customer.id,
            issued_at: issued.toISOString(),
            activates_at: activates.toISOString(),
            expires_at: expires.toISOString(),
            max_items_allowed: cardData.max_items_allowed || randomLimit,
            items_used: 0,
            status: "active",
          })
          .eq("id", cardData.id)
          .select("*, customers(full_name, phone)")
          .single();

        if (upErr) throw new Error(upErr.message);
        setCardData(updated as CardDetails);
      } else {
        const campaignId = await ensureCampaignId();
        if (!campaignId) throw new Error("تعذر تهيئة الحملة");

        const { data: inserted, error: insErr } = await supabase
          .from("discount_cards")
          .insert({
            campaign_id: campaignId,
            code: currentCode,
            customer_id: customer.id,
            card_price: 50,
            issued_at: issued.toISOString(),
            activates_at: activates.toISOString(),
            expires_at: expires.toISOString(),
            max_items_allowed: randomLimit,
            items_used: 0,
            scan_count: 1,
            last_scanned_at: nowIso,
            scan_logs: [nowIso],
            status: "active",
          })
          .select("*, customers(full_name, phone)")
          .single();

        if (insErr) throw new Error(insErr.message);
        setCardData(inserted as CardDetails);
      }

      setStep("dashboard");
    } catch (err: any) {
      setErrorMsg(err.message || "حدث خطأ أثناء تفعيل البطاقة");
    } finally {
      setLoading(false);
    }
  }

  const now = new Date();
  const activatesAt = cardData?.activates_at ? new Date(cardData.activates_at) : now;
  const expiresAt = cardData ? new Date(cardData.expires_at) : now;
  const isPendingTomorrow = now < activatesAt;
  const daysLeft = Math.max(
    0,
    Math.ceil((expiresAt.getTime() - now.getTime()) / (1000 * 60 * 60 * 24))
  );
  const remainingItems = Math.max(
    0,
    (cardData?.max_items_allowed || 0) - (cardData?.items_used || 0)
  );

  return (
    <div className="flux-portal" dir="rtl">
      <div className="flux-bg-glow" />
      <div className="flux-bg-glow second" />

      <div className="flux-card-shell">
        <header className="flux-portal-head">
          <div className="flux-logo-wrap">
            <div className="flux-logo-ring" />
            <div className="flux-logo-box">F</div>
          </div>
          <h1>FLUX MOD</h1>
          {step !== "expired" && <p>بوابة تفعيل ومتابعة بطاقات الخصم (50%)</p>}
        </header>

        {errorMsg && (
          <div className="flux-alert error">
            <ShieldAlert size={16} />
            <span>{errorMsg}</span>
          </div>
        )}

        {/* شاشة انتهاء الصلاحية المستقلة */}
        {step === "expired" && (
          <div className="flux-expired-screen">
            <XCircle size={54} color="#f87171" />
            <h2>الكارت منتهي الصلاحية</h2>
          </div>
        )}

        {step === "scan" && (
          <div className="flux-section">
            <div className="flux-badge-center">
              <QrCode size={15} /> امسح رمز QR الموجود على البطاقة
            </div>

            <div id="qr-reader" className="qr-box" />

            <div className="flux-divider">
              <span>أو أدخل كود البطاقة يدوياً</span>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleCheckCode(manualCode);
              }}
              className="flux-manual-form"
            >
              <input
                value={manualCode}
                onChange={(e) => setManualCode(e.target.value)}
                placeholder="مثال: FLUX-1001"
                dir="ltr"
              />
              <button type="submit" disabled={loading || !manualCode.trim()}>
                {loading ? "جاري الفحص..." : "متابعة"}
              </button>
            </form>
          </div>
        )}

        {step === "register" && (
          <div className="flux-section">
            <button className="flux-back-btn" onClick={() => setStep("scan")}>
              <ArrowRight size={14} /> مسح بطاقة أخرى
            </button>

            <div className="flux-code-banner">
              <span>كود البطاقة المقروء</span>
              <strong>{currentCode}</strong>
            </div>

            <form onSubmit={handleActivateCard} className="flux-reg-form">
              <label>الاسم الثلاثي بالكامل *</label>
              <input
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="اكتب اسمك الثلاثي..."
              />

              <label>رقم الموبايل *</label>
              <input
                required
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="01xxxxxxxxx"
                dir="ltr"
              />

              <label>تاريخ استلام / إصدار البطاقة</label>
              <input
                type="date"
                value={issueDate}
                onChange={(e) => setIssueDate(e.target.value)}
              />

              <div className="flux-rule-note">
                <Sparkles size={15} />
                <span>
                  يتم تفعيل خصم الـ 50% تلقائياً بدءاً من <b>اليوم التالي</b> ولمدة 50 يوماً (بحد أقصى قطعة واحدة يومياً).
                </span>
              </div>

              <button type="submit" disabled={loading} className="flux-submit-btn">
                {loading ? "جاري تسجيل وتفعيل البطاقة..." : "تأكيد وتفعيل البطاقة"}
              </button>
            </form>
          </div>
        )}

        {step === "dashboard" && cardData && (
          <div className="flux-section">
            <button className="flux-back-btn" onClick={() => setStep("scan")}>
              <ArrowRight size={14} /> مسح بطاقة أخرى
            </button>

            <div className="flux-member-card">
              <div className="member-top">
                <span className="member-code">{cardData.code}</span>
                {isPendingTomorrow ? (
                  <span className="status-pill pending">
                    <Clock size={12} /> قيد التفعيل (يتفعل غداً)
                  </span>
                ) : (
                  <span className="status-pill active">
                    <CheckCircle2 size={12} /> نشطة (خصم 50%)
                  </span>
                )}
              </div>

              <h2>{cardData.customers?.full_name}</h2>
              <div className="member-meta">
                <span>
                  <Phone size={13} /> {cardData.customers?.phone || "—"}
                </span>
                <span>
                  <Calendar size={13} /> ينتهي في:{" "}
                  {expiresAt.toLocaleDateString("ar-EG")}
                </span>
              </div>
            </div>

            {isPendingTomorrow && (
              <div className="flux-alert warn">
                <Clock size={16} />
                <span>
                  تم تسجيل بطاقتك بنجاح! يبدأ سريان الخصم غداً الموافق{" "}
                  <b>{activatesAt.toLocaleDateString("ar-EG")}</b>، وسيظهر لك عدد القطع المتاح فور التفعيل.
                </span>
              </div>
            )}

            <div className="flux-stats-row">
              <div className="flux-stat-box">
                <TicketPercent size={18} color="#8a7bff" />
                <strong>50%</strong>
                <small>نسبة الخصم</small>
              </div>

              <div className="flux-stat-box">
                {isPendingTomorrow ? (
                  <>
                    <Lock size={18} color="#fbbf24" />
                    <strong style={{ fontSize: "12px", color: "#fbbf24" }}>مخفي</strong>
                    <small>يظهر غداً عند التفعيل</small>
                  </>
                ) : (
                  <>
                    <UserCheck size={18} color="#3ec99b" />
                    <strong>
                      {cardData.items_used} / {cardData.max_items_allowed}
                    </strong>
                    <small>القطع المستخدمة (المتبقي {remainingItems})</small>
                  </>
                )}
              </div>

              <div className="flux-stat-box">
                <Clock size={18} color="#f59e0b" />
                <strong>{daysLeft} يوم</strong>
                <small>المدة المتبقية من 50 يوم</small>
              </div>
            </div>

            <div className="flux-footer-note">
              الحد الأقصى للاستخدام: قطعة واحدة يومياً · يُطبق الخصم على المنتجات الأساسية فقط.
            </div>
          </div>
        )}

        <footer>
            <span>© 2026 FLUX MOD </span>
            <span>
              Developed by{" "}
              <a
                href="https://www.linkedin.com/in/mariam-mahmoud-mohamed-a913a4283/"
                target="_blank"
                rel="noreferrer"
                className="dev-credit"
              >
                Mariam Mahmoud
              </a>
            </span>
          </footer>
      </div>

      <style jsx>{`
        .flux-portal {
          min-height: 100vh;
          background: #0d101b;
          color: #fff;
          display: flex;
          align-items: center;
          justify-content: center;
          padding: 20px 14px;
          position: relative;
          overflow: hidden;
        }
        .flux-bg-glow {
          position: absolute;
          width: 420px;
          height: 420px;
          border-radius: 50%;
          background: radial-gradient(circle, rgba(116, 100, 237, 0.28), transparent 70%);
          top: -100px;
          right: -80px;
          animation: floatGlow 8s ease-in-out infinite alternate;
          pointer-events: none;
        }
        .flux-bg-glow.second {
          background: radial-gradient(circle, rgba(62, 201, 155, 0.16), transparent 70%);
          bottom: -120px;
          left: -80px;
          top: auto;
          right: auto;
          animation-duration: 11s;
        }
        @keyframes floatGlow {
          0% { transform: translate(0, 0) scale(1); }
          100% { transform: translate(-30px, 35px) scale(1.15); }
        }
        .flux-card-shell {
          width: min(100%, 440px);
          background: rgba(21, 26, 43, 0.88);
          backdrop-filter: blur(16px);
          border: 1px solid rgba(255, 255, 255, 0.08);
          border-radius: 20px;
          padding: 24px 20px;
          box-shadow: 0 25px 60px rgba(0, 0, 0, 0.5);
          position: relative;
          z-index: 2;
        }
        .flux-portal-head {
          text-align: center;
          margin-bottom: 20px;
        }
        .flux-logo-wrap {
          width: 56px;
          height: 56px;
          margin: 0 auto 10px;
          position: relative;
          display: grid;
          place-items: center;
        }
        .flux-logo-ring {
          position: absolute;
          inset: -4px;
          border-radius: 18px;
          border: 2px solid transparent;
          border-top-color: #8a7bff;
          border-bottom-color: #3ec99b;
          animation: spinSlow 6s linear infinite;
        }
        @keyframes spinSlow {
          to { transform: rotate(360deg); }
        }
        .flux-logo-box {
          width: 48px;
          height: 48px;
          background: linear-gradient(135deg, #7464ed, #5342d6);
          border-radius: 14px;
          display: grid;
          place-items: center;
          font-size: 24px;
          font-weight: 800;
          box-shadow: 0 8px 20px rgba(116, 100, 237, 0.4);
        }
        .flux-portal-head h1 {
          margin: 0;
          font-size: 20px;
          letter-spacing: 1.5px;
          font-weight: 800;
        }
        .flux-portal-head p {
          margin: 4px 0 0;
          font-size: 11px;
          color: #9ba3b8;
        }
        .flux-expired-screen {
          padding: 36px 16px;
          text-align: center;
          display: flex;
          flex-direction: column;
          align-items: center;
          gap: 14px;
        }
        .flux-expired-screen h2 {
          margin: 0;
          font-size: 22px;
          color: #fca5a5;
        }
        .flux-badge-center {
          display: flex;
          align-items: center;
          justify-content: center;
          gap: 6px;
          background: rgba(116, 100, 237, 0.15);
          color: #b7adff;
          padding: 8px 12px;
          border-radius: 10px;
          font-size: 11px;
          font-weight: 700;
          margin-bottom: 14px;
        }
        .qr-box {
          border-radius: 12px;
          overflow: hidden;
          border: 1px solid rgba(255, 255, 255, 0.1);
          background: #0d101b;
        }
        .flux-divider {
          text-align: center;
          margin: 16px 0 12px;
          position: relative;
        }
        .flux-divider span {
          background: #151a2b;
          padding: 0 10px;
          font-size: 10px;
          color: #8790a2;
          position: relative;
          z-index: 1;
        }
        .flux-divider::before {
          content: "";
          position: absolute;
          left: 0;
          right: 0;
          top: 50%;
          height: 1px;
          background: rgba(255, 255, 255, 0.08);
        }
        .flux-manual-form {
          display: flex;
          gap: 8px;
        }
        .flux-manual-form input {
          flex: 1;
          background: #0d101b;
          border: 1px solid rgba(255, 255, 255, 0.12);
          color: #fff;
          border-radius: 10px;
          padding: 10px 12px;
          font-family: monospace;
          font-size: 13px;
        }
        .flux-manual-form button, .flux-submit-btn {
          background: #7464ed;
          color: #fff;
          border: 0;
          border-radius: 10px;
          padding: 10px 16px;
          font-weight: 700;
          font-size: 12px;
          transition: 0.2s;
        }
        .flux-manual-form button:disabled, .flux-submit-btn:disabled {
          opacity: 0.5;
          cursor: not-allowed;
        }
        .flux-submit-btn {
          width: 100%;
          padding: 12px;
          margin-top: 14px;
        }
        .flux-back-btn {
          background: transparent;
          border: 0;
          color: #9ba3b8;
          font-size: 11px;
          display: inline-flex;
          align-items: center;
          gap: 5px;
          padding: 0;
          margin-bottom: 12px;
        }
        .flux-code-banner {
          background: #0d101b;
          border: 1px dashed rgba(138, 123, 255, 0.4);
          border-radius: 12px;
          padding: 12px;
          display: flex;
          justify-content: space-between;
          align-items: center;
          margin-bottom: 14px;
        }
        .flux-code-banner span {
          font-size: 11px;
          color: #9ba3b8;
        }
        .flux-code-banner strong {
          font-family: monospace;
          font-size: 15px;
          color: #8a7bff;
          letter-spacing: 1px;
        }
        .flux-reg-form label {
          display: block;
          font-size: 11px;
          color: #cbd2e1;
          margin: 11px 0 5px;
        }
        .flux-reg-form input {
          width: 100%;
          background: #0d101b;
          border: 1px solid rgba(255, 255, 255, 0.12);
          color: #fff;
          border-radius: 10px;
          padding: 10px 12px;
          font-size: 12px;
        }
        .flux-rule-note {
          background: rgba(62, 201, 155, 0.1);
          border: 1px solid rgba(62, 201, 155, 0.25);
          color: #8ce9c7;
          border-radius: 10px;
          padding: 10px;
          font-size: 11px;
          display: flex;
          gap: 8px;
          align-items: flex-start;
          margin-top: 14px;
          line-height: 1.6;
        }
        .flux-member-card {
          background: linear-gradient(135deg, #222942, #181d30);
          border: 1px solid rgba(138, 123, 255, 0.3);
          border-radius: 16px;
          padding: 16px;
          margin-bottom: 14px;
        }
        .member-top {
          display: flex;
          justify-content: space-between;
          align-items: center;
          margin-bottom: 10px;
        }
        .member-code {
          font-family: monospace;
          background: rgba(0, 0, 0, 0.35);
          padding: 4px 10px;
          border-radius: 8px;
          font-size: 13px;
          color: #b7adff;
        }
        .status-pill {
          display: inline-flex;
          align-items: center;
          gap: 4px;
          font-size: 10px;
          font-weight: 700;
          padding: 4px 10px;
          border-radius: 20px;
        }
        .status-pill.active { background: rgba(62, 201, 155, 0.2); color: #3ec99b; }
        .status-pill.pending { background: rgba(245, 158, 11, 0.2); color: #fbbf24; }
        .flux-member-card h2 {
          margin: 0 0 8px;
          font-size: 17px;
        }
        .member-meta {
          display: flex;
          flex-wrap: wrap;
          gap: 12px;
          font-size: 11px;
          color: #9ba3b8;
        }
        .member-meta span {
          display: inline-flex;
          align-items: center;
          gap: 4px;
        }
        .flux-stats-row {
          display: grid;
          grid-template-columns: repeat(3, 1fr);
          gap: 8px;
          margin-top: 12px;
        }
        .flux-stat-box {
          background: #0d101b;
          border: 1px solid rgba(255, 255, 255, 0.07);
          border-radius: 12px;
          padding: 12px 8px;
          text-align: center;
          display: flex;
          flex-direction: column;
          align-items: center;
          gap: 4px;
        }
        .flux-stat-box strong {
          font-size: 14px;
          margin-top: 2px;
        }
        .flux-stat-box small {
          font-size: 9px;
          color: #8790a2;
          line-height: 1.3;
        }
        .flux-alert {
          padding: 10px 12px;
          border-radius: 10px;
          font-size: 11px;
          display: flex;
          align-items: center;
          gap: 8px;
          margin-bottom: 12px;
        }
        .flux-alert.error { background: rgba(239, 68, 68, 0.15); color: #fca5a5; }
        .flux-alert.warn { background: rgba(245, 158, 11, 0.15); color: #fde68a; }
        .flux-footer-note {
          margin-top: 14px;
          text-align: center;
          font-size: 10px;
          color: #8790a2;
        }
        .flux-portal-foot {
          margin-top: 20px;
          padding-top: 14px;
          border-top: 1px solid rgba(255, 255, 255, 0.08);
          text-align: center;
          font-size: 10px;
          color: #78829b;
        }
        .flux-portal-foot b {
          color: #8a7bff;
        }
      `}</style>
    </div>
  );
}