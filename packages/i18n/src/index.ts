export type Language = 'en' | 'de'
export type Translate = (english: string, german: string) => string
export const translator = (language: Language): Translate => (english, german) => language === 'de' ? german : english
