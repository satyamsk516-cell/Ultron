import { useCallback, useEffect, useRef, useState } from 'react';
import { synthesizeUltronSpeech, transcribeAudio } from '../core/apiClient';
import { AssistantStatus, SupportedLanguage } from '../core/types';

interface UseVoiceControllerOptions {
  language: SupportedLanguage;
  speed: number;
  volume: number;
  wakeWordEnabled: boolean;
  onStatusChange: (status: AssistantStatus) => void;
  onTranscriptReady: (transcript: string) => void;
  onError: (msg: string) => void;
}

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  0: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((ev: SpeechRecognitionEventLike) => void) | null;
  onerror: ((ev: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

export function useVoiceController(opts: UseVoiceControllerOptions) {
  const [energyLevel, setEnergyLevel] = useState(0);
  const [liveTranscript, setLiveTranscript] = useState('');
  const [isRecording, setIsRecording] = useState(false);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const rafRef = useRef<number | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const wakeRecognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const audioPlayerRef = useRef<HTMLAudioElement | null>(null);
  const currentUrlRef = useRef<string | null>(null);

  const stopAudioMeters = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
    setEnergyLevel(0);
  }, []);

  const stopSpeaking = useCallback(() => {
    if (audioPlayerRef.current) {
      audioPlayerRef.current.pause();
      audioPlayerRef.current.currentTime = 0;
      audioPlayerRef.current = null;
    }
    if (currentUrlRef.current) {
      URL.revokeObjectURL(currentUrlRef.current);
      currentUrlRef.current = null;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    opts.onStatusChange('idle');
  }, [opts]);

  const stopListening = useCallback(() => {
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // Ignore stop errors
      }
      recognitionRef.current = null;
    }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    }
    setIsRecording(false);
    stopAudioMeters();
  }, [stopAudioMeters]);

  const startListening = useCallback(async () => {
    if (isRecording) {
      stopListening();
      return;
    }

    stopSpeaking();
    setLiveTranscript('');

    if (!navigator.mediaDevices?.getUserMedia) {
      opts.onError('Microphone capture is unsupported in this browser.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;

      // Setup live energy analyser for visual ring animation
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = new AudioCtx();
      audioCtxRef.current = ctx;
      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      source.connect(analyser);
      const data = new Uint8Array(analyser.frequencyBinCount);

      const tick = () => {
        analyser.getByteFrequencyData(data);
        let sum = 0;
        for (let i = 0; i < data.length; i++) sum += data[i];
        const avg = sum / data.length / 255;
        setEnergyLevel(Math.min(1, avg * 2.2));
        rafRef.current = requestAnimationFrame(tick);
      };
      tick();

      // Setup MediaRecorder for reliable server-side Gemini transcription
      const preferredMime = MediaRecorder.isTypeSupported('audio/webm')
        ? 'audio/webm'
        : 'audio/mp4';
      const recorder = new MediaRecorder(stream, { mimeType: preferredMime });
      mediaRecorderRef.current = recorder;
      chunksRef.current = [];

      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };

      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        stopAudioMeters();
        setIsRecording(false);

        const blob = new Blob(chunksRef.current, { type: preferredMime });
        if (blob.size < 400) {
          opts.onStatusChange('idle');
          return;
        }

        opts.onStatusChange('thinking');
        try {
          const base64 = await new Promise<string>((resolve, reject) => {
            const reader = new FileReader();
            reader.onloadend = () => {
              const res = String(reader.result || '');
              resolve(res.split(',')[1] || '');
            };
            reader.onerror = () => reject(new Error('Failed to encode audio.'));
            reader.readAsDataURL(blob);
          });

          const transcript = await transcribeAudio({
            audioBase64: base64,
            mimeType: preferredMime,
            language: opts.language,
          });

          if (transcript.trim()) {
            setLiveTranscript(transcript.trim());
            opts.onTranscriptReady(transcript.trim());
          } else {
            opts.onStatusChange('idle');
            opts.onError('No speech detected in audio capture.');
          }
        } catch (err) {
          opts.onStatusChange('error');
          opts.onError(err instanceof Error ? err.message : 'Transcription failed.');
        }
      };

      // Optional live interim preview via Web Speech API if available
      const SpeechRecCtor =
        (window as unknown as { SpeechRecognition?: new () => SpeechRecognitionLike }).SpeechRecognition ||
        (window as unknown as { webkitSpeechRecognition?: new () => SpeechRecognitionLike }).webkitSpeechRecognition;

      if (SpeechRecCtor) {
        try {
          const rec = new SpeechRecCtor();
          rec.lang = opts.language === 'hi' ? 'hi-IN' : 'en-IN';
          rec.continuous = true;
          rec.interimResults = true;
          rec.onresult = (ev) => {
            let txt = '';
            for (let i = 0; i < ev.results.length; i++) {
              txt += ev.results[i][0].transcript;
            }
            if (txt.trim()) setLiveTranscript(txt.trim());
          };
          rec.onerror = () => {};
          rec.start();
          recognitionRef.current = rec;
        } catch {
          // Interim speech recognition is optional; MediaRecorder handles real Gemini STT
        }
      }

      recorder.start();
      setIsRecording(true);
      opts.onStatusChange('listening');
    } catch (err) {
      stopAudioMeters();
      opts.onStatusChange('error');
      opts.onError(
        err instanceof Error
          ? err.message
          : 'Microphone access denied. Grant microphone permission to speak.'
      );
    }
  }, [isRecording, opts, stopAudioMeters, stopListening, stopSpeaking]);

  const speakText = useCallback(
    async (text: string, overrideLang?: SupportedLanguage) => {
      const clean = text.trim();
      if (!clean) return;
      stopSpeaking();
      opts.onStatusChange('speaking');

      try {
        const res = await synthesizeUltronSpeech({
          text: clean,
          language: overrideLang || opts.language,
          speed: opts.speed,
          volume: opts.volume,
        });

        const bytes = Uint8Array.from(atob(res.audioBase64), (c) => c.charCodeAt(0));
        const blob = new Blob([bytes], { type: res.mimeType });
        const url = URL.createObjectURL(blob);
        currentUrlRef.current = url;

        const audio = new Audio(url);
        audio.playbackRate = opts.speed;
        audio.volume = opts.volume;
        audioPlayerRef.current = audio;

        audio.onended = () => {
          stopSpeaking();
        };
        audio.onerror = () => {
          stopSpeaking();
        };

        await audio.play();
      } catch {
        // Fallback to browser Web Speech API without exposing any internal voice configuration
        if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
          const utterance = new SpeechSynthesisUtterance(clean);
          utterance.lang = (overrideLang || opts.language) === 'hi' ? 'hi-IN' : 'en-US';
          utterance.rate = opts.speed;
          utterance.volume = opts.volume;
          utterance.onend = () => opts.onStatusChange('idle');
          utterance.onerror = () => opts.onStatusChange('idle');
          window.speechSynthesis.speak(utterance);
        } else {
          opts.onStatusChange('idle');
        }
      }
    },
    [opts, stopSpeaking]
  );

  // Foreground Wake Word ("Hey ULTRON") listener while tab is active & enabled
  useEffect(() => {
    if (!opts.wakeWordEnabled || isRecording) {
      if (wakeRecognitionRef.current) {
        try {
          wakeRecognitionRef.current.stop();
        } catch {
          // Ignore
        }
        wakeRecognitionRef.current = null;
      }
      return;
    }

    const SpeechRecCtor =
      (window as unknown as { SpeechRecognition?: new () => SpeechRecognitionLike }).SpeechRecognition ||
      (window as unknown as { webkitSpeechRecognition?: new () => SpeechRecognitionLike }).webkitSpeechRecognition;

    if (!SpeechRecCtor) return;

    let active = true;
    const wake = new SpeechRecCtor();
    wake.lang = 'en-IN';
    wake.continuous = true;
    wake.interimResults = true;
    wake.onresult = (ev) => {
      for (let i = ev.resultIndex; i < ev.results.length; i++) {
        const phrase = ev.results[i][0].transcript.toLowerCase();
        if (phrase.includes('hey ultron') || phrase.includes('ultron')) {
          wake.stop();
          startListening();
          break;
        }
      }
    };
    wake.onend = () => {
      if (active && opts.wakeWordEnabled && !isRecording) {
        try {
          wake.start();
        } catch {
          // Browsers may block auto-restart without gesture
        }
      }
    };
    wake.onerror = () => {};

    try {
      wake.start();
      wakeRecognitionRef.current = wake;
    } catch {
      // Ignore if mic permission not yet granted
    }

    return () => {
      active = false;
      try {
        wake.stop();
      } catch {
        // Ignore
      }
      wakeRecognitionRef.current = null;
    };
  }, [opts.wakeWordEnabled, isRecording, startListening]);

  useEffect(() => {
    return () => {
      stopListening();
      stopSpeaking();
    };
  }, [stopListening, stopSpeaking]);

  return {
    energyLevel,
    liveTranscript,
    isRecording,
    startListening,
    stopListening,
    speakText,
    stopSpeaking,
  };
}
