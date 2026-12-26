import { shirtReplyText, type Availability } from '../../supabase/functions/_shared/shirtReply';
export { shirtReplyText, type Availability };
export function shirtReplyMailto(email: string, shirt: string, availability: Availability, message: string) {
  return `mailto:${encodeURIComponent(email)}?subject=${encodeURIComponent(`Your shirt request: ${shirt}`)}&body=${encodeURIComponent(shirtReplyText(shirt,availability,message))}`;
}
