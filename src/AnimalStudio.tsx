import {useEffect,useRef,useState} from 'react';
import * as THREE from 'three';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';

const animals=[['Cervo','deer-prototype.glb'],['Lupo','wolf-prototype.glb'],['Lupo alfa','wolf-alpha.glb'],['Mammut','mammoth-prototype.glb']] as const;
export default function AnimalStudio(){
  const host=useRef<HTMLDivElement>(null);
  const [selected,setSelected]=useState(0);
  const [variant,setVariant]=useState(0);
  const variants=[{name:'Standard',scale:1,width:1,tint:0xffffff},{name:'Snello',scale:.93,width:.91,tint:0xc9c4b8},{name:'Robusto',scale:1.07,width:1.10,tint:0xe1c5a2}];
  const [status,setStatus]=useState('Caricamento…');
  const [stats,setStats]=useState('');
  useEffect(()=>{
    const el=host.current;if(!el)return;
    let renderer:THREE.WebGLRenderer;
    try{renderer=new THREE.WebGLRenderer({antialias:true});}catch{setStatus('WebGL non disponibile');return;}
    renderer.setPixelRatio(Math.min(window.devicePixelRatio,2));
    renderer.outputColorSpace=THREE.SRGBColorSpace;
    renderer.toneMapping=THREE.ACESFilmicToneMapping;
    renderer.shadowMap.enabled=true;
    renderer.domElement.style.touchAction='none';
    el.appendChild(renderer.domElement);
    const scene=new THREE.Scene();scene.background=new THREE.Color(0x26352f);
    scene.add(new THREE.HemisphereLight(0xffeed9,0x667d86,2));
    const key=new THREE.DirectionalLight(0xffe1b5,3);key.position.set(5,8,6);key.castShadow=true;
    key.shadow.camera.left=-6;key.shadow.camera.right=6;key.shadow.camera.top=6;key.shadow.camera.bottom=-6;
    key.shadow.mapSize.set(1024,1024);scene.add(key);
    const rim=new THREE.DirectionalLight(0xb6d5ff,1.4);rim.position.set(-4,4,-5);scene.add(rim);
    const floor=new THREE.Mesh(new THREE.CircleGeometry(12,64),new THREE.MeshStandardMaterial({color:0x48564b,roughness:1}));
    floor.rotation.x=-Math.PI/2;floor.receiveShadow=true;scene.add(floor);
    const camera=new THREE.PerspectiveCamera(36,1,.05,100);camera.position.set(5,3,6);
    const controls=new OrbitControls(camera,renderer.domElement);controls.enableDamping=true;controls.enablePan=false;controls.minPolarAngle=.2;controls.maxPolarAngle=1.48;controls.target.set(0,1,0);controls.update();
    let disposed=false,frame=0;let model:THREE.Group|null=null;
    const release=(root:THREE.Object3D)=>root.traverse(o=>{if(o instanceof THREE.Mesh){o.geometry.dispose();(Array.isArray(o.material)?o.material:[o.material]).forEach(m=>m.dispose());}});
    setStatus('Caricamento…');setStats('');
    new GLTFLoader().loadAsync(new URL('art/3d/'+animals[selected][1]+'?v=f65b131',document.baseURI).href).then(g=>{
      if(disposed){release(g.scene);return;}
      model=g.scene;scene.add(model);
      const v=variants[variant];
      model.scale.set(v.scale*v.width,v.scale,v.scale);
      model.traverse(o=>{if(o instanceof THREE.Mesh){
        for(const m of Array.isArray(o.material)?o.material:[o.material]){
          if(m instanceof THREE.MeshStandardMaterial && /coat|wool|ruff|saddle|underside/i.test(m.name))m.color.multiply(new THREE.Color(v.tint));
        }
      }});
      const bounds=new THREE.Box3().setFromObject(model),size=bounds.getSize(new THREE.Vector3()),center=bounds.getCenter(new THREE.Vector3());
      model.position.set(-center.x,-bounds.min.y,-center.z);
      let triangles=0;model.traverse(o=>{if(o instanceof THREE.Mesh){o.castShadow=true;o.receiveShadow=true;triangles+=(o.geometry.index?.count??o.geometry.attributes.position.count)/3;}});
      const radius=Math.max(size.x,size.y,size.z);
      controls.target.set(0,size.y*.48,0);camera.position.copy(controls.target).add(new THREE.Vector3(radius*1.55,radius*.65,radius*1.65));
      controls.minDistance=radius*.65;controls.maxDistance=radius*5;controls.update();
      setStats(Math.round(triangles).toLocaleString('it-IT')+' triangoli · altezza '+size.y.toFixed(2)+' m');setStatus('Modello caricato');
    }).catch(()=>{if(!disposed)setStatus('Asset non disponibile');});
    const resize=()=>{const w=Math.max(1,el.clientWidth),h=Math.max(1,el.clientHeight);renderer.setSize(w,h);camera.aspect=w/h;camera.updateProjectionMatrix();};
    const observer=new ResizeObserver(resize);observer.observe(el);resize();
    const animate=()=>{controls.update();renderer.render(scene,camera);frame=requestAnimationFrame(animate);};animate();
    return()=>{disposed=true;cancelAnimationFrame(frame);observer.disconnect();controls.dispose();if(model)release(model);release(floor);key.shadow.dispose();renderer.dispose();renderer.domElement.remove();};
  },[selected,variant]);
  return <main style={{height:'100dvh',display:'flex',flexDirection:'column',background:'#1c3028',color:'#eee7d8',padding:12,gap:8,boxSizing:'border-box'}}>
    <header><strong>LINGUS · Animal Studio</strong><div style={{fontSize:12,opacity:.8}}>Prototipi anatomici · trascina per ruotare, pinch per zoom</div></header>
    <div style={{display:'flex',gap:6,flexWrap:'wrap'}}>{animals.map(([name],i)=><button key={name} aria-pressed={selected===i} onClick={()=>setSelected(i)} style={{padding:'10px 14px',background:selected===i?'#b89a61':'#34483c',color:selected===i?'#1c3028':'#eee7d8',border:'1px solid #a79b7e',borderRadius:8}}>{name}</button>)}</div>
    <div style={{display:'flex',gap:6,flexWrap:'wrap'}}>{variants.map((v,i)=><button key={v.name} aria-pressed={variant===i} onClick={()=>setVariant(i)} style={{padding:'8px 12px',background:variant===i?'#b89a61':'#34483c',color:variant===i?'#1c3028':'#eee7d8',border:'1px solid #a79b7e',borderRadius:8}}>{v.name}</button>)}</div>
    <div ref={host} style={{flex:1,minHeight:0,overflow:'hidden',borderRadius:10}}/>
    <footer role="status" style={{fontSize:12}}>{status} · {stats}</footer>
  </main>;
}
