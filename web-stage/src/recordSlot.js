import * as THREE from 'three';

import { discMaterial } from './optics.js';

function createSlotAllocator({
    template,
    scene,
    sharedLidGeometry,
    sharedLidEdgeGeometry,
    artworkPipeline,
    getIsLightTheme,
    lidMaterialsHero,
    lidMaterialsLite,
    hubMat,
    rimHero,
    rimLite,
    innerHero,
    innerLite,
    slots,
}) {
    function allocateSlot() {
        const root = new THREE.Group();
        root.visible = false;
        const model = template.clone(true);
        model.scale.setScalar(10.5);
        root.add(model);

        const placeholder = artworkPipeline.getPlaceholder('init');
        const heroDiscMaterial = discMaterial(placeholder, getIsLightTheme());
        const liteDiscMaterial = new THREE.MeshStandardMaterial({
            map: placeholder,
            roughness: 0.28,
            metalness: 0.12,
            side: THREE.DoubleSide,
        });
        const spineMaterial = new THREE.MeshStandardMaterial({
            color: '#E0DFD5',
            roughness: 0.82,
            side: THREE.DoubleSide,
        });

        const parts = {};
        model.traverse(obj => {
            parts[obj.name] = obj;
            if (!obj.isMesh) return;
            if (obj.name === 'CaseLid') {
                if (sharedLidGeometry) obj.geometry = sharedLidGeometry;
                obj.material = lidMaterialsLite;
            } else if (obj.name === 'SpineInsert') {
                obj.material = spineMaterial;
                obj.visible = true;
            } else if (obj.name === 'FrontBooklet') {
                obj.material = hubMat;
                obj.visible = false;
            } else if (obj.name === 'DiscMesh') {
                obj.material = liteDiscMaterial;
            } else if (obj.name === 'DiscInnerRing') {
                obj.material = innerLite;
            } else if (obj.name === 'CenterHub') {
                obj.material = hubMat;
            } else {
                obj.material = rimLite;
            }
        });

        const disc = new THREE.Group();
        disc.name = 'DiscAssembly';
        disc.position.set(0.006, 0, -0.0003);
        model.add(disc);
        for (const name of ['DiscMesh', 'DiscInnerRing']) {
            const mesh = parts[name];
            if (mesh) {
                mesh.position.set(-0.006, 0, 0.0003);
                disc.add(mesh);
            }
        }

        const edgeMaterial = new THREE.LineBasicMaterial({
            color: getIsLightTheme() ? '#828B91' : '#A6B5BA',
            transparent: true,
            opacity: 0.16,
            depthWrite: false,
        });
        const edgeLine =
            sharedLidEdgeGeometry && parts.CaseLid
                ? new THREE.LineSegments(sharedLidEdgeGeometry, edgeMaterial)
                : null;
        if (edgeLine && parts.CaseLid) {
            parts.CaseLid.add(edgeLine);
        }

        scene.add(root);

        const slot = {
            root,
            model,
            parts,
            disc,
            heroDiscMaterial,
            liteDiscMaterial,
            spineMaterial,
            edgeMaterial,
            isHero: false,
            itemIndex: -1,
            boundId: '',
            boundArtworkUri: '',
            boundSpineKey: '',
            needsSpineRender: false,
            isPlaying: false,
            velocity: new THREE.Vector3(),
            settled: true,
            needsSnap: true,
            liftOffset: 0,
            setTier(wantHero) {
                if (slot.isHero === wantHero) return;
                slot.isHero = wantHero;
                if (parts.CaseLid) {
                    parts.CaseLid.material = wantHero
                        ? lidMaterialsHero
                        : lidMaterialsLite;
                }
                if (parts.CaseTray) {
                    parts.CaseTray.material = wantHero ? rimHero : rimLite;
                }
                if (parts.DiscInnerRing) {
                    parts.DiscInnerRing.material = wantHero
                        ? innerHero
                        : innerLite;
                }
                if (parts.DiscMesh) {
                    parts.DiscMesh.material = wantHero
                        ? heroDiscMaterial
                        : liteDiscMaterial;
                }
            },
            applyCover(texture) {
                if (heroDiscMaterial.uniforms.uArt.value !== texture) {
                    heroDiscMaterial.uniforms.uArt.value = texture;
                    heroDiscMaterial.uniformsNeedUpdate = true;
                }
                if (liteDiscMaterial.map !== texture) {
                    liteDiscMaterial.map = texture;
                    liteDiscMaterial.needsUpdate = true;
                }
            },
            applySpine(texture) {
                if (spineMaterial.map !== texture) {
                    spineMaterial.map = texture;
                    spineMaterial.color.set('#FFFFFF');
                    spineMaterial.needsUpdate = true;
                }
            },
            clearSpineMap() {
                if (spineMaterial.map !== null) {
                    spineMaterial.map = null;
                    spineMaterial.color.set('#E0DFD5');
                    spineMaterial.needsUpdate = true;
                }
            },
        };
        slots.push(slot);
        return slot;
    }

    return allocateSlot;
}

export { createSlotAllocator };
