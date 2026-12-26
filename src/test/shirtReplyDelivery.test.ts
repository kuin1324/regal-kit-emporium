import { describe,expect,it } from 'vitest';
import { replyDeliveryDecision } from '../../supabase/functions/_shared/shirtReply';
describe('direct Outlook reply protection',()=>{
 it('claims a new saved reply for sending',()=>expect(replyDeliveryDecision('idle','','new')).toBe('claim'));
 it('does not send the same accepted reply a second time',()=>expect(replyDeliveryDecision('sent','same','same')).toBe('already_sent'));
 it('blocks parallel sends while Outlook is processing',()=>expect(replyDeliveryDecision('sending','same','same')).toBe('blocked'));
 it('blocks retries when delivery is uncertain to avoid duplicate mail',()=>expect(replyDeliveryDecision('unknown','old','new')).toBe('blocked'));
 it('allows a different saved answer after the previous answer was sent',()=>expect(replyDeliveryDecision('sent','old','new')).toBe('claim'));
});
