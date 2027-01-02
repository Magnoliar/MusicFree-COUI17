import * as THREE from 'three';

import { createScratches } from './artwork.js';
import { discMaterial } from './optics.js';

const POOL_SIZE = 11;

/** 仅执行一次：拆分 CaseLid 透明大面与注塑边框材质组，所有池化唱片零拷贝复用 */
function buildSharedCaseGeometries(template) {
    let sharedLidGeometry = null;
    let sharedLidEdgeGeometry = null;

    template.traverse(obj => {
        if (!obj.isMesh || obj.name !== 'CaseLid' || sharedLidGeometry) return;
        const geometry = obj.geometry.clone();
        const position = geometry.attributes.position;
        const indices = geometry.index;
        geometry.clearGroups();

        const a = new THREE.Vector3();
        const b = new THREE.Vector3();
        const c = new THREE.Vector3();
        for (let i = 0; i < indices.count; i += 3) {
            a.fromBufferAttribute(position, indices.getX(i));
            b.fromBufferAttribute(position, indices.getX(i + 1));
            c.fromBufferAttribute(position, indices.getX(i + 2));
            const area = b.sub(a).cross(c.sub(a)).length() * 0.5;
            const materialIndex = area > 0.001 ? 1 : 0;
            const last = geometry.groups[geometry.groups.length - 1];
            if (last && last.materialIndex === materialIndex) {
                last.count += 3;
            } else {
                geometry.addGroup(i, 3, materialIndex);
            }
        }
        sharedLidGeometry = geometry;
        sharedLidEdgeGeometry = new THREE.EdgesGeometry(geometry, 36);
    });

    return { sharedLidGeometry, sharedLidEdgeGeometry };
}

function makeSpineKey(item, index) {
    return `${item.id}|${item.title}|${item.artist}|${
        item.inNas ? 1 : 0
    }|${index}`;
}

/**
 * 3D 唱片对象池工厂：
 * 1. 全局仅构建 1 份 CaseLid 拆分几何体与 1 份 EdgesGeometry，显存零倍增；
 * 2. 最多维持 13 个常驻 3D 槽位，在今日推荐与曲库/场景切换间纯复用、零销毁重建；
 * 3. 近景（|d| <= 1.2）使用物理清漆 + 三灯衍射光盘，远景（|d| > 1.2）自动降级为轻量 Standard 材质。
 */
