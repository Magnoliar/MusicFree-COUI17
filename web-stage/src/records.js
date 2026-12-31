import * as THREE from 'three';

import { createArtwork, scratches } from './artwork.js';
import { discMaterial } from './optics.js';

function createRecordFactory(template,renderer) {
  const scratch=scratches();scratch.anisotropy=Math.min(4,renderer.capabilities.getMaxAnisotropy());
  // 移动端禁用高开销 transmission 全屏二次渲染 Pass，改用高通透物理清漆折射材质保 60-120fps
  const plastic=new THREE.MeshPhysicalMaterial({color:'#a9b8bf',metalness:.06,roughness:.045,
    transparent:true,opacity:.11,depthWrite:false,ior:1.58,clearcoat:1.0,clearcoatRoughness:.03,
    envMapIntensity:1.15,bumpMap:scratch,bumpScale:.000008,side:THREE.FrontSide,
  });
  const rim=new THREE.MeshPhysicalMaterial({color:'#232d33',metalness:.14,roughness:.10,
    transparent:true,opacity:.48,depthWrite:false,ior:1.58,clearcoat:.9,clearcoatRoughness:.04,
    envMapIntensity:1.25,side:THREE.FrontSide,
  });
  const inner=new THREE.MeshPhysicalMaterial({color:'#98a6ad',metalness:.25,roughness:.06,
    transparent:true,opacity:.46,depthWrite:false,ior:1.58,clearcoat:1.0,envMapIntensity:1.1,side:THREE.FrontSide,
  });
  const hub=new THREE.MeshStandardMaterial({color:'#1d2022',metalness:.25,roughness:.24});
  return (item,index)=>{
    const art=createArtwork(item,index),root=new THREE.Group(),model=template.clone(true);
    const material=discMaterial(art,index);model.scale.setScalar(20);root.add(model);
    const parts={};model.traverse(o=>{
      parts[o.name]=o;
      if(!o.isMesh)return;
      o.material=o.name==='CaseLid'?plastic:rim;
      if(o.name==='CaseLid'){
        // 大面透亮，注塑边框保留厚度；不把整片盒盖染成乳白色。
        const geometry=o.geometry.clone(),position=geometry.attributes.position,indices=geometry.index;
        geometry.clearGroups();const a=new THREE.Vector3(),b=new THREE.Vector3(),c=new THREE.Vector3();
        for(let i=0;i<indices.count;i+=3){
          a.fromBufferAttribute(position,indices.getX(i));b.fromBufferAttribute(position,indices.getX(i+1));c.fromBufferAttribute(position,indices.getX(i+2));
          const area=b.sub(a).cross(c.sub(a)).length()*.5;
          const materialIndex=area>.001?1:0,last=geometry.groups.at(-1);
          if(last?.materialIndex===materialIndex)last.count+=3;
          else geometry.addGroup(i,3,materialIndex);
        }
        o.geometry=geometry;o.material=[rim,plastic];
      }
      if(o.name==='SpineInsert')o.material=new THREE.MeshStandardMaterial({map:art.spine,roughness:.83,side:THREE.DoubleSide});
      if(o.name==='FrontBooklet'){
        o.material=new THREE.MeshStandardMaterial({map:art.cover,roughness:.58,side:THREE.DoubleSide});
        o.visible=false;
      }
      if(o.name==='DiscMesh')o.material=material;
      if(o.name==='DiscInnerRing')o.material=inner;
      if(o.name==='CenterHub')o.material=hub;
    });
    const disc=new THREE.Group();disc.name='DiscAssembly';disc.position.set(.006,0,-.0003);
    model.add(disc);
    for(const name of ['DiscMesh','DiscInnerRing']){
      const mesh=parts[name];mesh.position.set(-.006,0,.0003);disc.add(mesh);
    }
    // 仅给盒盖外棱保留克制折光边，避免多张叠加时透出杂乱灰网
    const edges=[];
    for(const name of ['CaseLid']){
      const edge=new THREE.LineSegments(new THREE.EdgesGeometry(parts[name].geometry,36),
        new THREE.LineBasicMaterial({color:'#a6b5ba',transparent:true,opacity:.20,depthWrite:false}));
      parts[name].add(edge);edges.push(edge);
    }
    async function updateArtwork(dataUri) {
      if(typeof dataUri!=='string'||!dataUri)return;
      const image=await new Promise((resolve,reject)=>{const img=new Image();img.onload=()=>resolve(img);img.onerror=reject;img.src=dataUri;});
      const canvas=document.createElement('canvas');canvas.width=512;canvas.height=512;const ctx=canvas.getContext('2d');
      ctx.drawImage(image,0,0,512,512);
      const texture=new THREE.CanvasTexture(canvas);texture.colorSpace=THREE.SRGBColorSpace;texture.flipY=false;texture.anisotropy=4;
      const old=art.cover;
      const coverMaterial=parts.FrontBooklet?.material;
      if(coverMaterial){coverMaterial.map=texture;coverMaterial.needsUpdate=true;}
      // 同步刷新光盘主着色器 uArt，让真实专辑封面直接印在 120mm 彩虹光盘上
      material.uniforms.uArt.value=texture;
      material.uniformsNeedUpdate=true;
      art.cover=texture;
      if(old&&old!==texture)old.dispose();
    }
    return {root,model,parts,disc,material,item,art,edges,open:0,eject:0,spin:0,press:1,updateArtwork,
      velocity:new THREE.Vector3(),position:new THREE.Vector3(),rotation:new THREE.Euler(),
      dispose(){
        root.removeFromParent();Object.values(art).forEach(t=>t.dispose());material.dispose();
        parts.SpineInsert.material.dispose();parts.FrontBooklet.material.dispose();
        parts.CaseLid.geometry.dispose();
        edges.forEach(e=>{e.geometry.dispose();e.material.dispose();});
      },
    };
  };
}
export { createRecordFactory };
