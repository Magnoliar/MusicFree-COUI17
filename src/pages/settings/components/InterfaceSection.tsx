import { Section } from '@/components/ui/Section';
import { useT } from '@/i18n';

import { ChoiceRow, SwitchRow } from './SettingRows';

/** 界面分区：首页首屏偏好与正在播放页呈现偏好 */
export function InterfaceSection() {
    const t = useT();
    return (
        <Section title={t('settings.interface.section')}>
            <ChoiceRow
                configKey="interface.defaultHomeTab"
                label="默认启动首页"
                description="切换每次打开应用默认落脚的主页分页"
                options={[
                    { value: 'discover', label: '此刻 | 每日精选' },
                    { value: 'library', label: '曲库 | 唱片架与歌单' },
                    { value: 'me', label: '我的 | 同步与设置' },
                ]}
            />
            <ChoiceRow
                configKey="musicDetail.defaultView"
                label={t('settings.interface.defaultView')}
                options={[
                    {
                        value: 'cover',
                        label: t('settings.interface.defaultViewOption.cover'),
                    },
                    {
                        value: 'lyric',
                        label: t('settings.interface.defaultViewOption.lyric'),
                    },
                ]}
            />
            <SwitchRow
                configKey="basic.musicDetailAwake"
                label={t('settings.interface.keepScreenAwake')}
            />
        </Section>
    );
}
