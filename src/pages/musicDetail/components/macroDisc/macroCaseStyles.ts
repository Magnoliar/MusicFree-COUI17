/**
 * 局部放大双宽透明 CD 盒舞台样式表
 * 独立抽离以保持 MacroJewelCaseStage 逻辑专注并满足仓库单文件行数规范
 */
import { StyleSheet } from 'react-native';

export const macroCaseStyles = StyleSheet.create({
    viewportClip: {
        width: '100%',
        overflow: 'hidden',
        justifyContent: 'center',
        position: 'relative',
    },
    caseTrack: {
        flexDirection: 'row',
        alignItems: 'center',
    },
    leftLid: {
        backgroundColor: 'rgba(24, 27, 34, 0.72)',
        borderTopLeftRadius: 12,
        borderBottomLeftRadius: 12,
        borderTopRightRadius: 4,
        borderBottomRightRadius: 4,
        overflow: 'hidden',
        position: 'relative',
    },
    lidAcrylicRim: {
        ...StyleSheet.absoluteFill,
        borderTopWidth: StyleSheet.hairlineWidth,
        borderBottomWidth: StyleSheet.hairlineWidth,
        borderRightWidth: StyleSheet.hairlineWidth,
        borderColor: 'rgba(255, 255, 255, 0.16)',
        borderTopLeftRadius: 12,
        borderBottomLeftRadius: 12,
        borderTopRightRadius: 4,
        borderBottomRightRadius: 4,
    },
    bookletInner: {
        flex: 1,
        paddingVertical: 10,
        position: 'relative',
    },
    lyricSlot: {
        flex: 1,
    },
    expandCornerBtn: {
        position: 'absolute',
        top: 10,
        right: 10,
        width: 30,
        height: 30,
        borderRadius: 15,
        backgroundColor: 'rgba(255, 255, 255, 0.08)',
        alignItems: 'center',
        justifyContent: 'center',
    },
    spine: {
        backgroundColor: 'rgba(255, 255, 255, 0.09)',
        borderTopWidth: StyleSheet.hairlineWidth,
        borderBottomWidth: StyleSheet.hairlineWidth,
        borderColor: 'rgba(255, 255, 255, 0.18)',
    },
    spineInner: {
        flex: 1,
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingVertical: 16,
        position: 'relative',
    },
    spineGrooveLeft: {
        position: 'absolute',
        left: 3,
        top: 10,
        bottom: 10,
        width: StyleSheet.hairlineWidth,
        backgroundColor: 'rgba(255, 255, 255, 0.16)',
    },
    spineGrooveRight: {
        position: 'absolute',
        right: 3,
        top: 10,
        bottom: 10,
        width: StyleSheet.hairlineWidth,
        backgroundColor: 'rgba(0, 0, 0, 0.35)',
    },
    hingeTabTop: {
        width: 8,
        height: 22,
        borderRadius: 4,
        backgroundColor: 'rgba(255, 255, 255, 0.16)',
    },
    hingeTabBottom: {
        width: 8,
        height: 22,
        borderRadius: 4,
        backgroundColor: 'rgba(255, 255, 255, 0.16)',
    },
    spineStatusColumn: {
        flex: 1,
        alignItems: 'center',
        justifyContent: 'center',
    },
    spineArchivePill: {
        width: 4,
        height: 36,
        borderRadius: 2,
    },
    spineArchiveInNas: {
        backgroundColor: '#34D399',
    },
    spineArchiveSyncing: {
        backgroundColor: '#F59E0B',
    },
    spineArchiveDefault: {
        backgroundColor: 'rgba(255, 255, 255, 0.24)',
    },
    rightTray: {
        alignItems: 'center',
        justifyContent: 'center',
        position: 'relative',
    },
    trayHousing: {
        ...StyleSheet.absoluteFill,
        backgroundColor: 'rgba(14, 17, 23, 0.78)',
        borderTopRightRadius: 12,
        borderBottomRightRadius: 12,
        borderTopLeftRadius: 4,
        borderBottomLeftRadius: 4,
        borderWidth: StyleSheet.hairlineWidth,
        borderColor: 'rgba(255, 255, 255, 0.16)',
        overflow: 'hidden',
    },
    trayBezelHighlight: {
        position: 'absolute',
        top: 0,
        left: 0,
        right: 0,
        height: 1.5,
        backgroundColor: 'rgba(255, 255, 255, 0.22)',
    },
    trayTab: {
        position: 'absolute',
        width: 12,
        height: 4,
        borderRadius: 2,
        backgroundColor: 'rgba(255, 255, 255, 0.16)',
    },
    trayTabTL: {
        top: 14,
        left: 14,
    },
    trayTabTR: {
        top: 14,
        right: 14,
    },
    trayTabBL: {
        bottom: 14,
        left: 14,
    },
    trayTabBR: {
        bottom: 14,
        right: 14,
    },
    metallicChip: {
        position: 'absolute',
        bottom: 4,
        alignSelf: 'center',
        paddingHorizontal: 10,
        paddingVertical: 4,
        borderRadius: 999,
        backgroundColor: 'rgba(255, 255, 255, 0.08)',
    },
});
