import Link from 'next/link';
import {engagementVisible} from '@/modules/engagement/access';
import {roleplayVisible} from '@/modules/companion/roleplay-access';
import {companionVisible} from '@/modules/companion/access';
import JourneyPanel from '@/modules/mastery/JourneyPanel';
import {loadJourney} from '@/modules/mastery/journey-server';
import {learningEnabled} from '@/modules/missions/server';
import {readingStudioVisible} from '@/modules/studios/reading-server';
import {readingAssessmentVisible} from '@/modules/studios/reading-assessment-server';
import {vocabularyStudioVisible} from '@/modules/studios/vocabulary-server';
import {speakingStudioVisible} from '@/modules/studios/speaking-access';
import {writingStudioVisible} from '@/modules/studios/writing-access';
import {listeningPracticeVisible} from '@/modules/studios/listening-practice-access';
import {redirect} from 'next/navigation';
import {configured,userClient} from '@/infrastructure/supabase/server';
import {logout} from '@/app/login/actions';
import Garden from '@/modules/garden/Garden';
import {loadGarden} from '@/modules/garden/actions';
export const dynamic='force-dynamic';
export default async function Today({searchParams}:{searchParams:Promise<{error?:string}>}){
 if(!configured()) redirect('/login');
 const client=await userClient();
 const {data:{user},error}=await client.auth.getUser();
 if(error||!user) redirect('/login');
 const {data:profile,error:profileError}=await client.from('profiles').select('display_name,locale').eq('user_id',user.id).maybeSingle();
 if(profileError||!profile) return <main><h1>Hồ sơ chưa sẵn sàng</h1><form action={logout}><button>Đăng xuất</button></form></main>;

 const [garden,journey]=await Promise.all([loadGarden(),loadJourney(user.id)]);
 return <main><h1>Hành trình hôm nay</h1>{(await searchParams).error==='logout'&&<p role="alert">Chưa đăng xuất thành công.</p>}<p>Chào {profile.display_name??'học viên'}!</p><p>Trình độ: chưa đủ bằng chứng đánh giá.</p><JourneyPanel journey={journey}/>{learningEnabled()?<Link className="primary" href="/learn">Khám phá nhiệm vụ</Link>:<p>Chưa có nhiệm vụ được phát hành.</p>}{readingStudioVisible(user.id)&&<p><Link className="primary" href="/reading-lab">Reading Studio — xem trước</Link></p>}{readingAssessmentVisible(user.id)&&<p><Link className="primary" href="/reading-assessment">Reading Studio — luyện tập</Link></p>}{vocabularyStudioVisible(user.id)&&<p><Link className="primary" href="/vocabulary-studio">Vocabulary Studio — luyện từ</Link></p>}{listeningPracticeVisible(user.id)&&<p><Link className="primary" href="/listening-studio">Listening Studio — luyện nghe</Link></p>}{writingStudioVisible(user.id)&&<p><Link className="primary" href="/writing-studio">Writing Studio — luyện viết</Link></p>}{speakingStudioVisible(user.id)&&<p><Link className="primary" href="/speaking-studio">Speaking Studio — luyện nói</Link></p>}{companionVisible(user.id)&&<p><Link className="primary" href="/companion">AI Companion — trợ giảng gợi mở</Link></p>}{roleplayVisible(user.id)&&<p><Link className="primary" href="/roleplay">AI Roleplay — hội thoại tình huống</Link></p>}{engagementVisible(user.id)&&<p><Link className="primary" href="/engagement">Arena, Games &amp; Portfolio</Link></p>}<Garden initial={garden}/><form action={logout}><button>Đăng xuất</button></form></main>;

}
