import { useRef, useState } from 'react';
import { FunctionsHttpError } from '@supabase/supabase-js';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { shirtReplyMailto, type Availability } from '@/lib/shirtReply';
import type { Database } from '@/integrations/supabase/types';
type Request = Database['public']['Tables']['shirt_requests']['Row'];
export default function ShirtRequestReply({request}:{request:Request}) {
  const [availability,setAvailability]=useState<Availability>(request.availability as Availability);
  const [reply,setReply]=useState(request.admin_reply);
  const [error,setError]=useState('');
  const client=useQueryClient();
  const sendingLock=useRef(false);
  const [sending,setSending]=useState(false);
  const [notice,setNotice]=useState('');
  async function sendDirect() {
    if(sendingLock.current || dirty || availability==='pending')return;
    if(!window.confirm(`Send this saved reply to ${request.email} via Outlook?`))return;
    sendingLock.current=true;setSending(true);setError('');setNotice('');
    try {
      const {data,error}=await supabase.functions.invoke('send-shirt-request-reply',{body:{id:request.id}});
      if(error){
        let message=error.message;
        if(error instanceof FunctionsHttpError){const details=await error.context.json().catch(()=>null);message=details?.error ?? message;}
        throw new Error(message);
      }
      setNotice(data?.warning ?? (data?.alreadySent?'This reply was already accepted by Outlook.':'Outlook accepted your reply.'));
      await client.invalidateQueries({queryKey:['admin-shirt-requests']});
    } catch(error){setError(error instanceof Error?error.message:'Could not send via Outlook.');}
    finally {sendingLock.current=false;setSending(false);}
  }
  const dirty=availability!==request.availability || reply!==request.admin_reply;
  const save=useMutation({mutationFn:async()=>{
    const {data,error}=await supabase.from('shirt_requests').update({availability,admin_reply:reply.trim(),replied_at:new Date().toISOString()}).eq('id',request.id).select('id').single();
    if(error||!data) throw error ?? new Error('Request not found');
  },onSuccess:()=>{setError('');client.invalidateQueries({queryKey:['admin-shirt-requests']});},onError:()=>setError('Could not save the response. Please try again.')});
  return <div className="mt-4 space-y-3 border-t border-border pt-4">
    <div><Label htmlFor={`availability-${request.id}`}>Shirt availability</Label><Select value={availability} onValueChange={v=>setAvailability(v as Availability)}><SelectTrigger id={`availability-${request.id}`}><SelectValue/></SelectTrigger><SelectContent><SelectItem value="pending">Not checked yet</SelectItem><SelectItem value="available">I can supply this shirt</SelectItem><SelectItem value="unavailable">I cannot supply this shirt</SelectItem></SelectContent></Select></div>
    <div><Label htmlFor={`reply-${request.id}`}>Reply to customer</Label><Textarea id={`reply-${request.id}`} rows={3} maxLength={2000} value={reply} onChange={e=>setReply(e.target.value)} placeholder="Add sizes, delivery details or an alternative…"/></div>
    {error&&<p role="alert" className="text-sm text-destructive">{error}</p>}
    <div className="flex flex-wrap gap-2"><Button size="sm" disabled={save.isPending||sending||!dirty} onClick={()=>save.mutate()}>{save.isPending?'Saving…':'Save response'}</Button><Button size="sm" variant="outline" asChild disabled={dirty||availability==='pending'}><a href={!dirty&&availability!=='pending'?shirtReplyMailto(request.email,request.shirt_name,availability,reply):undefined} aria-disabled={dirty||availability==='pending'} onClick={e=>{if(dirty||availability==='pending')e.preventDefault();}}>Open reply email</a></Button><Button size="sm" disabled={dirty||availability==='pending'||sending||save.isPending} onClick={sendDirect}>{sending?'Sending…':'Send via Outlook'}</Button></div>
    {notice&&<p role="status" className="text-sm text-primary">{notice}</p>}
    <p className="text-xs text-muted-foreground">Save availability first. Open reply email lets you check and send the message yourself. Send via Outlook sends your saved reply directly.</p>
    {request.replied_at&&<p className="text-xs text-muted-foreground">Response saved {new Date(request.replied_at).toLocaleString('en-GB')}.</p>}
    {request.reply_email_sent_at&&<p className="text-xs text-muted-foreground">Last accepted by Outlook: {new Date(request.reply_email_sent_at).toLocaleString('en-GB')}</p>}
  </div>;
}
