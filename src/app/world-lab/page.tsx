import {notFound} from 'next/navigation';
import WorldLab from '@/modules/world/world-lab';
export const dynamic='force-dynamic';
export default function WorldLabPage(){
 // Synthetic lab only; never expose this spike on Vercel.
 if(process.env.ENABLE_WORLD_LAB!=='1'||process.env.VERCEL)notFound();
 return <main><p className="eyebrow">ENGLISH QUEST · WORLD LAB</p><h1>Explore Hoi An</h1><WorldLab/></main>
}
