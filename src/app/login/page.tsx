import Link from 'next/link';
import {configured} from '@/infrastructure/supabase/server';
import {passwordLogin,googleLogin} from './actions';
export const dynamic='force-dynamic';
export default async function Login({searchParams}:{searchParams:Promise<{error?:string}>}){
 const error=(await searchParams).error;
 const password=configured()&&process.env.ENABLE_PASSWORD_LOGIN==='1';
 const google=configured()&&process.env.ENABLE_GOOGLE_AUTH==='1'&&Boolean(process.env.SITE_URL);
 return <main><h1>Đăng nhập</h1>{error&&<p role="alert">Không thể hoàn tất đăng nhập. Vui lòng thử lại hoặc liên hệ quản trị.</p>}{password&&<form action={passwordLogin}><label htmlFor="email">Email</label><input id="email" name="email" type="email" required autoComplete="email"/><label htmlFor="password">Mật khẩu</label><input id="password" name="password" type="password" required autoComplete="current-password"/><button>Đăng nhập</button></form>}{google&&<form action={googleLogin}><button>Tiếp tục bằng Google</button></form>}{!password&&!google&&<p className="notice">Xác thực chưa được mở trên môi trường này.</p>}<Link href="/">Về trang chủ</Link></main>;
}
