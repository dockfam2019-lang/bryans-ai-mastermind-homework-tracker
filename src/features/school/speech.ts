// Live speech-to-text with the browser's built-in recognizer (Chrome, Edge, Safari).
// Chrome sends the audio to Google to transcribe; Safari uses Apple's service or the device.
interface Alternative { transcript: string }
interface Result { isFinal: boolean; 0: Alternative; length: number }
interface ResultEvent { resultIndex: number; results: { length: number; [i: number]: Result } }
interface Recognizer {
  continuous: boolean; interimResults: boolean; lang: string
  onresult: ((e: ResultEvent) => void) | null
  onerror: ((e: { error: string }) => void) | null
  onend: (() => void) | null
  start(): void; stop(): void; abort(): void
}
type RecognizerCtor = new () => Recognizer

function ctor(): RecognizerCtor | undefined {
  const w = window as unknown as { SpeechRecognition?: RecognizerCtor; webkitSpeechRecognition?: RecognizerCtor }
  return w.SpeechRecognition ?? w.webkitSpeechRecognition
}
export const speechSupported = () => typeof window !== 'undefined' && !!ctor()

const ERRORS: Record<string, string> = {
  'not-allowed': 'The microphone is blocked. Allow it for this site in your browser settings, or type instead.',
  'service-not-allowed': 'Speech recognition is turned off in this browser. Type instead.',
  'audio-capture': 'No microphone was found.',
  network: 'Speech recognition needs an internet connection. Type instead, or try again online.',
}

/**
 * Listens until stopped. `onText` gets everything heard so far (final) plus the words still being
 * recognised (interim). Browsers stop on their own after a pause, so this restarts until you stop it.
 */
export function listen(onText: (final: string, interim: string) => void, onError: (message: string) => void): { stop: () => Promise<string> } {
  const Ctor = ctor()
  if (!Ctor) { onError('This browser cannot listen. Try Chrome, Edge or Safari, or type instead.'); return { stop: async () => '' } }
  let finalText = ''
  let lastInterim = ''
  let wanted = true
  let rec: Recognizer
  let ended: () => void = () => undefined

  const begin = () => {
    rec = new Ctor()
    rec.continuous = true
    rec.interimResults = true
    rec.lang = navigator.language || 'en-US'
    rec.onresult = (e) => {
      let interim = ''
      lastInterim = ''
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const r = e.results[i]
        if (r.isFinal) finalText = `${finalText} ${r[0].transcript}`.trim()
        else interim += r[0].transcript
      }
      lastInterim = interim.trim()
      onText(finalText, lastInterim)
    }
    rec.onerror = (e) => {
      if (e.error === 'no-speech' || e.error === 'aborted') return
      wanted = false
      onError(ERRORS[e.error] ?? `Listening stopped (${e.error}).`)
    }
    rec.onend = () => { if (wanted) { try { begin() } catch { wanted = false; ended() } } else ended() }
    rec.start()
  }
  try { begin() } catch { onError('Could not start the microphone.') }

  return {
    stop: () => new Promise<string>((resolve) => {
      wanted = false
      ended = () => resolve(finalText)
      try { rec.stop() } catch { resolve(finalText) }
      // some browsers never fire "end" after stop; do not wait forever, and keep words still in progress
      setTimeout(() => resolve(`${finalText} ${lastInterim}`.trim()), 1500)
    }),
  }
}
