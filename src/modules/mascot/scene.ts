import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

/** Original procedural mascot, inspired by the approved white/purple hero robot.
 * The caller owns the DOM host. No external textures, models, audio, or data.
 */
export function createMascotScene(host: HTMLElement, onUnavailable: () => void): () => void {
  const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, powerPreference: 'low-power' });
  renderer.setClearColor(0x000000, 0);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.28;
  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(-1.6, 1.6, 1.8, -1.8, 0.1, 30);
  camera.position.set(0.15, 0.25, 6);
  camera.lookAt(0, 0.10, 0);
  scene.add(new THREE.HemisphereLight(0xfffaff, 0x73668d, 2.3));
  function light(color: number, intensity: number, x: number, y: number, z: number) {
    const lamp = new THREE.DirectionalLight(color, intensity);
    lamp.position.set(x,y,z); scene.add(lamp);
  }
  light(0xffffff, 3.2, -3, 5, 5);
  light(0xa6cfff, 1.8, 4, 1, 3);
  light(0xb59aff, 2.0, 0, 4, -4);
  const shell = new THREE.MeshPhysicalMaterial({color:0xf9f5ff, roughness:0.29, metalness:0.13, clearcoat:0.85, clearcoatRoughness:0.2});
  const lavender = new THREE.MeshPhysicalMaterial({color:0xa789ef,roughness:0.32,metalness:0.25,clearcoat:0.65});
  const deep = new THREE.MeshPhysicalMaterial({color:0x5544a7,roughness:0.29,metalness:0.45,clearcoat:0.7});
  const visor = new THREE.MeshPhysicalMaterial({color:0x11152d,roughness:0.15,metalness:0.28,clearcoat:1,clearcoatRoughness:0.08});
  const cyan = new THREE.MeshStandardMaterial({color:0xa6fcff,emissive:0x36cce9,emissiveIntensity:1.5,roughness:0.35});
  const gold = new THREE.MeshStandardMaterial({color:0xffd264,emissive:0x68401a,emissiveIntensity:0.25,metalness:0.22,roughness:0.3});
  const halo = new THREE.MeshBasicMaterial({color:0x9a8cff,transparent:true,opacity:0.48,depthWrite:false});
  const hover = new THREE.MeshBasicMaterial({color:0x91edff,transparent:true,opacity:0.58,depthWrite:false});
  const root = new THREE.Group(); scene.add(root);
  function mesh(parent: THREE.Group, geometry: THREE.BufferGeometry, material: THREE.Material, x=0,y=0,z=0) {
    const result = new THREE.Mesh(geometry,material); result.position.set(x,y,z); parent.add(result); return result;
  }
  const rounded = (w:number,h:number,d:number,r:number) => new RoundedBoxGeometry(w,h,d,5,r);
  function ellipsoid(parent:THREE.Group,material:THREE.Material,x:number,y:number,z:number,sx:number,sy:number,sz:number) {
    const m=mesh(parent,new THREE.SphereGeometry(1,28,20),material,x,y,z); m.scale.set(sx,sy,sz); return m;
  }
  const head = new THREE.Group(); head.position.y=0.60; root.add(head);
  mesh(head, rounded(1.62,1.13,0.94,0.38),shell);
  mesh(head, rounded(1.43,0.85,0.32,0.31),lavender,0,0.005,0.40);
  mesh(head, rounded(1.34,0.75,0.33,0.27),visor,0,0.01,0.45);
  const eyes = [-1,1].map(side => ellipsoid(head,cyan,side*0.29,0.072,0.628,0.09,0.142,0.038));
  const smile = new THREE.CatmullRomCurve3([new THREE.Vector3(-0.125,-0.125,0.615),new THREE.Vector3(0,-0.183,0.646),new THREE.Vector3(0.125,-0.125,0.615)]);
  mesh(head,new THREE.TubeGeometry(smile,16,0.022,8,false),cyan);
  // Rounded earpieces, illuminated ring and inset metal joint.
  for (const side of [-1,1]) {
    const housing = mesh(head,new THREE.CylinderGeometry(0.245,0.245,0.15,32),deep,side*0.79,0,0);
    housing.rotation.z=Math.PI/2;
    const rim=mesh(head,new THREE.CylinderGeometry(0.199,0.199,0.075,32),lavender,side*0.885,0,0);rim.rotation.z=Math.PI/2;
    const ring=mesh(head,new THREE.TorusGeometry(0.142,0.022,8,32),cyan,side*0.929,0,0);ring.rotation.y=Math.PI/2;
    const inset=mesh(head,new THREE.CylinderGeometry(0.11,0.11,0.05,24),shell,side*0.94,0,0);inset.rotation.z=Math.PI/2;
  }
  // Slim academic cap inspired by the mockup, softened into a futuristic crest.
  mesh(head,new THREE.CylinderGeometry(0.31,0.37,0.12,32),deep,0,0.55,0);
  const cap=mesh(head,rounded(0.78,0.085,0.78,0.04),lavender,0,0.64,0);cap.rotation.y=Math.PI/4;
  mesh(head,new THREE.TorusGeometry(0.08,0.015,8,24),gold,0,0.694,0).rotation.x=Math.PI/2;
  ellipsoid(head,gold,0.39,0.56,0.25,0.055,0.07,0.055);
  // Pearlescent torso with an inset energy core and panel seams.
  mesh(root,new THREE.CylinderGeometry(0.23,0.25,0.20,32),deep,0,-0.03,0);
  const body=new THREE.Group();body.position.y=-0.42;root.add(body);
  ellipsoid(body,shell,0,0,0,0.54,0.46,0.42);
  ellipsoid(body,lavender,0,-0.16,0,0.45,0.23,0.39);
  ellipsoid(body,shell,0,-0.04,0.06,0.48,0.38,0.37);
  mesh(body,new THREE.CylinderGeometry(0.177,0.177,0.04,32),deep,0,0.01,0.415).rotation.x=Math.PI/2;
  mesh(body,new THREE.TorusGeometry(0.124,0.025,12,32),cyan,0,0.01,0.445);
  const emblem=mesh(body,rounded(0.115,0.115,0.045,0.022),shell,0,0.01,0.465);emblem.rotation.z=Math.PI/4;
  for (const side of [-1,1]) for(let i=0;i<2;i++) {
    mesh(body,rounded(0.042,0.095,0.032,0.014),deep,side*(0.25+i*0.06),-0.13,0.35);
  }
  const arms = [-1,1].map(side => {
    const arm = new THREE.Group(); arm.position.set(side*0.52,-0.24,0); root.add(arm);
    ellipsoid(arm,deep,0,0,0,0.142,0.15,0.15);
    const upper = new THREE.Group(); upper.rotation.z=side*0.44; arm.add(upper);
    mesh(upper,rounded(0.25,0.34,0.28,0.115),shell,0,-0.19,0);
    ellipsoid(upper,lavender,0,-0.36,0,0.11,0.11,0.12);
    const forearm=new THREE.Group();forearm.position.y=-0.39;forearm.rotation.z=side*0.35;upper.add(forearm);
    mesh(forearm,rounded(0.25,0.28,0.27,0.11),shell,0,-0.11,0.025);
    mesh(forearm,rounded(0.125,0.065,0.031,0.015),cyan,0,-0.08,0.164);
    ellipsoid(forearm,deep,0,-0.247,0.015,0.105,0.065,0.105);
    return arm;
  });
  const thruster=mesh(root,new THREE.CylinderGeometry(0.26,0.17,0.15,32),deep,0,-0.87,0);
  thruster.rotation.y=0.1;
  mesh(root,new THREE.TorusGeometry(0.167,0.025,10,32),cyan,0,-0.95,0).rotation.x=Math.PI/2;
  const ring1=mesh(root,new THREE.TorusGeometry(0.34,0.019,8,48),hover,0,-1.10,0);ring1.rotation.x=Math.PI/2;
  const ring2=mesh(root,new THREE.TorusGeometry(0.47,0.015,8,48),halo,0,-1.28,0);ring2.rotation.x=Math.PI/2;

  const canvas=renderer.domElement; canvas.setAttribute('aria-hidden','true');
  canvas.style.width='100%';canvas.style.height='100%';canvas.style.display='block';
  let frame=0,last=0,disposed=false,lost=false;
  const reduced=window.matchMedia('(prefers-reduced-motion: reduce)');
  const startTime=performance.now();
  function pose(now:number) {
    const t=reduced.matches?0:(now-startTime)/1000;
    root.position.y=Math.sin(t*1.7)*0.115;
    root.rotation.y=Math.sin(t*0.78)*0.16-0.08;
    root.rotation.z=Math.sin(t*1.12)*0.035;
    head.rotation.z=Math.sin(t*1.3)*0.045;
    arms[0].rotation.z=-0.10+Math.sin(t*1.6)*0.12;
    arms[1].rotation.z=0.10-Math.sin(t*1.6)*0.12;
    const blink=!reduced.matches && t%5.4>5.18;
    eyes.forEach(eye=>{eye.scale.y=blink?0.018:0.142;});
    ring1.scale.setScalar(1+0.10*Math.sin(t*2.3));
    ring2.scale.setScalar(1+0.10*Math.sin(t*2.3-0.6));
    hover.opacity=0.50+0.14*Math.sin(t*2.3);
  }
  function draw(now:number) { if(disposed||lost)return;pose(now);renderer.render(scene,camera); }
  function tick(now:number) {
    frame=0;
    if(disposed||lost||document.hidden||reduced.matches)return;
    if(now-last>=32){draw(now);last=now;}
    frame=requestAnimationFrame(tick);
  }
  function sync() {
    if(frame)cancelAnimationFrame(frame);frame=0;
    if(disposed||lost||document.hidden)return;
    draw(performance.now());
    if(!reduced.matches)frame=requestAnimationFrame(tick);
  }
  function resize() {
    if(disposed||lost)return;
    const w=Math.max(1,host.clientWidth),h=Math.max(1,host.clientHeight);
    const half=Math.max(1.7,1.3*h/w);
    camera.top=half;camera.bottom=-half;camera.left=-half*w/h;camera.right=half*w/h;
    camera.updateProjectionMatrix();renderer.setSize(w,h,false);
    draw(performance.now());
  }
  function contextLost(event:Event) {
    event.preventDefault();lost=true;
    if(frame)cancelAnimationFrame(frame);frame=0;
    canvas.style.display='none';onUnavailable();
  }
  host.appendChild(canvas);
  const observer=new ResizeObserver(resize);
  observer.observe(host);
  canvas.addEventListener('webglcontextlost',contextLost);
  document.addEventListener('visibilitychange',sync);
  reduced.addEventListener('change',sync);
  resize();sync();
  return ()=>{
    disposed=true;
    if(frame)cancelAnimationFrame(frame);
    observer.disconnect();
    document.removeEventListener('visibilitychange',sync);reduced.removeEventListener('change',sync);
    canvas.removeEventListener('webglcontextlost',contextLost);
    const geometries=new Set<THREE.BufferGeometry>(),materials=new Set<THREE.Material>();
    scene.traverse(object=>{
      if(object instanceof THREE.Mesh){geometries.add(object.geometry);for(const material of Array.isArray(object.material)?object.material:[object.material])materials.add(material);}
    });
    geometries.forEach(g=>g.dispose());materials.forEach(m=>m.dispose());
    renderer.dispose();renderer.forceContextLoss();canvas.remove();
  };
}
