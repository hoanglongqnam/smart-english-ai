// Metadata is only a display label, never a role, identity or authorization claim.
export function accountDisplayName(...candidates){
 for(const candidate of candidates){
  if(typeof candidate!=='string')continue;
  const name=candidate.replace(/[\p{Cc}\p{Cf}]/gu,'').trim().replace(/\s+/gu,' ');
  if(name)return Array.from(name).slice(0,64).join('');
 }
 return 'Học viên';
}
export function dailyPromptKey(userId,day){
 // One local marker per account. No names, email, tokens or answer keys.
 return 'sea-garden-prompt:'+userId+':'+day;
}
