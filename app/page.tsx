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
  const [planFile,setPlanFile]=useState<File|null>(null);
  const [planBusy,setPlanBusy]=useState(false);
  const [planMessage,setPlanMessage]=useState("");
  const [planUrl,setPlanUrl]=useState("");
  const [projectMedia,setProjectMedia]=useState<{name:string;url:string;type:string}[]>([]);
  const [mediaFiles,setMediaFiles]=useState<File[]>([]);
  const [mediaBusy,setMediaBusy]=useState(false);
  const [mediaMessage,setMediaMessage]=useState("");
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
  const [idFile,setIdFile]=useState<File|null>(null);
  const [receiptFile,setReceiptFile]=useState<File|null>(null);
  const [requests,setRequests]=useState<Request[]>([]);
  const [lastId,setLastId]=useState("");
  const [notice,setNotice]=useState("هذه بيئة تجريبية؛ لا تستخدم بيانات أو مستندات حقيقية.");
  const [publicProjects,setPublicProjects]=useState<PublicProject[]>([]);
  const [selectedProjectId,setSelectedProjectId]=useState("");
  const [cloudPlots,setCloudPlots]=useState<any[]>([]);
  const [cloudLoading,setCloudLoading]=useState(false);
  const [myReservations,setMyReservations]=useState<any[]>([]);
  const [myInstallments,setMyInstallments]=useState<any[]>([]);
  const [customerNotifications,setCustomerNotifications]=useState<any[]>([]);
  const [customerTab,setCustomerTab]=useState("overview");
  const [projectPanel,setProjectPanel]=useState("location");
  const [customerDataLoading,setCustomerDataLoading]=useState(false);
  const [adminReservations,setAdminReservations]=useState<any[]>([]);
  const [adminReservationsLoading,setAdminReservationsLoading]=useState(false);
  const [financeSchedules,setFinanceSchedules]=useState<any[]>([]);
  const [financeReceipts,setFinanceReceipts]=useState<any[]>([]);
  const [financeLoading,setFinanceLoading]=useState(false);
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
    if(supabase){
      void (async()=>{
        const {data:{session}}=await supabase.auth.getSession();
        if(!alive||!session?.user)return;
        const {data:profile,error}=await supabase.from("profiles").select("full_name,role,active").eq("id",session.user.id).single();
        if(!alive||error||!profile?.active){await supabase.auth.signOut();return;}
        const email=session.user.email||"";
        if(profile.role==="customer"){
          try{
            await ensureCustomerAccount(session.user.id,email,profile.full_name||"",String(session.user.user_metadata?.phone||""),String(session.user.user_metadata?.city||"الحديدة"));
            await refreshCustomerReservations();
            await refreshCustomerInstallments();
            await refreshCustomerNotifications();
          }catch(e){if(alive)setNotice(e instanceof Error?e.message:"تعذر تحميل ملف العميل.");}
        }else{await refreshAdminReservations();}
        if(!alive)return;
        setSignedName(profile.full_name||email||"مستخدم إنطلاقة");
        setSignedRole(profile.role);
        setMode(profile.role==="customer"?"customer":"admin");
        setSignedIn(true);
      })();
    }
    if(supabase){
      void supabase.storage.from("project-media").list("alirtqaa",{limit:100}).then(({data,error})=>{
        if(!alive||error)return;
        setProjectMedia((data||[]).map(file=>({name:file.name,url:supabase.storage.from("project-media").getPublicUrl("alirtqaa/"+file.name).data.publicUrl,type:file.metadata?.mimetype||""})));
      });
    }
    if(supabase){
      void supabase.storage.from("project-files").list("alirtqaa").then(({data,error})=>{
        if(!alive||error)return;
        if((data||[]).some(file=>file.name==="masterplan.pdf")){
          const {data:publicFile}=supabase.storage.from("project-files").getPublicUrl("alirtqaa/masterplan.pdf");
          setPlanUrl(publicFile.publicUrl);
        }
      });
    }
    try{

    }catch{}
    return ()=>{alive=false;};
  },[]);
  useEffect(()=>{
    if(!signedIn||signedRole!=="customer")return;
    void refreshCustomerNotifications();
    const timer=window.setInterval(()=>{void refreshCustomerNotifications();},30000);
    return ()=>window.clearInterval(timer);
  },[signedIn,signedRole]);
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
  async function cancelReservation(reservationId:string){
    if(!supabase||!["owner","general_manager"].includes(signedRole))return;
    if(!window.confirm("هل أنت متأكد من إلغاء هذا الحجز؟ ستعود القطعة إلى المتاح إذا كانت محجوزة، وسيبقى سجل الدفعات محفوظاً."))return;
    setCloudLoading(true);
    try{const {error}=await supabase.rpc("cancel_customer_reservation",{p_reservation_id:reservationId});if(error)throw error;await refreshAdminReservations();setNotice("تم إلغاء الحجز وإعادة القطعة إلى المتاح، مع الاحتفاظ بالسجلات المالية.");}
    catch(e){setNotice(e instanceof Error?e.message:"تعذر إلغاء الحجز.");}
    finally{setCloudLoading(false);}
  }
  async function refreshFinanceData(){
    if(!supabase||!["owner","general_manager","finance_manager","accountant"].includes(signedRole))return;
    setFinanceLoading(true);
    try{
      const [a,b]=await Promise.all([supabase.from("payment_schedules").select("id,reservation_id,due_date,amount_yer,status,installment_no,installment_type,reservations(status,customer_accounts(full_name,phone),plots(plot_code,block_no))").order("due_date"),supabase.from("receipts").select("id,receipt_no,amount_yer,payment_date,payment_method,status,customer_accounts(full_name,phone),reservations(status)").order("payment_date",{ascending:false})]);
      if(a.error)throw a.error;if(b.error)throw b.error;
      setFinanceSchedules((a.data||[]).filter((x:any)=>x.reservations?.status!=="cancelled"));setFinanceReceipts(b.data||[]);
    }catch(e){setNotice(e instanceof Error?e.message:"تعذر تحميل البيانات المالية.");}
    finally{setFinanceLoading(false);}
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
    setCustomerDataLoading(true);
    try{
      const {data,error}=await supabase.from("reservations").select("id,status,created_at,plot_id,plots(plot_code,block_no,area_m2,street_width_m,price_yer,first_payment_yer,monthly_installment_yer,projects(name,city))").order("created_at",{ascending:false});
      if(error)throw error;
      setMyReservations(data||[]);
    }catch(e){setNotice(e instanceof Error?e.message:"تعذر تحميل طلباتك.");}
    finally{setCustomerDataLoading(false);}
  }
  async function refreshCustomerNotifications(){
    if(!supabase)return;
    try{
      const {data:{user}}=await supabase.auth.getUser();
      if(!user)return;
      const {data:account,error:accountError}=await supabase.from("customer_accounts").select("id").eq("user_id",user.id).maybeSingle();
      if(accountError)throw accountError;
      if(!account){setCustomerNotifications([]);return;}
      const {data,error}=await supabase.from("customer_notifications").select("id,title,message,notification_type,is_read,created_at,reservation_id").eq("customer_id",account.id).order("created_at",{ascending:false}).limit(50);
      if(error)throw error;
      setCustomerNotifications(data||[]);
    }catch(e){setNotice(e instanceof Error?e.message:"تعذر تحميل إشعارات الحساب.");}
  }
  async function markCustomerNotificationRead(id:string){
    if(!supabase)return;
    const {error}=await supabase.from("customer_notifications").update({is_read:true}).eq("id",id);
    if(error){setNotice(error.message);return;}
    setCustomerNotifications(items=>items.map(item=>item.id===id?{...item,is_read:true}:item));
  }
  async function refreshCustomerInstallments(){
    if(!supabase)return;
    const {data:reservations,error}=await supabase.from("reservations").select("id").order("created_at",{ascending:false});
    if(error)throw error;
    const ids=(reservations||[]).map((r:any)=>r.id);
    if(!ids.length){setMyInstallments([]);return;}
    const {data,error:scheduleError}=await supabase.from("payment_schedules").select("id,reservation_id,due_date,amount_yer,status,installment_no,installment_type,paid_at").in("reservation_id",ids).order("due_date");
    if(scheduleError)throw scheduleError;
    setMyInstallments(data||[]);
  }
  function normalizeLocalYemenPhone(value:string){
    const digits=value.replace(/\D/g,"");
    return /^7\d{8}$/.test(digits)?digits:"";
  }
  function phoneLoginEmail(localPhone:string){return localPhone+"@phone.intilaqa.invalid";}
  async function registerCustomer(){
    setAuthError("");
    if(!supabase){setAuthError("إعدادات الاتصال بقاعدة البيانات غير مكتملة.");return;}
    const localPhone=normalizeLocalYemenPhone(authEmail);
    if(!registerName.trim()||!localPhone||authPassword.length<8){setAuthError("أدخل الاسم ورقم الهاتف اليمني المكوّن من 9 أرقام ويبدأ بالرقم 7، دون مفتاح الدولة، وكلمة مرور من 8 أحرف على الأقل.");return;}
    setAuthBusy(true);
    try{
      const loginEmail=phoneLoginEmail(localPhone);
      const {data,error}=await supabase.auth.signUp({email:loginEmail,password:authPassword,options:{data:{full_name:registerName.trim(),phone:localPhone,city:registerCity,login_method:"phone"}}});
      if(error)throw error;
      if(!data.user)throw new Error("تعذر إنشاء حساب العميل.");
      if(!data.session)throw new Error("يلزم تعطيل تأكيد البريد الإلكتروني في Supabase حتى يتم إنشاء الحساب دون أي رمز تحقق.");
      await ensureCustomerAccount(data.user.id,loginEmail,registerName.trim(),localPhone,registerCity);
      setAuthError("تم إنشاء حسابك بنجاح برقم الهاتف. يمكنك الآن تسجيل الدخول.");
      setAuthAction("login");setAuthPassword("");
    }catch(e){setAuthError(e instanceof Error?e.message:"تعذر إنشاء الحساب.");}
    finally{setAuthBusy(false);}
  }
  async function signIn(){
    setAuthError("");
    if(!supabase){setAuthError("إعدادات الاتصال بقاعدة البيانات غير مكتملة. يرجى مراجعة إعدادات البناء.");return;}
    if(!authEmail.trim()||!authPassword){setAuthError(authMode==="customer"?"أدخل رقم الهاتف وكلمة المرور.":"أدخل البريد الإلكتروني وكلمة المرور.");return;}
    setAuthBusy(true);
    try{
      const localPhone=normalizeLocalYemenPhone(authEmail);
      if(authMode==="customer"&&!localPhone)throw new Error("أدخل رقم الهاتف اليمني المكوّن من 9 أرقام ويبدأ بالرقم 7، دون مفتاح الدولة.");
      const email=authMode==="customer"?phoneLoginEmail(localPhone):authEmail.trim().toLowerCase();
      const {data,error}=await supabase.auth.signInWithPassword({email,password:authPassword});
      if(error) throw error;
      const {data:profile,error:profileError}=await supabase.from("profiles").select("full_name,role,active").eq("id",data.user.id).single();
      if(profileError) throw new Error("تم تسجيل الدخول لكن تعذر قراءة ملف الحساب. راجع إعدادات صلاحيات profiles.");
      if(!profile?.active) throw new Error("هذا الحساب موقوف. يرجى التواصل مع إدارة الشركة.");
      if(profile.role==="customer"){
        await ensureCustomerAccount(data.user.id,"",profile.full_name||String(data.user.user_metadata?.full_name||""),String(data.user.user_metadata?.phone||""),String(data.user.user_metadata?.city||"الحديدة"));
        await refreshCustomerReservations();
        await refreshCustomerInstallments();
        await refreshCustomerNotifications();
      }
      const staff=profile.role!=="customer";
      if(staff) await refreshAdminReservations();
      if(authMode==="admin"&&!staff) throw new Error("هذا الحساب ليس لديه صلاحية دخول إدارة الشركة.");
      if(authMode==="customer"&&staff) throw new Error("هذا حساب موظف. اختر بوابة إدارة الشركة.");
      setSignedName(profile.full_name||data.user.user_metadata?.full_name||data.user.email||"مستخدم إنطلاقة");
      setSignedRole(profile.role);
      setMode(staff?"admin":"customer");
      setSignedIn(true);
      setCustomerTab("overview");
      setNotice("تم تسجيل الدخول بنجاح. سيبقى الحساب مسجلاً على هذا الجهاز حتى تختار تسجيل الخروج أو تنتهي صلاحية الجلسة.");
    }catch(e){
      setAuthError(e instanceof Error?e.message:"تعذر تسجيل الدخول. تحقق من البيانات وحاول مجدداً.");
      await supabase.auth.signOut();
    }finally{setAuthBusy(false);}
  }

  async function uploadProjectMedia(){
    if(!supabase||!mediaFiles.length)return;
    setMediaBusy(true);setMediaMessage("");
    try{
      for(const file of mediaFiles){
        const path="alirtqaa/"+Date.now()+"-"+file.name.replace(/[^a-zA-Z0-9._-]/g,"_");
        const {error}=await supabase.storage.from("project-media").upload(path,file,{contentType:file.type,upsert:false});
        if(error)throw error;
      }
      const {data,error}=await supabase.storage.from("project-media").list("alirtqaa",{limit:100});
      if(error)throw error;
      setProjectMedia((data||[]).map(file=>({name:file.name,url:supabase.storage.from("project-media").getPublicUrl("alirtqaa/"+file.name).data.publicUrl,type:file.metadata?.mimetype||""})));
      setMediaFiles([]);setMediaMessage("تم نشر الصور ومقاطع الفيديو في واجهة المشروع العامة.");
    }catch(e){setMediaMessage(e instanceof Error?e.message:"تعذر رفع الوسائط.");}
    finally{setMediaBusy(false);}
  }
  async function uploadProjectPlan(){
    setPlanMessage("");
    if(!supabase||!planFile){setPlanMessage("اختر ملف مخطط PDF أولاً.");return;}
    if(planFile.type!=="application/pdf"){setPlanMessage("يُسمح برفع ملف PDF فقط.");return;}
    setPlanBusy(true);
    try{
      const {data:{user}}=await supabase.auth.getUser();
      if(!user)throw new Error("سجّل الدخول بحساب المالك أولاً.");
      const {data:profile,error:profileError}=await supabase.from("profiles").select("role,active").eq("id",user.id).single();
      if(profileError||profile?.role!=="owner"||!profile?.active)throw new Error("رفع المخطط متاح لحساب المالك فقط.");
      const {error}=await supabase.storage.from("project-files").upload("alirtqaa/masterplan.pdf",planFile,{upsert:true,contentType:"application/pdf"});
      if(error)throw error;
      const {data}=supabase.storage.from("project-files").getPublicUrl("alirtqaa/masterplan.pdf");
      setPlanUrl(data.publicUrl);
      setPlanMessage("تم رفع مخطط المشروع بنجاح. أصبح متاحاً للتنزيل من بوابة العميل.");
      setPlanFile(null);
    }catch(e){setPlanMessage(e instanceof Error?e.message:"تعذر رفع المخطط.");}
    finally{setPlanBusy(false);}
  }

  async function signOut(){
    if(supabase) await supabase.auth.signOut();
    setSignedIn(false);setSignedName("");setSignedRole("");setAuthPassword("");setAuthEmail("");setStep(0);setSelected(null);setMyReservations([]);setMyInstallments([]);
  }
  async function submit(){
    if(!signedIn||signedRole!=="customer"){setAuthError("سجّل الدخول إلى حساب العميل من أسفل الصفحة أولاً، ثم أرسل طلب الحجز.");setNotice("يلزم تسجيل الدخول لإرسال طلب الحجز.");return;}
    if(!supabase||!selected||!accepted){setNotice("تأكد من اختيار القطعة والموافقة على الشروط.");return;}
    setCloudLoading(true);setNotice("جارٍ إرسال طلب الحجز إلى النظام...");
    try{
      const plotRow=cloudPlots.find(p=>p.plot_code===selected.id);
      if(!plotRow) throw new Error("تعذر تحديد القطعة في قاعدة البيانات.");
      const contractSnapshot={version:"alirtqaa-land-contract-2026-12-v1",project,location:"محافظة الحديدة، شرق شارع جيزان، جهة جميش - منطقة المريخ",buyer:{name,phone,city},plot:{block:selected.block,number:selected.id,area_m2:selected.area,street_width_m:selected.street,price_yer:selected.price,first_payment_yer:selected.first,monthly_installment_yer:selected.monthly},accepted_at:new Date().toISOString()};
      const {data,error}=await supabase.rpc("create_customer_reservation_with_agreement",{p_plot_id:plotRow.id,p_contract_version:contractSnapshot.version,p_contract_snapshot:contractSnapshot,p_accepted:accepted});
      if(error) throw error;
      setLastId(String(data));
      let documentWarning="";
      const {data:{user}}=await supabase.auth.getUser();
      if(user&&(idFile||receiptFile)){
        const {data:customer,error:customerError}=await supabase.from("customer_accounts").select("id").eq("user_id",user.id).single();
        if(customerError) documentWarning=" تعذر ربط المرفقات بملف العميل.";
        else {
          for(const item of [{file:idFile,type:"identity"},{file:receiptFile,type:"deposit_receipt"}]){
            if(!item.file) continue;
            const safeName=item.file.name.replace(/[^a-zA-Z0-9._-]/g,"_");
            const path=user.id+"/"+crypto.randomUUID()+"-"+safeName;
            const {error:uploadError}=await supabase.storage.from("customer-documents").upload(path,item.file,{upsert:false});
            if(uploadError){documentWarning=" تم إرسال الطلب، لكن تعذر رفع أحد المرفقات: "+uploadError.message;break;}
            const {error:metaError}=await supabase.from("customer_documents").insert({customer_id:customer.id,reservation_id:String(data),document_type:item.type,storage_path:path,uploaded_by:user.id});
            if(metaError){documentWarning=" تم رفع الملف، لكن تعذر تسجيل بيانات أحد المرفقات.";break;}
          }
        }
      }
      setStep(4);setNotice("تم إرسال طلب الحجز إلى الشركة بنجاح."+documentWarning);
      if(selectedProjectId) await loadProjectPlots(selectedProjectId);
      await refreshCustomerReservations();
      await refreshCustomerInstallments();
    }catch(e){setNotice(e instanceof Error?e.message:"تعذر تنفيذ الحجز. حدّث الصفحة وحاول مجدداً.");}
    finally{setCloudLoading(false);}
  }
  function resetDemo(){
    localStorage.removeItem("intilaqa-demo-requests");localStorage.removeItem("intilaqa-demo-plots");
    setRequests([]);setPlots(initialPlots);setSelected(null);setStep(0);setAccepted(false);setIdFile(null);setReceiptFile(null);setLastId("");
    setNotice("تمت إعادة بيانات التجربة إلى حالتها الأولى.");
  }
  return <main className="portal" dir="rtl">
    <header className="portal-head">
      <div className="brand"><div className="brand-mark">إ</div><div><div className="brand-name">INTILAQA</div><div className="brand-sub">منصة التملك العقاري</div></div></div>
      <div className="head-actions"><span className="demo-chip">منصة إنطلاقة</span>{signedIn?<><span className="signed-user">{signedName} · {signedRole}</span><button className="mode" onClick={signOut}>تسجيل الخروج</button></>:<><button className="mode" onClick={()=>{setAuthMode("admin");setAuthError("");}}>إدارة الشركة</button><button className="mode" onClick={()=>{setAuthMode("customer");setAuthError("");}}>دخول العميل</button></>}</div>
    </header>
    <div className="portal-wrap">
      {mode==="customer"?<>
        <section className="hero">
          <div><span className="eyebrow">مجموعة إنطلاقة للاستثمار العقاري</span><h1>امتلك أرضك<br/><em>بخطوات واضحة</em></h1><p>استعرض المشاريع، اختر القطعة المناسبة، وقدّم طلب الحجز إلكترونياً.</p></div>
          <div className="hero-stamp"><strong>INTILAQA</strong><span>REAL ESTATE</span><small>YOUR PROPERTY JOURNEY</small></div>
        </section>
        <section className="form-card project-showcase">
          <div className="section-kicker">تعرف على المشروع</div>
          <h2>مشروع الارتقاء العقاري – الحديدة</h2>
          <p className="sub">اختر الأيقونة التي تريدها لعرض تفاصيل المشروع. يمكنك التصفح دون تسجيل الدخول.</p>
          <div className="project-action-grid">
            <button type="button" className={projectPanel==="location"?"project-action active":"project-action"} onClick={()=>setProjectPanel("location")}><span>📍</span><b>موقع المشروع</b><small>الموقع والاتجاهات</small></button>
            <button type="button" className={projectPanel==="plan"?"project-action active":"project-action"} onClick={()=>setProjectPanel("plan")}><span>🗺️</span><b>مخطط المشروع</b><small>عرض المخطط المعتمد</small></button>
            <button type="button" className={projectPanel==="photos"?"project-action active":"project-action"} onClick={()=>setProjectPanel("photos")}><span>🖼️</span><b>صور المشروع</b><small>مشاهدة الصور</small></button>
            <button type="button" className={projectPanel==="videos"?"project-action active":"project-action"} onClick={()=>setProjectPanel("videos")}><span>🎬</span><b>مقاطع الفيديو</b><small>مشاهدة ميدانية</small></button>
          </div>
          {projectPanel==="location"&&<div className="project-panel"><h3>📍 موقع مشروع الارتقاء</h3><p>محافظة الحديدة – شرق شارع جيزان، جهة جميش، منطقة المريخ، وعلى امتداد الطريق التجاري 160 متر الرابط بين شارع جيزان وكيلو 16.</p><a className="primary project-link" href="https://www.google.com/maps/search/?api=1&query=مشروع+الارتقاء+العقاري+الحديدة+شارع+جيزان" target="_blank" rel="noopener noreferrer">فتح الموقع على خرائط Google</a><p className="sub">الخريطة تفتح بحثاً عن الموقع؛ يلزم تثبيت الإحداثيات الدقيقة من إدارة المشروع قبل اعتماد دبوس نهائي.</p></div>}
          {projectPanel==="plan"&&<div className="project-panel"><h3>🗺️ مخطط المشروع المعتمد</h3><p>اطلع على تقسيمات القطع والشوارع والخدمات قبل اختيار الأرض.</p>{planUrl?<a className="primary project-link" href={planUrl} target="_blank" rel="noopener noreferrer">عرض / تنزيل مخطط المشروع PDF</a>:<div className="empty">سيظهر المخطط هنا بعد رفعه من إدارة الشركة.</div>}</div>}
          {projectPanel==="photos"&&<div className="project-panel"><h3>🖼️ صور المشروع</h3>{projectMedia.filter(m=>m.type.startsWith("image/")).length>0?<div className="project-media-grid">{projectMedia.filter(m=>m.type.startsWith("image/")).map(m=><a href={m.url} target="_blank" rel="noopener noreferrer" key={m.name}><img src={m.url} alt="صورة من مشروع الارتقاء العقاري" loading="lazy"/></a>)}</div>:<div className="empty">لم تُنشر صور للمشروع حتى الآن.</div>}</div>}
          {projectPanel==="videos"&&<div className="project-panel"><h3>🎬 مقاطع فيديو المشروع</h3>{projectMedia.filter(m=>m.type.startsWith("video/")).length>0?<div className="project-video-grid">{projectMedia.filter(m=>m.type.startsWith("video/")).map(m=><article className="request" key={m.name}><video src={m.url} controls playsInline preload="metadata"/><p>مشروع الارتقاء العقاري – الحديدة</p></article>)}</div>:<div className="empty">لم تُنشر مقاطع فيديو للمشروع حتى الآن.</div>}</div>}
          <button className="primary" onClick={()=>{setStep(0);document.getElementById("booking-start")?.scrollIntoView({behavior:"smooth"});}}>ابدأ خطوات الحجز</button>
          <p className="sub">مشاهدة معلومات المشروع متاحة للجميع. يلزم إنشاء حساب عميل للحجز الإلكتروني ومتابعة الطلبات والإشعارات.</p>
        </section>
        {signedIn&&signedRole==="customer"&&<section className="form-card">
          <div className="section-kicker">حساب العميل</div><h2>مرحباً {signedName}</h2>
          <div className="project-list">{[["overview","ملخص حسابي"],["requests","متابعة طلب الحجز"],["installments","مواعيد سداد الأقساط"],["assets","أصولي والقطع المحجوزة"]].map(([key,label])=><button key={key} className="mode" onClick={()=>{setCustomerTab(key);if(key==="requests")void refreshCustomerReservations();if(key==="installments"){void refreshCustomerReservations();void refreshCustomerInstallments();}if(key==="assets")void refreshCustomerReservations();}}>{label}</button>)}</div>
           <div className="request">
             <div style={{display:"flex",justifyContent:"space-between",alignItems:"center"}}><b>إشعارات حسابي</b><span className="status">{customerNotifications.filter(n=>!n.is_read).length} غير مقروء</span></div>
             <button className="back" onClick={refreshCustomerNotifications}>تحديث الإشعارات</button>
             {customerNotifications.length===0?<p className="empty">لا توجد إشعارات حالياً. سيصلك إشعار هنا عند اعتماد طلب الحجز.</p>:<div className="request-list">{customerNotifications.map(n=><article className="request" key={n.id}><b>{n.title}</b><p>{n.message}</p><small>{new Date(n.created_at).toLocaleString("ar-YE")}</small>{!n.is_read&&<button className="back" onClick={()=>markCustomerNotificationRead(n.id)}>تحديد كمقروء</button>}</article>)}</div>}
           </div>
          {customerTab==="overview"&&<><div className="admin-stats"><div><b>{myReservations.length}</b><span>طلبات الحجز</span></div><div><b>{myReservations.filter(r=>["approved","converted"].includes(r.status)).length}</b><span>قطع معتمدة</span></div><div><b>{myInstallments.filter(i=>i.status!=="paid").length}</b><span>أقساط متبقية</span></div></div><p className="sub">تابع طلباتك ومواعيد السداد والقطع التي تم اعتماد حجزها باسمك.</p></>}
          {customerTab==="requests"&&<><h3>حالة طلبات الحجز</h3>{customerDataLoading?<div className="empty">جارٍ تحميل طلباتك...</div>:myReservations.length===0?<div className="empty">لا توجد طلبات حجز مسجلة على حسابك.</div>:<div className="request-list">{myReservations.map(r=><article className="request" key={r.id}><b>{r.plots?.projects?.name||"مشروع إنطلاقة"}</b><p>بلك {r.plots?.block_no||"—"} · قطعة {r.plots?.plot_code||"—"} · {r.plots?.area_m2||"—"} م²</p><p>تاريخ الطلب: {new Date(r.created_at).toLocaleDateString("ar-YE")}</p><span className="status">{({pending_review:"بانتظار مراجعة الشركة",approved:"تم اعتماد الحجز",rejected:"تم رفض الطلب",cancelled:"ملغي",converted:"تم استكمال التملك"} as Record<string,string>)[r.status]||r.status}</span></article>)}</div>}</>}
          {customerTab==="installments"&&<><h3>كشف مواعيد سداد الأقساط</h3>{myInstallments.length===0?<div className="empty">لم تصدر إدارة الشركة جدول أقساط لحسابك حتى الآن. سيظهر هنا تاريخ الاستحقاق والمبلغ وحالة كل قسط بعد إدخال الجدول واعتماده.</div>:<div className="request-list">{myInstallments.map(i=><article className="request" key={i.id}><p><b>{i.installment_type==="down_payment"?"الدفعة الأولى":`القسط الشهري رقم ${i.installment_no||"—"} من 100`}</b></p><p>موعد السداد: <b>{new Date(i.due_date+"T00:00:00").toLocaleDateString("ar-YE")}</b></p><p>المبلغ: <b>{money(Number(i.amount_yer))}</b></p>{i.status==="paid"&&i.paid_at&&<p>تاريخ السداد: {new Date(i.paid_at).toLocaleDateString("ar-YE")}</p>}<span className="status">{({due:"مستحق",partially_paid:"مسدد جزئياً",paid:"مسدد",overdue:"متأخر"} as Record<string,string>)[i.status]||i.status}</span></article>)}</div>}</>}
          {customerTab==="assets"&&<><h3>أصولي والقطع المحجوزة</h3>{myReservations.filter(r=>["approved","converted"].includes(r.status)).length===0?<div className="empty">لا توجد قطع معتمدة أو مملوكة مسجلة باسمك حتى الآن. الطلبات قيد المراجعة تظهر في متابعة الطلبات وليست أصولاً معتمدة.</div>:<div className="request-list">{myReservations.filter(r=>["approved","converted"].includes(r.status)).map(r=><article className="request" key={r.id}><b>{r.plots?.projects?.name||"مشروع إنطلاقة"}</b><p>بلك {r.plots?.block_no||"—"} · قطعة {r.plots?.plot_code||"—"}</p><p>المساحة: {r.plots?.area_m2||"—"} م² · الشارع: {r.plots?.street_width_m||"—"} م</p><p>قيمة القطعة: {money(Number(r.plots?.price_yer||0))}</p><span className="status">{r.status==="converted"?"تم استكمال التملك":"حجز معتمد"}</span></article>)}</div>}</>}
          <button className="back" onClick={()=>{void refreshCustomerReservations();void refreshCustomerInstallments();}}>تحديث بيانات حسابي</button>
        </section>}
        <div className="steps">{["بيانات العميل","اختيار المشروع","اختيار القطعة","إجراءات الحجز","تأكيد الطلب"].map((s,i)=><div key={s} className={step===i?"step active":step>i?"step done":"step"}><b>{i+1}</b><span>{s}</span></div>)}</div>
        {step===0&&<section className="form-card" id="booking-start"><div className="section-kicker">ابدأ رحلتك</div><h2>بيانات العميل</h2><p className="sub">أدخل بياناتك للانتقال إلى المشاريع ومتابعة طلبات الحجز.</p><div className="form-grid"><label>الاسم الكامل<input value={name} onChange={e=>setName(e.target.value)} placeholder="مثال: محمد أحمد"/></label><label>رقم الهاتف<input value={phone} onChange={e=>setPhone(e.target.value)} inputMode="tel" placeholder="رقم تجريبي"/></label><label>المدينة<select value={city} onChange={e=>setCity(e.target.value)}><option>الحديدة</option><option>صنعاء</option><option>تعز</option><option>إب</option><option>أخرى</option></select></label></div><button className="primary" disabled={!name.trim()||!phone.trim()} onClick={()=>setStep(1)}>متابعة إلى المشاريع <span>←</span></button></section>}
        {step===1&&<section className="form-card"><div className="section-kicker">المشاريع المتاحة</div><h2>اختر المشروع العقاري</h2>{publicProjectsLoading?<div className="empty">جارٍ تحميل المشاريع...</div>:publicProjects.length===0?<div className="empty">لا توجد مشاريع منشورة حالياً. ستظهر المشاريع بعد إضافتها واعتمادها من إدارة الشركة.</div>:<div className="project-list">{publicProjects.map(p=><article className="project-card" key={p.id}><div className="project-info"><span className="status">{p.city}</span><h3>{p.name}</h3><p>{p.description||"تفاصيل المشروع متاحة من إدارة الشركة."}</p>{planUrl&&<a className="back" href={planUrl} target="_blank" rel="noopener noreferrer" download="مخطط-مشروع-الارتقاء.pdf">تنزيل مخطط المشروع PDF</a>}<button className="primary" onClick={async()=>{setProject(p.name);setSelectedProjectId(p.id);await loadProjectPlots(p.id);setStep(2);}}>عرض القطع المتاحة ←</button></div></article>)}</div>}<button className="back" onClick={()=>setStep(0)}>رجوع</button></section>}
        {step===2&&<section className="form-card"><div className="section-kicker">مشروع الارتقاء العقاري - الحديدة</div><h2>اختر قطعة الأرض</h2><p className="sub">هذه قائمة القطع المسجلة فعلياً في قاعدة بيانات المشروع، وتتحدث حالاتها من النظام مباشرة.</p><div className="plot-legend"><span><i className="available-dot"/> متاحة</span><span><i className="reserved-dot"/> غير متاحة</span></div>{plots.length===0?<div className="empty"><strong>لا توجد قطع مسجلة لهذا المشروع حتى الآن</strong><p>ستظهر القطع بعد إدخال كشف الحصر المعتمد وربطه بالمشروع.</p><p>للاستفسار عن قطعة محددة، يرجى التواصل مع إدارة مجموعة إنطلاقة.</p></div>:<div className="plot-grid">{plots.map(p=><button key={p.id} disabled={p.status!=="متاحة"} className={"plot "+(p.status==="متاحة"?"":"reserved")+(selected?.id===p.id?" chosen":"")} onClick={()=>setSelected(p)}><small>بلك {p.block}</small><strong>قطعة {p.id}</strong><b>{p.area} م²</b><span>{p.status==="متاحة"?"متاحة":p.status==="مباعة"?"مباعة":"محجوزة"}</span></button>)}</div>}{selected&&<div className="selected-summary"><b>القطعة المختارة: {selected.id} – بلك {selected.block}</b><div className="price-row"><span>السعر الإجمالي</span><strong>{money(selected.price)}</strong></div><div className="price-row"><span>الدفعة الأولى</span><strong>{money(selected.first)}</strong></div><div className="price-row"><span>القسط الشهري</span><strong>{money(selected.monthly)}</strong></div><button className="primary" onClick={()=>setStep(3)}>متابعة إجراءات الحجز</button></div>}<button className="back" onClick={()=>setStep(1)}>رجوع للمشاريع</button></section>}
        {step===3&&selected&&<section className="form-card"><div className="section-kicker">القطعة {selected.id} · بلك {selected.block}</div><h2>تأكيد طلب حجز القطعة</h2><div className="contract"><h3>بيانات اتفاق تمليك قطعة أرض</h3><p><b>الطرف الأول:</b> مجموعة إنطلاقة للاستثمار العقاري والخدمات العامة، ويمثلها المدير العام/ هائل يحيى عبدالله القاعدي، وفق بيانات العقد المرفق.</p><p><b>الطرف الثاني:</b> {name||"العميل"} · الهاتف: {phone||"—"} · المدينة: {city}</p><p><b>المشروع وموقعه:</b> مشروع الارتقاء العقاري بالحديدة، شرق شارع جيزان – جهة جميش – منطقة المريخ.</p><p><b>بيانات القطعة:</b> بلك {selected.block} · قطعة {selected.id} · المساحة {selected.area} م² · شارع {selected.street} م.</p><p><b>القيمة المالية:</b> إجمالي الثمن {money(selected.price)} · الدفعة الأولى {money(selected.first)} · القسط الشهري {money(selected.monthly)}.</p><h3>ملخص الشروط الواردة في العقد</h3><ol><li>ضمان الطرف الأول للدرك الشرعي فيما اختل أو بطل أو انتكل، وفق نص العقد.</li><li>بيع قطعة الأرض للطرف الثاني وفق الجدول والكيفية المحددين في العقد.</li><li>توريد الأقساط إلى مقر الشركة أو فروعها أو عبر الحوالات باسم الطرف الأول، والاحتفاظ بسند رسمي، والالتزام بمواعيد السداد.</li><li>عند الانسحاب، تتم التسوية وفق أحكام العقد، بما فيها الخصم المنصوص عليه فيه.</li><li>تحديد الأرض وتسليمها وفق المساحة والمسافات والتفاصيل في كرت التمليك والمخطط الهندسي.</li><li>عند سداد كامل الثمن، يتحمل الطرف الثاني تكاليف تحرير البصيرة النهائية والرسوم الرسمية المقررة وفق العقد.</li><li>تكون المطالبات والرسوم والالتزامات وفق ما نص عليه العقد.</li><li>تستكمل إجراءات البصيرة والبيع النهائي والتصرف في الأرض وفق أحكام العقد بعد استيفاء الالتزامات.</li></ol><div className="notice">هذا ملخص إلكتروني للبنود المستخرجة من صورة العقد، ولا يحل محل قراءة العقد الكامل وتوقيعه. عند الاختلاف يُرجع إلى النسخة الورقية المعتمدة الموقعة من الطرفين.</div><label className="agree"><input type="checkbox" checked={accepted} onChange={e=>setAccepted(e.target.checked)}/> أقر بأنني اطلعت على بيانات القطعة والقيمة والشروط أعلاه، وقرأت عقد التمليك، وأوافق على إرسال طلب الحجز وفق هذه البيانات، مع علمي أن الطلب لا يُعد عقداً نهائياً ولا إثبات سداد، وأن التعاقد النهائي يكون بتوقيع العقد المعتمد.</label></div><div className="form-grid"><label>صورة البطاقة الشخصية أو الجواز (اختياري حالياً)<input type="file" accept="image/*,.pdf" onChange={e=>setIdFile(e.target.files?.[0]||null)}/>{idFile&&<small className="file-name">تم اختيار: {idFile.name}</small>}</label><label>صورة سند إيداع الدفعة الأولى (اختياري حالياً)<input type="file" accept="image/*,.pdf" onChange={e=>setReceiptFile(e.target.files?.[0]||null)}/>{receiptFile&&<small className="file-name">تم اختيار: {receiptFile.name}</small>}</label></div><div className="bank-box"><b>بيانات الإيداع البنكي</b><p>لا توجد بيانات حساب بنكي موثقة داخل التطبيق حتى الآن.</p><strong>لا تحوّل أي مبلغ إلا بعد التواصل مع الشركة والتأكد من بيانات الحساب.</strong></div><button className="primary" disabled={!accepted||cloudLoading} onClick={submit}>إرسال طلب الحجز</button><button className="back" onClick={()=>setStep(2)}>رجوع لاختيار القطعة</button></section>}
        {step===4&&<section className="form-card success-card"><div className="success-mark">✓</div><div className="section-kicker">تم إرسال الطلب</div><h2>استلمنا طلب الحجز</h2><p>رقم الطلب: <b>{lastId}</b></p><p>حالة الطلب: <b>بانتظار مراجعة الشركة</b></p><p>تم تسجيل طلبك في قاعدة بيانات الشركة، وأصبحت القطعة محجوزة مؤقتاً لحين مراجعة الطلب.</p><div className="notice">رقم الطلب محفوظ في النظام. الطلب بانتظار مراجعة الشركة ولا يُعد عقد تمليك أو إيصال سداد.</div><button className="primary" onClick={()=>{setStep(0);setSelected(null);setAccepted(false);setIdFile(null);setReceiptFile(null);setName("");setPhone("");}}>بدء تجربة جديدة</button></section>}
        <div className="test-notice">طلب الحجز إلكتروني وقيد المراجعة، ولا يُعد عقد تمليك أو إيصال سداد.</div>
        {!signedIn&&<section className="form-card auth-form" id="login-bottom">
          <div className="section-kicker">تسجيل الدخول من أسفل الصفحة</div>
          <h2>{authMode==="customer"?(authAction==="register"?"إنشاء حساب عميل":"دخول العميل"):"دخول إدارة الشركة والموظفين"}</h2>
          <p className="sub">يمكنك استعراض المشروع وخطوات التملك دون تسجيل، ويلزم الدخول لحساب العميل لإرسال طلب الحجز ومتابعته.</p>
          <div className="auth-choices compact">
            <button type="button" className={authMode==="customer"?"auth-choice selected":"auth-choice"} onClick={()=>{setAuthMode("customer");setAuthError("");setAuthAction("login");}}><strong>بوابة العميل</strong><small>الحجز ومتابعة الطلبات</small></button>
            <button type="button" className={authMode==="admin"?"auth-choice selected":"auth-choice"} onClick={()=>{setAuthMode("admin");setAuthError("");setAuthAction("login");}}><strong>إدارة الشركة</strong><small>دخول الموظفين والمالك</small></button>
          </div>
          {authMode==="customer"&&authAction==="register"&&<><label>الاسم الكامل<input value={registerName} onChange={e=>setRegisterName(e.target.value)} placeholder="الاسم الكامل"/></label><label>المدينة<select value={registerCity} onChange={e=>setRegisterCity(e.target.value)}><option>الحديدة</option><option>صنعاء</option><option>تعز</option><option>إب</option><option>أخرى</option></select></label></>}
          <label>{authMode==="customer"?"رقم الهاتف":"البريد الإلكتروني"}<input type={authMode==="customer"?"tel":"email"} autoComplete="username" inputMode={authMode==="customer"?"tel":"email"} value={authEmail} onChange={e=>setAuthEmail(e.target.value)} placeholder={authMode==="customer"?"7xxxxxxxx (9 أرقام دون مفتاح الدولة)":"name@example.com"}/></label>
          <label>كلمة المرور<input type="password" autoComplete="current-password" value={authPassword} onChange={e=>setAuthPassword(e.target.value)} placeholder="أدخل كلمة المرور"/></label>
          
          {authError&&<div className="auth-error" role="alert">{authError}</div>}
          <button className="primary auth-submit" disabled={authBusy||!authEmail.trim()||!authPassword||(authAction==="register"&&!registerName.trim())} onClick={authMode==="customer"&&authAction==="register"?registerCustomer:signIn}>{authBusy?"جارٍ التنفيذ...":(authMode==="customer"&&authAction==="register"?"إنشاء حساب العميل":"تسجيل الدخول")}</button>
          {authMode==="customer"&&<button type="button" className="back" onClick={()=>{setAuthAction(authAction==="login"?"register":"login");setAuthError("");}}>{authAction==="login"?"ليس لديك حساب؟ إنشاء حساب جديد":"لديك حساب؟ تسجيل الدخول"}</button>}
          <p className="auth-help">لا يمكن إنشاء حساب إداري من هذه الواجهة. حسابات الموظفين ينشئها مالك النظام.</p>
        </section>}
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
              ["customers","بيانات العملاء","أسماء العملاء ووسائل التواصل وطلبات كل عميل"],
              ["contracts","العقود والمستندات","عقود التمليك والوثائق"],
              ["finance","النظام المالي","الأقساط والإيصالات والقيود والتقارير"],
              ["employees","الموظفون والصلاحيات","إنشاء الحسابات وتحديد الأدوار"],
              ["media","معرض المشروع العام","رفع صور وفيديوهات مشروع الارتقاء"]
            ].map(([key,title,desc])=><button key={key} className="project-card" onClick={()=>setAdminSection(key)} style={{textAlign:"right",width:"100%",cursor:"pointer",border:adminSection===key?"2px solid #b99b55":undefined}}><div className="project-info"><h3>{title}</h3><p>{desc}</p></div></button>)}
          </div>
          {adminSection!=="employees"&&adminSection!=="media"&&<div className="notice"><strong>{({overview:"نظرة عامة",projects:"المشاريع والمخططات",plots:"إدارة قطع الأراضي",reservations:"الحجوزات والعملاء",contracts:"العقود والمستندات",finance:"النظام المالي"} as Record<string,string>)[adminSection]}</strong><p>اختر القسم لعرض البيانات المسموح بها حسب صلاحيات حسابك.</p></div>}
          {adminSection==="customers"&&<section className="form-card"><h3>سجل بيانات العملاء</h3><p className="sub">بيانات العملاء المرتبطة بطلبات الحجز.</p>{adminReservations.length===0?<p>لا توجد بيانات عملاء حتى الآن.</p>:adminReservations.map(r=><article className="request" key={r.id}><b>{r.customer_accounts?.full_name||"عميل"}</b><p>الهاتف: {r.customer_accounts?.phone||"—"} · البريد: {r.customer_accounts?.email||"—"}</p><p>المشروع: {r.plots?.projects?.name||"مشروع الارتقاء"} · البلك {r.plots?.block_no||"—"} · القطعة {r.plots?.plot_code||"—"}</p><span className="status">{r.status}</span></article>)}</section>}
          {adminSection==="finance"&&<section className="form-card"><h3>البيانات المالية</h3><button className="back" onClick={refreshFinanceData}>تحميل / تحديث البيانات المالية</button>{financeLoading?<p>جارٍ تحميل البيانات...</p>:<><div className="admin-stats"><div><b>{money(financeSchedules.filter(x=>x.status==="paid").reduce((n,x)=>n+Number(x.amount_yer),0))}</b><span>أقساط مسجلة كمسددة</span></div><div><b>{money(financeSchedules.filter(x=>x.status!=="paid").reduce((n,x)=>n+Number(x.amount_yer),0))}</b><span>أقساط غير مسددة</span></div><div><b>{money(financeReceipts.filter(x=>x.status==="approved").reduce((n,x)=>n+Number(x.amount_yer),0))}</b><span>سندات قبض معتمدة</span></div></div><h4>سندات القبض</h4>{financeReceipts.length===0?<p>لا توجد سندات قبض.</p>:financeReceipts.map(x=><article className="request" key={x.id}><b>{x.customer_accounts?.full_name||"عميل"}</b><p>{money(Number(x.amount_yer))} · {x.payment_date} · {x.status}</p></article>)}<h4>الأقساط</h4>{financeSchedules.slice(0,100).map(x=><article className="request" key={x.id}><b>{x.reservations?.customer_accounts?.full_name||"عميل"}</b><p>{x.installment_type==="down_payment"?"الدفعة الأولى":("القسط "+(x.installment_no||""))} · {money(Number(x.amount_yer))} · {x.due_date} · {x.status}</p></article>)}</>}</section>}
        </section>{adminSection==="media"&&<><section className="form-card"><div className="section-kicker">معرض المشروع العام</div><h2>إضافة صور ومقاطع فيديو للمشروع</h2><p className="sub">الملفات التي ترفعها هنا تظهر لجميع زوار التطبيق دون الحاجة إلى تسجيل الدخول.</p><label>اختيار صور أو فيديوهات<input type="file" accept="image/jpeg,image/png,image/webp,video/mp4,video/webm,video/quicktime" multiple onChange={e=>setMediaFiles(Array.from(e.target.files||[]))}/></label>{mediaFiles.length>0&&<p className="file-name">تم اختيار {mediaFiles.length} ملف</p>}<button className="primary" disabled={!mediaFiles.length||mediaBusy} onClick={uploadProjectMedia}>{mediaBusy?"جارٍ رفع الملفات...":"نشر الصور ومقاطع الفيديو"}</button>{mediaMessage&&<div className="notice">{mediaMessage}</div>}<h3>الملفات المنشورة حالياً</h3>{projectMedia.length===0?<p className="empty">لم يتم رفع ملفات بعد.</p>:<div className="request-list">{projectMedia.map(file=><article className="request" key={file.name}><b>{file.name}</b><span>{file.type.startsWith("video/")?"فيديو":"صورة"}</span></article>)}</div>}</section><section className="form-card"><div className="section-kicker">ملفات المشروع</div><h2>رفع مخطط المشروع PDF</h2><p className="sub">ارفع النسخة المعتمدة من مخطط تقسيمات مشروع الارتقاء، وسيظهر رابط تنزيله للعملاء في بوابة المشروع.</p><label>ملف المخطط (PDF)<input type="file" accept="application/pdf,.pdf" onChange={e=>setPlanFile(e.target.files?.[0]||null)}/></label>{planFile&&<p className="file-name">الملف المحدد: {planFile.name}</p>}<button className="primary" disabled={!planFile||planBusy} onClick={uploadProjectPlan}>{planBusy?"جارٍ رفع المخطط...":"رفع مخطط المشروع"}</button>{planMessage&&<div className="notice">{planMessage}</div>}{planUrl&&<a className="back" href={planUrl} target="_blank" rel="noopener noreferrer">فتح نسخة المخطط الحالية</a>}</section></>}{adminSection==="employees"&&<section className="form-card"><div className="section-kicker">صلاحيات المالك</div><h2>إدارة الموظفين والحسابات</h2><p className="sub">إنشاء حساب موظف وتعيين دوره. لا يمكن إنشاء حساب مالك آخر من هذه الشاشة.</p><div className="form-grid"><label>اسم الموظف<input value={employeeName} onChange={e=>setEmployeeName(e.target.value)} placeholder="الاسم الكامل"/></label><label>البريد الإلكتروني<input type="email" value={employeeEmail} onChange={e=>setEmployeeEmail(e.target.value)} placeholder="employee@example.com"/></label><label>الدور الوظيفي<select value={employeeRole} onChange={e=>setEmployeeRole(e.target.value)}><option value="general_manager">المدير العام</option><option value="finance_manager">المدير المالي</option><option value="accountant">المحاسب</option><option value="sales">المبيعات</option><option value="customer_service">خدمة العملاء</option></select></label><label>كلمة مرور مؤقتة<input type="password" value={employeePassword} onChange={e=>setEmployeePassword(e.target.value)} placeholder="10 أحرف على الأقل"/></label></div><button className="primary" disabled={employeeBusy||!employeeName.trim()||!employeeEmail.trim()||employeePassword.length<10} onClick={async()=>{setEmployeeBusy(true);setEmployeeMessage("");try{if(!supabase)throw new Error("اتصال قاعدة البيانات غير متاح");const {data,error}=await supabase.functions.invoke("manage-employee",{body:{full_name:employeeName,email:employeeEmail,password:employeePassword,role:employeeRole}});if(error)throw error;if(data?.error)throw new Error(data.error);setEmployeeMessage("تم إنشاء حساب الموظف بنجاح. البريد: "+data.email);setEmployeeName("");setEmployeeEmail("");setEmployeePassword("");}catch(e){setEmployeeMessage(e instanceof Error?e.message:"تعذر إنشاء الحساب");}finally{setEmployeeBusy(false);}}}>{employeeBusy?"جارٍ إنشاء الحساب...":"إنشاء حساب الموظف"}</button>{employeeMessage&&<div className="notice">{employeeMessage}</div>}<div className="notice">المالك وحده يستطيع إنشاء حسابات الموظفين. تعيين الأدوار يتم من الخادم، وليس من واجهة المتصفح.</div></section>}{adminSection==="reservations"&&<section className="form-card"><div className="section-kicker">لوحة متابعة سحابية</div><h2>طلبات الحجز الواردة</h2><p className="sub">الطلبات المسجلة في قاعدة البيانات المشتركة. يستطيع فريق المبيعات وخدمة العملاء مراجعة الطلبات المعلقة.</p><div className="admin-stats"><div><b>{adminReservations.length}</b><span>إجمالي الطلبات</span></div><div><b>{adminReservations.filter(r=>r.status==="pending_review").length}</b><span>بانتظار المراجعة</span></div><div><b>{adminReservations.filter(r=>r.status==="approved").length}</b><span>حجوزات معتمدة</span></div></div>{adminReservationsLoading?<div className="empty">جارٍ تحميل الطلبات...</div>:adminReservations.length===0?<div className="empty">لا توجد طلبات حجز مسجلة حالياً.</div>:<div className="request-list">{adminReservations.map(r=><article className="request" key={r.id}><div><b>{r.customer_accounts?.full_name||"عميل"}</b><span>{r.customer_accounts?.phone||r.customer_accounts?.email||""}</span></div><p>{r.plots?.projects?.name||"مشروع الارتقاء العقاري"}</p><p>قطعة {r.plots?.plot_code||"—"} · بلك {r.plots?.block_no||"—"} · {r.plots?.area_m2||"—"} م²</p><p>السعر: {r.plots?.price_yer?money(Number(r.plots.price_yer)):"—"}</p><span className="status">{r.status==="pending_review"?"بانتظار المراجعة":r.status==="approved"?"معتمد":r.status==="rejected"?"مرفوض":r.status}</span>{r.status==="pending_review"&&<div className="form-grid"><button className="primary" disabled={cloudLoading} onClick={()=>reviewReservation(r.id,"approved")}>اعتماد الحجز</button><button className="danger" disabled={cloudLoading} onClick={()=>reviewReservation(r.id,"rejected")}>رفض الطلب</button></div>}{["pending_review","approved"].includes(r.status)&&["owner","general_manager"].includes(signedRole)&&<button className="danger" disabled={cloudLoading} onClick={()=>cancelReservation(r.id)}>إلغاء الحجز وإعادة القطعة للمتاح</button>}</article>)}</div>}<button className="back" onClick={refreshAdminReservations}>تحديث الطلبات</button><div className="notice">تعتمد مراجعة الطلبات على صلاحيات الحساب وترحيل قاعدة البيانات رقم 005.</div></section>}</>:<section className="form-card"><div className="section-kicker">بوابة الموظف</div><h2>مرحباً {signedName}</h2><p className="sub">الدور الوظيفي: {({general_manager:"المدير العام",finance_manager:"المدير المالي",accountant:"المحاسب",sales:"المبيعات",customer_service:"خدمة العملاء"} as Record<string,string>)[signedRole]||signedRole}</p><p>تظهر لك الأقسام المرتبطة بدورك فقط. بعض وحدات العمل قيد الربط والاختبار.</p><div className="project-list">{(signedRole==="general_manager"?["إدارة المشاريع","إدارة الأراضي","الحجوزات والعملاء","الموظفون والتقارير"]:signedRole==="finance_manager"?["الحسابات المالية","الأقساط والإيصالات","التقارير المالية"]:signedRole==="accountant"?["القيود المحاسبية","سندات القبض","جداول الأقساط"]:signedRole==="sales"?["المشاريع والأراضي","العملاء","طلبات الحجز"]:["ملفات العملاء","متابعة طلبات العملاء","المستندات"]).map(item=><article className="project-card" key={item}><div className="project-info"><h3>{item}</h3><p>قسم مخصص لصلاحيات حسابك — قيد استكمال الربط التشغيلي</p></div></article>)}</div><div className="notice">لن تظهر لك بيانات أو أدوات خارج صلاحيات دورك.</div></section>}
    </div>
    <footer className="portal-footer">INTILAQA CRM · مجموعة إنطلاقة للاستثمار العقاري · نموذج تجريبي 0.2</footer>
  </main>;
}
