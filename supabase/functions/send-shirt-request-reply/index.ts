import { createClient } from 'npm:@supabase/supabase-js@2';
import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';
import { z } from 'npm:zod@3';
import { replyDeliveryDecision, shirtReplyText, type Availability } from '../_shared/shirtReply.ts';
const schema=z.object({id:z.string().uuid()}).strict();
const json=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers:{...corsHeaders,'Content-Type':'application/json'}});
Deno.serve(async req=>{
 if(req.method==='OPTIONS')return new Response('ok',{headers:corsHeaders});
 if(req.method!=='POST')return json({error:'Method not allowed'},405);
 try {
  const authorization=req.headers.get('Authorization');
  if(!authorization?.startsWith('Bearer '))return json({error:'Sign in as an administrator.'},401);
  const url=Deno.env.get('SUPABASE_URL')!;
  const caller=createClient(url,Deno.env.get('SUPABASE_ANON_KEY')!,{global:{headers:{Authorization:authorization}},auth:{persistSession:false}});
  const {data:{user},error:authError}=await caller.auth.getUser();
  if(authError||!user)return json({error:'Sign in as an administrator.'},401);
  const {data:role,error:roleError}=await caller.from('user_roles').select('id').eq('user_id',user.id).eq('role','admin').maybeSingle();
  if(roleError||!role)return json({error:'Administrator access required.'},403);
  const parsed=schema.safeParse(await req.json().catch(()=>null));
  if(!parsed.success)return json({error:'Invalid request.',fields:parsed.error.flatten()},400);
  const apiKey=Deno.env.get('LOVABLE_API_KEY'),outlookKey=Deno.env.get('MICROSOFT_OUTLOOK_API_KEY');
  if(!apiKey||!outlookKey)return json({error:'Outlook is not connected. Use Open reply email instead.'},503);
  const admin=createClient(url,Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,{auth:{persistSession:false}});
  const {data:row,error}=await admin.from('shirt_requests').select('id,email,shirt_name,availability,admin_reply,reply_email_key,reply_email_state').eq('id',parsed.data.id).maybeSingle();
  if(error)throw error;
  if(!row)return json({error:'Shirt request not found.'},404);
  if(row.availability==='pending')return json({error:'Save whether you can supply this shirt before sending.'},400);
  const content=shirtReplyText(row.shirt_name,row.availability as Availability,row.admin_reply);
  const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(`${row.email}\n${content}`));
  const key=Array.from(new Uint8Array(bytes),n=>n.toString(16).padStart(2,'0')).join('');
  const decision=replyDeliveryDecision(row.reply_email_state,row.reply_email_key,key);
  if(decision==='already_sent')return json({ok:true,alreadySent:true});
  if(decision==='blocked')return json({error:'This reply is being sent or its delivery is uncertain. Check Outlook Sent Items before sending another email.'},409);
  // Atomic row claim prevents parallel clicks and retries from sending the same reply twice.
  const {data:claimed,error:claimError}=await admin.from('shirt_requests').update({reply_email_key:key,reply_email_state:'sending'}).eq('id',row.id).neq('reply_email_key',key).not('reply_email_state','in','(sending,unknown)').eq('availability',row.availability).eq('admin_reply',row.admin_reply).select('id').maybeSingle();
  if(claimError)throw claimError;
  if(!claimed)return json({error:'The reply changed or is already being sent. Refresh requests before trying again.'},409);
  let response:Response;
  try {
   response=await fetch('https://connector-gateway.lovable.dev/microsoft_outlook/me/sendMail',{
    method:'POST',headers:{Authorization:`Bearer ${apiKey}`,'X-Connection-Api-Key':outlookKey,'Content-Type':'application/json'},
    body:JSON.stringify({message:{subject:`Your shirt request: ${row.shirt_name}`,body:{contentType:'Text',content},toRecipients:[{emailAddress:{address:row.email}}]},saveToSentItems:true}),signal:AbortSignal.timeout(20000),
   });
  } catch {
   await admin.from('shirt_requests').update({reply_email_state:'unknown'}).eq('id',row.id).eq('reply_email_key',key);
   return json({error:'Outlook delivery could not be confirmed. Check Sent Items before sending again.'},502);
  }
  if(!response.ok){
   const details=await response.text();
   console.error('Outlook reply failed',response.status,details);
   // Provider 5xx errors may occur after acceptance, so do not silently retry them.
   await admin.from('shirt_requests').update(response.status>=500?{reply_email_state:'unknown'}:{reply_email_state:'idle',reply_email_key:''}).eq('id',row.id).eq('reply_email_key',key);
   return json({error:'Outlook could not confirm this reply. Check Sent Items or use Open reply email.',status:response.status,details},response.status);
  }
  const {error:saveError}=await admin.from('shirt_requests').update({reply_email_state:'sent',reply_email_sent_at:new Date().toISOString()}).eq('id',row.id).eq('reply_email_key',key);
  if(saveError)return json({ok:true,warning:'Outlook accepted the reply, but the sent status could not be saved. Check Sent Items before sending again.'});
  return json({ok:true});
 }catch{return json({error:'Could not send the reply. Refresh requests and try again.'},500);}
});
