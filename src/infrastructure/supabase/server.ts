import 'server-only';
import {createServerClient} from '@supabase/ssr';
import {cookies} from 'next/headers';
export function configured(){
 return Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY);
}
export async function userClient(){
 const url=process.env.NEXT_PUBLIC_SUPABASE_URL;
 const key=process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
 if(!url || !key) throw new Error('Auth not configured');
 const jar=await cookies();
 return createServerClient(url,key,{cookies:{getAll:()=>jar.getAll(),setAll(items){try{for(const {name,value,options} of items) jar.set(name,value,options)}catch{/* Server Components cannot write; proxy refreshes protected routes. */}}}});
}
export async function provisionProfile(client:Awaited<ReturnType<typeof userClient>>,id:string){
 // RLS and column grants bind inserts to the verified user; no privileged client.
 const {error}=await client.from('profiles').upsert({user_id:id},{onConflict:'user_id',ignoreDuplicates:true});
 return !error;
}
