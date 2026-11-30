import Image from 'next/image';
import Link from 'next/link';
import GrammarPreview from './grammar-preview';
import styles from './home.module.css';

const features=[
  {id:'grammar',title:'Ngữ pháp',description:'Khám phá cấu trúc câu, luyện tập theo chủ đề từ dễ đến khó.',tone:'violet',status:'Thử ngay',href:'#grammar-preview'},
  {id:'placement',title:'Kiểm tra trình độ',description:'Hiểu điểm xuất phát để xây dựng lộ trình phù hợp.',tone:'blue',status:'Đang phát triển'},
  {id:'ai-tutor',title:'Gia sư AI',description:'Hỏi đáp, luyện giao tiếp và hiểu lý do đằng sau mỗi câu trả lời.',tone:'purple',status:'Đang phát triển'},
  {id:'review',title:'Ôn tập lỗi sai',description:'Học từ những câu chưa đúng và củng cố kiến thức.',tone:'peach',status:'Đang phát triển'},
  {id:'progress',title:'Tiến độ học tập',description:'Theo dõi mục tiêu và sự tiến bộ qua từng nhiệm vụ.',tone:'mint',status:'Đang phát triển'},
  {id:'arena',title:'English Arena',description:'Khám phá các thử thách tiếng Anh với bạn bè.',tone:'pink',status:'Đang phát triển'},
] as const;

