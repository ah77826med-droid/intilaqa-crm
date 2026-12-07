import { serve } from "https://deno.land/std@0.224.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const cors = { "Access-Control-Allow-Origin":"*", "Access-Control-Allow-Headers":"authorization, x-client-info, apikey, content-type", "Access-Control-Allow-Methods":"POST, OPTIONS" };
serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const json = (body: unknown, status=200) => new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type":"application/json" } });
  try {
    const url = Deno.env.get("SUPABASE_URL")!;
    const anon = Deno.env.get("SUPABASE_ANON_KEY")!;
    const service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const auth = req.headers.get("Authorization") || "";
    const caller = createClient(url, anon, { global: { headers: { Authorization: auth } } });
    const { data: { user }, error: userError } = await caller.auth.getUser();
    if (userError || !user) return json({ error:"غير مصرح" },401);
    const admin = createClient(url, service);
    const { data: owner } = await admin.from("profiles").select("role,active").eq("id",user.id).single();
    if (!owner?.active || owner.role !== "owner") return json({ error:"هذه العملية متاحة للمالك فقط" },403);
    const body = await req.json();
    const full_name = String(body.full_name || "").trim();
    const phoneRaw = String(body.phone || "").replace(/[\\s()-]/g,"");
    const phone = phoneRaw.startsWith("+") ? phoneRaw : (phoneRaw.startsWith("967") ? "+"+phoneRaw : "+967"+phoneRaw.replace(/^0/,""));
    const password = String(body.password || "");
    const role = String(body.role || "");
    const allowed = ["general_manager","finance_manager","accountant","sales","customer_service"];
    if (!full_name || !/^\\+9677\\d{8}$/.test(phone) || password.length < 10 || !allowed.includes(role))
      return json({ error:"تحقق من الاسم ورقم الهاتف اليمني وكلمة المرور (10 أحرف على الأقل) والدور الوظيفي" },400);
    const { data, error } = await admin.auth.admin.createUser({ phone, password, phone_confirm:true, user_metadata:{ full_name } });
    if (error) return json({ error:error.message },400);
    const { error: profileError } = await admin.from("profiles").update({ full_name, phone, role, active:true }).eq("id",data.user.id);
    if (profileError) {
      await admin.auth.admin.deleteUser(data.user.id);
      return json({ error:"تعذر إعداد صلاحيات الحساب: "+profileError.message },500);
    }
    return json({ success:true, user_id:data.user.id, phone, role });
  } catch (e) { return json({ error:e instanceof Error ? e.message : "خطأ غير متوقع" },500); }
});
