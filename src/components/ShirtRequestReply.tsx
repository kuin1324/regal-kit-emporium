import { useState } from 'react';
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
  const dirty=availability!==request.availability || reply!==request.admin_reply;
  const save=useMutation({mutationFn:async()=>{
    const {data,error}=await supabase.from('shirt_requests').update({availability,admin_reply:reply.trim(),replied_at:new Date().toISOString()}).eq('id',request.id).select('id').single();
    if(error||!data) throw error ?? new Error('Request not found');
  },onSuccess:()=>{setError('');client.invalidateQueries({queryKey:['admin-shirt-requests']});},onError:()=>setError('Could not save the response. Please try again.')});
  return <div className="mt-4 space-y-3 border-t border-border pt-4">
    <div><Label htmlFor={`availability-${request.id}`}>Shirt availability</Label><Select value={availability} onValueChange={v=>setAvailability(v as Availability)}><SelectTrigger id={`availability-${request.id}`}><SelectValue/></SelectTrigger><SelectContent><SelectItem value="pending">Not checked yet</SelectItem><SelectItem value="available">I can supply this shirt</SelectItem><SelectItem value="unavailable">I cannot supply this shirt</SelectItem></SelectContent></Select></div>
    <div><Label htmlFor={`reply-${request.id}`}>Reply to customer</Label><Textarea id={`reply-${request.id}`} rows={3} maxLength={2000} value={reply} onChange={e=>setReply(e.target.value)} placeholder="Add sizes, delivery details or an alternative…"/></div>
    {error&&<p role="alert" className="text-sm text-destructive">{error}</p>}
    <div className="flex flex-wrap gap-2"><Button size="sm" disabled={save.isPending||!dirty} onClick={()=>save.mutate()}>{save.isPending?'Saving…':'Save response'}</Button><Button size="sm" variant="outline" asChild disabled={dirty||availability==='pending'}><a href={!dirty&&availability!=='pending'?shirtReplyMailto(request.email,request.shirt_name,availability,reply):undefined} aria-disabled={dirty||availability==='pending'} onClick={e=>{if(dirty||availability==='pending')e.preventDefault();}}>Open reply email</a></Button></div>
    <p className="text-xs text-muted-foreground">Save availability first. Open reply email prepares a message in your email app; you check and send it yourself.</p>
    {request.replied_at&&<p className="text-xs text-muted-foreground">Response saved {new Date(request.replied_at).toLocaleString('en-GB')} · email delivery is not tracked.</p>}
  </div>;
}
