'use server';
import {redirect} from 'next/navigation';
import {configured,userClient,provisionProfile} from '@/infrastructure/supabase/server';
export async function passwordLogin(data:FormData){
 if(!configured() || process.env.ENABLE_PASSWORD_LOGIN!=='1') redirect('/login?error=unavailable');
 const email=data.get('email'),password=data.get('password');
 if(typeof email!=='string'||typeof password!=='string'||email.length>254||password.length>256||!email||!password) redirect('/login?error=invalid');
 const client=await userClient();
 const {error,data:session}=await client.auth.signInWithPassword({email,password});
 if(error||!session.user) redirect('/login?error=invalid');
 if(!await provisionProfile(client,session.user.id)){await client.auth.signOut();redirect('/login?error=profile');}
 redirect('/today');
}
export async function googleLogin(){
 if(!configured()||process.env.ENABLE_GOOGLE_AUTH!=='1'||!process.env.SITE_URL) redirect('/login?error=unavailable');
 const client=await userClient();
 const callback=new URL('/auth/callback',process.env.SITE_URL);
 const {error,data}=await client.auth.signInWithOAuth({provider:'google',options:{redirectTo:callback.toString()}});
 if(error||!data.url) redirect('/login?error=unavailable');
 redirect(data.url);
}
export async function logout(){
 if(configured()){const client=await userClient();const {error}=await client.auth.signOut({scope:'local'});if(error) redirect('/today?error=logout');}
 redirect('/login');
}
