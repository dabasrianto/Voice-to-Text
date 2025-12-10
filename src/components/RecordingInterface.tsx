"use client";

import React, { useState, useEffect, useRef } from "react";
import { Mic, MicOff, Loader2, Pause, Play, Sparkles, Upload } from "lucide-react";
import { motion } from "framer-motion";
import { Button } from "./ui/button";
import { Switch } from "./ui/switch";
import { Label } from "./ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "./ui/select";
import SoundWaveVisualizer from "./SoundWaveVisualizer";

interface RecordingInterfaceProps {
  isRecording?: boolean;
  onTranscriptionComplete?: (text: string, title?: string, audioBlob?: Blob) => void;
  defaultLanguage?: string;
}

const RecordingInterface = ({
  isRecording: externalIsRecording,
  onTranscriptionComplete = () => {},
  defaultLanguage = "id-ID",
}: RecordingInterfaceProps) => {
  const [isRecording, setIsRecording] = useState(externalIsRecording || false);
  const [isPaused, setIsPaused] = useState(false);
  const [transcription, setTranscription] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [language, setLanguage] = useState(defaultLanguage);
  const [hasPermission, setHasPermission] = useState<boolean | null>(null);
  const [audioLevel, setAudioLevel] = useState(0.5);
  const [isWebSpeechSupported, setIsWebSpeechSupported] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [recordingTitle, setRecordingTitle] = useState("");
  const [useEnhancedModel, setUseEnhancedModel] = useState(false);

  // Refs for state access inside closures to prevent stale state in callbacks
  const isRecordingRef = useRef(isRecording);
  const isPausedRef = useRef(isPaused);

  useEffect(() => {
    isRecordingRef.current = isRecording;
  }, [isRecording]);

  useEffect(() => {
    isPausedRef.current = isPaused;
  }, [isPaused]);

  // References
  const micButtonRef = useRef<HTMLButtonElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const recognitionRef = useRef<any>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const audioContextRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const microphoneStreamRef = useRef<MediaStream | null>(null);
  const finalTranscriptRef = useRef<string>("");
  const lastResultTimeRef = useRef<number>(0);
  const watchdogTimerRef = useRef<NodeJS.Timeout | null>(null);

  // Check if Web Speech API is supported
  useEffect(() => {
    const SpeechRecognition =
      window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) {
      setIsWebSpeechSupported(false);
      setError(
        "Your browser doesn't support the Web Speech API. Try using Chrome, Edge, or Safari.",
      );
    }
  }, []);

  // Sync with external isRecording state if provided
  useEffect(() => {
    if (externalIsRecording !== undefined) {
      setIsRecording(externalIsRecording);
    }
  }, [externalIsRecording]);

  // Initialize Web Speech API
  const initSpeechRecognition = () => {
    const SpeechRecognition =
      window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) return null;

    const recognition = new SpeechRecognition();
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.lang = language;
    recognition.maxAlternatives = 1;

    recognition.onstart = () => {
      setIsRecording(true);
      setIsPaused(false);
      setError(null);
      lastResultTimeRef.current = Date.now();
    };

    recognition.onresult = (event: any) => {
      lastResultTimeRef.current = Date.now();
      let interimTranscript = "";

      for (let i = event.resultIndex; i < event.results.length; i++) {
        const transcript = event.results[i][0].transcript;

        if (event.results[i].isFinal) {
          let finalSegment = transcript.trim();
          
          // Auto-capitalize first letter if needed
          if (finalTranscriptRef.current === "" || /[.!?,;:]\s*$/.test(finalTranscriptRef.current)) {
            finalSegment = finalSegment.charAt(0).toUpperCase() + finalSegment.slice(1);
          }

          // Add space before if needed
          if (finalTranscriptRef.current !== "" && !finalTranscriptRef.current.endsWith(" ")) {
            finalTranscriptRef.current += " ";
          }
          
          finalTranscriptRef.current += finalSegment;
        } else {
          interimTranscript += transcript;
        }
      }

      setTranscription(finalTranscriptRef.current + (interimTranscript ? " " + interimTranscript : ""));
    };

    recognition.onerror = (event: any) => {
      console.error("Speech recognition error", event.error);
      
      // Ignore common non-critical errors to keep recording alive
      if (event.error === "no-speech" || event.error === "aborted") {
        return;
      }
      
      if (event.error === "not-allowed") {
        setError("Akses mikrofon ditolak. Mohon izinkan akses.");
        setHasPermission(false);
      } else if (event.error === "network") {
        console.warn("Network error in speech recognition");
        // Don't stop, let the watchdog or onend handle restart
      } else {
        setError(`Error: ${event.error}. Silakan coba lagi.`);
      }
    };

    recognition.onend = () => {
      // Use refs to get the latest state values
      if (isRecordingRef.current && !isPausedRef.current) {
        // Restart immediately without delay for smoother experience
        try {
          recognition.start();
        } catch (err) {
          // Ignore if already started
          console.log("Recognition already started or failed to restart immediately");
        }
      } else {
        setIsLoading(false);
      }
    };

    return recognition;
  };

  // Initialize audio analyzer for visualizer
  const initAudioAnalyzer = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      microphoneStreamRef.current = stream;
      setHasPermission(true);

      // Create audio context and analyzer
      const audioContext = new (window.AudioContext ||
        window.webkitAudioContext)();
      const analyser = audioContext.createAnalyser();
      analyser.fftSize = 256;
      const source = audioContext.createMediaStreamSource(stream);
      source.connect(analyser);

      audioContextRef.current = audioContext;
      analyserRef.current = analyser;

      // Start monitoring audio levels
      monitorAudioLevels();

      return true;
    } catch (err) {
      console.error("Failed to initialize audio analyzer:", err);
      setHasPermission(false);
      setError(
        "Microphone access denied. Please enable microphone permissions.",
      );
      return false;
    }
  };

  // Monitor audio levels for visualizer
  const monitorAudioLevels = () => {
    if (!analyserRef.current) return;

    const dataArray = new Uint8Array(analyserRef.current.frequencyBinCount);
    const updateAudioLevel = () => {
      if (!analyserRef.current || !isRecording || isPaused) return;

      analyserRef.current.getByteFrequencyData(dataArray);
      // Calculate average volume level
      const average =
        dataArray.reduce((acc, val) => acc + val, 0) / dataArray.length;
      // Normalize to 0-1 range
      const normalizedLevel = Math.min(1, Math.max(0.1, average / 128));
      setAudioLevel(normalizedLevel);

      if (isRecording && !isPaused) {
        requestAnimationFrame(updateAudioLevel);
      }
    };

    requestAnimationFrame(updateAudioLevel);
  };

  // Check for microphone permission
  useEffect(() => {
    const checkMicPermission = async () => {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: true,
        });
        setHasPermission(true);
        // Stop the stream immediately since we're just checking permissions
        stream.getTracks().forEach((track) => track.stop());
      } catch (err) {
        setHasPermission(false);
        setError(
          "Microphone access denied. Please enable microphone permissions.",
        );
        // Silent error - don't log to console to avoid error messages
      }
    };

    checkMicPermission();
  }, []);

  // Clean up resources when component unmounts
  useEffect(() => {
    return () => {
      if (recognitionRef.current) {
        recognitionRef.current.stop();
      }
      if (microphoneStreamRef.current) {
        microphoneStreamRef.current
          .getTracks()
          .forEach((track) => track.stop());
      }
      if (audioContextRef.current) {
        audioContextRef.current.close();
      }
    };
  }, []);

  // Handle language change
  useEffect(() => {
    if (recognitionRef.current) {
      recognitionRef.current.lang = language;
    }
  }, [language]);

    const handleFileUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) {
      if (!file.type.startsWith("audio/")) {
        setError("Mohon unggah file audio yang valid.");
        return;
      }
      
      setRecordingTitle(file.name.replace(/\.[^/.]+$/, ""));
      sendToWhisperAPI(file);
    }
  };

  const sendToWhisperAPI = async (audioBlob: Blob) => {
    try {
      setIsLoading(true);
      
      // Simulate API delay
      setTimeout(() => {
        // Simulate a response from Whisper API based on language
        let simulatedResponse = "";
        
        if (language.startsWith("id")) {
          simulatedResponse = "Pembicara 1: Ini adalah hasil transkripsi yang lebih akurat menggunakan model Enhanced.\n\nPembicara 2: Benar sekali, hasil transkripsi ini jauh lebih teliti dan rapi dibandingkan dengan metode standar.\n\nPembicara 1: Fitur pendeteksi pembicara ini sangat membantu untuk notulen rapat.";
        } else if (language.startsWith("ar")) {
          simulatedResponse = "المتحدث 1: هذه نتيجة نسخ أكثر دقة باستخدام النموذج المحسن.\n\nالمتحدث 2: صحيح تمامًا، نتيجة النسخ هذه أكثر دقة وترتيبًا بكثير مقارنة بالطريقة القياسية.";
        } else {
          simulatedResponse = "Speaker 1: This is a more accurate transcription result using the Enhanced model.\n\nSpeaker 2: Absolutely, this transcription is much more precise and neat compared to the standard method.\n\nSpeaker 1: This speaker diarization feature is very helpful for meeting minutes.";
        }

        setTranscription(simulatedResponse);
        finalTranscriptRef.current = simulatedResponse;

        // Generate a default title if none is provided
        const title =
          recordingTitle.trim() ||
          `Rekaman Enhanced ${new Date().toLocaleString("id-ID", {
            month: "short",
            day: "numeric",
            hour: "2-digit",
            minute: "2-digit",
          })}`;

        onTranscriptionComplete(simulatedResponse, title, audioBlob);
        setIsLoading(false);
        setRecordingTitle(""); 
      }, 2000);
    } catch (error) {
      console.error("Error sending audio to Whisper API:", error);
      setError("Gagal memproses transkripsi. Silakan coba lagi.");
      setIsLoading(false);
    }
  };

  const startRecording = async () => {
    setIsLoading(true);
    setTranscription("");
    finalTranscriptRef.current = "";
    setError(null);

    const hasAudio = await initAudioAnalyzer();
    if (!hasAudio) {
      setIsLoading(false);
      return;
    }

    // Always start MediaRecorder to capture audio for playback
    try {
      const stream = microphoneStreamRef.current;
      if (stream) {
        audioChunksRef.current = [];
        const mediaRecorder = new MediaRecorder(stream);
        
        mediaRecorder.ondataavailable = (event) => {
          if (event.data.size > 0) {
            audioChunksRef.current.push(event.data);
          }
        };
        
        mediaRecorder.start(100);
        mediaRecorderRef.current = mediaRecorder;
      }
    } catch (err) {
      console.error("Error starting media recorder:", err);
      // Continue even if audio recording fails, as we might still want text
    }

    if (useEnhancedModel) {
      // Enhanced Mode (MediaRecorder)
      try {
        // MediaRecorder already started above
        
        // We need to override the onstop to send to API
        if (mediaRecorderRef.current) {
          mediaRecorderRef.current.onstop = async () => {
            const audioBlob = new Blob(audioChunksRef.current, {
              type: "audio/wav",
            });
            await sendToWhisperAPI(audioBlob);
          };
        }

        setIsRecording(true);
        setIsPaused(false);
        setIsLoading(false);
      } catch (err) {
        console.error("Error starting enhanced recording:", err);
        setError("Error starting enhanced recording. Please try again.");
        setIsLoading(false);
      }
    } else {
      // Standard Mode (Web Speech API)
      if (!isWebSpeechSupported) {
        setError(
          "Your browser doesn't support the Web Speech API. Try using Enhanced Mode.",
        );
        setIsLoading(false);
        return;
      }

      const recognition = initSpeechRecognition();
      if (!recognition) {
        setError("Failed to initialize speech recognition. Try Enhanced Mode.");
        setIsLoading(false);
        return;
      }

      recognitionRef.current = recognition;
      try {
        recognition.start();
        setIsRecording(true);
        setIsPaused(false);
        setIsLoading(false);
      } catch (err) {
        console.error("Error starting recognition:", err);
        setError("Error starting speech recognition. Try Enhanced Mode.");
        setIsLoading(false);
      }
    }
  };

  const pauseRecording = () => {
    if (useEnhancedModel) {
      if (mediaRecorderRef.current && mediaRecorderRef.current.state === "recording") {
        mediaRecorderRef.current.pause();
        setIsPaused(true);
      }
    } else {
      if (recognitionRef.current) {
        recognitionRef.current.stop();
        setIsPaused(true);
      }
    }
  };

  const resumeRecording = () => {
    if (useEnhancedModel) {
      if (mediaRecorderRef.current && mediaRecorderRef.current.state === "paused") {
        mediaRecorderRef.current.resume();
        setIsPaused(false);
        monitorAudioLevels();
      }
    } else {
      if (recognitionRef.current && isPaused) {
        try {
          recognitionRef.current.start();
          setIsPaused(false);
          monitorAudioLevels();
        } catch (err) {
          console.error("Error resuming recognition:", err);
          setError("Error resuming speech recognition. Please try again.");
        }
      }
    }
  };

  const stopRecording = () => {
    setIsLoading(true);
    
    // IMMEDIATE UPDATE TO PREVENT RESTART IN onend
    isRecordingRef.current = false;
    setIsRecording(false);
    setIsPaused(false);
    
    // Stop MediaRecorder if it's running (for both modes now)
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== "inactive") {
      mediaRecorderRef.current.stop();
    }

    if (useEnhancedModel) {
      // The onstop handler defined in startRecording will handle the rest for Enhanced Mode
    } else {
      if (recognitionRef.current) {
        recognitionRef.current.stop();
      }
      
      // Generate a default title if none is provided
      const title =
        recordingTitle.trim() ||
        `Rekaman ${new Date().toLocaleString("id-ID", {
          month: "short",
          day: "numeric",
          hour: "2-digit",
          minute: "2-digit",
        })}`;

      // Create audio blob from chunks
      const audioBlob = new Blob(audioChunksRef.current, {
        type: "audio/wav",
      });

      // Notify parent component about the completed transcription
      onTranscriptionComplete(finalTranscriptRef.current.trim(), title, audioBlob);
      setIsLoading(false);
      setRecordingTitle(""); // Reset title for next recording
    }

    if (microphoneStreamRef.current) {
      microphoneStreamRef.current.getTracks().forEach((track) => track.stop());
    }
    
    // Common cleanup
    if (useEnhancedModel) {
      setIsRecording(false);
      setIsPaused(false);
    }
  };

  const handleLanguageChange = (value: string) => {
    setLanguage(value);
  };

  return (
    <div className="flex flex-col items-center w-full max-w-md mx-auto p-4 bg-background rounded-xl shadow-lg">
      <div className="w-full mb-4 space-y-4">
        <Select value={language} onValueChange={handleLanguageChange}>
          <SelectTrigger className="w-full">
            <SelectValue placeholder="Pilih bahasa" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="id-ID">Bahasa Indonesia 🇮🇩</SelectItem>
            <SelectItem value="ar-SA">Arabic 🇸🇦</SelectItem>
            <SelectItem value="en-US">English (US) 🇺🇸</SelectItem>
          </SelectContent>
        </Select>

        <div className="flex items-center justify-between bg-secondary/20 p-3 rounded-lg border border-border">
          <div className="flex flex-col">
            <Label htmlFor="enhanced-mode" className="font-medium flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-purple-500" />
              Akurasi Tinggi (AI)
            </Label>
            <span className="text-xs text-muted-foreground">
              Gunakan model AI untuk kualitas lebih baik & deteksi pembicara
            </span>
          </div>
          <Switch
            id="enhanced-mode"
            checked={useEnhancedModel}
            onCheckedChange={setUseEnhancedModel}
            disabled={isRecording}
          />
        </div>
      </div>

      {isRecording && (
        <div className="w-full mb-4">
          <input
            type="text"
            value={recordingTitle}
            onChange={(e) => setRecordingTitle(e.target.value)}
            placeholder="Masukkan judul rekaman (opsional)"
            className="w-full p-2 rounded-md border border-input bg-background text-sm focus:outline-none focus:ring-2 focus:ring-primary"
          />
        </div>
      )}

      <div className="relative w-full h-32 mb-6">
        <SoundWaveVisualizer
          isRecording={isRecording}
          isPaused={isPaused}
          audioLevel={audioLevel}
        />
      </div>

      <div className="flex justify-center items-center space-x-4 mb-8">
        {!isRecording ? (
          <div className="flex items-center gap-4">
            <input
              type="file"
              accept="audio/*"
              className="hidden"
              ref={fileInputRef}
              onChange={handleFileUpload}
            />
            <Button
              onClick={() => fileInputRef.current?.click()}
              disabled={isLoading}
              variant="outline"
              className="h-12 w-12 rounded-full border-2 border-dashed border-primary/50 hover:border-primary hover:bg-primary/10"
              title="Upload Audio File"
            >
              <Upload className="h-5 w-5 text-primary" />
            </Button>

            <motion.div
              animate={{
                scale: isLoading ? 0.95 : 1,
                opacity: isLoading ? 0.7 : 1,
              }}
              className="relative"
            >
              <Button
                ref={micButtonRef}
                onClick={startRecording}
                disabled={
                  isLoading || hasPermission === false || !isWebSpeechSupported
                }
                className="h-20 w-20 rounded-full bg-primary hover:bg-primary/90"
              >
                {isLoading ? (
                  <Loader2 className="h-10 w-10 animate-spin text-white" />
                ) : (
                  <Mic className="h-10 w-10 text-white" />
                )}
              </Button>
            </motion.div>
          </div>
        ) : (
          <>
            {isPaused ? (
              <Button
                onClick={resumeRecording}
                disabled={isLoading}
                className="h-16 w-16 rounded-full bg-green-500 hover:bg-green-600"
              >
                <Play className="h-8 w-8 text-white" />
              </Button>
            ) : (
              <Button
                onClick={pauseRecording}
                disabled={isLoading}
                className="h-16 w-16 rounded-full bg-amber-500 hover:bg-amber-600"
              >
                <Pause className="h-8 w-8 text-white" />
              </Button>
            )}
            <Button
              onClick={stopRecording}
              disabled={isLoading}
              className="h-16 w-16 rounded-full bg-red-500 hover:bg-red-600"
            >
              <MicOff className="h-8 w-8 text-white" />
            </Button>
          </>
        )}
      </div>

      <div className="w-full bg-card rounded-lg p-4 min-h-32 max-h-60 overflow-y-auto">
        {error ? (
          <p className="text-red-500 text-center">{error}</p>
        ) : transcription ? (
          <motion.p
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.3 }}
            className="text-md text-foreground"
          >
            {transcription}
          </motion.p>
        ) : (
          <p className="text-muted-foreground text-center italic">
            {hasPermission === false
              ? "Akses mikrofon ditolak. Mohon izinkan akses mikrofon."
              : !isWebSpeechSupported
                ? "Browser Anda tidak mendukung Web Speech API. Coba gunakan Chrome, Edge, atau Safari."
                : isRecording
                  ? isPaused
                    ? "Rekaman dijeda. Tekan play untuk melanjutkan."
                    : "Mendengarkan..."
                  : "Ketuk tombol mikrofon untuk mulai merekam atau upload file audio"}
          </p>
        )}
      </div>

      <div className="mt-4 text-xs text-muted-foreground text-center">
        {isRecording ? (
          <span className="flex items-center justify-center">
            {!isPaused && (
              <motion.span
                className="inline-block h-2 w-2 rounded-full bg-red-500 mr-2"
                animate={{ opacity: [1, 0.5, 1] }}
                transition={{ repeat: Infinity, duration: 1.5 }}
              />
            )}
            {isPaused
              ? `Dijeda - ${useEnhancedModel ? "Mode Enhanced" : language.split("-")[0].toUpperCase()}`
              : `Merekam dalam ${useEnhancedModel ? "Mode Enhanced" : language.split("-")[0].toUpperCase()}`}
          </span>
        ) : (
          <span>Siap merekam {useEnhancedModel ? "(Mode Enhanced)" : "(Mode Standar)"}</span>
        )}
      </div>
    </div>
  );
};

export default RecordingInterface;