function createRecordPool(template, scene, renderer, artworkPipeline) {
    const { sharedLidGeometry, sharedLidEdgeGeometry } =
        buildSharedCaseGeometries(template);
    const scratchMap = createScratches();
    scratchMap.anisotropy = Math.min(
        4,
        renderer.capabilities.getMaxAnisotropy(),
    );

    // 焦点及近邻唱片使用的全物理透明亚克力材质
    const plasticHero = new THREE.MeshPhysicalMaterial({
        color: '#B4C4CC',
        metalness: 0.05,
        roughness: 0.045,
        transparent: true,
        opacity: 0.12,
        depthWrite: false,
        ior: 1.58,
        clearcoat: 1.0,
        clearcoatRoughness: 0.03,
        envMapIntensity: 1.12,
        bumpMap: scratchMap,
        bumpScale: 0.000008,
        side: THREE.FrontSide,
    });
    const rimHero = new THREE.MeshPhysicalMaterial({
        color: '#253038',
        metalness: 0.14,
        roughness: 0.1,
        transparent: true,
        opacity: 0.46,
        depthWrite: false,
        ior: 1.58,
        clearcoat: 0.9,
        clearcoatRoughness: 0.04,
        envMapIntensity: 1.2,
        side: THREE.FrontSide,
    });
    const innerHero = new THREE.MeshPhysicalMaterial({
        color: '#98A6AD',
        metalness: 0.22,
        roughness: 0.06,
        transparent: true,
        opacity: 0.44,
        depthWrite: false,
        ior: 1.58,
        clearcoat: 1.0,
        envMapIntensity: 1.1,
        side: THREE.FrontSide,
    });

    // 背景唱片（|d| > 1.2）使用的无清漆、无凹凸轻量材质，大幅降低片元着色器负载
    const plasticLite = new THREE.MeshStandardMaterial({
        color: '#B4C4CC',
        metalness: 0.04,
        roughness: 0.12,
        transparent: true,
        opacity: 0.11,
        depthWrite: false,
        side: THREE.FrontSide,
    });
    const rimLite = new THREE.MeshStandardMaterial({
        color: '#253038',
        metalness: 0.1,
        roughness: 0.2,
        transparent: true,
        opacity: 0.42,
        depthWrite: false,
        side: THREE.FrontSide,
    });
    const innerLite = new THREE.MeshStandardMaterial({
        color: '#98A6AD',
        metalness: 0.16,
        roughness: 0.16,
        transparent: true,
        opacity: 0.4,
        depthWrite: false,
        side: THREE.FrontSide,
    });

    const lidMaterialsHero = [rimHero, plasticHero];
    const lidMaterialsLite = [rimLite, plasticLite];
    const hubMat = new THREE.MeshStandardMaterial({
        color: '#1D2022',
        metalness: 0.22,
        roughness: 0.26,
    });

    const slots = [];
    let isLightTheme = false;

    function allocateSlot() {
        const root = new THREE.Group();
        root.visible = false;
        const model = template.clone(true);
        model.scale.setScalar(10.5);
        root.add(model);

        const placeholder = artworkPipeline.getPlaceholder('init');
        const heroDiscMaterial = discMaterial(placeholder, isLightTheme);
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
            color: isLightTheme ? '#828B91' : '#A6B5BA',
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

    function ensurePoolCount(needed) {
        const cap = Math.min(POOL_SIZE, needed);
        while (slots.length < cap) {
            allocateSlot();
        }
    }

    function setTheme(isLight) {
        isLightTheme = Boolean(isLight);
        plasticHero.color.set(isLightTheme ? '#F2F4F6' : '#B4C4CC');
        plasticHero.opacity = isLightTheme ? 0.14 : 0.12;
        plasticHero.envMapIntensity = isLightTheme ? 0.85 : 1.12;
        rimHero.color.set(isLightTheme ? '#CDD3D7' : '#253038');
        rimHero.opacity = isLightTheme ? 0.34 : 0.46;
        rimHero.envMapIntensity = isLightTheme ? 0.9 : 1.2;
        innerHero.color.set(isLightTheme ? '#DCE2E6' : '#98A6AD');
        innerHero.opacity = isLightTheme ? 0.42 : 0.44;
        plasticLite.color.set(isLightTheme ? '#F2F4F6' : '#B4C4CC');
        plasticLite.opacity = isLightTheme ? 0.12 : 0.11;
        rimLite.color.set(isLightTheme ? '#CDD3D7' : '#253038');
        rimLite.opacity = isLightTheme ? 0.3 : 0.42;
        innerLite.color.set(isLightTheme ? '#DCE2E6' : '#98A6AD');
        innerLite.opacity = isLightTheme ? 0.36 : 0.4;
        hubMat.color.set(isLightTheme ? '#C9CFD2' : '#1D2022');
        for (let i = 0; i < slots.length; i += 1) {
            slots[i].heroDiscMaterial.uniforms.uLight.value = isLightTheme
                ? 1.0
                : 0.0;
        }
    }

    /**
     * 将对象池中的 3D 槽位绑定至当前滚动位置周围的可视窗口，
     * 尽量复用同 ID 槽位保持物理连续性，绝不销毁或重建任何几何体。
     */
    function syncWindow(
        items,
        activeIndex,
        scroll,
        playingMediaKey,
        snapNewSlots = false,
    ) {
        if (!items.length) {
            for (let i = 0; i < slots.length; i += 1) {
                slots[i].itemIndex = -1;
                slots[i].boundId = '';
                slots[i].boundArtworkUri = '';
                slots[i].boundSpineKey = '';
                slots[i].needsSpineRender = false;
                slots[i].root.visible = false;
                slots[i].settled = true;
            }
            artworkPipeline.setPinnedCovers(new Set());
            artworkPipeline.setPinnedSpines(new Set());
            return;
        }

        ensurePoolCount(items.length);

        const center = Math.max(
            0,
            Math.min(items.length - 1, Math.round(scroll)),
        );
        const half = Math.floor(POOL_SIZE / 2);
        let start = Math.max(0, center - half);
        let end = Math.min(items.length - 1, start + POOL_SIZE - 1);
        start = Math.max(0, end - POOL_SIZE + 1);

        const desiredById = new Map();
        for (let idx = start; idx <= end; idx += 1) {
            desiredById.set(items[idx].id, idx);
        }

        const assignedIndices = new Set();
        const freeSlots = [];

        // 第一遍：保留仍在窗口内的同 ID 槽位，避免列表增删（如上甩不感兴趣）时闪烁或跳变
        for (let i = 0; i < slots.length; i += 1) {
            const slot = slots[i];
            const nextIdx = slot.boundId
                ? desiredById.get(slot.boundId)
                : undefined;
            if (nextIdx !== undefined && !assignedIndices.has(nextIdx)) {
                assignedIndices.add(nextIdx);
                bindSlotData(
                    slot,
                    items[nextIdx],
                    nextIdx,
                    activeIndex,
                    playingMediaKey,
                    false,
                );
            } else {
                freeSlots.push(slot);
            }
        }

        // 第二遍：将新进入窗口的曲目分配给空闲槽位
        let freeCursor = 0;
        for (let idx = start; idx <= end; idx += 1) {
            if (assignedIndices.has(idx)) continue;
            const slot = freeSlots[freeCursor];
            freeCursor += 1;
            if (!slot) break;
            const isOffscreenEntry =
                snapNewSlots || Math.abs(idx - scroll) > 3.5;
            bindSlotData(
                slot,
                items[idx],
                idx,
                activeIndex,
                playingMediaKey,
                isOffscreenEntry,
            );
        }

        // 隐藏多余槽位
        for (let i = freeCursor; i < freeSlots.length; i += 1) {
            const slot = freeSlots[i];
            slot.itemIndex = -1;
            slot.boundId = '';
            slot.boundArtworkUri = '';
            slot.boundSpineKey = '';
            slot.needsSpineRender = false;
            slot.root.visible = false;
            slot.settled = true;
        }

        // 同步当前窗口引用的纹理白名单，避免 LRU 回收正在显示的封面与书脊
        const pinnedCovers = new Set();
        const pinnedSpines = new Set();
        for (let i = 0; i < slots.length; i += 1) {
            const slot = slots[i];
            if (slot.itemIndex < 0) continue;
            if (slot.boundArtworkUri) pinnedCovers.add(slot.boundArtworkUri);
            if (slot.boundSpineKey) pinnedSpines.add(slot.boundSpineKey);
        }
        artworkPipeline.setPinnedCovers(pinnedCovers);
        artworkPipeline.setPinnedSpines(pinnedSpines);
    }

    function bindSlotData(
        slot,
        item,
        index,
        activeIndex,
        playingMediaKey,
        snapPosition,
    ) {
        const idChanged = slot.boundId !== item.id;
        slot.itemIndex = index;
        slot.boundId = item.id;
        if (snapPosition) {
            slot.needsSnap = true;
            slot.velocity.set(0, 0, 0);
            slot.liftOffset = 0;
        }

        const artworkUri = typeof item.artwork === 'string' ? item.artwork : '';
        if (idChanged || slot.boundArtworkUri !== artworkUri) {
            slot.boundArtworkUri = artworkUri;
            const cachedCover = artworkPipeline.getCachedCover(artworkUri);
            if (cachedCover) {
                slot.applyCover(cachedCover);
            } else {
                slot.applyCover(artworkPipeline.getPlaceholder(item.id));
                if (artworkUri) {
                    artworkPipeline.requestCover(
                        artworkUri,
                        Math.abs(index - activeIndex),
                    );
                }
            }
        }

        const spineKey = makeSpineKey(item, index);
        if (slot.boundSpineKey !== spineKey) {
            slot.boundSpineKey = spineKey;
            const cachedSpine = artworkPipeline.getCachedSpine(spineKey);
            if (cachedSpine) {
                slot.applySpine(cachedSpine);
                slot.needsSpineRender = false;
            } else {
                slot.clearSpineMap();
                slot.needsSpineRender = true;
            }
        }

        const matchesPlaying = Boolean(
            playingMediaKey &&
                (item.mediaKey === playingMediaKey ||
                    item.id === playingMediaKey),
        );
        slot.isPlaying = matchesPlaying;
        slot.heroDiscMaterial.uniforms.uPlaying.value = matchesPlaying
            ? 1.0
            : 0.0;
    }

    /** 收到某张封面解码并上传完毕的通知后，立即刷新绑定该 URI 的所有槽位 */
    function onCoverUploaded(uri, texture) {
        for (let i = 0; i < slots.length; i += 1) {
            const slot = slots[i];
            if (slot.itemIndex >= 0 && slot.boundArtworkUri === uri) {
                slot.applyCover(texture);
            }
        }
    }

    /** 每帧最多懒渲染 1 张距焦点最近的缺失书脊贴图，确保切换 50 首零卡顿 */
    function flushOneSpine(activeIndex, items) {
        let bestSlot = null;
        let bestDist = Infinity;
        for (let i = 0; i < slots.length; i += 1) {
            const slot = slots[i];
            if (slot.itemIndex < 0 || !slot.needsSpineRender) continue;
            const dist = Math.abs(slot.itemIndex - activeIndex);
            if (dist < bestDist) {
                bestDist = dist;
                bestSlot = slot;
            }
        }
        if (!bestSlot) return false;
        const item = items[bestSlot.itemIndex];
        if (!item) {
            bestSlot.needsSpineRender = false;
            return false;
        }
        const tex = artworkPipeline.createAndCacheSpine(
            bestSlot.boundSpineKey,
            item,
            bestSlot.itemIndex,
        );
        bestSlot.applySpine(tex);
        bestSlot.needsSpineRender = false;
        return true;
    }

    function hasPendingSpines() {
        for (let i = 0; i < slots.length; i += 1) {
            if (slots[i].itemIndex >= 0 && slots[i].needsSpineRender)
                return true;
        }
        return false;
    }

    function updatePlayingKey(items, playingMediaKey) {
        for (let i = 0; i < slots.length; i += 1) {
            const slot = slots[i];
            if (slot.itemIndex < 0) continue;
            const item = items[slot.itemIndex];
            const matches = Boolean(
                item &&
                    playingMediaKey &&
                    (item.mediaKey === playingMediaKey ||
                        item.id === playingMediaKey),
            );
            slot.isPlaying = matches;
            slot.heroDiscMaterial.uniforms.uPlaying.value = matches ? 1.0 : 0.0;
        }
    }

    // 预分配每帧物理暂存向量与四元数，确保 rAF 零 GC 分配
    const targetPos = new THREE.Vector3();
    const targetRot = new THREE.Euler();
    const targetQuat = new THREE.Quaternion();
    const deltaVec = new THREE.Vector3();

    function easeVal(current, target, dt, speed) {
        return THREE.MathUtils.lerp(current, target, 1 - Math.exp(-speed * dt));
    }

    /** 单槽位物理弹簧、材质分级降载与视口剔除更新（零对象分配） */
    function animateSlot(
        slot,
        dt,
        scroll,
        activeIndex,
        shelfMix,
        activeLift,
        pullPreview,
        isDislikeLocked,
    ) {
        const idx = slot.itemIndex;
        const d = idx - scroll;
        const absD = Math.abs(d);
        if (idx < 0 || absD > 3.6) {
            slot.root.visible = false;
            slot.settled = true;
            return;
        }

        slot.root.visible = true;
        const isSelected = idx === activeIndex;
        slot.setTier(absD <= 1.2);

        const wx = d * 1.08;
        const wy = 0.34 + Math.sin(d * 0.82) * 0.46 - d * 0.11;
        const wz = -absD * 0.52;
        const sry = absD < 0.1 ? 1.43 : d < 0 ? 0.91 : -0.91;

        let liftY = 0;
        let liftZ = 0;
        let liftTiltX = 0;
        if (isSelected && isDislikeLocked) {
            liftY = slot.liftOffset * 1.15;
            liftZ = slot.liftOffset * 0.25;
            liftTiltX = -slot.liftOffset * 0.24;
        } else {
            if (slot.liftOffset !== 0) {
                slot.liftOffset = easeVal(slot.liftOffset, 0, dt, 16);
                if (Math.abs(slot.liftOffset) < 0.001) slot.liftOffset = 0;
            }
            if (isSelected) {
                liftY = slot.liftOffset * 1.15 + activeLift * 0.16;
                liftZ = slot.liftOffset * 0.25 + activeLift * 0.36;
                liftTiltX = -slot.liftOffset * 0.24 - activeLift * 0.06;
            }
        }

        targetPos.set(
            THREE.MathUtils.lerp(wx, d * 0.96 + 0.02, shelfMix),
            THREE.MathUtils.lerp(wy, 0.26, shelfMix) +
                liftY -
                pullPreview * 0.35,
            THREE.MathUtils.lerp(wz, -absD * 0.82, shelfMix) + liftZ,
        );
        targetRot.set(
            THREE.MathUtils.lerp(0.06, 0, shelfMix) + liftTiltX,
            THREE.MathUtils.lerp(-0.16 - d * 0.22, sry, shelfMix),
            THREE.MathUtils.lerp(-0.14 + d * 0.17, 0, shelfMix),
        );
        targetQuat.setFromEuler(targetRot);

        if (slot.needsSnap) {
            slot.needsSnap = false;
            slot.root.position.copy(targetPos);
            slot.root.quaternion.copy(targetQuat);
            slot.velocity.set(0, 0, 0);
        } else {
            deltaVec.subVectors(targetPos, slot.root.position);
            slot.velocity.addScaledVector(deltaVec, dt * 92);
            slot.velocity.multiplyScalar(Math.exp(-dt * 17));
            slot.root.position.addScaledVector(slot.velocity, dt);
            slot.root.quaternion.slerp(targetQuat, 1 - Math.exp(-dt * 9));
        }

        const baseScale = THREE.MathUtils.lerp(
            isSelected ? 11.2 : 9.6,
            isSelected ? 15.8 : 10.6,
            shelfMix,
        );
        slot.model.scale.setScalar(
            baseScale * (1 + (isSelected ? activeLift * 0.045 : 0)),
        );

        if (slot.isPlaying) {
            slot.edgeMaterial.color.set(isLightTheme ? '#243122' : '#D8ED9C');
            slot.edgeMaterial.opacity = isSelected ? 0.44 : 0.28;
        } else {
            slot.edgeMaterial.color.set(isLightTheme ? '#7E888E' : '#A6B5BA');
            slot.edgeMaterial.opacity = isSelected
                ? isLightTheme
                    ? 0.24
                    : 0.28
                : isLightTheme
                ? 0.1
                : 0.14;
        }

        slot.settled =
            slot.root.position.distanceToSquared(targetPos) < 0.000009 &&
            slot.root.quaternion.angleTo(targetQuat) < 0.0015 &&
            slot.velocity.lengthSq() < 0.0001 &&
            Math.abs(slot.liftOffset) < 0.001;
    }

    const raycaster = new THREE.Raycaster();
    const pointerNdc = new THREE.Vector2();
    const pickRoots = [];

    /** 基于当前可见池化槽位做射线拾取，返回命中的曲目索引 */
    function pickItemIndex(
        clientX,
        clientY,
        viewportWidth,
        viewportHeight,
        camera,
    ) {
        pickRoots.length = 0;
        for (let i = 0; i < slots.length; i += 1) {
            if (slots[i].root.visible && slots[i].itemIndex >= 0)
                pickRoots.push(slots[i].root);
        }
        if (!pickRoots.length) return -1;
        pointerNdc.set(
            (clientX / viewportWidth) * 2 - 1,
            -(clientY / viewportHeight) * 2 + 1,
        );
        raycaster.setFromCamera(pointerNdc, camera);
        const hit = raycaster
            .intersectObjects(pickRoots, true)
            .find(h => h.object.isMesh);
        if (!hit) return -1;
        let obj = hit.object;
        while (obj && obj.parent !== scene) obj = obj.parent;
        for (let i = 0; i < slots.length; i += 1) {
            if (slots[i].root === obj) return slots[i].itemIndex;
        }
        return -1;
    }

    function getSlotByItemIndex(targetIndex) {
        for (let i = 0; i < slots.length; i += 1) {
            if (slots[i].itemIndex === targetIndex) return slots[i];
        }
        return null;
    }

    return {
        slots,
        setTheme,
        syncWindow,
        onCoverUploaded,
        flushOneSpine,
        hasPendingSpines,
        updatePlayingKey,
        animateSlot,
        pickItemIndex,
        getSlotByItemIndex,
    };
}

export { createRecordPool };
