import React, { useRef, useState } from 'react';
import { Mic, MicOff, Sparkles } from 'lucide-react';
import { CAMPUS_LOCATIONS, ITEM_CATEGORIES } from '../i18n/translations.ts';
import type { Language } from '../types.ts';

export interface VoiceExtractedFields {
  title?: string;
  category?: string;
  color?: string;
  brand?: string;
  location?: string;
  description?: string;
  reportedViaVoice: boolean;
}

interface VoiceReporterProps {
  lang: Language;
  onExtract: (fields: VoiceExtractedFields) => void;
}

interface SpeechRecognitionInstance {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((event: { results: ArrayLike<{ 0: { transcript: string } }> }) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

export const VoiceReporter: React.FC<VoiceReporterProps> = ({ lang, onExtract }) => {
  const [speechLang, setSpeechLang] = useState<'en-IN' | 'ta-IN'>(lang === 'ta' ? 'ta-IN' : 'en-IN');
  const [listening, setListening] = useState(false);
  const [transcript, setTranscript] = useState('');
  const [statusMsg, setStatusMsg] = useState('');
  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);

  const SpeechRecognitionCtor =
    typeof window !== 'undefined'
      ? ((window as unknown as Record<string, unknown>).SpeechRecognition ||
          (window as unknown as Record<string, unknown>).webkitSpeechRecognition)
      : null;

  const isSupported = Boolean(SpeechRecognitionCtor);

  const parseTranscriptToFields = (text: string) => {
    const lower = text.toLowerCase();
    let category: string | undefined;
    if (/laptop|phone|earbuds|headphone|charger|tablet|calculator|மடிக்கணினி|தொலைபேசி/.test(lower)) {
      category = 'Electronics';
    } else if (/id|card|badge|document|certificate|அடையாள/.test(lower)) {
      category = 'ID Cards & Documents';
    } else if (/wallet|purse|key|keychain|பணப்பை|சாவி/.test(lower)) {
      category = 'Wallets & Keys';
    } else if (/book|notebook|notes|புத்தகம்/.test(lower)) {
      category = 'Books & Notes';
    } else if (/bag|backpack|bottle|flask|பை|குடுவை/.test(lower)) {
      category = 'Bags & Bottles';
    } else if (/watch|glasses|ring|கண்ணாடி/.test(lower)) {
      category = 'Accessories';
    } else {
      category = ITEM_CATEGORIES[6];
    }

    const colorList = ['black', 'charcoal', 'silver', 'navy', 'blue', 'white', 'red', 'green', 'brown', 'gold', 'purple'];
    const foundColor = colorList.find((c) => lower.includes(c));
    const foundLoc = CAMPUS_LOCATIONS.find((loc) =>
      lower.includes(loc.toLowerCase().split(' ')[0]) || lower.includes(loc.toLowerCase()),
    );

    const brands = ['apple', 'macbook', 'dell', 'hp', 'lenovo', 'samsung', 'sony', 'casio', 'boat', 'jbl', 'nike'];
    const foundBrand = brands.find((b) => lower.includes(b));

    const cleanWords = text.trim().split(/\s+/).slice(0, 6).join(' ');

    onExtract({
      title: cleanWords,
      category,
      color: foundColor ? foundColor.charAt(0).toUpperCase() + foundColor.slice(1) : undefined,
      brand: foundBrand ? foundBrand.charAt(0).toUpperCase() + foundBrand.slice(1) : undefined,
      location: foundLoc,
      description: text.trim(),
      reportedViaVoice: true,
    });
    setStatusMsg(
      lang === 'ta'
        ? 'படிவப் புலங்கள் நிரப்பப்பட்டன. சமர்ப்பிக்கும் முன் சரிபார்க்கவும்.'
        : 'Form fields populated from transcript. Please review and edit before submitting.',
    );
  };

  const toggleListening = () => {
    if (!SpeechRecognitionCtor) {
      setStatusMsg('Speech recognition is unavailable in this browser. Please type your report manually below.');
      return;
    }

    if (listening && recognitionRef.current) {
      recognitionRef.current.stop();
      setListening(false);
      return;
    }

    setStatusMsg('');
    try {
      const Ctor = SpeechRecognitionCtor as new () => SpeechRecognitionInstance;
      const recognition = new Ctor();
      recognition.lang = speechLang;
      recognition.interimResults = true;
      recognition.continuous = false;

      recognition.onresult = (event) => {
        let combined = '';
        for (let i = 0; i < event.results.length; i++) {
          combined += event.results[i][0].transcript + ' ';
        }
        setTranscript(combined.trim());
      };

      recognition.onerror = (ev) => {
        setListening(false);
        if (ev.error === 'not-allowed' || ev.error === 'service-not-allowed') {
          setStatusMsg('Microphone permission was denied. Enable microphone access in your browser or use manual typing.');
        } else {
          setStatusMsg(`Voice input notice (${ev.error}). You can edit the transcript or type manually.`);
        }
      };

      recognition.onend = () => {
        setListening(false);
      };

      recognitionRef.current = recognition;
      recognition.start();
      setListening(true);
      setStatusMsg(speechLang === 'ta-IN' ? 'பேசுங்கள்... (தமிழ்)' : 'Listening... describe item, color, and campus location.');
    } catch {
      setListening(false);
      setStatusMsg('Could not initialize microphone. Please use manual typing.');
    }
  };

  return (
    <div className="bg-white border border-[#E5E7F2] rounded-xl p-5 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <Mic className="w-5 h-5 text-[#4F8CFF]" />
          <div>
            <h3 className="text-sm font-semibold text-[#172033]">
              {lang === 'ta' ? 'குரல் வழி பொருள் பதிவு' : 'Voice-Assisted Item Reporting'}
            </h3>
            <p className="text-xs text-[#4F5D75]">
              {lang === 'ta'
                ? 'மைக் மூலம் விவரிக்கவும்; படிவத்தை தானாக நிரப்பும் (தானாக சமர்ப்பிக்காது).'
                : 'Speak naturally in English or Tamil to populate fields. Never submits automatically.'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <select
            value={speechLang}
            onChange={(e) => setSpeechLang(e.target.value as 'en-IN' | 'ta-IN')}
            aria-label="Voice language"
            className="text-xs border border-[#D8DCF0] rounded-lg px-2.5 py-2 bg-[#F7F7FF] text-[#172033]"
          >
            <option value="en-IN">English (IN)</option>
            <option value="ta-IN">தமிழ் (Tamil)</option>
          </select>

          <button
            type="button"
            onClick={toggleListening}
            disabled={!isSupported}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              listening
                ? 'bg-red-600 text-white hover:bg-red-700'
                : 'bg-[#4F8CFF] text-white hover:bg-[#3A79EE] disabled:opacity-50'
            }`}
          >
            {listening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
            <span>{listening ? 'Stop Recording' : 'Start Voice Input'}</span>
          </button>
        </div>
      </div>

      {!isSupported && (
        <p className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
          Web Speech API is not supported in this browser. Manual typing below remains fully available.
        </p>
      )}

      <div className="flex flex-col sm:flex-row gap-2">
        <input
          type="text"
          value={transcript}
          onChange={(e) => setTranscript(e.target.value)}
          placeholder={
            speechLang === 'ta-IN'
              ? 'உதாரணம்: மத்திய நூலகத்தில் கருப்பு பணப்பை தொலைந்துவிட்டது'
              : 'e.g. "Lost silver Apple laptop near Central Library second floor"'
          }
          className="flex-1 text-sm border border-[#D8DCF0] rounded-lg px-3.5 py-2 bg-[#F7F7FF] focus:bg-white focus:outline-none focus:border-[#6C5CE7]"
        />
        <button
          type="button"
          onClick={() => transcript.trim() && parseTranscriptToFields(transcript)}
          disabled={!transcript.trim()}
          className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-medium rounded-lg bg-[#6C5CE7] text-white hover:bg-[#5B4BD6] disabled:opacity-40 whitespace-nowrap shrink-0"
        >
          <Sparkles className="w-3.5 h-3.5" />
          <span>{lang === 'ta' ? 'படிவத்தில் நிரப்பு' : 'Populate Fields'}</span>
        </button>
      </div>

      {statusMsg && <p className="text-xs text-[#4F5D75]">{statusMsg}</p>}
    </div>
  );
};
