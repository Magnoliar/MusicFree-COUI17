import { useAtomValue } from 'jotai';

import { Section } from '@/components/ui/Section';
import { localeAtom, LOCALE_NAMES, useT } from '@/i18n';
import { showLanguagePicker } from '@/widgets/overlays/languagePicker';

import { ActionRow, SwitchRow } from './SettingRows';

/** 界面分区：界面语言与播放页常亮偏好（外观与陈列样式统一收口于设置页顶部快捷中枢） */
export function InterfaceSection() {
    const t = useT();
    const locale = useAtomValue(localeAtom);
    return (
        <Section title={t('settings.interface.section')}>
            <ActionRow
                label={t('home.drawer.language')}
                value={LOCALE_NAMES[locale]}
                onPress={() => showLanguagePicker()}
            />
            <SwitchRow
                configKey="basic.musicDetailAwake"
                label={t('settings.interface.keepScreenAwake')}
            />
        </Section>
    );
}
