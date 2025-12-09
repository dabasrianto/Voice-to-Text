"use client";

import { useState, useEffect } from "react";
import { Mic, MicOff, History } from "lucide-react";
import { useTheme } from "next-themes";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import RecordingInterface from "@/components/RecordingInterface";
import TranscriptionActions from "@/components/TranscriptionActions";
import { motion } from "framer-motion";
import { ThemeSwitcher } from "@/components/theme-switcher";
import { Providers } from "@/components/providers";
import { InstallPrompt } from "@/components/InstallPrompt";

export default function Home() {
  const { theme } = useTheme();
  const [mounted, setMounted] = useState(false);
  const [transcription, setTranscription] = useState("");
  const [recordingTitle, setRecordingTitle] = useState("");
  const [audioBlob, setAudioBlob] = useState<Blob | null>(null);
  const [selectedLanguage, setSelectedLanguage] = useState("id-ID");
  const [activeTab, setActiveTab] = useState("record");

  useEffect(() => {
    setMounted(true);
  }, []);

  const handleTranscriptionComplete = (text: string, title?: string, audio?: Blob) => {
    setTranscription(text);
    setRecordingTitle(title || "");
    setAudioBlob(audio || null);
    setActiveTab("result");
  };

  const handleNewRecording = () => {
    setTranscription("");
    setAudioBlob(null);
    setActiveTab("record");
  };

  if (!mounted) {
    return null;
  }

  return (
    <Providers>
      <main className="flex min-h-screen flex-col items-center p-4 text-foreground">
        <div className="w-full max-w-md mx-auto">
          {/* Header */}
          <div className="flex justify-between items-center mb-6">
            <motion.h1
              className="text-2xl font-bold bg-gradient-to-r from-purple-500 to-blue-500 bg-clip-text text-transparent"
              initial={{ opacity: 0, y: -20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5 }}
            >
              Voice to Text
            </motion.h1>
            <div className="flex items-center space-x-4">
              <InstallPrompt />
              <div className="h-10 w-10 flex items-center justify-center">
                <ThemeSwitcher />
              </div>
              <Button variant="ghost" size="icon" asChild>
                <a href="/saved">
                  <History className="h-5 w-5" />
                </a>
              </Button>
            </div>
          </div>

          {/* Main Card */}
          <Card className="p-6 rounded-xl shadow-lg bg-card border-border">
            <Tabs
              value={activeTab}
              onValueChange={setActiveTab}
              className="w-full"
            >
              <TabsList className="grid w-full grid-cols-2 mb-6">
                <TabsTrigger value="record">Rekam</TabsTrigger>
                <TabsTrigger value="result">Hasil</TabsTrigger>
              </TabsList>

              <TabsContent value="record" className="space-y-4">
                <RecordingInterface
                  onTranscriptionComplete={handleTranscriptionComplete}
                  defaultLanguage={selectedLanguage}
                />
              </TabsContent>

              <TabsContent value="result" className="space-y-4">
                <div className="min-h-[200px] p-4 rounded-lg border border-border overflow-y-auto">
                  {transcription ? (
                    <p className="text-md whitespace-pre-wrap">{transcription}</p>
                  ) : (
                    <p className="text-sm text-muted-foreground text-center italic">
                      Transkripsi Anda akan muncul di sini setelah perekaman selesai
                    </p>
                  )}
                </div>

                <TranscriptionActions
                  transcriptionText={transcription}
                  recordingTitle={recordingTitle}
                  audioBlob={audioBlob}
                  onNewRecording={handleNewRecording}
                />
              </TabsContent>
            </Tabs>
          </Card>

          {/* Footer */}
          <div className="mt-6 text-center text-xs text-muted-foreground">
            <p>Konverter Suara-ke-Teks Premium</p>
            <p className="mt-1">Ketuk mikrofon untuk mulai merekam</p>
          </div>
        </div>
      </main>
    </Providers>
  );
}
