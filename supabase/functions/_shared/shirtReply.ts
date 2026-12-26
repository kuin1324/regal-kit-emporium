export type Availability = 'pending' | 'available' | 'unavailable';
export function shirtReplyText(shirt: string, availability: Availability, message: string) {
  const status = availability==='available' ? `We can supply ${shirt}.` : availability==='unavailable' ? `Unfortunately, we cannot supply ${shirt} at the moment.` : `We are checking availability for ${shirt}.`;
  return `${status}${message.trim() ? `\n\n${message.trim()}` : ''}\n\nThe Home of Football Style`;
}
export function replyDeliveryDecision(state: string, previousKey: string, key: string) {
  if (state==='sent' && previousKey===key) return 'already_sent';
  if (state==='sending' || state==='unknown') return 'blocked';
  return 'claim';
}
