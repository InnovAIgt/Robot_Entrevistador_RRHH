const VOICE_ORDER = ["es-MX", "es-US", "es-419", "es-SV", "es-ES", "es"];

export const SPEECH_RATE = 0.9;

export function pickSpanishVoice(voices: SpeechSynthesisVoice[]): SpeechSynthesisVoice | null {
  const lang = (value: string) => value.toLowerCase().replace("_", "-");
  for (const code of VOICE_ORDER) {
    const found = voices.find((voice) => lang(voice.lang).startsWith(code.toLowerCase()));
    if (found) return found;
  }
  return voices.find((voice) => lang(voice.lang).startsWith("es")) ?? null;
}

export const RECOGNITION_LANGS = ["es-SV", "es-419"] as const;
