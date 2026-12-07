"use client";

import { useEffect, useMemo, useState } from "react";
import { supabase } from "../lib/supabase";

type Plot = { id:string; block:string; area:number; street:number; price:number; first:number; monthly:number; status:"متاحة"|"محجوزة"|"مباعة" };
type PublicProject = { id:string; name:string; city:string; description:string|null };
type Request = { id:string; customer:string; phone:string; city:string; project:string; plot:Plot; accepted:boolean; idFile:string; receiptFile:string; status:string; created:string };

// No individual plot inventory is seeded until the approved masterplan is transcribed and verified.
const initialPlots:Plot[] = [];
const money=(n:number)=>new Intl.NumberFormat("ar-YE").format(n)+" ر.ي";

export default function Home(){
  const [mode,setMode]=useState<"customer"|"admin">("customer");
  const [authMode,setAuthMode]=useState<"customer"|"admin">("customer");
  const [authEmail,setAuthEmail]=useState("");
  const [authPassword,setAuthPassword]=useState("");
  const [authAction,setAuthAction]=useState<"login"|"register">("login");
  const [registerName,setRegisterName]=useState("");
  const [registerPhone,setRegisterPhone]=useState("");
  const [registerCity,setRegisterCity]=useState("الحديدة");
  const [authBusy,setAuthBusy]=useState(false);
  const [employeeName,setEmployeeName]=useState("");
  const [employeeEmail,setEmployeeEmail]=useState("");
  const [employeePassword,setEmployeePassword]=useState("");
  const [employeeRole,setEmployeeRole]=useState("sales");
  const [employeeBusy,setEmployeeBusy]=useState(false);
  const [employeeMessage,setEmployeeMessage]=useState("");
  const [authError,setAuthError]=useState("");
  const [signedIn,setSignedIn]=useState(false);
  const [signedName,setSignedName]=useState("");
  const [signedRole,setSignedRole]=useState<string>("");
  const [step,setStep]=useState(0);
  const [name,setName]=useState("");
  const [phone,setPhone]=useState("");
  const [city,setCity]=useState("الحديدة");
  const [project,setProject]=useState("مشروع الارتقاء العقاري - الحديدة");
  const [plots,setPlots]=useState<Plot[]>(initialPlots);
  const [selected,setSelected]=useState<Plot|null>(null);
  const [accepted,setAccepted]=useState(false);
  const [idFile,setIdFile]=useState("");
  const [receiptFile,setReceiptFile]=useState("");
  const [requests,setRequests]=useState<Request[]>([]);
  const [lastId,setLastId]=useState("");
  const [notice,setNotice]=useState("هذه بيئة تجريبية؛ لا تستخدم بيانات أو مستندات حقيقية.");
  const [publicProjects,setPublicProjects]=useState<PublicProject[]>([]);
  const [selectedProjectId,setSelectedProjectId]=useState("");
  const [cloudPlots,setCloudPlots]=useState<any[]>([]);
  const [cloudLoading,setCloudLoading]=useState(false);
  const [myReservations,setMyReservations]=useState<any[]>([]);
  const [adminReservations,setAdminReservations]=useState<any[]>([]);
  const [adminReservationsLoading,setAdminReservationsLoading]=useState(false);
  const [publicProjectsLoading,setPublicProjectsLoading]=useState(true);
  const [adminSection,setAdminSection]=useState("overview");
  useEffect(()=>{
    let alive=true;
    async function loadPublicProjects(){
      if(!supabase){if(alive)setPublicProjectsLoading(false);return;}
      const {data,error}=await supabase.from("projects").select("id,name,city,description").eq("active",true).order("created_at",{ascending:false});
      if(alive){if(!error)setPublicProjects((data||[]) as PublicProject[]);setPublicProjectsLoading(false);}
    }
    void loadPublicProjects();
    try{

    }catch{}
    return ()=>{alive=false;};
  },[]);
  const available=useMemo(()=>plots.filter(p=>p.status==="متاحة"),[plots]);
  async function ensureCustomerAccount(userId:string,email:string,fullName:string,phoneValue:string,cityValue:string){
    if(!supabase)return;
    const {data:existing,error:readError}=await supabase.from("customer_accounts").select("id").eq("user_id",userId).maybeSingle();
    if(readError)throw readError;
    if(!existing){
      const {error:insertError}=await supabase.from("customer_accounts").insert({user_id:userId,full_name:fullName,email,phone:phoneValue,city:cityValue});
      if(insertError)throw insertError;
    }
  }
  async function loadProjectPlots(projectId:string){
    if(!supabase)return;
    setCloudLoading(true);setPlots([]);setCloudPlots([]);setSelected(null);
    try{
      const {data,error}=await supabase.from("plots").select("id,plot_code,block_no,area_m2,street_width_m,price_yer,first_payment_yer,monthly_installment_yer,status").eq("project_id",projectId).order("block_no").order("plot_code");
      if(error)throw error;
      setCloudPlots(data||[]);
      setPlots((data||[]).map((p:any)=>({id:p.plot_code,block:p.block_no||"—",area:Number(p.area_m2),street:Number(p.street_width_m||0),price:Number(p.price_yer),first:Number(p.first_payment_yer),monthly:Number(p.monthly_installment_yer),status:p.status==="available"?"متاحة":p.status==="sold"?"مباعة":"محجوزة"})));
    }catch(e){setNotice(e instanceof Error?e.message:"تعذر تحميل قطع المشروع.");}
    finally{setCloudLoading(false);}
  }
  async function refreshAdminReservations(){
    if(!supabase)return;
    setAdminReservationsLoading(true);
    try{
      const {data,error}=await supabase.from("reservations").select("id,status,created_at,customer_accounts(full_name,phone,email),plots(plot_code,block_no,area_m2,street_width_m,price_yer,first_payment_yer,monthly_installment_yer,projects(name))").order("created_at",{ascending:false});
      if(error)throw error;
      setAdminReservations(data||[]);
    }catch(e){setNotice(e instanceof Error?e.message:"تعذر تحميل طلبات الحجز من قاعدة البيانات.");}
    finally{setAdminReservationsLoading(false);}
  }
  async function reviewReservation(reservationId:string,decision:"approved"|"rejected"){
    if(!supabase)return;
    setCloudLoading(true);
    try{
      const {error}=await supabase.rpc("review_customer_reservation",{p_reservation_id:reservationId,p_decision:decision});
      if(error)throw error;
      await refreshAdminReservations();
      setNotice(decision==="approved"?"تم اعتماد الحجز وتثبيت حالة القطعة.":"تم رفض الطلب وإعادة القطعة إلى المتاح.");
    }catch(e){setNotice(e instanceof Error?e.message:"تعذرت مراجعة الطلب.");}
    finally{setCloudLoading(false);}
  }
  async function refreshCustomerReservations(){
    if(!supabase)return;
    const {data,error}=await supabase.from("reservations").select("id,status,created_at,plot_id").order("created_at",{ascending:false});
    if(!error)setMyReservations(data||[]);
  }
  async function registerCustomer(){
    setAuthError("");
    if(!supabase){setAuthError("إعدادات الاتصال بقاعدة البيانات غير مكتملة.");return;}
    const email=authEmail.trim().toLowerCase();
    if(!registerName.trim()||!email||authPassword.length<8){setAuthError("أدخل الاسم والبريد وكلمة مرور من 8 أحرف على الأقل.");return;}
    setAuthBusy(true);
    try{
      const {data,error}=await supabase.auth.signUp({email,password:authPassword,options:{data:{full_name:registerName.trim(),phone:registerPhone.trim(),city:registerCity}}});
      if(error) throw error;
      if(data.session && data.user){
        await ensureCustomerAccount(data.user.id,email,registerName.trim(),registerPhone.trim(),registerCity);
        setAuthError("تم إنشاء الحساب. يمكنك الآن تسجيل الدخول.");
      }else setAuthError("تم إرسال رسالة تأكيد إلى بريدك الإلكتروني. أكّد البريد ثم ارجع لتسجيل الدخول.");
      setAuthAction("login");
    }catch(e){setAuthError(e instanceof Error?e.message:"تعذر إنشاء الحساب.");}
    finally{setAuthBusy(false);}
  }
  async function signIn(){
    setAuthError("");
    if(!supabase){setAuthError("إعدادات الاتصال بقاعدة البيانات غير مكتملة. يرجى مراجعة إعدادات البناء.");return;}
    if(!authEmail.trim()||!authPassword){setAuthError("أدخل البريد الإلكتروني وكلمة المرور.");return;}
    setAuthBusy(true);
    try{
      const email=authEmail.trim().toLowerCase();
      const {data,error}=await supabase.auth.signInWithPassword({email,password:authPassword});
      if(error) throw error;
      const {data:profile,error:profileError}=await supabase.from("profiles").select("full_name,role,active").eq("id",data.user.id).single();
      if(profileError) throw new Error("تم تسجيل الدخول لكن تعذر قراءة ملف الحساب. راجع إعدادات صلاحيات profiles.");
      if(!profile?.active) throw new Error("هذا الحساب موقوف. يرجى التواصل مع إدارة الشركة.");
      if(profile.role==="customer"){
        await ensureCustomerAccount(data.user.id,email,profile.full_name||String(data.user.user_metadata?.full_name||""),String(data.user.user_metadata?.phone||""),String(data.user.user_metadata?.city||"الحديدة"));
        await refreshCustomerReservations();
      }
      const staff=profile.role!=="customer";
      if(staff) await refreshAdminReservations();
      if(authMode==="admin"&&!staff) throw new Error("هذا الحساب ليس لديه صلاحية دخول إدارة الشركة.");
      if(authMode==="customer"&&staff) throw new Error("هذا حساب موظف. اختر بوابة إدارة الشركة.");
      setSignedName(profile.full_name||data.user.email||"مستخدم إنطلاقة");
      setSignedRole(profile.role);
      setMode(staff?"admin":"customer");
      setSignedIn(true);
      setNotice("تم تسجيل الدخول بنجاح.");
    }catch(e){
      setAuthError(e instanceof Error?e.message:"تعذر تسجيل الدخول. تحقق من البيانات وحاول مجدداً.");
      await supabase.auth.signOut();
    }finally{setAuthBusy(false);}
  }
  async function signOut(){
    if(supabase) await supabase.auth.signOut();
    setSignedIn(false);setSignedName("");setSignedRole("");setAuthPassword("");setAuthEmail("");setStep(0);setSelected(null);
  }
  async function submit(){
    if(!supabase||!selected||!accepted){setNotice("تأكد من اختيار القطعة والموافقة على الشروط.");return;}
    setCloudLoading(true);setNotice("جارٍ إرسال طلب الحجز إلى النظام...");
    try{
      const plotRow=cloudPlots.find(p=>p.plot_code===selected.id);
      if(!plotRow) throw new Error("تعذر تحديد القطعة في قاعدة البيانات.");
      const {data,error}=await supabase.rpc("create_customer_reservation",{p_plot_id:plotRow.id});
      if(error) throw error;
      setLastId(String(data));setStep(4);setNotice("تم إرسال طلب الحجز إلى الشركة بنجاح.");
      if(selectedProjectId) await loadProjectPlots(selectedProjectId);
      await refreshCustomerReservations();
    }catch(e){setNotice(e instanceof Error?e.message:"تعذر تنفيذ الحجز. حدّث الصفحة وحاول مجدداً.");}
    finally{setCloudLoading(false);}
  }
  function resetDemo(){
    localStorage.removeItem("intilaqa-demo-requests");localStorage.removeItem("intilaqa-demo-plots");
    setRequests([]);setPlots(initialPlots);setSelected(null);setStep(0);setAccepted(false);setIdFile("");setReceiptFile("");setLastId("");
    setNotice("تمت إعادة بيانات التجربة إلى حالتها الأولى.");
  }
  if(!signedIn) return <main className="portal auth-portal" dir="rtl">
    <section className="auth-shell">
      <div className="auth-brand"><div className="brand-mark">إ</div><div><div className="brand-name">INTILAQA</div><div className="brand-sub">مجموعة إنطلاقة للاستثمار العقاري</div></div></div>
      <div className="auth-intro"><span className="eyebrow">منصة إنطلاقة العقارية</span><h1>مرحباً بك في<br/><em>نظام إنطلاقة</em></h1><p>اختر بوابتك للدخول إلى حسابك ومتابعة خدماتك العقارية.</p></div>
      <div className="auth-choices">
        <button type="button" className={authMode==="customer"?"auth-choice selected":"auth-choice"} onClick={()=>{setAuthMode("customer");setAuthError("");}}>
          <span className="auth-icon">♙</span><strong>بوابة العميل</strong><small>متابعة الأراضي والعقود والأقساط والمدفوعات</small><b>دخول العملاء ←</b>
        </button>
        <button type="button" className={authMode==="admin"?"auth-choice selected":"auth-choice"} onClick={()=>{setAuthMode("admin");setAuthError("");}}>
          <span className="auth-icon">▦</span><strong>إدارة الشركة</strong><small>إدارة المشاريع والقطع والحجوزات والموظفين والحسابات</small><b>دخول الإدارة والموظفين ←</b>
        </button>
      </div>
      <section className="form-card public-preview">
        <div className="section-kicker">مشروع مميز</div>
        <h2>مشروع الارتقاء العقاري بالحديدة</h2>
        <p className="sub">محافظة الحديدة · شمال شرق شارع جيزان · على شارع 160 متراً، الشارع التجاري والاقتصادي الجديد الرابط بين شارع جيزان وكيلو 16.</p>
        <div className="project-list">
          <article className="project-card"><div className="project-info"><span className="status">الموقع</span><h3>موقع استراتيجي على شارع 160 متراً</h3><p>واجهة على الشارع التجاري والاقتصادي الجديد الذي يربط شارع جيزان بكيلو 16.</p></div></article>
        </div>
        <h3>أسعار ومساحات الأراضي</h3>
        <div className="project-list">
          <article className="project-card"><div className="project-info"><h3>3 لبن · 132 م²</h3><p>شارع 10 م · السعر 1,320,000 ريال · الدفعة الأولى 20,000 ريال · القسط الشهري 13,000 ريال</p></div></article>
          <article className="project-card"><div className="project-info"><h3>4 لبن · 176 م²</h3><p>شارع 10 م · السعر 1,760,000 ريال · الدفعة الأولى 20,000 ريال · القسط الشهري 17,400 ريال</p></div></article>
          <article className="project-card"><div className="project-info"><h3>4 لبن · 176 م²</h3><p>شارع 12 م · السعر 2,000,000 ريال · الدفعة الأولى 20,000 ريال · القسط الشهري 20,000 ريال</p></div></article>
          <article className="project-card"><div className="project-info"><h3>5 لبن · 220 م²</h3><p>شارع 12 م · السعر 2,500,000 ريال · الدفعة الأولى 25,000 ريال · القسط الشهري 25,000 ريال</p></div></article>
          <article className="project-card"><div className="project-info"><h3>5 لبن · 220 م²</h3><p>شارع 14 م · السعر 2,700,000 ريال · الدفعة الأولى 27,000 ريال · القسط الشهري 27,000 ريال</p></div></article>
          <article className="project-card"><div className="project-info"><h3>5 لبن · 220 م²</h3><p>شارع 16 م · السعر 2,900,000 ريال · الدفعة الأولى 29,000 ريال · القسط الشهري 29,000 ريال</p></div></article>
        </div>
        <p className="notice">الأسعار وخطط السداد المعروضة وفق التفاصيل المقدمة من الشركة، ويجب التأكد من توفر القطعة والسعر النهائي قبل الحجز.</p>
      </section>
      <section className="form-card public-steps">
        <div className="section-kicker">رحلتك نحو التملك</div>
        <h2>خطوات التملك في مشروع الارتقاء</h2>
        <div className="steps-list">
          <article><b>1</b><div><strong>اختيار قطعة الأرض</strong><p>اختر قطعة الأرض المناسبة لك من المخطط المعتمد للمشروع.</p></div></article>
          <article><b>2</b><div><strong>زيارة المركز أو إتمام الإجراءات عن بُعد</strong><p>زر المركز الرئيسي في صنعاء أو فرع الحديدة، مع إحضار مبلغ الدفعة الأولى وصورة الجواز أو البطاقة الشخصية. وإذا تعذّر حضورك، يمكنك إرسال شخص من طرفك، أو إرسال صورة الوثيقة عبر واتساب وإيداع الدفعة الأولى في حساب الشركة.</p></div></article>
          <article><b>3</b><div><strong>تحرير عقد التمليك وسند القبض</strong><p>يُحرر عقد تمليك يضمن حقوق الطرفين، مع سند قبض بالدفعة الأولى. وعند تعذّر الحضور، يمكن إرسال العقد وسند القبض بصيغة PDF بعد استكمال الإجراءات.</p></div></article>
          <article><b>4</b><div><strong>استلام قطعة الأرض</strong><p>يمكنك النزول إلى أرض المشروع واستلام قطعتك في الوقت المناسب لك، ولك حرية تسويرها أو البناء عليها أو الاحتفاظ بها.</p></div></article>
          <article><b>5</b><div><strong>استلام البصيرة مباشرة عند توفر الضمين التجاري</strong><p>إذا رغبت باستلام البصيرة مباشرة، يتم إحضار ضمين تجاري يضمن سداد بقية الأقساط، ثم تُحرر البصيرة وتُعمد وتُسلّم لك.</p></div></article>
          <article><b>6</b><div><strong>في حال عدم توفر ضمين تجاري</strong><p>تستلم أرضك بعقد تمليك وسند قبض يضمنان حقوق الطرفين، ويمكنك البناء أو التسوير أو التصرف بالأرض.</p></div></article>
        </div>
        <h3>عناوين مراكز الشركة</h3>
        <div className="project-list">
          <article className="project-card"><div className="project-info"><h3>المركز الرئيسي – صنعاء</h3><p>جولة مذبح، شارع الثلاثين، بداية نفق جسر مذبح من جهة الدائري، تحت صالة قصر الذهب – مجموعة إنطلاقة.</p></div></article>
          <article className="project-card"><div className="project-info"><h3>فرع الحديدة</h3><p>شارع الثلاثين، بجوار ردسي مول، بجانب المدينة الطبية – مجموعة إنطلاقة للاستثمار العقاري.</p></div></article>
        </div>
        <p className="notice">يمكن للجميع استعراض تفاصيل المشروع وخطوات التملك دون تسجيل دخول. يلزم تسجيل الدخول للخدمات الشخصية مثل متابعة الحجوزات والعقود والمدفوعات. يرجى التأكد من توفر القطعة والوثائق والشروط النهائية مباشرة مع الشركة قبل الدفع أو التوقيع.</p>
      </section>
      <div className="auth-form">
        <div className="section-kicker">{authMode==="customer"?(authAction==="register"?"إنشاء حساب عميل":"تسجيل دخول العميل"):"تسجيل دخول الإدارة والموظفين"}</div>
        <h2>{authMode==="customer"?(authAction==="register"?"أنشئ حسابك بالبريد الإلكتروني":"الدخول إلى حسابك"):"الدخول إلى لوحة الشركة"}</h2>
        {authMode==="customer"&&authAction==="register"&&<><label>الاسم الكامل<input value={registerName} onChange={e=>setRegisterName(e.target.value)} placeholder="الاسم الكامل"/></label><label>رقم الهاتف (اختياري)<input value={registerPhone} onChange={e=>setRegisterPhone(e.target.value)} placeholder="رقم التواصل"/></label><label>المدينة<select value={registerCity} onChange={e=>setRegisterCity(e.target.value)}><option>الحديدة</option><option>صنعاء</option><option>تعز</option><option>إب</option><option>أخرى</option></select></label></>}
        <label>البريد الإلكتروني<input type="email" autoComplete="username" inputMode="email" value={authEmail} onChange={e=>setAuthEmail(e.target.value)} placeholder="name@example.com"/></label>
        <label>كلمة المرور<input type="password" autoComplete="current-password" value={authPassword} onChange={e=>setAuthPassword(e.target.value)} placeholder="أدخل كلمة المرور"/></label>
        {authError&&<div className="auth-error" role="alert">{authError}</div>}
        <button className="primary auth-submit" disabled={authBusy||!authEmail.trim()||!authPassword||(authAction==="register"&&!registerName.trim())} onClick={authAction==="register"?registerCustomer:signIn}>{authBusy?"جارٍ التنفيذ...":(authAction==="register"?"إنشاء حساب العميل":"تسجيل الدخول")}</button>
        {authMode==="customer"&&<button type="button" className="back" onClick={()=>{setAuthAction(authAction==="login"?"register":"login");setAuthError("");}}>{authAction==="login"?"ليس لديك حساب؟ إنشاء حساب جديد":"لديك حساب؟ تسجيل الدخول"}</button>}
        <p className="auth-help">إذا لم يكن لديك حساب، تواصل مع الشركة لإنشاء حساب وتحديد الصلاحيات. لا يمكن إنشاء حساب إداري من هذه الصفحة.</p>
      </div>
      <div className="auth-footer">INTILAQA CRM · دخول آمن حسب صلاحية الحساب</div>
    </section>
  </main>;
  return <main className="portal" dir="rtl">
    <header className="portal-head">
      <div className="brand"><div className="brand-mark">إ</div><div><div className="brand-name">INTILAQA</div><div className="brand-sub">منصة التملك العقاري</div></div></div>
      <div className="head-actions"><span className="demo-chip">نسخة تجريبية</span><span className="signed-user">{signedName} · {signedRole}</span><button className="mode" onClick={signOut}>تسجيل الخروج</button></div>
    </header>
    <div className="portal-wrap">
      {mode==="customer"?<>
        <section className="hero">
          <div><span className="eyebrow">مجموعة إنطلاقة للاستثمار العقاري</span><h1>امتلك أرضك<br/><em>بخطوات واضحة</em></h1><p>استعرض المشاريع، اختر القطعة المناسبة، وقدّم طلب الحجز إلكترونياً.</p></div>
          <div className="hero-stamp"><strong>INTILAQA</strong><span>REAL ESTATE</span><small>YOUR PROPERTY JOURNEY</small></div>
        </section>
        <div className="steps">{["بيانات العميل","اختيار المشروع","اختيار القطعة","إجراءات الحجز","تأكيد الطلب"].map((s,i)=><div key={s} className={step===i?"step active":step>i?"step done":"step"}><b>{i+1}</b><span>{s}</span></div>)}</div>
        {step===0&&<section className="form-card"><div className="section-kicker">ابدأ رحلتك</div><h2>بيانات العميل</h2><p className="sub">أدخل بياناتك للانتقال إلى المشاريع ومتابعة طلبات الحجز.</p><div className="form-grid"><label>الاسم الكامل<input value={name} onChange={e=>setName(e.target.value)} placeholder="مثال: محمد أحمد"/></label><label>رقم الهاتف<input value={phone} onChange={e=>setPhone(e.target.value)} inputMode="tel" placeholder="رقم تجريبي"/></label><label>المدينة<select value={city} onChange={e=>setCity(e.target.value)}><option>الحديدة</option><option>صنعاء</option><option>تعز</option><option>إب</option><option>أخرى</option></select></label></div><button className="primary" disabled={!name.trim()||!phone.trim()} onClick={()=>setStep(1)}>متابعة إلى المشاريع <span>←</span></button></section>}
        {step===1&&<section className="form-card"><div className="section-kicker">المشاريع المتاحة</div><h2>اختر المشروع العقاري</h2>{publicProjectsLoading?<div className="empty">جارٍ تحميل المشاريع...</div>:publicProjects.length===0?<div className="empty">لا توجد مشاريع منشورة حالياً. ستظهر المشاريع بعد إضافتها واعتمادها من إدارة الشركة.</div>:<div className="project-list">{publicProjects.map(p=><article className="project-card" key={p.id}><div className="project-info"><span className="status">{p.city}</span><h3>{p.name}</h3><p>{p.description||"تفاصيل المشروع متاحة من إدارة الشركة."}</p><button className="primary" onClick={async()=>{setProject(p.name);setSelectedProjectId(p.id);await loadProjectPlots(p.id);setStep(2);}}>عرض القطع المتاحة ←</button></div></article>)}</div>}<button className="back" onClick={()=>setStep(0)}>رجوع</button></section>}
        {step===2&&<section className="form-card"><div className="section-kicker">مشروع الارتقاء العقاري - الحديدة</div><h2>اختر قطعة الأرض</h2><p className="sub">هذه قائمة القطع المسجلة فعلياً في قاعدة بيانات المشروع، وتتحدث حالاتها من النظام مباشرة.</p><div className="plot-legend"><span><i className="available-dot"/> متاحة</span><span><i className="reserved-dot"/> غير متاحة</span></div>{plots.length===0?<div className="empty"><strong>لا توجد قطع مسجلة لهذا المشروع حتى الآن</strong><p>ستظهر القطع بعد إدخال كشف الحصر المعتمد وربطه بالمشروع.</p><p>للاستفسار عن قطعة محددة، يرجى التواصل مع إدارة مجموعة إنطلاقة.</p></div>:<div className="plot-grid">{plots.map(p=><button key={p.id} disabled={p.status!=="متاحة"} className={"plot "+(p.status==="متاحة"?"":"reserved")+(selected?.id===p.id?" chosen":"")} onClick={()=>setSelected(p)}><small>بلك {p.block}</small><strong>قطعة {p.id}</strong><b>{p.area} م²</b><span>{p.status==="متاحة"?"متاحة":p.status==="مباعة"?"مباعة":"محجوزة"}</span></button>)}</div>}{selected&&<div className="selected-summary"><b>القطعة المختارة: {selected.id} – بلك {selected.block}</b><div className="price-row"><span>السعر الإجمالي</span><strong>{money(selected.price)}</strong></div><div className="price-row"><span>الدفعة الأولى</span><strong>{money(selected.first)}</strong></div><div className="price-row"><span>القسط الشهري</span><strong>{money(selected.monthly)}</strong></div><button className="primary" onClick={()=>setStep(3)}>متابعة إجراءات الحجز</button></div>}<button className="back" onClick={()=>setStep(1)}>رجوع للمشاريع</button></section>}
        {step===3&&selected&&<section className="form-card"><div className="section-kicker">القطعة {selected.id} · بلك {selected.block}</div><h2>تأكيد طلب حجز القطعة</h2><div className="contract"><h3>ملخص طلب الحجز</h3><p>المشروع: {project}</p><p>القطعة: {selected.id} – بلك {selected.block} – المساحة {selected.area} م²</p><p>قيمة القطعة: {money(selected.price)}</p><p>الدفعة الأولى: {money(selected.first)}</p><p>القسط الشهري: {money(selected.monthly)}</p><hr/><p>إرسال الطلب لا يُعد عقد تمليك أو إثبات سداد. ستراجع الشركة الطلب وتتواصل معك لاستكمال الإجراءات الرسمية.</p><label className="agree"><input type="checkbox" checked={accepted} onChange={e=>setAccepted(e.target.checked)}/> أقر بصحة البيانات وأوافق على إرسال طلب حجز القطعة للمراجعة.</label></div><div className="form-grid"><label>صورة البطاقة الشخصية أو الجواز (اختياري حالياً)<input type="file" accept="image/*,.pdf" onChange={e=>setIdFile(e.target.files?.[0]?.name||"")}/>{idFile&&<small className="file-name">تم اختيار: {idFile}</small>}</label><label>صورة سند إيداع الدفعة الأولى (اختياري حالياً)<input type="file" accept="image/*,.pdf" onChange={e=>setReceiptFile(e.target.files?.[0]?.name||"")}/>{receiptFile&&<small className="file-name">تم اختيار: {receiptFile}</small>}</label></div><div className="bank-box"><b>بيانات الإيداع البنكي</b><p>لا توجد بيانات حساب بنكي موثقة داخل التطبيق حتى الآن.</p><strong>لا تحوّل أي مبلغ إلا بعد التواصل مع الشركة والتأكد من بيانات الحساب.</strong></div><button className="primary" disabled={!accepted||cloudLoading} onClick={submit}>إرسال طلب الحجز</button><button className="back" onClick={()=>setStep(2)}>رجوع لاختيار القطعة</button></section>}
        {step===4&&<section className="form-card success-card"><div className="success-mark">✓</div><div className="section-kicker">تم إرسال الطلب</div><h2>استلمنا طلب الحجز</h2><p>رقم الطلب: <b>{lastId}</b></p><p>حالة الطلب: <b>بانتظار مراجعة الشركة</b></p><p>تم تسجيل طلبك في قاعدة بيانات الشركة، وأصبحت القطعة محجوزة مؤقتاً لحين مراجعة الطلب.</p><div className="notice">رقم الطلب محفوظ في النظام. الطلب بانتظار مراجعة الشركة ولا يُعد عقد تمليك أو إيصال سداد.</div><button className="primary" onClick={()=>{setStep(0);setSelected(null);setAccepted(false);setIdFile("");setReceiptFile("");setName("");setPhone("");}}>بدء تجربة جديدة</button></section>}
        <div className="test-notice">طلب الحجز إلكتروني وقيد المراجعة، ولا يُعد عقد تمليك أو إيصال سداد.</div>
      </>:signedRole==="owner"?<>
        <section className="form-card">
          <div className="section-kicker">مركز التحكم</div><h2>لوحة المالك الرئيسية</h2>
          <p className="sub">إدارة مجموعة إنطلاقة من مكان واحد. الأقسام المعروضة هي هيكل النظام، وتحتاج بعض العمليات إلى ربطها واختبارها مع قاعدة البيانات قبل التشغيل الفعلي.</p>
          <div className="admin-stats"><div><b>—</b><span>المشاريع الفعلية</span></div><div><b>—</b><span>الأراضي المسجلة</span></div><div><b>—</b><span>الحجوزات السحابية</span></div></div>
          <div className="project-list">
            {[
              ["overview","نظرة عامة","مؤشرات النظام وحالة التشغيل"],
              ["projects","المشاريع والمخططات","إضافة المشاريع ومخططات الأراضي"],
              ["plots","إدارة قطع الأراضي","المساحات والأسعار وحالة كل قطعة"],
              ["reservations","الحجوزات والعملاء","مراجعة طلبات الحجز وملفات العملاء"],
              ["contracts","العقود والمستندات","عقود التمليك والوثائق"],
              ["finance","النظام المالي","الأقساط والإيصالات والقيود والتقارير"],
              ["employees","الموظفون والصلاحيات","إنشاء الحسابات وتحديد الأدوار"]
            ].map(([key,title,desc])=><button key={key} className="project-card" onClick={()=>setAdminSection(key)} style={{textAlign:"right",width:"100%",cursor:"pointer",border:adminSection===key?"2px solid #b99b55":undefined}}><div className="project-info"><h3>{title}</h3><p>{desc}</p></div></button>)}
          </div>
          {adminSection!=="employees"&&<div className="notice"><strong>{({overview:"نظرة عامة",projects:"المشاريع والمخططات",plots:"إدارة قطع الأراضي",reservations:"الحجوزات والعملاء",contracts:"العقود والمستندات",finance:"النظام المالي"} as Record<string,string>)[adminSection]}</strong><p>تم تجهيز مدخل هذا القسم ضمن لوحة الإدارة. لم يتم تفعيل عمليات الإضافة أو التعديل أو اعتماد البيانات في هذا القسم بعد؛ سيظهر المحتوى بعد ربطه واختباره مع قاعدة البيانات.</p></div>}
        </section><section className="form-card"><div className="section-kicker">صلاحيات المالك</div><h2>إدارة الموظفين والحسابات</h2><p className="sub">إنشاء حساب موظف وتعيين دوره. لا يمكن إنشاء حساب مالك آخر من هذه الشاشة.</p><div className="form-grid"><label>اسم الموظف<input value={employeeName} onChange={e=>setEmployeeName(e.target.value)} placeholder="الاسم الكامل"/></label><label>البريد الإلكتروني<input type="email" value={employeeEmail} onChange={e=>setEmployeeEmail(e.target.value)} placeholder="employee@example.com"/></label><label>الدور الوظيفي<select value={employeeRole} onChange={e=>setEmployeeRole(e.target.value)}><option value="general_manager">المدير العام</option><option value="finance_manager">المدير المالي</option><option value="accountant">المحاسب</option><option value="sales">المبيعات</option><option value="customer_service">خدمة العملاء</option></select></label><label>كلمة مرور مؤقتة<input type="password" value={employeePassword} onChange={e=>setEmployeePassword(e.target.value)} placeholder="10 أحرف على الأقل"/></label></div><button className="primary" disabled={employeeBusy||!employeeName.trim()||!employeeEmail.trim()||employeePassword.length<10} onClick={async()=>{setEmployeeBusy(true);setEmployeeMessage("");try{if(!supabase)throw new Error("اتصال قاعدة البيانات غير متاح");const {data,error}=await supabase.functions.invoke("manage-employee",{body:{full_name:employeeName,email:employeeEmail,password:employeePassword,role:employeeRole}});if(error)throw error;if(data?.error)throw new Error(data.error);setEmployeeMessage("تم إنشاء حساب الموظف بنجاح. البريد: "+data.email);setEmployeeName("");setEmployeeEmail("");setEmployeePassword("");}catch(e){setEmployeeMessage(e instanceof Error?e.message:"تعذر إنشاء الحساب");}finally{setEmployeeBusy(false);}}}>{employeeBusy?"جارٍ إنشاء الحساب...":"إنشاء حساب الموظف"}</button>{employeeMessage&&<div className="notice">{employeeMessage}</div>}<div className="notice">المالك وحده يستطيع إنشاء حسابات الموظفين. تعيين الأدوار يتم من الخادم، وليس من واجهة المتصفح.</div></section><section className="form-card"><div className="section-kicker">لوحة متابعة سحابية</div><h2>طلبات الحجز الواردة</h2><p className="sub">الطلبات المسجلة في قاعدة البيانات المشتركة. يستطيع فريق المبيعات وخدمة العملاء مراجعة الطلبات المعلقة.</p><div className="admin-stats"><div><b>{adminReservations.length}</b><span>إجمالي الطلبات</span></div><div><b>{adminReservations.filter(r=>r.status==="pending_review").length}</b><span>بانتظار المراجعة</span></div><div><b>{adminReservations.filter(r=>r.status==="approved").length}</b><span>حجوزات معتمدة</span></div></div>{adminReservationsLoading?<div className="empty">جارٍ تحميل الطلبات...</div>:adminReservations.length===0?<div className="empty">لا توجد طلبات حجز مسجلة حالياً.</div>:<div className="request-list">{adminReservations.map(r=><article className="request" key={r.id}><div><b>{r.customer_accounts?.full_name||"عميل"}</b><span>{r.customer_accounts?.phone||r.customer_accounts?.email||""}</span></div><p>{r.plots?.projects?.name||"مشروع الارتقاء العقاري"}</p><p>قطعة {r.plots?.plot_code||"—"} · بلك {r.plots?.block_no||"—"} · {r.plots?.area_m2||"—"} م²</p><p>السعر: {r.plots?.price_yer?money(Number(r.plots.price_yer)):"—"}</p><span className="status">{r.status==="pending_review"?"بانتظار المراجعة":r.status==="approved"?"معتمد":r.status==="rejected"?"مرفوض":r.status}</span>{r.status==="pending_review"&&<div className="form-grid"><button className="primary" disabled={cloudLoading} onClick={()=>reviewReservation(r.id,"approved")}>اعتماد الحجز</button><button className="danger" disabled={cloudLoading} onClick={()=>reviewReservation(r.id,"rejected")}>رفض الطلب</button></div>}</article>)}</div>}<button className="back" onClick={refreshAdminReservations}>تحديث الطلبات</button><div className="notice">يجب تنفيذ ترحيل قاعدة البيانات رقم 005 قبل استخدام اعتماد ورفض الطلبات.</div></section></>:<section className="form-card"><div className="section-kicker">بوابة الموظف</div><h2>مرحباً {signedName}</h2><p className="sub">الدور الوظيفي: {({general_manager:"المدير العام",finance_manager:"المدير المالي",accountant:"المحاسب",sales:"المبيعات",customer_service:"خدمة العملاء"} as Record<string,string>)[signedRole]||signedRole}</p><p>تظهر لك الأقسام المرتبطة بدورك فقط. بعض وحدات العمل قيد الربط والاختبار.</p><div className="project-list">{(signedRole==="general_manager"?["إدارة المشاريع","إدارة الأراضي","الحجوزات والعملاء","الموظفون والتقارير"]:signedRole==="finance_manager"?["الحسابات المالية","الأقساط والإيصالات","التقارير المالية"]:signedRole==="accountant"?["القيود المحاسبية","سندات القبض","جداول الأقساط"]:signedRole==="sales"?["المشاريع والأراضي","العملاء","طلبات الحجز"]:["ملفات العملاء","متابعة طلبات العملاء","المستندات"]).map(item=><article className="project-card" key={item}><div className="project-info"><h3>{item}</h3><p>قسم مخصص لصلاحيات حسابك — قيد استكمال الربط التشغيلي</p></div></article>)}</div><div className="notice">لن تظهر لك بيانات أو أدوات خارج صلاحيات دورك.</div></section>}
    </div>
    <footer className="portal-footer">INTILAQA CRM · مجموعة إنطلاقة للاستثمار العقاري · نموذج تجريبي 0.2</footer>
  </main>;
}