function Cap(){return <svg viewBox="0 0 32 32" fill="none" aria-hidden="true"><path d="M3 12 16 5l13 7-13 7L3 12Z" stroke="currentColor" strokeWidth="2.5" strokeLinejoin="round"/><path d="M9 16v7c4 4 10 4 14 0v-7M29 12v10" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"/></svg>}

function FeatureIcon({id}:{id:string}){
  return <svg viewBox="0 0 88 88" fill="none" aria-hidden="true" className={styles.featureIcon}>
    <ellipse cx="44" cy="76" rx="30" ry="5" fill="currentColor" opacity=".13"/>
    {id==='grammar'?<><path d="M17 20c11-5 21-4 27 2 7-6 17-7 28-2v48c-10-4-20-4-28 2-8-6-18-6-28-2V23Z" fill="#a59bff" stroke="#5541db" strokeWidth="2.5" strokeLinejoin="round"/><path d="M44 23v45M24 33h13M24 43h13M51 33h13M51 43h13" stroke="#fff" strokeWidth="3.5" strokeLinecap="round"/><path d="m59 20 1 24 7-5 5 3V19" fill="#ffd66b"/></>
    :id==='placement'?<><rect x="17" y="14" width="53" height="57" rx="9" fill="#6495f8" transform="rotate(-5 44 44)"/><rect x="23" y="18" width="44" height="49" rx="6" fill="#fff"/><rect x="33" y="9" width="23" height="14" rx="5" fill="#ffc550"/><path d="m30 34 4 4 7-9m-11 20 4 4 7-9m6-8h13m-13 15h13" stroke="#5082de" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"/><path d="m59 58 16-24 6 4-16 24-8 5Z" fill="#ffac6a"/></>
    :id==='ai-tutor'?<><path d="M44 15v8" stroke="#5c40e9" strokeWidth="4" strokeLinecap="round"/><circle cx="44" cy="12" r="5" fill="#ffc85a"/><rect x="12" y="35" width="10" height="25" rx="5" fill="#7156ee"/><rect x="66" y="35" width="10" height="25" rx="5" fill="#7156ee"/><rect x="18" y="23" width="52" height="46" rx="20" fill="#fff" stroke="#b9aafa" strokeWidth="3"/><rect x="25" y="33" width="38" height="25" rx="12" fill="#39268d"/><path d="M33 44q4-7 8 0m8 0q4-7 8 0m-17 7q5 4 10 0" stroke="#c4f9ff" strokeWidth="3" strokeLinecap="round"/><path d="m71 15 3-7m4 11 7-2" stroke="#ffc347" strokeWidth="3" strokeLinecap="round"/></>
    :id==='review'?<><circle cx="42" cy="45" r="31" fill="#ff9b88"/><circle cx="42" cy="45" r="23" fill="#fff0eb"/><circle cx="42" cy="45" r="15" fill="#ef6858"/><circle cx="42" cy="45" r="7" fill="#fff"/><path d="m43 45 27-27m-2 3 1-10 10-2-1 10-10 2Z" stroke="#8a4359" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round"/></>
    :id==='progress'?<><rect x="14" y="47" width="14" height="25" rx="4" fill="#5cdab3"/><rect x="35" y="34" width="14" height="38" rx="4" fill="#22bd92"/><rect x="56" y="19" width="14" height="53" rx="4" fill="#0a9c78"/><path d="M12 41c17-2 34-15 54-30m-12 1 15-3-2 15" stroke="#16846c" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round"/></>
    :<><path d="M25 18H12v15c0 13 10 18 20 18m31-33h13v15c0 13-10 18-20 18" stroke="#efb13e" strokeWidth="6" strokeLinecap="round"/><path d="M24 12h40v24c0 16-10 23-20 23s-20-7-20-23Z" fill="#ffce52" stroke="#e9a72e" strokeWidth="2"/><path d="M44 59v10m-12 4h24" stroke="#d58b20" strokeWidth="7" strokeLinecap="round"/><path d="m44 21 4 8 9 1-6 6 1 9-8-4-8 4 1-9-6-6 9-1Z" fill="#fff8d6"/></>}
  </svg>
}

export default function Home(){
  return <div id="sea-home" className={styles.home}>
    <a className={styles.skipLink} href="#home-content">Chuyển đến nội dung</a>
    <header className={styles.navbar}>
      <Link href="/" className={styles.logo}><span className={styles.logoIcon}><Cap/></span><span>Smart English <b>AI</b><small>ENGLISH QUEST</small></span></Link>
      <nav className={styles.navLinks} aria-label="Điều hướng trang chủ"><a href="#home-content" className={styles.current}>Trang chủ</a><a href="#grammar-preview">Luyện tập</a><a href="#ai-tutor">Gia sư AI</a><a href="#features">Khám phá</a></nav>
      <Link className={styles.navLogin} href="/login">Đăng nhập <span aria-hidden="true">↗</span></Link>
    </header>
    <main id="home-content" className={styles.content}>
      <section className={styles.hero} aria-labelledby="home-heading">
        <div className={styles.sky} aria-hidden="true"><span/><span/><span/><span/></div>
        <div className={styles.heroCopy}>
          <p className={styles.kicker}><span aria-hidden="true">✦</span> ENGLISH QUEST · LỚP 6–9</p>
          <h1 id="home-heading">Học ngữ pháp<br className={styles.desktopBreak}/> thú vị hơn.<span>Tự tin tiếng Anh<br className={styles.desktopBreak}/> mỗi ngày.</span></h1>
          <p className={styles.subtitle}>Khám phá tiếng Anh qua bài tập, hiểu từng lỗi sai và tiến bộ theo nhịp học của riêng bạn.</p>
          <div className={styles.actions}>
            <a href="#grammar-preview" className={styles.primaryCta}><span aria-hidden="true">▶</span> Thử bài tập <span aria-hidden="true">→</span></a>
            <Link href="/login" className={styles.secondaryCta}>Vào khu vực học tập <span aria-hidden="true">↗</span></Link>
          </div>
          <p className={styles.heroNote}>Foundation Preview · Trải nghiệm mẫu, không cần tài khoản.</p>
        </div>
        <div className={styles.art}>
          <div className={styles.orbit} aria-hidden="true"/>
          <Image src="/images/english-quest-hero.svg" alt="" width={640} height={580} loading="eager" fetchPriority="high" className={styles.heroImage}/>
          <span className={styles.floatingTag} aria-hidden="true"><b>✦</b> Let&apos;s learn!</span>
        </div>
        <GrammarPreview/>
      </section>
      <section className={styles.journeyBar} aria-label="Định hướng hành trình học tập">
        <div><span className={styles.journeySymbol} aria-hidden="true">Aa</span><span><b>Từng bước hiểu bài</b><small>Luyện tập theo trình độ</small></span></div>
        <div><span className={styles.journeySymbol} aria-hidden="true">✦</span><span><b>Học từ lỗi sai</b><small>Hiểu thay vì học thuộc</small></span></div>
        <div><span className={styles.journeySymbol} aria-hidden="true">↗</span><span><b>Mỗi ngày một chút</b><small>Tiến bộ theo nhịp của bạn</small></span></div>
        <div><span className={styles.journeySymbol} aria-hidden="true">♛</span><span><b>Khám phá thử thách</b><small>Hành trình đang xây dựng</small></span></div>
      </section>
      <section id="features" className={styles.features} aria-labelledby="features-heading">
        <div className={styles.sectionHead}>
          <p className={styles.sectionKicker}>CHỌN CÁCH HỌC CỦA BẠN</p>
          <h2 id="features-heading"><span aria-hidden="true">✦</span> Khám phá thế giới tiếng Anh <span aria-hidden="true">✦</span></h2>
          <p>Những trải nghiệm đang được xây dựng cho học sinh THCS.</p>
        </div>
        <div className={styles.featureGrid}>
          {features.map(feature=><article key={feature.id} id={feature.id} className={styles.featureCard} data-tone={feature.tone}>
            <FeatureIcon id={feature.id}/>
            <div className={styles.featureCopy}>
              <h3>{feature.title}</h3><p>{feature.description}</p>
              {'href' in feature?<a href={feature.href} className={styles.featureLink}>{feature.status} <span aria-hidden="true">→</span></a>:<small className={styles.featureStatus}>{feature.status}</small>}
            </div>
          </article>)}
        </div>
      </section>
      <section className={styles.ctaStrip} aria-label="Khám phá English Quest">
        <div><p>YOUR NEXT QUEST</p><h2>Sẵn sàng cho hành trình của bạn?</h2><span>Bắt đầu bằng ba câu ngữ pháp mẫu.</span></div>
        <a href="#grammar-preview">Thử ngay <span aria-hidden="true">→</span></a>
      </section>
    </main>
    <footer className={styles.footer}><span>Smart English AI · English Quest</span><span>Foundation Preview · Tính năng học tập chính thức mở theo từng giai đoạn.</span><Link href="/login">Đăng nhập</Link></footer>
  </div>
}
