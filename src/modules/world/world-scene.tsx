'use client';
import {Canvas, useThree} from '@react-three/fiber';
import {useEffect} from 'react';
import type {WorldLocation} from './world-contract.mjs';
import {worldCamera,type WorldInteraction} from './world-interaction.mjs';
import WorldFrameProbe from './world-frame-probe';
import {MAX_RENDER_DPR,type FrameReport} from './world-performance.mjs';

function CameraPreset({interaction}:{interaction:WorldInteraction}){
 const camera=useThree(s=>s.camera),invalidate=useThree(s=>s.invalidate);
 useEffect(()=>{const pose=worldCamera(interaction);camera.position.set(...pose.position);camera.lookAt(...pose.target);camera.updateMatrixWorld();invalidate();},[camera,interaction,invalidate]);
 return null;
}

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

export default function WorldScene({locations,currentId,interaction,onLost,measuring,onMeasured}:{locations:WorldLocation[];currentId:string;interaction:WorldInteraction;onLost:()=>void;measuring:boolean;onMeasured:(result:FrameReport|null)=>void}) {
 return <div aria-hidden="true" data-world-renderer="3d" style={{height:'clamp(200px, 45vw, 320px)',width:'100%',background:'#dceef1'}}>
  <Canvas camera={{position:[9,10,12],fov:40}} frameloop="demand" dpr={[1,MAX_RENDER_DPR]}>
   <ContextGuard onLost={onLost}/><CameraPreset interaction={interaction}/>{measuring&&<WorldFrameProbe onResult={onMeasured}/>}
   <color attach="background" args={['#d9edf0']}/>
   <ambientLight intensity={1.5}/><directionalLight position={[4,10,4]} intensity={2}/>
   <mesh rotation={[-Math.PI/2,0,0]}><planeGeometry args={[16,16]}/><meshStandardMaterial color="#d8c69a"/></mesh>
   <mesh position={[0,0.04,6.8]} rotation={[-Math.PI/2,0,0]}><planeGeometry args={[16,2.2]}/><meshStandardMaterial color="#6eafba"/></mesh>
   {[-4,0,4].map((x,i)=><group key={x} position={[x,0,-3]}>
    <mesh position={[0,1.1,0]}><boxGeometry args={[2.5,2.2,1.8]}/><meshStandardMaterial color={['#e9b763','#e7cc91','#c99062'][i]}/></mesh>
    <mesh position={[0,2.45,0]} rotation={[0,Math.PI/4,0]}><coneGeometry args={[1.9,0.9,4]}/><meshStandardMaterial color="#9e4c3a"/></mesh>
    <mesh position={[0,0.7,0.92]}><boxGeometry args={[0.6,1.4,0.08]}/><meshStandardMaterial color="#69433b"/></mesh>
   </group>)}
   {[-3,-1,1,3].map(x=><group key={x} position={[x,2.4,2]}>
    <mesh><sphereGeometry args={[0.25,8,6]}/><meshStandardMaterial color="#d95439"/></mesh>
   </group>)}
   {locations.map(place=><group key={'guide-'+place.id} position={[place.x+0.8,0,place.z-0.7]}><mesh position={[0,0.65,0]}><cylinderGeometry args={[0.16,0.22,0.8,8]}/><meshStandardMaterial color="#357a71"/></mesh><mesh position={[0,1.2,0]}><sphereGeometry args={[0.19,8,6]}/><meshStandardMaterial color="#edbe92"/></mesh></group>)}
   {locations.filter(place=>place.id===currentId).map(place=><group key={'avatar-'+place.id} position={[place.x,0.5,place.z]}><mesh position={[0,0.48,0]}><cylinderGeometry args={[0.19,0.24,0.75,8]}/><meshStandardMaterial color="#245f99"/></mesh><mesh position={[0,1,0]}><sphereGeometry args={[0.21,8,6]}/><meshStandardMaterial color="#edbe92"/></mesh></group>)}
   {locations.map(place=><mesh key={place.id} position={[place.x,0.25,place.z]}>
    <cylinderGeometry args={[0.5,0.5,0.5,12]}/><meshStandardMaterial color={place.id===currentId?'#c65d36':'#4e708b'}/>
   </mesh>)}
  </Canvas>
 </div>;
}
