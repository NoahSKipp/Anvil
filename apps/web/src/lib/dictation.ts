import { registerPlugin } from "@capacitor/core";
import { isNativeAndroid } from "./platform";

const Native = registerPlugin<{ listen(opts: { language: string }): Promise<{ text: string }> }>("Dictation");

interface Recognition {
  lang: string;
  interimResults: boolean;
  onresult: (e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
  onerror: (e: { error?: string }) => void;
  onend: () => void;
  start: () => void;
}

export const DICTATION_MISSING = "Voice input isn't available here. The microphone on your keyboard works too.";

/** Listens once, in the language of the device. An empty text means that nothing was said. */
export async function dictate(language = navigator.language || "en-US"): Promise<string> {
  if (isNativeAndroid()) {
    try {
      return (await Native.listen({ language })).text;
    } catch {
      throw new Error(DICTATION_MISSING);
    }
  }
  const w = window as unknown as { SpeechRecognition?: new () => Recognition; webkitSpeechRecognition?: new () => Recognition };
  const Speech = w.SpeechRecognition ?? w.webkitSpeechRecognition;
  if (!Speech) throw new Error(DICTATION_MISSING);
  return new Promise((resolve, reject) => {
    const rec = new Speech();
    rec.lang = language;
    rec.interimResults = false;
    rec.onresult = (e) => resolve(e.results?.[0]?.[0]?.transcript ?? "");
    rec.onerror = (e) => (e.error === "no-speech" || e.error === "aborted" ? resolve("") : reject(new Error(DICTATION_MISSING)));
    rec.onend = () => resolve("");
    rec.start();
  });
}
