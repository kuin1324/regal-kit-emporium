import { describe,expect,it } from 'vitest';
import { formatImportSize, groupProductFolders, importPrice, importTotalBytes, MAX_IMPORT_TOTAL_BYTES, thumbnailFirst, validateImportPhoto } from '@/lib/productImport';
import { shirtReplyMailto,shirtReplyText } from '@/lib/shirtReply';
const photo=(path:string)=>({path,file:new File(['photo'],path.split('/').at(-1)!,{type:'image/jpeg'})});
describe('admin folder imports',()=>{
 it('uses photo-containing child folder names, never the parent',()=>{
   const groups=groupProductFolders([photo('Big upload/Ajax Shirt/1.jpg'),photo('Big upload/Clubs/PSG Shirt/1.jpg'),photo('Big upload/root.jpg')]);
   expect(groups.map(g=>g.name)).toEqual(['Ajax Shirt','PSG Shirt']);
   expect(groups.map(g=>g.key)).toEqual(['Ajax Shirt','Clubs/PSG Shirt']);
 });
 it('orders photos naturally, making photo 1 the main image',()=>{
   const [group]=groupProductFolders(['10','2','1'].map(n=>photo(`Upload/Colombia Shirt/${n}.jpg`)));
   expect(group.photos.map(p=>p.file.name)).toEqual(['1.jpg','2.jpg','10.jpg']);
 });
 it('accepts one directly selected product folder',()=>{
   const groups=groupProductFolders([photo('Ajax Shirt/1.jpg'),photo('Ajax Shirt/2.jpg')]);
   expect(groups).toHaveLength(1);
   expect(groups[0].name).toBe('Ajax Shirt');
   expect(groups[0].photos.map(p=>p.file.name)).toEqual(['1.jpg','2.jpg']);
 });
 it('moves the chosen thumbnail first without changing the other photo order',()=>{
   expect(thumbnailFirst(['1.jpg','2.jpg','10.jpg'],1)).toEqual(['2.jpg','1.jpg','10.jpg']);
   expect(thumbnailFirst(['1.jpg','2.jpg'],99)).toEqual(['2.jpg','1.jpg']);
 });
 it('tracks the total import size against the 10 GB limit',()=>{
   const groups=groupProductFolders([photo('Upload/Ajax Shirt/1.jpg'),photo('Upload/Ajax Shirt/2.jpg')]);
   expect(importTotalBytes(groups)).toBe(10);
   expect(MAX_IMPORT_TOTAL_BYTES).toBe(10*1024*1024*1024);
   expect(formatImportSize(MAX_IMPORT_TOTAL_BYTES)).toBe('10.0 GB');
 });
 it('ignores unsupported files and keeps same-named folders separate',()=>{
   const groups=groupProductFolders([photo('Upload/A/Shirt/1.jpg'),photo('Upload/B/Shirt/2.jpg'),photo('Upload/Other/note.txt')]);
   expect(groups).toHaveLength(2); expect(groups[0].key).not.toBe(groups[1].key);
 });
 it('uses the required shorts and shirt prices',()=>{
   expect(importPrice('Ajax Shorts')).toBe(20);expect(importPrice('Ajax Short')).toBe(20);
   expect(importPrice('Ajax Shirt')).toBe(30);expect(importPrice('Ajax Retro Shirt')).toBe(35);
   expect(importPrice('Ajax Longsleeve')).toBe(40);expect(importPrice('Ajax Retro Long Sleeve')).toBe(45);
 });
 it('rejects empty, oversized and unsupported images',()=>{
   expect(validateImportPhoto({size:0,type:'image/jpeg'})).toBeTruthy();
   expect(validateImportPhoto({size:10*1024*1024+1,type:'image/jpeg'})).toBeTruthy();
   expect(validateImportPhoto({size:12,type:'text/html'})).toBeTruthy();
   expect(validateImportPhoto({size:12,type:'image/jpeg'})).toBeNull();
 });
});
describe('shirt availability responses',()=>{
 it('states when the requested shirt can be supplied and includes the custom answer',()=>{
   expect(shirtReplyText('Ajax Shirt','available','Size M is available.')).toContain('We can supply Ajax Shirt.\n\nSize M is available.');
 });
 it('states when the requested shirt cannot be supplied',()=>{
   expect(shirtReplyText('Ajax Shirt','unavailable','')).toContain('cannot supply Ajax Shirt');
 });
 it('addresses the requesting customer and safely encodes the email draft',()=>{
   const link=shirtReplyMailto('customer@example.com','Ajax & PSG','available','Name #10');
   expect(link).toContain('mailto:customer%40example.com?subject=');
   expect(decodeURIComponent(link)).toContain('Your shirt request: Ajax & PSG');
   expect(decodeURIComponent(link)).toContain('Name #10');
 });
});
