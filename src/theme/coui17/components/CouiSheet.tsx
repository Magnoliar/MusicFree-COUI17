/**
 * COUI 17 底部毛玻璃抽屉面板
 * 对齐 ColorOS 17 28dp 顶部超椭圆圆角、柔和背景压暗与拖拽握条设计
 */
import { BlurView } from 'expo-blur';
import { type ReactNode } from 'react';
import {
    Modal,
    Pressable,
    ScrollView,
    StyleSheet,
    Text,
    View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon } from '@/components/ui/Icon';

import { useCouiTheme } from '../CouiProvider';

export interface CouiSheetProps {
    visible: boolean;
    title: string;
    subtitle?: string;
    onClose: () => void;
    trailing?: ReactNode;
    children: ReactNode;
}

/** ColorOS 17 底部毛玻璃抽屉 */
export function CouiSheet({
    visible,
    title,
    subtitle,
    onClose,
    trailing,
    children,
}: CouiSheetProps) {
    const { colors, dimens, typography, isDark } = useCouiTheme();
    const insets = useSafeAreaInsets();

    return (
        <Modal
            visible={visible}
            transparent
            animationType="slide"
            statusBarTranslucent
            onRequestClose={onClose}
        >
            <View style={styles.root}>
                <Pressable
                    onPress={onClose}
                    accessibilityRole="button"
                    accessibilityLabel="关闭抽屉"
                    style={[
                        StyleSheet.absoluteFill,
                        { backgroundColor: colors.windowDimming },
                    ]}
                />
                <View
                    style={[
                        styles.sheet,
                        {
                            borderTopLeftRadius: dimens.sheetCornerRadius,
                            borderTopRightRadius: dimens.sheetCornerRadius,
                            backgroundColor: colors.surfaceContainerHighest,
                            borderColor: colors.glassBorder,
                            paddingBottom: Math.max(insets.bottom, 16),
                        },
                    ]}
                >
                    <BlurView
                        intensity={isDark ? 36 : 48}
                        tint={isDark ? 'dark' : 'light'}
                        style={StyleSheet.absoluteFill}
                    />
                    <View style={styles.handleWrap}>
                        <View
                            style={[
                                styles.handle,
                                { backgroundColor: colors.outline },
                            ]}
                        />
                    </View>
                    <View style={styles.header}>
                        <View style={styles.titleCol}>
                            <Text
                                numberOfLines={1}
                                style={[
                                    typography.title4,
                                    { color: colors.onSurface },
                                ]}
                            >
                                {title}
                            </Text>
                            {subtitle ? (
                                <Text
                                    numberOfLines={1}
                                    style={[
                                        typography.footnote2,
                                        styles.subtitle,
                                        { color: colors.onSurfaceSecondary },
                                    ]}
                                >
                                    {subtitle}
                                </Text>
                            ) : null}
                        </View>
                        <View style={styles.headerRight}>
                            {trailing}
                            <Pressable
                                onPress={onClose}
                                hitSlop={8}
                                accessibilityRole="button"
                                accessibilityLabel="关闭"
                                style={[
                                    styles.closeBtn,
                                    {
                                        backgroundColor:
                                            colors.secondaryContainer,
                                    },
                                ]}
                            >
                                <Icon name="x" size="sm" color="text" />
                            </Pressable>
                        </View>
                    </View>
                    <ScrollView
                        style={styles.body}
                        contentContainerStyle={styles.bodyContent}
                        showsVerticalScrollIndicator={false}
                    >
                        {children}
                    </ScrollView>
                </View>
            </View>
        </Modal>
    );
}

const styles = StyleSheet.create({
    root: {
        flex: 1,
        justifyContent: 'flex-end',
    },
    sheet: {
        maxHeight: '82%',
        overflow: 'hidden',
        borderTopWidth: 0.5,
    },
    handleWrap: {
        alignItems: 'center',
        paddingTop: 10,
        paddingBottom: 6,
    },
    handle: {
        width: 36,
        height: 4,
        borderRadius: 2,
    },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: 20,
        paddingTop: 4,
        paddingBottom: 14,
        gap: 12,
    },
    titleCol: {
        flex: 1,
        minWidth: 0,
    },
    subtitle: {
        marginTop: 2,
    },
    headerRight: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
    },
    closeBtn: {
        width: 30,
        height: 30,
        borderRadius: 15,
        alignItems: 'center',
        justifyContent: 'center',
    },
    body: {
        flexGrow: 0,
    },
    bodyContent: {
        paddingHorizontal: 16,
        paddingBottom: 12,
        gap: 12,
    },
});
