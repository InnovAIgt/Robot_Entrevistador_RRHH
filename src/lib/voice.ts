const PREFERRED = ["es-MX", "es-US", "es-419", "es-SV", "es-GT", "es-HN"];
const BANNED_NAME = /english|google us english|samantha|microsoft english/i;

export const SPEECH_LANG = "es-MX";
export const SPEECH_RATE = 1.05;
export const SPEECH_PITCH = 1;

export type VoiceLike = { lang: string; name: string };

function langOf(voice: VoiceLike): string {
  return voice.lang.toLowerCase().replace(/_/g, "-");
}

export function isRejectedVoice(voice: VoiceLike): boolean {
  return langOf(voice).startsWith("en") || BANNED_NAME.test(voice.name);
}

export function pickSpanishVoice<T extends VoiceLike>(voices: T[]): T | null {
  const usable = voices.filter((voice) => !isRejectedVoice(voice));
  for (const code of PREFERRED) {
    const wanted = code.toLowerCase();
    const found = usable.find((voice) => {
      const lang = langOf(voice);
      return lang === wanted || lang.startsWith(`${wanted}-`);
    });
    if (found) return found;
  }
  return null;
}

export const RECOGNITION_LANGS = ["es-SV", "es-419"] as const;
