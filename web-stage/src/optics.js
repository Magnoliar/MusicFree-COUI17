import * as THREE from 'three';

function studio(renderer) {
  const scene=new THREE.Scene();scene.background=new THREE.Color('#07090c');
  // 三盏真实有面积的条形灯进入 PMREM，生成折射与镜面高光。
  [[-3,3,4,1.3,7,18],[4,1,2,.65,6,12],[0,-4,3,6,.45,9]].forEach(([x,y,z,w,h,p],i)=>{
    const lamp=new THREE.Mesh(new THREE.PlaneGeometry(w,h),new THREE.MeshBasicMaterial({
      color:new THREE.Color(i===1?'#e1eaff':'#ffffff').multiplyScalar(p),side:THREE.DoubleSide,
    }));lamp.position.set(x,y,z);lamp.lookAt(0,0,0);scene.add(lamp);
  });
  const pmrem=new THREE.PMREMGenerator(renderer);
  const target=pmrem.fromScene(scene,.035,.1,30);
  scene.traverse(o=>{o.geometry?.dispose();o.material?.dispose();});pmrem.dispose();
  return target;
}
const vertex=`
varying vec2 vUv;varying vec3 vPosition;varying vec3 vNormal;varying vec3 vRadial;
void main(){vUv=uv;vec4 world=modelMatrix*vec4(position,1.0);vPosition=world.xyz;
vNormal=normalize(mat3(modelMatrix)*normal);
vRadial=normalize(mat3(modelMatrix)*vec3(uv-.5,0.0));
gl_Position=projectionMatrix*viewMatrix*world;}`;
const fragment=`
precision highp float;
uniform sampler2D uArt;uniform sampler2D uEtched;
uniform vec3 uBase;uniform float uMetal;uniform float uLight;
varying vec2 vUv;varying vec3 vPosition;varying vec3 vNormal;varying vec3 vRadial;
vec3 spectrum(float wavelength){
  vec3 c=vec3(exp(-pow((wavelength-615.0)/49.0,2.0)),
    exp(-pow((wavelength-540.0)/39.0,2.0)),exp(-pow((wavelength-451.0)/32.0,2.0)));
  return c;
}
void main(){
  vec2 p=vUv-.5;float r=length(p);
  vec3 N=normalize(vNormal);if(!gl_FrontFacing)N=-N;
  vec3 V=normalize(cameraPosition-vPosition), radial=normalize(vRadial);
  vec3 rain=vec3(0.0);float silver=0.0;
  for(int i=0;i<3;i++){
    vec3 lamp=i==0?vec3(-4.0,5.0,7.0):(i==1?vec3(5.0,2.0,6.0):vec3(-2.0,-5.0,4.0));
    vec3 L=normalize(lamp-vPosition);
    // CD groove pitch 1600 nm. First, second and third diffraction orders.
    vec3 directions=L+V;
    float pathDifferenceNm=1600.0*abs(dot(directions,radial));
    for(int order=1;order<=3;order++){
      float wavelength=pathDifferenceNm/float(order);
      rain+=spectrum(wavelength)*(.62/float(order));
    }
    vec3 H=normalize(L+V);float strip=pow(max(0.0,dot(N,H)),38.0);
    silver+=strip*.30;
  }
  float grooves=.5+.5*sin(r*15500.0);
  float brushed=.5+.5*sin(atan(p.y,p.x)*2.0+1.0);
  vec3 metal=uBase*(.79+.15*brushed)+silver;
  metal+=rain*.40;
  metal+=grooves*.013;
  vec4 art=texture2D(uArt,vUv);
  vec3 printed=art.rgb*(.96+silver*.18)+rain*.22;
  vec3 color=mix(printed,metal,uMetal);
  vec4 label=texture2D(uEtched,vUv);
  color=mix(color,label.rgb*.35,label.a*uMetal*.96);
  float edge=smoothstep(.494,.498,r);
  color=mix(color,vec3(.69,.75,.79)+rain*.15,edge*.9);
  gl_FragColor=vec4(color,1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
function discMaterial(art,index) {
  const colors=['#a2baca','#ccc2a1','#b6c1ca','#b6a8c1'];
  return new THREE.ShaderMaterial({vertexShader:vertex,fragmentShader:fragment,
    uniforms:{uArt:{value:art.cover},uEtched:{value:art.etched},
      uBase:{value:new THREE.Color(colors[index%4])},uMetal:{value:0},uLight:{value:0}},
    side:THREE.DoubleSide,
  });
}

function depthOfField(renderer,scene,camera) {
  const target=new THREE.WebGLRenderTarget(1,1,{type:THREE.HalfFloatType,depthBuffer:true});
  target.depthTexture=new THREE.DepthTexture(1,1,THREE.UnsignedIntType);
  const uniforms={tColor:{value:target.texture},tDepth:{value:target.depthTexture},
    resolution:{value:new THREE.Vector2()},focus:{value:11},near:{value:.1},far:{value:70},
    strength:{value:1},background:{value:new THREE.Color()},};
  const material=new THREE.ShaderMaterial({uniforms,depthTest:false,depthWrite:false,
    vertexShader:'varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}',
    fragmentShader:`
      varying vec2 vUv;uniform sampler2D tColor,tDepth;
      uniform vec2 resolution;uniform float focus,near,far,strength;uniform vec3 background;
      float viewDepth(float z){return near*far/(far-z*(far-near));}
      void main(){
        float z=viewDepth(texture2D(tDepth,vUv).x);
        float radius=min(5.5,max(0.,abs(z-focus)-1.0)*1.15)*strength;
        if(z>far*.98)radius=0.;
        vec3 col=texture2D(tColor,vUv).rgb;float total=1.;
        for(int i=0;i<16;i++){
          float a=float(i)*2.39996323;
          vec2 offset=vec2(cos(a),sin(a))*sqrt((float(i)+.5)/16.)*radius/resolution;
          float d=viewDepth(texture2D(tDepth,vUv+offset).x);
          float weight=exp(-abs(d-z)*.6);
          col+=texture2D(tColor,vUv+offset).rgb*weight;total+=weight;
        }
        col/=total;
        float edge=smoothstep(.30,.52,abs(vUv.x-.5))*.24;
        col=mix(col,background,edge);
        gl_FragColor=vec4(col,1.);
        #include <colorspace_fragment>
      }`,
  });
  const postScene=new THREE.Scene(),postCamera=new THREE.Camera();
  postScene.add(new THREE.Mesh(new THREE.PlaneGeometry(2,2),material));
  return {
    resize(w,h){target.setSize(w,h);uniforms.resolution.value.set(w,h);},
    render(focus,bg,strength=1){
      uniforms.focus.value=focus;uniforms.background.value.copy(bg);uniforms.strength.value=strength;
      renderer.setRenderTarget(target);renderer.render(scene,camera);
      renderer.setRenderTarget(null);renderer.render(postScene,postCamera);
    },
  };
}
export { studio, discMaterial, depthOfField };
