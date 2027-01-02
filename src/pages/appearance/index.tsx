import { ScrollView, StyleSheet, View } from 'react-native';

import { AppBar } from '@/components/layout/AppBar';
import { PaperPane } from '@/components/layout/PaperPane';
import { Screen } from '@/components/layout/Screen';
import { Section } from '@/components/ui/Section';
import { Text } from '@/components/ui/Text';
import { config, useConfig } from '@/core/config';
import { BUILTIN_THEME_PACKS } from '@/core/theme';
import { layout, space } from '@/design';
import { useBackAction } from '@/hooks/useBackAction';
import { useContentColumn } from '@/hooks/useContentColumn';
import { useT } from '@/i18n';
import { triggerHaptic } from '@/infra/haptics';
import { CouiSegmented } from '@/theme/coui17';

import { AccentColorSection } from './components/AccentColorSection';
import { SystemModeSection } from './components/SystemModeSection';
import { ThemePackGrid } from './components/ThemePackGrid';
import { useThemePackActions } from './hooks/useThemePackActions';
import { useThemePreferences } from './hooks/useThemePreferences';

/** 舞台陈列样式与播放页默认开盒视角配置区，点选即时落盘 */
function StageStyleSection() {
    const discoverLayout = useConfig('appearance.discoverLayoutMode') ?? 'wave';
    const libraryLayout = useConfig('appearance.libraryLayoutMode') ?? 'shelf';
    const playerAnchor = useConfig('appearance.playerDefaultAnchor') ?? 'auto';

    return (
        <View style={styles.stageWrap}>
            <View style={styles.stageGroup}>
                <Text size="md" weight="medium">
                    今日推荐陈列样式
                </Text>
                <CouiSegmented<'wave' | 'shelf'>
                    compact
                    value={discoverLayout}
                    onChange={next => {
                        triggerHaptic('click');
                        config.set('appearance.discoverLayoutMode', next);
                    }}
                    options={[
                        { value: 'wave', label: '波浪展开' },
                        { value: 'shelf', label: '实体书架' },
                    ]}
                />
            </View>

            <View style={styles.stageGroup}>
                <Text size="md" weight="medium">
                    我的曲库陈列样式
                </Text>
                <CouiSegmented<'shelf' | 'wave'>
                    compact
                    value={libraryLayout}
                    onChange={next => {
                        triggerHaptic('click');
                        config.set('appearance.libraryLayoutMode', next);
                    }}
                    options={[
                        { value: 'shelf', label: '实体书架' },
                        { value: 'wave', label: '波浪展开' },
                    ]}
                />
            </View>

            <View style={styles.stageGroup}>
                <View style={styles.anchorHeader}>
                    <Text size="md" weight="medium">
                        播放页默认开盒视角
                    </Text>
                    <Text size="xs" color="textSecondary">
                        有歌词展示歌词本，无歌词展示光盘
                    </Text>
                </View>
                <CouiSegmented<'auto' | 'lyrics' | 'disc'>
                    compact
                    value={playerAnchor}
                    onChange={next => {
                        triggerHaptic('click');
                        config.set('appearance.playerDefaultAnchor', next);
                    }}
                    options={[
                        { value: 'auto', label: '智能切换' },
                        { value: 'lyrics', label: '始终歌词本' },
                        { value: 'disc', label: '始终光盘' },
                    ]}
                />
            </View>
        </View>
    );
}

/** 外观与主题：舞台样式与主题均即时生效，无保存步骤 */
function AppearanceScreen() {
    const t = useT();
    const back = useBackAction();
    const { packs, selection } = useThemePreferences();
    const allPacks = [...BUILTIN_THEME_PACKS, ...packs];
    const actions = useThemePackActions(allPacks, selection);
    const column = useContentColumn('reading');
    return (
        <Screen edges={['bottom']}>
            <AppBar
                title={t('appearance.title')}
                leading={back}
                contentWidth="reading"
            />
            <PaperPane width="reading">
                <ScrollView
                    contentContainerStyle={
                        column ? [styles.content, column] : styles.content
                    }
                >
                    <Section title="舞台与开盒视角">
                        <StageStyleSection />
                    </Section>
                    <Section title="主题色">
                        <AccentColorSection />
                    </Section>
                    <Section title={t('appearance.theme.section')}>
                        <ThemePackGrid
                            packs={allPacks}
                            selection={selection}
                            onSelect={actions.select}
                            onOpenMenu={actions.openMenu}
                            onCreate={actions.create}
                        />
                    </Section>
                    <Section title={t('appearance.mode.section')}>
                        <SystemModeSection
                            packs={allPacks}
                            selection={selection}
                            onToggleFollowSystem={actions.toggleFollowSystem}
                            onPickSlot={actions.pickSlot}
                        />
                    </Section>
                </ScrollView>
            </PaperPane>
        </Screen>
    );
}

const styles = StyleSheet.create({
    content: {
        width: '100%',
        maxWidth: layout.listContentMaxWidth,
        alignSelf: 'center',
        gap: space.xl,
        paddingTop: space.md,
        paddingBottom: space.xl,
    },
    stageWrap: {
        padding: space.md,
        gap: space.lg,
    },
    stageGroup: {
        gap: space.sm,
    },
    anchorHeader: {
        gap: 2,
    },
});

export default AppearanceScreen;
