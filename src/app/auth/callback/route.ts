import {NextRequest,NextResponse} from 'next/server';
import {configured,userClient,provisionProfile} from '@/infrastructure/supabase/server';
export const dynamic='force-dynamic';
export async function GET(request:NextRequest){
 const origin=process.env.SITE_URL ? new URL(process.env.SITE_URL).origin : request.nextUrl.origin;
 const response=(path:string)=>NextResponse.redirect(new URL(path,origin),{headers:{'Cache-Control':'private, no-store'}});
 const code=request.nextUrl.searchParams.get('code');
 if(!configured()||!code||process.env.ENABLE_GOOGLE_AUTH!=='1'||!process.env.SITE_URL) return response('/login?error=unavailable');
 const client=await userClient();
 const {error}=await client.auth.exchangeCodeForSession(code);
 if(error) return response('/login?error=invalid');
 const {data:{user},error:authError}=await client.auth.getUser();
 if(authError||!user||!await provisionProfile(client,user.id)){await client.auth.signOut();return response('/login?error=profile');}
 return response('/today');
}
