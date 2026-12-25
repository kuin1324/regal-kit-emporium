export type Availability = 'pending' | 'available' | 'unavailable';
export function shirtReplyText(shirt: string, availability: Availability, message: string) {
  const status = availability==='available' ? `We can supply ${shirt}.` : availability==='unavailable' ? `Unfortunately, we cannot supply ${shirt} at the moment.` : `We are checking availability for ${shirt}.`;
  return `${status}${message.trim() ? `\n\n${message.trim()}` : ''}\n\nThe Home of Football Style`;
}
export function shirtReplyMailto(email: string, shirt: string, availability: Availability, message: string) {
  return `mailto:${encodeURIComponent(email)}?subject=${encodeURIComponent(`Your shirt request: ${shirt}`)}&body=${encodeURIComponent(shirtReplyText(shirt,availability,message))}`;
}
