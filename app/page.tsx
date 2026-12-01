"use client";

import { useEffect, useState } from "react";
import {
  LayoutDashboard, Wallet, ShoppingCart, Package, Receipt, TicketPercent,
  Users, Megaphone, CalendarDays, ChartNoAxesCombined, Settings, Search,
  Bell, Plus, TrendingUp, Menu, X, Building2, FileText, Boxes, ShieldCheck,
  RotateCcw, Clock, CheckCircle2, AlertTriangle
} from "lucide-react";
import { supabase } from "../lib/supabase";
import CustomersView, { Customer } from "../components/CustomersView";
import DiscountCardsView, { DiscountCard } from "../components/DiscountCardsView";
import OrdersView, { Order } from "../components/OrdersView";

const nav = [
  { label: "لوحة التحكم", icon: LayoutDashboard, group: "الرئيسية" },
  { label: "الخصومات والكروت", icon: TicketPercent, group: "التسويق" },
  { label: "المبيعات والطلبات", icon: ShoppingCart, group: "التجارة" },
  { label: "العملاء", icon: Users, group: "العلاقات" },
  { label: "المنتجات والمخزون", icon: Package, group: "التجارة" },
  { label: "المشتريات والموردون", icon: Boxes, group: "التجارة" },
  { label: "الخزائن والحسابات", icon: Wallet, group: "المالية" },
  { label: "الحركات المالية", icon: Receipt, group: "المالية" },
  { label: "الحملات الإعلانية", icon: Megaphone, group: "التسويق" },
  { label: "البازارات والفعاليات", icon: CalendarDays, group: "التسويق" },
  { label: "الشركاء والحصص", icon: Building2, group: "الإدارة" },
  { label: "التقارير", icon: ChartNoAxesCombined, group: "الإدارة" },
  { label: "المستخدمون والصلاحيات", icon: ShieldCheck, group: "الإدارة" },
  { label: "الإعدادات", icon: Settings, group: "الإدارة" },
];

const money = (n: number) =>
  new Intl.NumberFormat("ar-EG", { maximumFractionDigits: 0 }).format(n) + " ج.م";

