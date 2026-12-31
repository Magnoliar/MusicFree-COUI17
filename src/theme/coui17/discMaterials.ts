// 电镀色保持实体金属的明度；暗色主题只收紧高光，不把盘面染成背景色。
const discMaterials = {
    finishes: ['#A8C8F0', '#E6C87A', '#D4DAE2', '#BFA8E8'],
    light: { highlight: '#FAFCFF', shade: '#677789', ink: '#101318' },
    dark: { highlight: '#E3EBF4', shade: '#394859', ink: '#101318' },
    spine: { black: '#17191C', ivory: '#F1EFE7', ink: '#191B1E' },
    shadow: '#080B12',
} as const;

export { discMaterials };
