import React, { useState, useEffect, useRef, useCallback, useMemo } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Square, X, Mic, MicOff, Volume2, Key, Play, Check,
  ChevronDown, AudioLines, ExternalLink, AlertCircle
} from "lucide-react";
import { aiManager } from "../../ai/AIManager";
import { getRealAiModels } from "../ui/ai-prompt-input";
import { useReducedMotion } from "@/features/motion/MotionSystem";
import {
  ELEVENLABS_VOICES,
  getElevenLabsApiKey,
  setElevenLabsApiKey,
  getSelectedVoiceId,
  setSelectedVoiceId,
  streamElevenLabsSpeech,
  getCustomVoices,
  type ElevenLabsVoice
} from "../../lib/voice/elevenlabs";
import type { Page } from "../../lib/supabaseService";
import { buildVoiceOpeningGreeting } from "../../lib/homeGreeting";
import { isWorkspaceAiEnabled } from "../../lib/modelChokepoint";

interface LiveVoiceAssistantProps {
  open: boolean;
  onClose: () => void;
  page?: Page;
  modelName?: string;
  userName?: string | null;
  onToast?: (msg: string) => void;
}

type AssistantVoiceState = "listening" | "thinking" | "speaking" | "idle" | "error";

const POPULAR_MODELS = [
  { id: "anthropic/claude-sonnet-4-20250514", name: "Claude Sonnet 4", desc: "Most intelligent reasoning" },
  { id: "openai/chatgpt-4o-latest", name: "ChatGPT 4o", desc: "Ultra-fast voice dialogue" },
  { id: "deepseek/deepseek-chat", name: "DeepSeek V3", desc: "Fast & economical" },
  { id: "qwen/qwen-2.5-72b-instruct", name: "Qwen 2.5 72B", desc: "Open-weights powerhouse" },
  { id: "meta-llama/llama-3.3-70b-instruct", name: "Llama 3.3 70B", desc: "Reliable & versatile" },
];

