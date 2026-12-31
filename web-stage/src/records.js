import * as THREE from 'three';

import { createArtwork, scratches } from './artwork.js';
import { discMaterial } from './optics.js';

function createRecordFactory(template,renderer) {
  const scratch=scratches();scratch.anisotropy=renderer.capabilities.getMaxAnisotropy();
  const plastic=new THREE.MeshPhysicalMaterial({color:'#88979d',metalness:0,roughness:.035,
    transmission:.98,transparent:true,opacity:.12,depthWrite:false,thickness:.0011,ior:1.58,clearcoat:.25,clearcoatRoughness:.035,
    envMapIntensity:.28,bumpMap:scratch,bumpScale:.000007,side:THREE.FrontSide,
    attenuationColor:'#6d858b',attenuationDistance:.2,
  });
  const rim=plastic.clone();rim.color.set('#1e292e');rim.transmission=.58;rim.opacity=.78;rim.roughness=.09;rim.envMapIntensity=.65;
  const inner=new THREE.MeshPhysicalMaterial({color:'#859399',transmission:.88,ior:1.58,
    roughness:.045,metalness:.2,thickness:.0012,side:THREE.FrontSide,envMapIntensity:.55});
  const hub=new THREE.MeshStandardMaterial({color:'#212522',metalness:.23,roughness:.22});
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
    // Molded reflective edge, an actual 3D line mesh, not a screen overlay.
    const edges=[];
    for(const name of ['CaseTray','CaseLid']){
      const edge=new THREE.LineSegments(new THREE.EdgesGeometry(parts[name].geometry,27),
        new THREE.LineBasicMaterial({color:'#a6b5ba',transparent:true,opacity:.22,depthWrite:false}));
      parts[name].add(edge);edges.push(edge);
    }
    async function updateArtwork(dataUri) {
      if(typeof dataUri!=='string'||!dataUri)return;
      const image=await new Promise((resolve,reject)=>{const img=new Image();img.onload=()=>resolve(img);img.onerror=reject;img.src=dataUri;});
      const canvas=document.createElement('canvas');canvas.width=768;canvas.height=768;const ctx=canvas.getContext('2d');ctx.drawImage(image,0,0,768,768);
      const texture=new THREE.CanvasTexture(canvas);texture.colorSpace=THREE.SRGBColorSpace;texture.flipY=false;texture.anisotropy=4;
      const coverMaterial=parts.FrontBooklet?.material;
      if(coverMaterial?.map)coverMaterial.map.dispose();
      if(coverMaterial){coverMaterial.map=texture;coverMaterial.needsUpdate=true;}
      art.cover=texture;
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
