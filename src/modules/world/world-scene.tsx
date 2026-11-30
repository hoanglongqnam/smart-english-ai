'use client';
import {Canvas, useThree} from '@react-three/fiber';
import {useEffect} from 'react';
import type {WorldLocation} from './world-contract.mjs';

function ContextGuard({onLost}:{onLost:()=>void}) {
 const gl=useThree(state=>state.gl);
 useEffect(()=>{
  const canvas=gl.domElement;
  const lost=(event:Event)=>{event.preventDefault();onLost();};
  canvas.addEventListener('webglcontextlost',lost);
  return ()=>canvas.removeEventListener('webglcontextlost',lost);
 },[gl,onLost]);
 return null;
}

export default function WorldScene({locations,currentId,onLost}:{locations:WorldLocation[];currentId:string;onLost:()=>void}) {
 return <div aria-hidden="true" data-world-renderer="3d" style={{height:320,width:'100%',background:'#dceef1'}}>
  <Canvas camera={{position:[9,10,12],fov:40}} frameloop="demand" dpr={[1,1.5]}>
   <ContextGuard onLost={onLost}/>
   <ambientLight intensity={1.5}/><directionalLight position={[4,10,4]} intensity={2}/>
   <mesh rotation={[-Math.PI/2,0,0]}><planeGeometry args={[16,16]}/><meshStandardMaterial color="#b9d8bd"/></mesh>
   {locations.map(place=><mesh key={place.id} position={[place.x,0.6,place.z]}>
    <boxGeometry args={[1.2,1.2,1.2]}/><meshStandardMaterial color={place.id===currentId?'#c65d36':'#4e708b'}/>
   </mesh>)}
  </Canvas>
 </div>;
}
