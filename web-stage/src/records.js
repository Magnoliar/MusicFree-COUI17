import * as THREE from 'three';

import { createScratches } from './artwork.js';
import { createSlotAllocator } from './recordSlot.js';

const POOL_SIZE = 11;

/** 浠呮墽琛屼竴娆★細鎷嗗垎 CaseLid 閫忔槑澶ч潰涓庢敞濉戣竟妗嗘潗璐ㄧ粍锛屾墍鏈夋睜鍖栧敱鐗囬浂鎷疯礉澶嶇敤 */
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
 * 3D 鍞辩墖瀵硅薄姹犲伐鍘傦細
 * 1. 鍏ㄥ眬浠呮瀯寤?1 浠?CaseLid 鎷嗗垎鍑犱綍浣撲笌 1 浠?EdgesGeometry锛屾樉瀛橀浂鍊嶅锛? * 2. 鏈€澶氱淮鎸?13 涓父椹?3D 妲戒綅锛屽湪浠婃棩鎺ㄨ崘涓庢洸搴?鍦烘櫙鍒囨崲闂寸函澶嶇敤銆侀浂閿€姣侀噸寤猴紱
 * 3. 杩戞櫙锛坾d| <= 1.2锛変娇鐢ㄧ墿鐞嗘竻婕?+ 涓夌伅琛嶅皠鍏夌洏锛岃繙鏅紙|d| > 1.2锛夎嚜鍔ㄩ檷绾т负杞婚噺 Standard 鏉愯川銆? */
function createRecordPool(template, scene, renderer, artworkPipeline) {
    const { sharedLidGeometry, sharedLidEdgeGeometry } =
        buildSharedCaseGeometries(template);
    const scratchMap = createScratches();
    scratchMap.anisotropy = Math.min(
        4,
        renderer.capabilities.getMaxAnisotropy(),
    );

    // 鐒︾偣鍙婅繎閭诲敱鐗囦娇鐢ㄧ殑鍏ㄧ墿鐞嗛€忔槑浜氬厠鍔涙潗璐?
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

    // 鑳屾櫙鍞辩墖锛坾d| > 1.2锛変娇鐢ㄧ殑鏃犳竻婕嗐€佹棤鍑瑰嚫杞婚噺鏉愯川锛屽ぇ骞呴檷浣庣墖鍏冪潃鑹插櫒璐熻浇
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

    const allocateSlot = createSlotAllocator({
        template,
        scene,
        sharedLidGeometry,
        sharedLidEdgeGeometry,
        artworkPipeline,
        getIsLightTheme: () => isLightTheme,
        lidMaterialsHero,
        lidMaterialsLite,
        hubMat,
        rimHero,
        rimLite,
        innerHero,
        innerLite,
        slots,
    });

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
     * 灏嗗璞℃睜涓殑 3D 妲戒綅缁戝畾鑷冲綋鍓嶆粴鍔ㄤ綅缃懆鍥寸殑鍙绐楀彛锛?     * 灏介噺澶嶇敤鍚?ID 妲戒綅淇濇寔鐗╃悊杩炵画鎬э紝缁濅笉閿€姣佹垨閲嶅缓浠讳綍鍑犱綍浣撱€?     */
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

        // 绗竴閬嶏細淇濈暀浠嶅湪绐楀彛鍐呯殑鍚?ID 妲戒綅锛岄伩鍏嶅垪琛ㄥ鍒狅紙濡備笂鐢╀笉鎰熷叴瓒ｏ級鏃堕棯鐑佹垨璺冲彉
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

        // 绗簩閬嶏細灏嗘柊杩涘叆绐楀彛鐨勬洸鐩垎閰嶇粰绌洪棽妲戒綅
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

        // 闅愯棌澶氫綑妲戒綅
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

        // 鍚屾褰撳墠绐楀彛寮曠敤鐨勭汗鐞嗙櫧鍚嶅崟锛岄伩鍏?LRU 鍥炴敹姝ｅ湪鏄剧ず鐨勫皝闈笌涔﹁剨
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

    /** 鏀跺埌鏌愬紶灏侀潰瑙ｇ爜骞朵笂浼犲畬姣曠殑閫氱煡鍚庯紝绔嬪嵆鍒锋柊缁戝畾璇?URI 鐨勬墍鏈夋Ы浣?*/
    function onCoverUploaded(uri, texture) {
        for (let i = 0; i < slots.length; i += 1) {
            const slot = slots[i];
            if (slot.itemIndex >= 0 && slot.boundArtworkUri === uri) {
                slot.applyCover(texture);
            }
        }
    }

    /** 姣忓抚鏈€澶氭噿娓叉煋 1 寮犺窛鐒︾偣鏈€杩戠殑缂哄け涔﹁剨璐村浘锛岀‘淇濆垏鎹?50 棣栭浂鍗￠】 */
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

    // 棰勫垎閰嶆瘡甯х墿鐞嗘殏瀛樺悜閲忎笌鍥涘厓鏁帮紝纭繚 rAF 闆?GC 鍒嗛厤
    const targetPos = new THREE.Vector3();
    const targetRot = new THREE.Euler();
    const targetQuat = new THREE.Quaternion();
    const deltaVec = new THREE.Vector3();

    function easeVal(current, target, dt, speed) {
        return THREE.MathUtils.lerp(current, target, 1 - Math.exp(-speed * dt));
    }

    /** 鍗曟Ы浣嶇墿鐞嗗脊绨с€佹潗璐ㄥ垎绾ч檷杞戒笌瑙嗗彛鍓旈櫎鏇存柊锛堥浂瀵硅薄鍒嗛厤锛?*/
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

    /** 鍩轰簬褰撳墠鍙姹犲寲妲戒綅鍋氬皠绾挎嬀鍙栵紝杩斿洖鍛戒腑鐨勬洸鐩储寮?*/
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
