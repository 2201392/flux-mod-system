"use client";

import { useEffect, useState } from "react";
import {
  LayoutDashboard, Wallet, ShoppingCart, Package, Receipt, TicketPercent,
  Users, Megaphone, CalendarDays, ChartNoAxesCombined, Settings, Search,
  Bell, Plus, TrendingUp, Menu, X, Building2, FileText, Boxes, ShieldCheck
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

  const [customers, setCustomers] = useState<Customer[]>([]);
  const [cards, setCards] = useState<DiscountCard[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);

  async function loadAllData() {
    const [custRes, cardsRes, ordersRes] = await Promise.all([
      supabase.from("customers").select("*").order("created_at", { ascending: false }),
      supabase
        .from("discount_cards")
        .select("*, customers(full_name, phone)")
        .order("created_at", { ascending: false }),
      supabase
        .from("orders")
        .select("*, customers(full_name, phone)")
        .order("order_date", { ascending: false }),
    ]);

    if (custRes.data) setCustomers(custRes.data as Customer[]);
    if (cardsRes.data) setCards(cardsRes.data as DiscountCard[]);
    if (ordersRes.data) setOrders(ordersRes.data as Order[]);
  }

  useEffect(() => {
    loadAllData();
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
          <div className="top-actions">
            <button className="icon-btn">
              <Search size={18} />
            </button>
            <button className="icon-btn notification">
              <Bell size={18} />
              <i />
            </button>
            <div className="top-avatar">FM</div>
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
                      <span>2. إصدار بطاقات خصم FLUX (50% لمدة 30 يوم)</span>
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