import Image from 'next/image';
import Link from 'next/link';
import GrammarPreview from './grammar-preview';
import Mascot from '@/modules/mascot/Mascot';
import styles from './home.module.css';
import {configured,userClient} from '@/infrastructure/supabase/server';
import {logout} from './login/actions';
import Garden from '@/modules/garden/Garden';
import {loadGarden} from '@/modules/garden/actions';
import {accountDisplayName} from '@/modules/home/account-display.mjs';
export const dynamic='force-dynamic';

const features=[
  {id:'grammar',title:'Ngữ pháp',description:'Khám phá cấu trúc câu, luyện tập theo chủ đề từ dễ đến khó.',tone:'violet',status:'Thử ngay',href:'#grammar-preview'},
  {id:'placement',title:'Kiểm tra trình độ',description:'Hiểu điểm xuất phát để xây dựng lộ trình phù hợp.',tone:'blue',status:'Thử ngay',href:'/placement'},
  {id:'ai-tutor',title:'Gia sư AI',description:'Luyện hội thoại có hướng dẫn với robot. AI trực tuyến đang phát triển.',tone:'purple',status:'Thử hội thoại',href:'#mascot-launcher'},
  {id:'review',title:'Ôn tập lỗi sai',description:'Học từ những câu chưa đúng và củng cố kiến thức.',tone:'peach',status:'Đang phát triển'},
  {id:'progress',title:'Tiến độ học tập',description:'Theo dõi mục tiêu và sự tiến bộ qua từng nhiệm vụ.',tone:'mint',status:'Đang phát triển'},
  {id:'arena',title:'English Arena',description:'Khám phá các thử thách tiếng Anh với bạn bè.',tone:'pink',status:'Đang phát triển'},
] as const;

function Cap(){return <svg viewBox="0 0 32 32" fill="none" aria-hidden="true"><path d="M3 12 16 5l13 7-13 7L3 12Z" stroke="currentColor" strokeWidth="2.5" strokeLinejoin="round"/><path d="M9 16v7c4 4 10 4 14 0v-7M29 12v10" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"/></svg>}

function FeatureIcon({id}:{id:string}){
  return <span aria-hidden="true" className={`${styles.sprite} ${styles.featureIcon}`} data-icon={id}/>;
}

export default async function Home(){
  const account=await (async()=>{
    if(!configured())return null;
    try{
      const client=await userClient();
      const {data:{user},error}=await client.auth.getUser();
      if(error||!user)return null;
      const {data:profile}=await client.from('profiles').select('display_name').eq('user_id',user.id).maybeSingle();
      return {id:user.id,name:accountDisplayName(profile?.display_name,user.user_metadata?.full_name,user.user_metadata?.name)};
    }catch{return null;}
  })();
  const garden=account?await loadGarden():null;
  return <div id="sea-home" className={styles.home}>
    <a className={styles.skipLink} href="#home-content">Chuyển đến nội dung</a>
    <header className={styles.navbar}>
      <Link href="/" className={styles.logo}><span className={styles.logoIcon}><Cap/></span><span>Smart English <b>AI</b></span></Link>
      <nav className={styles.navLinks} aria-label="Điều hướng trang chủ"><a href="#home-content" className={styles.current} aria-current="page">Trang chủ</a><a href="#grammar-preview">Luyện tập</a><a href="#mascot-launcher"><span className={styles.navSparkle} aria-hidden="true">✧ </span>AI Tutor</a><a href="#arena"><span className={styles.navTrophy} aria-hidden="true">♛ </span>Bảng xếp hạng</a></nav>
      <div className={styles.navActions}>{account?<details className={styles.accountMenu}><summary className={styles.navLogin} aria-label={'Tài khoản '+account.name}><span className={styles.accountAvatar} aria-hidden="true">{Array.from(account.name)[0]?.toUpperCase()}</span><span className={styles.accountName}>{account.name}</span><span aria-hidden="true">⌄</span></summary><div className={styles.accountPanel}><Link href="/today">Hành trình của tôi</Link><form action={logout}><button type="submit">Đăng xuất</button></form></div></details>:<Link className={styles.navLogin} href="/login">Đăng nhập</Link>}<a className={styles.navStart} href="#grammar-preview">Thử miễn phí <span aria-hidden="true">→</span></a></div>
    </header>
    <main id="home-content" className={styles.content}>
      {account&&garden&&<Garden key={account.id} initial={garden} homeAccountId={account.id}/>} 
      <section className={styles.hero} aria-labelledby="home-heading">
        <div className={styles.sky} aria-hidden="true"><span/><span/><span/><span/></div>
        <div className={styles.decorLeft} aria-hidden="true"/><div className={styles.decorRight} aria-hidden="true"/>
        <div className={styles.heroCopy}>
          <h1 id="home-heading">Học ngữ pháp<br className={styles.desktopBreak}/> thú vị hơn.<span>Tự tin tiếng Anh<br className={styles.desktopBreak}/> mỗi ngày.</span></h1>
          <p className={styles.subtitle}>Luyện tập theo trình độ, hiểu từng lỗi sai và theo dõi hành trình học tập. Tiến bộ mỗi ngày theo nhịp học của bạn.</p>
          <div className={styles.actions}>
            <a href="#grammar-preview" className={styles.primaryCta}><span aria-hidden="true">▶</span> Bắt đầu luyện tập <span aria-hidden="true">→</span></a>
            <Link href="/placement" className={styles.secondaryCta}><span aria-hidden="true">▥</span> Kiểm tra trình độ</Link>
          </div>
          <p className={styles.heroNote}>Foundation Preview · Học thử không cần tài khoản.</p>
        </div>
        <div className={styles.art} aria-hidden="true">
          <Image src="/images/quest-student.avif" alt="" width={425} height={417} unoptimized loading="eager" fetchPriority="high" className={styles.heroImage}/>
        </div>
        <GrammarPreview/>
      </section>
      <Mascot/>
      <section id="features" className={styles.features} aria-labelledby="features-heading">
        <div className={styles.sectionHead}>
          <h2 id="features-heading"><span aria-hidden="true">✦</span> Khám phá các tính năng học tập nổi bật <span aria-hidden="true">✦</span></h2>
        </div>
        <div className={styles.featureGrid}>
          {features.map(feature=><article key={feature.id} id={feature.id} className={styles.featureCard} data-tone={feature.tone}>
            <FeatureIcon id={feature.id}/>
            <div className={styles.featureCopy}>
              <h3>{feature.title}</h3><p>{feature.description}</p>
              {'href' in feature?<Link href={feature.href} className={styles.featureLink}>{feature.status}<span className={styles.cardArrow} aria-hidden="true">→</span></Link>:<small className={styles.featureStatus}>{feature.status}</small>}
            </div>
          </article>)}
        </div>
      </section>
      <section className={styles.ctaStrip} aria-label="Khám phá English Quest">
        <div><p>YOUR NEXT QUEST</p><h2>Sẵn sàng cho hành trình của bạn?</h2><span>Bắt đầu bằng ba câu ngữ pháp mẫu.</span></div>
        <a href="#grammar-preview">Thử ngay <span aria-hidden="true">→</span></a>
      </section>
    </main>
    <footer className={styles.footer}><span>Smart English AI · English Quest</span><span>Foundation Preview · Tính năng học tập chính thức mở theo từng giai đoạn.</span>{account?<Link href="/today">Hành trình của tôi</Link>:<Link href="/login">Đăng nhập</Link>}</footer>
  </div>
}