export default function Home() {
  const [active, setActive] = useState("الخصومات والكروت");
  const [mobileNav, setMobileNav] = useState(false);

  // حالات البحث والإشعارات
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [notifOpen, setNotifOpen] = useState(false);

  const [customers, setCustomers] = useState<Customer[]>([]);
  const [cards, setCards] = useState<DiscountCard[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);

  async function loadAllData() {
    const [custRes, cardsRes, ordersRes] = await Promise.all([
      supabase.from("customers").select("*").order("created_at", { ascending: false }).limit(5000),
      supabase
        .from("discount_cards")
        .select("*, customers(full_name, phone)")
        .order("created_at", { ascending: false })
        .limit(5000),
      supabase
        .from("orders")
        .select("*, customers(full_name, phone)")
        .order("order_date", { ascending: false })
        .limit(5000),
    ]);

    if (custRes.data) setCustomers(custRes.data as Customer[]);
    if (cardsRes.data) setCards(cardsRes.data as DiscountCard[]);
    if (ordersRes.data) setOrders(ordersRes.data as Order[]);
  }

  async function handleResetSystem() {
    const confirmed = window.confirm(
      "تحذير: سيتم مسح جميع العملاء والكروت والطلبات وإعادة النظام للصفر تماماً. هل أنت متأكد؟"
    );
    if (!confirmed) return;

    const { error } = await supabase.rpc("reset_demo_data");
    if (error) {
      alert("حدث خطأ أثناء تصفير البيانات: " + error.message);
      return;
    }
    alert("تم تصفير جميع البيانات بنجاح!");
    loadAllData();
  }

  useEffect(() => {
    loadAllData();
  }, []);

  // اختصار Ctrl + K لفتح البحث السريع
  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setSearchOpen((prev) => !prev);
        setNotifOpen(false);
      } else if (e.key === "Escape") {
        setSearchOpen(false);
        setNotifOpen(false);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const groups = Array.from(new Set(nav.map((n) => n.group)));

  // حساب إحصائيات لوحة التحكم من البيانات الحقيقية
  const totalSales = orders.reduce((acc, o) => acc + Number(o.total || 0), 0);
  const totalCollected = orders.reduce((acc, o) => acc + Number(o.amount_paid || 0), 0);
  const onlineSales = orders
    .filter((o) => o.channel === "online")
    .reduce((acc, o) => acc + Number(o.total || 0), 0);
  const eventSales = orders
    .filter((o) => o.channel === "event")
    .reduce((acc, o) => acc + Number(o.total || 0), 0);
  const activeCardsCount = cards.filter(
    (c) => c.status === "active" && new Date(c.expires_at) > new Date()
  ).length;

  // توليد الإشعارات الذكية من حالة الكروت والطلبات
  const now = new Date();
  const notifications: {
    id: string;
    title: string;
    desc: string;
    targetTab: string;
    type: "warn" | "info" | "ok";
  }[] = [];

  cards.forEach((c) => {
    const isPending = c.activates_at && new Date(c.activates_at) > now;
    const isExpired = new Date(c.expires_at) < now;
    const remaining = (c.max_items_allowed ?? 35) - (c.items_used ?? 0);

    if (isPending && c.customer_id) {
      notifications.push({
        id: `pending-${c.id}`,
        title: `بطاقة بانتظار التفعيل غداً (${c.code})`,
        desc: `للعميل ${c.customers?.full_name || "غير محدد"} — يبدأ الخصم غداً.`,
        targetTab: "الخصومات والكروت",
        type: "info",
      });
    } else if (isExpired && c.customer_id) {
      notifications.push({
        id: `exp-${c.id}`,
        title: `انتهت صلاحية البطاقة (${c.code})`,
        desc: `مرت 50 يوماً على تفعيل بطاقة ${c.customers?.full_name || "العميل"}.`,
        targetTab: "الخصومات والكروت",
        type: "warn",
      });
    } else if (remaining <= 2 && c.customer_id) {
      notifications.push({
        id: `low-${c.id}`,
        title: `البطاقة (${c.code}) أوشكت على الانتهاء`,
        desc: `متبقي ${Math.max(0, remaining)} قطعة فقط في رصيد البطاقة.`,
        targetTab: "الخصومات والكروت",
        type: "warn",
      });
    }
  });

  orders.slice(0, 3).forEach((o) => {
    notifications.push({
      id: `ord-${o.id}`,
      title: `طلب مسجل (${o.order_no})`,
      desc: `${o.customers?.full_name || "عميل مباشر"} · الإجمالي ${money(Number(o.total))}`,
      targetTab: "المبيعات والطلبات",
      type: "ok",
    });
  });

  // نتائج البحث الفوري
  const q = searchQuery.trim().toLowerCase();
  const matchedCustomers = q
    ? customers.filter(
        (c) =>
          c.full_name.toLowerCase().includes(q) ||
          (c.phone && c.phone.toLowerCase().includes(q))
      )
    : [];
  const matchedCards = q
    ? cards.filter(
        (c) =>
          c.code.toLowerCase().includes(q) ||
          (c.customers?.full_name && c.customers.full_name.toLowerCase().includes(q))
      )
    : [];
  const matchedOrders = q
    ? orders.filter(
        (o) =>
          o.order_no.toLowerCase().includes(q) ||
          (o.customers?.full_name && o.customers.full_name.toLowerCase().includes(q))
      )
    : [];

  return (
    <main className="shell">
      <aside className={`sidebar ${mobileNav ? "open" : ""}`}>
        <div className="brand">
          <div className="brand-mark">F</div>
          <div>
            <strong>FLUX MOD</strong>
            <small>MANAGEMENT SYSTEM</small>
          </div>
          <button className="mobile-close" onClick={() => setMobileNav(false)}>
            <X size={18} />
          </button>
        </div>
        <div className="workspace">
          <span className="live-dot" /> متصل بقاعدة البيانات <b>●</b>
        </div>
        {groups.map((group) => (
          <div className="nav-group" key={group}>
            <p>{group}</p>
            {nav
              .filter((n) => n.group === group)
              .map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.label}
                    className={`nav-item ${active === item.label ? "selected" : ""}`}
                    onClick={() => {
                      setActive(item.label);
                      setMobileNav(false);
                    }}
                  >
                    <Icon size={18} />
                    <span>{item.label}</span>
                  </button>
                );
              })}
          </div>
        ))}
        <div className="sidebar-foot">
          <div className="avatar">FM</div>
          <div>
            <b>إدارة FLUX MOD</b>
            <small>الإصدار الحي 1.0</small>
          </div>
        </div>
      </aside>

      <section className="main-area">
        <header className="topbar">
          <button className="mobile-menu" onClick={() => setMobileNav(true)}>
            <Menu />
          </button>
          <div className="crumb">
            FLUX MOD <span>/</span> {active}
          </div>

          <div className="top-actions" style={{ position: "relative" }}>
            <button
              className="icon-btn"
              title="بحث سريع (Ctrl + K)"
              onClick={() => {
                setSearchOpen(true);
                setNotifOpen(false);
              }}
            >
              <Search size={18} />
            </button>

            <button
              className="icon-btn notification"
              title="الإشعارات والتنبيهات"
              onClick={() => {
                setNotifOpen((prev) => !prev);
                setSearchOpen(false);
              }}
            >
              <Bell size={18} />
              {notifications.length > 0 && <i />}
            </button>

            <div className="top-avatar">FM</div>

            {/* قائمة الإشعارات المنسدلة */}
            {notifOpen && (
              <div
                style={{
                  position: "absolute",
                  top: "48px",
                  left: 0,
                  width: "320px",
                  maxWidth: "90vw",
                  background: "#fff",
                  border: "1px solid var(--line)",
                  borderRadius: "14px",
                  boxShadow: "0 18px 40px rgba(15, 23, 42, 0.14)",
                  zIndex: 60,
                  overflow: "hidden",
                }}
              >
                <div
                  style={{
                    padding: "12px 14px",
                    borderBottom: "1px solid var(--line)",
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    fontSize: "13px",
                    fontWeight: 700,
                  }}
                >
                  <span>الإشعارات ({notifications.length})</span>
                  <button
                    className="icon-btn"
                    onClick={() => setNotifOpen(false)}
                    style={{ width: "26px", height: "26px" }}
                  >
                    <X size={14} />
                  </button>
                </div>

                <div style={{ maxHeight: "300px", overflowY: "auto" }}>
                  {notifications.length === 0 ? (
                    <div
                      style={{
                        padding: "24px 16px",
                        textAlign: "center",
                        fontSize: "12px",
                        color: "var(--muted)",
                      }}
                    >
                      لا توجد إشعارات أو تنبيهات جديدة حالياً.
                    </div>
                  ) : (
                    notifications.slice(0, 20).map((n) => (
                      <div
                        key={n.id}
                        onClick={() => {
                          setActive(n.targetTab);
                          setNotifOpen(false);
                        }}
                        style={{
                          padding: "11px 14px",
                          borderBottom: "1px solid var(--line)",
                          cursor: "pointer",
                          display: "flex",
                          gap: "10px",
                          alignItems: "flex-start",
                        }}
                      >
                        <div style={{ marginTop: "2px" }}>
                          {n.type === "warn" ? (
                            <AlertTriangle size={16} color="#d9434e" />
                          ) : n.type === "info" ? (
                            <Clock size={16} color="#7464ed" />
                          ) : (
                            <CheckCircle2 size={16} color="#15966b" />
                          )}
                        </div>
                        <div style={{ fontSize: "12px" }}>
                          <b style={{ display: "block", marginBottom: "2px" }}>{n.title}</b>
                          <span style={{ color: "var(--muted)", fontSize: "11px" }}>{n.desc}</span>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}
          </div>
        </header>

        <div className="content">
          <div className="welcome-row">
            <div>
              <div className="eyebrow">السبت، 14 نوفمبر 2026</div>
              <h1>{active}</h1>
              <p>نظام إدارة براند FLUX MOD — المبيعات والعملاء وحملات الخصم.</p>
            </div>
            <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
              <button className="secondary-btn" onClick={() => setActive("العملاء")}>
                <Users size={15} /> العملاء ({customers.length})
              </button>
              <button className="secondary-btn" onClick={() => setActive("الخصومات والكروت")}>
                <TicketPercent size={15} /> الكروت ({cards.length})
              </button>
              <button className="primary-btn" onClick={() => setActive("المبيعات والطلبات")}>
                <Plus size={16} /> الطلبات ({orders.length})
              </button>
              <button
                onClick={handleResetSystem}
                style={{
                  background: "#fdecec",
                  color: "#d9434e",
                  border: "1px solid #f8c9cc",
                  borderRadius: "10px",
                  padding: "8px 12px",
                  fontSize: "12px",
                  fontWeight: 700,
                  cursor: "pointer",
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "6px",
                }}
                title="مسح البيانات التجريبية والبدء من الصفر"
              >
                <RotateCcw size={14} /> تصفير البيانات
              </button>
            </div>
          </div>

          {active === "العملاء" ? (
            <CustomersView customers={customers} onRefresh={loadAllData} />
          ) : active === "الخصومات والكروت" ? (
            <DiscountCardsView cards={cards} customers={customers} onRefresh={loadAllData} />
          ) : active === "المبيعات والطلبات" ? (
            <OrdersView
              orders={orders}
              customers={customers}
              cards={cards}
              onRefresh={loadAllData}
            />
          ) : active === "لوحة التحكم" ? (
            <>
              <div className="stat-grid">
                <Stat
                  title="إجمالي المبيعات"
                  value={money(totalSales)}
                  note={`من إجمالي ${orders.length} طلب`}
                  icon={<ShoppingCart />}
                />
                <Stat
                  title="صافي التحصيل"
                  value={money(totalCollected)}
                  note="المبالغ المستلمة فعليًا"
                  icon={<Wallet />}
                />
                <Stat
                  title="كروت FLUX النشطة"
                  value={String(activeCardsCount)}
                  note={`من أصل ${cards.length} كارت مُصدر`}
                  icon={<TicketPercent />}
                />
                <Stat
                  title="إجمالي العملاء"
                  value={String(customers.length)}
                  note="عملاء مسجلون بالنظام"
                  icon={<Users />}
                />
              </div>

              <div className="two-col">
                <div className="panel">
                  <div className="panel-head">
                    <div>
                      <h3>توزيع قنوات البيع</h3>
                      <p>أونلاين والفعاليات</p>
                    </div>
                    <span className="tag">قناتان</span>
                  </div>
                  <div className="channel-row">
                    <div className="channel-icon purple">
                      <ShoppingCart size={18} />
                    </div>
                    <div className="channel-info">
                      <b>المبيعات أونلاين</b>
                      <small>طلبات الموقع ووسائل التواصل</small>
                    </div>
                    <strong>{money(onlineSales)}</strong>
                  </div>
                  <div className="channel-row">
                    <div className="channel-icon orange">
                      <CalendarDays size={18} />
                    </div>
                    <div className="channel-info">
                      <b>مبيعات الفعاليات</b>
                      <small>البازارات والمعارض</small>
                    </div>
                    <strong>{money(eventSales)}</strong>
                  </div>
                  <div className="channel-total">
                    <span>إجمالي المبيعات</span>
                    <b>{money(totalSales)}</b>
                  </div>
                </div>

                <div className="panel">
                  <div className="panel-head">
                    <div>
                      <h3>اختصارات سريعة</h3>
                      <p>الوحدات المفعلة حالياً</p>
                    </div>
                    <TrendingUp size={19} color="#6655d9" />
                  </div>
                  <div style={{ display: "grid", gap: "10px", marginTop: "18px" }}>
                    <button
                      className="secondary-btn"
                      style={{ justifyContent: "space-between", padding: "11px 14px" }}
                      onClick={() => setActive("العملاء")}
                    >
                      <span>1. إضافة وتسجيل العملاء الجدد</span>
                      <b>←</b>
                    </button>
                    <button
                      className="secondary-btn"
                      style={{ justifyContent: "space-between", padding: "11px 14px" }}
                      onClick={() => setActive("الخصومات والكروت")}
                    >
                      <span>2. إصدار بطاقات خصم FLUX (50 ج.م · خصم 50% لمدة 50 يوم)</span>
                      <b>←</b>
                    </button>
                    <button
                      className="secondary-btn"
                      style={{ justifyContent: "space-between", padding: "11px 14px" }}
                      onClick={() => setActive("المبيعات والطلبات")}
                    >
                      <span>3. تسجيل طلب وتطبيق كود الخصم</span>
                      <b>←</b>
                    </button>
                  </div>
                </div>
              </div>
            </>
          ) : (
            <div className="panel module-placeholder">
              <div className="module-icon">
                <FileText size={28} />
              </div>
              <h2>{active}</h2>
              <p>
                تم تجهيز مكان الوحدة ضمن هيكل النظام. سيتم تفعيل نماذجها في المرحلة القادمة.
              </p>
              <div className="module-meta">
                <span>العملة: EGP</span>
                <span>اللغة: العربية</span>
                <span>القنوات: أونلاين + فعاليات</span>
              </div>
            </div>
          )}

          <footer>
            <span>© 2026 FLUX MOD · نظام الإدارة والتحكم</span>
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
      </section>

      {/* نافذة البحث الشامل */}
      {searchOpen && (
        <div className="modal-backdrop" onMouseDown={() => setSearchOpen(false)}>
          <div
            className="modal"
            style={{ maxWidth: "520px" }}
            onMouseDown={(e) => e.stopPropagation()}
          >
            <div className="modal-head">
              <div>
                <h2>البحث الشامل في النظام</h2>
                <p>ابحث بالاسم، رقم الموبايل، كود البطاقة، أو رقم الطلب</p>
              </div>
              <button className="icon-btn" onClick={() => setSearchOpen(false)}>
                <X />
              </button>
            </div>

            <input
              autoFocus
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="اكتب هنا للبحث الفوري..."
              style={{ marginTop: "6px" }}
            />

            <div style={{ marginTop: "14px", maxHeight: "320px", overflowY: "auto" }}>
              {!q ? (
                <p style={{ fontSize: "12px", color: "var(--muted)", textAlign: "center", padding: "18px 0" }}>
                  ابدأ بالكتابة لعرض النتائج من العملاء والكروت والطلبات.
                </p>
              ) : matchedCustomers.length === 0 &&
                matchedCards.length === 0 &&
                matchedOrders.length === 0 ? (
                <p style={{ fontSize: "12px", color: "var(--muted)", textAlign: "center", padding: "18px 0" }}>
                  لا توجد نتائج مطابقة لـ &quot;{searchQuery}&quot;
                </p>
              ) : (
                <div style={{ display: "grid", gap: "8px" }}>
                  {matchedCards.slice(0, 20).map((c) => (
                    <button
                      key={c.id}
                      className="secondary-btn"
                      style={{ justifyContent: "space-between", padding: "10px 12px" }}
                      onClick={() => {
                        setActive("الخصومات والكروت");
                        setSearchOpen(false);
                        setSearchQuery("");
                      }}
                    >
                      <span>
                        بطاقة: <b>{c.code}</b> ({c.customers?.full_name || "غير مربوطة"})
                      </span>
                      <span className="badge purple">الكروت</span>
                    </button>
                  ))}

                  {matchedCustomers.slice(0, 20).map((c) => (
                    <button
                      key={c.id}
                      className="secondary-btn"
                      style={{ justifyContent: "space-between", padding: "10px 12px" }}
                      onClick={() => {
                        setActive("العملاء");
                        setSearchOpen(false);
                        setSearchQuery("");
                      }}
                    >
                      <span>
                        عميل: <b>{c.full_name}</b> {c.phone ? `· ${c.phone}` : ""}
                      </span>
                      <span className="badge green">العملاء</span>
                    </button>
                  ))}

                  {matchedOrders.slice(0, 20).map((o) => (
                    <button
                      key={o.id}
                      className="secondary-btn"
                      style={{ justifyContent: "space-between", padding: "10px 12px" }}
                      onClick={() => {
                        setActive("المبيعات والطلبات");
                        setSearchOpen(false);
                        setSearchQuery("");
                      }}
                    >
                      <span>
                        طلب: <b>{o.order_no}</b> ({money(Number(o.total))})
                      </span>
                      <span className="badge gray">الطلبات</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {mobileNav && (
        <button
          className="scrim"
          onClick={() => setMobileNav(false)}
          aria-label="إغلاق القائمة"
        />
      )}
    </main>
  );
}

function Stat({
  title,
  value,
  note,
  icon,
}: {
  title: string;
  value: string;
  note: string;
  icon: React.ReactNode;
}) {
  return (
    <div className="stat-card">
      <div className="stat-top">
        <span>{title}</span>
        <div className="stat-icon">{icon}</div>
      </div>
      <strong>{value}</strong>
      <small>{note}</small>
    </div>
  );
}