export default function LiveVoiceAssistant({
  open,
  onClose,
  page,
  modelName = "ChatGPT 4o",
  onToast,
}: LiveVoiceAssistantProps) {
  const reduceMotion = useReducedMotion();
  const [voiceState, setVoiceState] = useState<AssistantVoiceState>("listening");
  const [muted, setMuted] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [userTranscript, setUserTranscript] = useState("");
  const [aiResponseText, setAiResponseText] = useState("");
  const [turns, setTurns] = useState<Array<{ role: "user" | "ai"; text: string }>>([]);

  // Provider & API Key States
  const [isAiConfigured, setIsAiConfigured] = useState(aiManager.isConfigured());
  const [activeModel, setActiveModel] = useState(modelName);
  const [showAiKeySetup, setShowAiKeySetup] = useState(false);
  const [aiApiKeyInput, setAiApiKeyInput] = useState("");
  const [selectedProvider, setSelectedProvider] = useState("openrouter");

  // ElevenLabs Voice & Settings States
  const [elevenKey, setElevenKey] = useState(getElevenLabsApiKey());
  const [selectedVoice, setSelectedVoice] = useState(getSelectedVoiceId());
  const [showSettings, setShowSettings] = useState(false);
  const [voiceMenuOpen, setVoiceMenuOpen] = useState(false);
  const [modelMenuOpen, setModelMenuOpen] = useState(false);
  const [previewingVoice, setPreviewingVoice] = useState<string | null>(null);

  // Real-time Web Audio Analyser + 60fps Canvas references
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const voiceStateRef = useRef<AssistantVoiceState>(voiceState);
  voiceStateRef.current = voiceState;
  const mutedRef = useRef(muted);
  mutedRef.current = muted;
  const audioContextRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const recognitionRef = useRef<any>(null);
  const synthRef = useRef<SpeechSynthesis | null>(null);
  const utteranceRef = useRef<SpeechSynthesisUtterance | null>(null);
  const activeRef = useRef(false);
  const silenceTimerRef = useRef<NodeJS.Timeout | null>(null);
  const animFrameRef = useRef<number | null>(null);

  const realModels = useMemo(() => {
    const all = getRealAiModels();
    const ready = all.filter((m) => m.configured || m.providerType === "local");
    return (ready.length > 0 ? ready : all).slice(0, 24);
  }, [open, isAiConfigured]);

  const activeModelObj = useMemo(
    () => realModels.find((m) => m.id === activeModel || m.label === activeModel),
    [realModels, activeModel]
  );

  const allVoices = [...getCustomVoices(), ...ELEVENLABS_VOICES];
  const activeVoiceObj = allVoices.find((v) => v.id === selectedVoice) || ELEVENLABS_VOICES[0];

  useEffect(() => {
    setActiveModel(modelName);
  }, [modelName]);

  // Live session elapsed timer
  useEffect(() => {
    if (!open) {
      setElapsedSec(0);
      return;
    }
    const timer = window.setInterval(() => {
      setElapsedSec((s) => s + 1);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [open]);

  const formattedTime = `${String(Math.floor(elapsedSec / 60)).padStart(2, "0")}:${String(elapsedSec % 60).padStart(2, "0")}`;

  // Check AI config & prefill current AI panel keys on open
  useEffect(() => {
    if (open) {
      setIsAiConfigured(aiManager.isConfigured());
      setElevenKey(getElevenLabsApiKey());
      const curProv = (aiManager as any).config?.activeProvider || "openrouter";
      setSelectedProvider(curProv);
      const curKey = (aiManager as any).config?.providers?.[curProv]?.apiKey || "";
      setAiApiKeyInput(curKey);
    }
  }, [open]);

  const handleProviderSelect = (prov: string) => {
    setSelectedProvider(prov);
    const existingKey = (aiManager as any).config?.providers?.[prov]?.apiKey || "";
    setAiApiKeyInput(existingKey);
  };

  // Full teardown of microphone, audio context, speech recognition, and synthesis
  const cleanupAllAudio = useCallback(() => {
    activeRef.current = false;

    if (animFrameRef.current) {
      cancelAnimationFrame(animFrameRef.current);
      animFrameRef.current = null;
    }

    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((track) => {
        try {
          track.stop();
        } catch {}
      });
      mediaStreamRef.current = null;
    }

    if (audioContextRef.current && audioContextRef.current.state !== "closed") {
      audioContextRef.current.close().catch(() => {});
      audioContextRef.current = null;
    }

    if (recognitionRef.current) {
      try {
        recognitionRef.current.abort();
      } catch {}
      recognitionRef.current = null;
    }

    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }

    if (silenceTimerRef.current) {
      clearTimeout(silenceTimerRef.current);
      silenceTimerRef.current = null;
    }
  }, []);

  // Setup 60fps Canvas Acoustic Visualizer + Real-time Microphone Analyser
  useEffect(() => {
    if (!open) {
      cleanupAllAudio();
      return;
    }

    let isMounted = true;
    const smoothedBars = new Float32Array(28).fill(0.12);

    const drawVisualizer = (t: number) => {
      if (!isMounted || !activeRef.current) return;
      const canvas = canvasRef.current;
      if (canvas) {
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const cssW = 360;
        const cssH = 128;
        if (canvas.width !== cssW * dpr || canvas.height !== cssH * dpr) {
          canvas.width = cssW * dpr;
          canvas.height = cssH * dpr;
        }
        const ctx = canvas.getContext("2d");
        if (ctx) {
          ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
          ctx.clearRect(0, 0, cssW, cssH);

          const st = voiceStateRef.current;
          const isMuted = mutedRef.current;
          const analyser = analyserRef.current;
          let freqData: Uint8Array<ArrayBuffer> | null = null;
          if (analyser && !isMuted && st === "listening") {
            freqData = new Uint8Array(new ArrayBuffer(analyser.frequencyBinCount));
            analyser.getByteFrequencyData(freqData);
          }

          const barCount = 28;
          const gap = 5;
          const barW = 4;
          const totalW = barCount * barW + (barCount - 1) * gap;
          const startX = (cssW - totalW) / 2;
          const midY = cssH / 2;

          for (let i = 0; i < barCount; i++) {
            const centerDist = Math.abs(i - (barCount - 1) / 2) / ((barCount - 1) / 2);
            const envelope = 1 - centerDist * 0.55;
            let target = 0.08;

            if (reduceMotion || isMuted) {
              target = 0.06;
            } else if (st === "thinking") {
              target = 0.14 + 0.28 * Math.max(0, Math.sin(t * 0.004 - i * 0.35)) * envelope;
            } else if (st === "speaking") {
              target = (0.22 + 0.55 * Math.abs(Math.sin(t * 0.007 + i * 0.48)) * Math.cos(t * 0.003 + i * 0.2)) * envelope;
            } else if (freqData) {
              const binIdx = Math.min(freqData.length - 1, Math.floor((i / barCount) * freqData.length * 0.75));
              const raw = freqData[binIdx] / 210;
              target = Math.max(0.09, Math.min(0.95, raw * envelope + 0.08));
            } else {
              target = (0.1 + 0.08 * Math.sin(t * 0.0025 + i * 0.35)) * envelope;
            }

            smoothedBars[i] += (target - smoothedBars[i]) * 0.22;
            const h = Math.max(4, smoothedBars[i] * (cssH - 22));
            const x = startX + i * (barW + gap);
            const y = midY - h / 2;

            ctx.fillStyle =
              st === "thinking"
                ? `rgba(245, 196, 112, ${0.42 + smoothedBars[i] * 0.55})`
                : st === "speaking"
                ? `rgba(134, 239, 172, ${0.42 + smoothedBars[i] * 0.55})`
                : isMuted
                ? "rgba(255, 255, 255, 0.22)"
                : `rgba(250, 248, 244, ${0.38 + smoothedBars[i] * 0.6})`;

            ctx.beginPath();
            ctx.roundRect(x, y, barW, h, 2);
            ctx.fill();
          }
        }
      }
      animFrameRef.current = requestAnimationFrame(drawVisualizer);
    };

    animFrameRef.current = requestAnimationFrame(drawVisualizer);

    const setupMicAnalyser = async () => {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
        if (!isMounted || !activeRef.current) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        mediaStreamRef.current = stream;
        const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
        const ctx = new AudioCtx();
        audioContextRef.current = ctx;
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 64;
        analyser.smoothingTimeConstant = 0.8;
        analyserRef.current = analyser;
        const source = ctx.createMediaStreamSource(stream);
        source.connect(analyser);
      } catch (err) {
        console.warn("Microphone analyser not accessible:", err);
      }
    };

    setupMicAnalyser();

    return () => {
      isMounted = false;
      cleanupAllAudio();
    };
  }, [open, cleanupAllAudio, reduceMotion]);

  // Voice output generation using ElevenLabs or native fallback
  const speakResponse = useCallback(
    async (text: string, onComplete?: () => void) => {
      const cleanSpeech = text
        .replace(/[*_~`#>]/g, "")
        .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
        .trim();

      if (!cleanSpeech) {
        onComplete?.();
        return;
      }

      // Try ElevenLabs High-Fidelity TTS first if configured
      if (elevenKey) {
        try {
          await streamElevenLabsSpeech({
            text: cleanSpeech,
            voiceId: selectedVoice,
            apiKey: elevenKey,
            onAudioStart: () => setVoiceState("speaking"),
            onAudioEnd: () => {
              if (activeRef.current) {
                setVoiceState("listening");
                onComplete?.();
              }
            },
          });
          return;
        } catch (err: any) {
          console.warn("ElevenLabs fallback to native speech:", err);
          onToast?.("ElevenLabs error, using native voice");
        }
      }

      // Native SpeechSynthesis Fallback
      if (typeof window === "undefined" || !("speechSynthesis" in window)) {
        onComplete?.();
        return;
      }

      const synth = window.speechSynthesis;
      synth.cancel();

      const utterance = new SpeechSynthesisUtterance(cleanSpeech);
      utterance.rate = 1.05;
      utterance.pitch = 1.0;

      const voices = synth.getVoices();
      const naturalVoice = voices.find(
        (v) =>
          v.lang.startsWith("en") &&
          (v.name.includes("Natural") ||
            v.name.includes("Google") ||
            v.name.includes("Samantha") ||
            v.name.includes("Daniel") ||
            v.name.includes("Alex"))
      ) || voices.find((v) => v.lang.startsWith("en"));

      if (naturalVoice) utterance.voice = naturalVoice;

      utterance.onstart = () => {
        setVoiceState("speaking");
      };

      utterance.onend = () => {
        if (activeRef.current) {
          setVoiceState("listening");
          onComplete?.();
        }
      };

      utterance.onerror = () => {
        if (activeRef.current) {
          setVoiceState("listening");
          onComplete?.();
        }
      };

      utteranceRef.current = utterance;
      synth.speak(utterance);
    },
    [elevenKey, selectedVoice, onToast]
  );

  // Process user speech through AI
  const handleUserQuery = useCallback(
    async (query: string) => {
      if (!query.trim() || !activeRef.current) return;

      if (!aiManager.isConfigured()) {
        setShowAiKeySetup(true);
        setVoiceState("error");
        return;
      }

      setVoiceState("thinking");
      setAiResponseText("");

      try {
        const pageContext = page
          ? `Current Document: ${page.title || "Untitled"}\n${(page.blocks || [])
              .slice(0, 8)
              .map((b: any) => b.text || "")
              .join("\n")}`
          : "";

        const systemPrompt = `You are Noska Voice Assistant, an intelligent, conversational voice partner like ChatGPT Advanced Voice Mode. Keep your responses concise (1-3 sentences), warm, natural, and friendly for spoken audio. Avoid markdown formatting like asterisks, tables, or bullet lists. Speak conversationally as two people talking.`;

        const response = await aiManager.send({
          prompt: query,
          system: `${systemPrompt}\n${pageContext}`,
        });

        const fullText = response || "I heard you. How can I assist with your workspace?";
        setAiResponseText(fullText);
        setTurns((prev) => [...prev.slice(-5), { role: "user", text: query }, { role: "ai", text: fullText }]);

        if (activeRef.current && fullText.trim()) {
          await speakResponse(fullText, () => {
            setUserTranscript("");
            startListening();
          });
        }
      } catch (err: any) {
        console.error("Voice assistant AI error:", err);
        const fallback = "I understood your query. How else can I help with your workspace?";
        setAiResponseText(fallback);
        await speakResponse(fallback, () => {
          setUserTranscript("");
          startListening();
        });
      }
    },
    [page, speakResponse]
  );

  // Start continuous speech recognition
  const startListening = useCallback(() => {
    if (!activeRef.current) return;

    if (typeof window === "undefined") return;
    const SpeechRecognition =
      (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;

    if (!SpeechRecognition) {
      onToast?.("Speech recognition not supported in this browser.");
      return;
    }

    try {
      if (recognitionRef.current) {
        try {
          recognitionRef.current.abort();
        } catch {
          // ignore
        }
      }

      const rec = new SpeechRecognition();
      rec.continuous = true;
      rec.interimResults = true;
      rec.lang = "en-US";

      rec.onstart = () => {
        if (activeRef.current) {
          setVoiceState("listening");
        }
      };

      rec.onresult = (event: any) => {
        // Conversational Barge-In: Stop AI speech if user starts talking
        if (typeof window !== "undefined" && "speechSynthesis" in window) {
          window.speechSynthesis.cancel();
        }

        let transcript = "";
        for (let i = event.resultIndex; i < event.results.length; ++i) {
          transcript += event.results[i][0].transcript;
        }

        if (transcript.trim()) {
          setUserTranscript(transcript);

          // Reset debounce silence timer
          if (silenceTimerRef.current) clearTimeout(silenceTimerRef.current);
          silenceTimerRef.current = setTimeout(() => {
            if (activeRef.current && transcript.trim()) {
              try {
                rec.stop();
              } catch {
                // ignore
              }
              handleUserQuery(transcript);
            }
          }, 1400);
        }
      };

      rec.onerror = (e: any) => {
        if (e.error !== "no-speech" && e.error !== "aborted") {
          console.warn("Speech recognition error:", e);
        }
      };

      rec.onend = () => {
        if (activeRef.current && voiceState === "listening") {
          try {
            rec.start();
          } catch {
            // ignore
          }
        }
      };

      rec.start();
      recognitionRef.current = rec;
    } catch (err) {
      console.warn("Speech recognition start failed:", err);
    }
  }, [handleUserQuery, onToast, voiceState]);

  // Voice Preview Demo function
  const handlePreviewVoice = async (voice: ElevenLabsVoice) => {
    if (previewingVoice) return;
    setPreviewingVoice(voice.id);

    const sampleText =
      voice.previewSampleText || `Hello, this is ${voice.name} from ElevenLabs studio.`;

    if (elevenKey) {
      try {
        await streamElevenLabsSpeech({
          text: sampleText,
          voiceId: voice.id,
          apiKey: elevenKey,
          onAudioEnd: () => setPreviewingVoice(null),
        });
        return;
      } catch (err: any) {
        console.warn("Preview error:", err);
      }
    }

    // Fallback native speech preview
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      const u = new SpeechSynthesisUtterance(sampleText);
      u.onend = () => setPreviewingVoice(null);
      u.onerror = () => setPreviewingVoice(null);
      window.speechSynthesis.speak(u);
    } else {
      setPreviewingVoice(null);
    }
  };

  // Save AI API Key
  const handleSaveAiKey = () => {
    if (!aiApiKeyInput.trim()) return;

    aiManager.configure({
      providers: {
        [selectedProvider]: { apiKey: aiApiKeyInput.trim(), enabled: true },
      },
      activeProvider: selectedProvider,
    });

    setIsAiConfigured(true);
    setShowAiKeySetup(false);
    onToast?.(`Configured ${selectedProvider} API key successfully!`);
    setVoiceState("listening");
    startListening();
  };

  // Handle open/close lifecycle
  useEffect(() => {
    if (open) {
      if (!isWorkspaceAiEnabled()) {
        onToast?.("AI is turned off for this workspace.");
        onClose();
        return;
      }
      activeRef.current = true;
      synthRef.current = window.speechSynthesis;
      setUserTranscript("");
      const openingGreeting = buildVoiceOpeningGreeting({ rawName: undefined });
      setAiResponseText(openingGreeting);
      startListening();
    } else {
      cleanupAllAudio();
      setVoiceState("idle");
    }

    return () => {
      cleanupAllAudio();
    };
  }, [open, startListening, cleanupAllAudio, onClose, onToast]);

  const handleStop = () => {
    cleanupAllAudio();
    onClose();
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-[100] flex items-center justify-center p-4 sm:p-6 bg-black/75 backdrop-blur-2xl"
        >
          <div className="relative w-full max-w-[540px]">
            {/* Tactile Obsidian Acoustic Instrument Card */}
            <motion.div
              initial={reduceMotion ? { opacity: 0 } : { scale: 0.96, opacity: 0, y: 10 }}
              animate={reduceMotion ? { opacity: 1 } : { scale: 1, opacity: 1, y: 0 }}
              exit={reduceMotion ? { opacity: 0 } : { scale: 0.96, opacity: 0, y: 8 }}
              transition={reduceMotion ? { duration: 0.15 } : { type: "spring", stiffness: 360, damping: 28 }}
              className="w-full min-h-[450px] rounded-[28px] bg-[#141416] border border-white/[0.10] shadow-[0_28px_80px_rgba(0,0,0,0.68)] p-6 sm:p-7 relative flex flex-col items-center justify-between overflow-hidden select-none"
            >
              {/* Top Bar Header */}
              <div className="w-full flex items-center justify-between gap-2 z-20">
                <div className="flex items-center gap-1.5 min-w-0">
                  {/* Live Real Model Selector Dropdown */}
                  <div className="relative">
                    <button
                      type="button"
                      onClick={() => {
                        setModelMenuOpen(!modelMenuOpen);
                        setVoiceMenuOpen(false);
                      }}
                      className="h-7 flex items-center gap-1.5 px-2.5 rounded-full bg-white/[0.08] hover:bg-white/[0.14] border border-white/[0.10] text-[11px] font-medium text-white/90 transition cursor-pointer"
                    >
                      <span
                        className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                          muted
                            ? "bg-white/35"
                            : voiceState === "thinking"
                            ? "bg-amber-300 animate-pulse"
                            : voiceState === "speaking"
                            ? "bg-emerald-400 animate-pulse"
                            : "bg-emerald-400"
                        }`}
                      />
                      <span className="truncate max-w-[135px]">
                        {activeModelObj?.label || (activeModel.includes("/") ? activeModel.split("/").pop() : activeModel)}
                      </span>
                      <ChevronDown size={11} className={`text-white/45 transition-transform ${modelMenuOpen ? "rotate-180" : ""}`} />
                    </button>

                    <AnimatePresence>
                      {modelMenuOpen && (
                        <motion.div
                          initial={{ opacity: 0, y: 4, scale: 0.97 }}
                          animate={{ opacity: 1, y: 0, scale: 1 }}
                          exit={{ opacity: 0, y: 4, scale: 0.97 }}
                          className="absolute left-0 top-full mt-2 w-64 max-h-60 overflow-y-auto scrollbar-thin rounded-2xl border border-white/12 bg-[#1c1c20] p-1.5 shadow-2xl z-50 space-y-0.5"
                        >
                          <div className="px-2.5 py-1 text-[10.5px] font-medium text-white/45 border-b border-white/10 mb-1">
                            Active models ({realModels.length})
                          </div>
                          {realModels.map((m) => {
                            const isSel = activeModel === m.id || activeModel === m.label;
                            return (
                              <button
                                key={m.id}
                                type="button"
                                onClick={() => {
                                  setActiveModel(m.id);
                                  const existingProv = (aiManager as any).config?.providers?.[m.providerId] || {};
                                  aiManager.configure({
                                    activeProvider: m.providerId as any,
                                    providers: { [m.providerId]: { ...existingProv, model: m.id, enabled: true } },
                                  });
                                  setModelMenuOpen(false);
                                  onToast?.(`Switched voice model to ${m.label}`);
                                }}
                                className={`w-full flex items-center justify-between gap-2 text-left px-2.5 py-1.5 rounded-xl text-xs transition cursor-pointer ${
                                  isSel ? "bg-white/12 text-white font-semibold" : "text-white/75 hover:bg-white/[0.07] hover:text-white"
                                }`}
                              >
                                <div className="min-w-0 flex-1">
                                  <div className="truncate text-[11px] font-medium">{m.label}</div>
                                  <div className="text-[10px] text-white/40 truncate">{m.providerName}</div>
                                </div>
                                {isSel && <Check size={12} className="text-emerald-400 shrink-0" />}
                              </button>
                            );
                          })}
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>

                  {/* Voice Switcher Dropdown */}
                  <div className="relative">
                    <button
                      type="button"
                      onClick={() => {
                        setVoiceMenuOpen(!voiceMenuOpen);
                        setModelMenuOpen(false);
                      }}
                      className="h-7 flex items-center gap-1.5 px-2.5 rounded-full bg-white/[0.05] hover:bg-white/[0.11] border border-white/[0.08] text-[11px] font-medium text-white/80 transition cursor-pointer"
                    >
                      <Volume2 size={11} className="text-white/55" />
                      <span className="truncate max-w-[85px]">{activeVoiceObj.name}</span>
                      <ChevronDown size={11} className={`text-white/45 transition-transform ${voiceMenuOpen ? "rotate-180" : ""}`} />
                    </button>

                    <AnimatePresence>
                      {voiceMenuOpen && (
                        <motion.div
                          initial={{ opacity: 0, y: 4, scale: 0.96 }}
                          animate={{ opacity: 1, y: 0, scale: 1 }}
                          exit={{ opacity: 0, y: 4, scale: 0.96 }}
                          className="absolute left-0 top-full mt-2 w-72 rounded-2xl border border-white/15 bg-[#18181c] p-2 shadow-2xl backdrop-blur-2xl z-50 space-y-1"
                        >
                          <div className="flex items-center justify-between px-2 py-1 text-[11px] font-bold tracking-wider uppercase text-white/40 border-b border-white/10 mb-1">
                            <span>ElevenLabs Voices</span>
                            <span className="text-[10px] text-purple-400 font-mono">Studio HD</span>
                          </div>

                          <div className="max-h-56 overflow-y-auto scrollbar-thin space-y-1">
                            {allVoices.map((v) => (
                              <div
                                key={v.id}
                                className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-xl text-left text-xs transition ${
                                  v.id === selectedVoice ? "bg-purple-600/20 text-white font-semibold" : "text-white/70 hover:bg-white/10 hover:text-white"
                                }`}
                              >
                                <button
                                  type="button"
                                  onClick={() => {
                                    setSelectedVoice(v.id);
                                    setSelectedVoiceId(v.id);
                                    setVoiceMenuOpen(false);
                                    onToast?.(`Voice changed to ${v.name}`);
                                  }}
                                  className="flex-1 text-left flex flex-col"
                                >
                                  <div className="flex items-center gap-1.5">
                                    <span>{v.name}</span>
                                    {v.isCustom && (
                                      <span className="text-[9px] font-bold uppercase tracking-wider px-1 rounded bg-purple-500/20 text-purple-300">
                                        Custom
                                      </span>
                                    )}
                                    <span className="text-[10px] text-white/40 font-normal">({v.accent})</span>
                                  </div>
                                  <span className="text-[10px] text-white/40 font-normal line-clamp-1">{v.description}</span>
                                </button>

                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handlePreviewVoice(v);
                                  }}
                                  className="p-1 rounded-lg hover:bg-white/20 text-white/60 hover:text-white transition cursor-pointer"
                                  title="Listen to demo preview"
                                >
                                  <Play size={12} className={previewingVoice === v.id ? "text-emerald-400 animate-pulse fill-emerald-400" : ""} />
                                </button>
                              </div>
                            ))}
                          </div>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  {/* AI / ElevenLabs API Key Settings Modal Trigger */}
                  <button
                    type="button"
                    onClick={() => setShowSettings(!showSettings)}
                    className={`w-8 h-8 rounded-full flex items-center justify-center transition cursor-pointer ${
                      !isAiConfigured
                        ? "bg-amber-500/20 text-amber-300"
                        : "bg-white/10 hover:bg-white/15 text-white/80"
                    }`}
                    title="Configure AI & ElevenLabs Keys"
                  >
                    <Key size={14} />
                  </button>

                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleStop();
                    }}
                    className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 text-white/70 hover:text-white flex items-center justify-center transition cursor-pointer"
                    title="Close voice conversation"
                  >
                    <X size={15} />
                  </button>
                </div>
              </div>

              {/* Warning Banner if Main AI API Key is Not Configured */}
              {!isAiConfigured && !showSettings && (
                <motion.div
                  initial={{ opacity: 0, y: -10 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="w-full mx-auto my-2 p-3 rounded-2xl bg-amber-500/15 border border-amber-500/30 text-amber-200 text-xs flex items-center justify-between gap-2 z-20"
                >
                  <div className="flex items-center gap-2">
                    <AlertCircle size={15} className="text-amber-400 shrink-0" />
                    <span>AI API Key required to chat with voice.</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowSettings(true)}
                    className="px-2.5 py-1 rounded-lg bg-amber-500 text-black font-semibold text-[11px] shrink-0 hover:bg-amber-400 transition cursor-pointer"
                  >
                    Set Key
                  </button>
                </motion.div>
              )}

              {/* Settings Overlay for AI & ElevenLabs API Keys */}
              <AnimatePresence>
                {(showSettings || showAiKeySetup) && (
                  <motion.div
                    initial={{ opacity: 0, scale: 0.95 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.95 }}
                    className="absolute inset-x-6 top-16 z-30 rounded-2xl bg-[#141417] border border-white/15 p-5 shadow-2xl space-y-4 max-h-[380px] overflow-y-auto"
                  >
                    <div className="flex items-center justify-between border-b border-white/10 pb-2">
                      <div className="flex items-center gap-2 font-bold text-xs text-white">
                        <Key size={14} className="text-purple-400" />
                        <span>API Keys & Voice Setup</span>
                      </div>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setShowSettings(false);
                          setShowAiKeySetup(false);
                        }}
                        className="p-1.5 rounded-lg bg-white/5 hover:bg-white/15 text-white/60 hover:text-white transition cursor-pointer"
                      >
                        <X size={14} />
                      </button>
                    </div>

                    {/* 1. Main LLM Provider Key */}
                    <div className="space-y-2">
                      <div className="flex items-center justify-between text-xs font-semibold text-white">
                        <span>1. AI Brain Provider Key</span>
                        <select
                          value={selectedProvider}
                          onChange={(e) => handleProviderSelect(e.target.value)}
                          className="bg-white/10 text-[11px] rounded-lg px-2 py-0.5 text-white border border-white/10 outline-none cursor-pointer"
                        >
                          <option value="openrouter" className="bg-[#18181c]">OpenRouter</option>
                          <option value="openai" className="bg-[#18181c]">OpenAI</option>
                          <option value="groq" className="bg-[#18181c]">Groq</option>
                          <option value="anthropic" className="bg-[#18181c]">Anthropic</option>
                        </select>
                      </div>

                      <div className="flex gap-2">
                        <input
                          type="password"
                          value={aiApiKeyInput}
                          onChange={(e) => setAiApiKeyInput(e.target.value)}
                          placeholder={`Paste ${selectedProvider} API key (sk-...)`}
                          className="flex-1 px-3 py-2 rounded-xl bg-white/5 border border-white/10 text-xs text-white outline-none focus:border-purple-400 placeholder:text-white/30"
                        />
                        <button
                          type="button"
                          onClick={handleSaveAiKey}
                          className="px-3 py-2 rounded-xl bg-purple-600 hover:bg-purple-500 text-xs font-semibold text-white transition shrink-0 cursor-pointer"
                        >
                          Save
                        </button>
                      </div>
                    </div>

                    {/* 2. ElevenLabs Voice API Key */}
                    <div className="space-y-2 pt-2 border-t border-white/10">
                      <div className="flex items-center justify-between text-xs font-semibold text-white">
                        <span>2. ElevenLabs Ultra-Realistic Voice Key</span>
                        <a
                          href="https://elevenlabs.io"
                          target="_blank"
                          rel="noreferrer"
                          className="text-[10px] text-purple-400 hover:underline flex items-center gap-1"
                        >
                          <span>Get Key</span>
                          <ExternalLink size={9} />
                        </a>
                      </div>

                      <div className="flex gap-2">
                        <input
                          type="password"
                          value={elevenKey}
                          onChange={(e) => {
                            setElevenKey(e.target.value);
                            setElevenLabsApiKey(e.target.value);
                          }}
                          placeholder="ElevenLabs API key (sk_...)"
                          className="flex-1 px-3 py-2 rounded-xl bg-white/5 border border-white/10 text-xs text-white outline-none focus:border-purple-400 placeholder:text-white/30 font-mono"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            setShowSettings(false);
                            setShowAiKeySetup(false);
                            onToast?.("ElevenLabs key saved!");
                          }}
                          className="px-3 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-semibold text-white transition shrink-0 cursor-pointer"
                        >
                          Done
                        </button>
                      </div>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>

              {/* Center 60fps Canvas Acoustic Visualizer + Live Transcript */}
              <div className="my-auto flex flex-col items-center justify-center space-y-5 z-10 w-full">
                <div className="relative flex items-center justify-center">
                  <canvas
                    ref={canvasRef}
                    aria-hidden="true"
                    className="w-[360px] h-[128px] max-w-full"
                  />
                </div>

                {/* Live Spoken Transcript / AI Response */}
                <div className="min-h-[64px] max-w-md text-center px-4 space-y-2">
                  <AnimatePresence mode="wait">
                    {voiceState === "speaking" && aiResponseText ? (
                      <motion.p
                        key="ai-text"
                        initial={reduceMotion ? { opacity: 0 } : { opacity: 0, y: 4 }}
                        animate={reduceMotion ? { opacity: 1 } : { opacity: 1, y: 0 }}
                        exit={{ opacity: 0 }}
                        className="text-[15px] text-white/95 font-medium tracking-tight leading-relaxed line-clamp-3"
                      >
                        {aiResponseText}
                      </motion.p>
                    ) : userTranscript ? (
                      <motion.p
                        key="user-text"
                        initial={reduceMotion ? { opacity: 0 } : { opacity: 0, y: 4 }}
                        animate={reduceMotion ? { opacity: 1 } : { opacity: 1, y: 0 }}
                        exit={{ opacity: 0 }}
                        className="text-[15px] text-white/90 font-medium tracking-tight leading-relaxed"
                      >
                        {userTranscript}
                      </motion.p>
                    ) : (
                      <motion.p
                        key="prompt-idle"
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        className="text-sm text-white/55 font-medium"
                      >
                        {muted
                          ? "Microphone muted"
                          : voiceState === "thinking"
                          ? "Thinking..."
                          : aiResponseText || "Say something..."}
                      </motion.p>
                    )}
                  </AnimatePresence>

                  {turns.length > 0 && (
                    <div className="text-[10.5px] text-white/35 truncate">
                      {turns.length} {turns.length === 1 ? "turn" : "turns"} in session
                    </div>
                  )}
                </div>
              </div>

              {/* Bottom Tactile Control Dock */}
              <div className="w-full flex items-center justify-between z-10 pt-2 border-t border-white/[0.06]">
                <div className="text-[11px] font-medium text-white/45 flex items-center gap-2 tabular-nums">
                  <AudioLines size={12} className="text-white/45" />
                  <span>
                    {elevenKey ? `ElevenLabs · ${activeVoiceObj.name}` : "Voice mode"}
                  </span>
                  <span className="text-white/25">·</span>
                  <span>{formattedTime}</span>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      const nextMuted = !muted;
                      setMuted(nextMuted);
                      if (mediaStreamRef.current) {
                        mediaStreamRef.current.getAudioTracks().forEach((t) => {
                          t.enabled = !nextMuted;
                        });
                      }
                      if (nextMuted) {
                        try {
                          recognitionRef.current?.stop();
                        } catch {}
                      } else {
                        startListening();
                      }
                    }}
                    className={`h-9 px-3 rounded-full border text-xs font-medium flex items-center gap-1.5 transition cursor-pointer ${
                      muted
                        ? "bg-amber-500/15 border-amber-400/30 text-amber-200"
                        : "bg-white/[0.07] hover:bg-white/[0.12] border-white/10 text-white/85"
                    }`}
                    title={muted ? "Unmute microphone" : "Mute microphone"}
                  >
                    {muted ? <MicOff size={13} /> : <Mic size={13} />}
                    <span>{muted ? "Muted" : "Mute"}</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleStop}
                    className="h-9 px-3.5 rounded-full bg-[#faf8f4] hover:bg-white text-[#141416] text-xs font-semibold flex items-center gap-1.5 transition active:scale-95 cursor-pointer"
                    title="End voice session"
                  >
                    <Square className="size-3 fill-current" />
                    <span>End</span>
                  </button>
                </div>
              </div>
            </motion.div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
