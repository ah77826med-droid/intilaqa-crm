"use client";
import { useState } from "react";
const navItems = [["⌂","الرئيسية"],["♙","العملاء"],["◎","العملاء المحتملون"],["▦","المشاريع العقارية"],["▤","قطع الأراضي"],["▣","الحجوزات والعقود"],["＄","الأقساط والتحصيل"],["☷","المهام والمتابعات"],["▥","التقارير"],["⚙","الإعدادات"]];
export default function Home() {
  const [active,setActive] = useState("الرئيسية");
  const isHome = active === "الرئيسية";
  return <main className="shell">
    <aside className="sidebar">
      <div className="brand"><div className="brand-mark">إ</div><div><div className="brand-name">INTILAQA CRM</div><div className="brand-sub">مجموعة إنطلاقة للاستثمار العقاري</div></div></div>
      <div><div className="nav-title">القائمة الرئيسية</div><nav className="nav">{navItems.map(([icon,label])=><button key={label} className={active===label?"active":""} onClick={()=>setActive(label)}><span>{icon}</span>{label}</button>)}</nav></div>
      <div className="side-foot">نظام إدارة الأعمال العقارية<br/>الإصدار التجريبي 0.1.0</div>
    </aside>
    <section className="main">
      <header className="topbar"><div className="crumb">لوحة التحكم　/　{active}</div><div className="user"><div className="avatar">إ</div><span className="user-label">إدارة مجموعة إنطلاقة</span></div></header>
      <div className="content">{isHome ? <>
        <div className="welcome"><div><h1>مرحباً بك في إنطلاقة CRM</h1><p>نظرة عامة على أعمالك العقارية ومتابعة فريق المبيعات</p></div><div className="date">لوحة متابعة الأعمال</div></div>
        <div className="stats">
          <div className="stat"><div className="stat-head">إجمالي العملاء <span className="stat-icon">♙</span></div><strong>0</strong><small>يتم تحديثها بعد إدخال بيانات العملاء</small></div>
          <div className="stat"><div className="stat-head">العملاء المحتملون <span className="stat-icon">◎</span></div><strong>0</strong><small>فرص البيع قيد المتابعة</small></div>
          <div className="stat"><div className="stat-head">الحجوزات النشطة <span className="stat-icon">▣</span></div><strong>0</strong><small>الحجوزات المسجلة في النظام</small></div>
          <div className="stat"><div className="stat-head">إجمالي المشاريع <span className="stat-icon">▦</span></div><strong>0</strong><small>المشاريع العقارية المسجلة</small></div>
        </div>
        <div className="grid-main">
          <section className="panel"><div className="panel-head"><h2>الوصول السريع</h2><span className="muted">اختر القسم المطلوب</span></div><div className="quick">{navItems.slice(1,7).map(([icon,label])=><button key={label} onClick={()=>setActive(label)}><span className="quick-icon">{icon}</span><span><b>{label}</b><small>فتح وإدارة {label}</small></span></button>)}</div></section>
          <section className="panel"><div className="panel-head"><h2>آخر النشاطات</h2><span className="muted">سجل النظام</span></div><div className="activity"><div className="activity-item"><span className="dot"/><div><b>تم تجهيز لوحة التحكم</b><small>نظام INTILAQA CRM جاهز للبدء بإعداد البيانات</small></div></div><div className="activity-item"><span className="dot"/><div><b>الأقسام الأساسية</b><small>العملاء، المشاريع، الأراضي، الحجوزات والتحصيل</small></div></div><div className="activity-item"><span className="dot"/><div><b>الخطوة القادمة</b><small>إعداد قاعدة البيانات وتسجيل دخول المستخدمين</small></div></div></div></section>
        </div>
        <div className="notice">تنبيه: هذه نسخة واجهة أولية ببيانات تجريبية فقط. لم يتم ربطها بعد بقاعدة بيانات أو تفعيل حسابات المستخدمين والحفظ السحابي.</div>
      </> : <div className="page-placeholder"><div style={{fontSize:34,marginBottom:12}}>✦</div><h2 style={{color:"#0b1730",margin:"0 0 8px"}}>{active}</h2><p>هذا القسم ضمن خطة التطوير. سيتم تفعيل النماذج وقاعدة البيانات والصلاحيات في المراحل التالية.</p><button onClick={()=>setActive("الرئيسية")} style={{marginTop:12,border:0,borderRadius:9,padding:"10px 18px",background:"#0b1730",color:"#fff"}}>العودة للرئيسية</button></div>}</div>
      <nav className="bottom-nav">{navItems.slice(0,5).map(([icon,label])=><button key={label} className={active===label?"active":""} onClick={()=>setActive(label)}><span>{icon}</span>{label}</button>)}</nav>
    </section>
  </main>;
}
