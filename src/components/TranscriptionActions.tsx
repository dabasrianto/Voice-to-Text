"use client";

import React, { useState, useEffect } from "react";
import { Button } from "./ui/button";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "./ui/tooltip";
import { Copy, Share2, Save, Edit, Mic, FileText, FileDown, Sparkles, Play, Pause } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "./ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "./ui/select";
import { Textarea } from "./ui/textarea";
import { jsPDF } from "jspdf";
import html2canvas from "html2canvas";

interface TranscriptionActionsProps {
  transcriptionText?: string;
  recordingTitle?: string;
  audioBlob?: Blob | null;
  onCopy?: () => void;
  onShare?: () => void;
  onSave?: () => void;
  onEdit?: (text: string) => void;
  onNewRecording?: () => void;
}

const TranscriptionActions = ({
  transcriptionText = "",
  recordingTitle = "",
  audioBlob = null,
  onCopy = () => {},
  onShare = () => {},
  onSave = () => {},
  onEdit = () => {},
  onNewRecording = () => {},
}: TranscriptionActionsProps) => {
  const [editedText, setEditedText] = useState(transcriptionText);
  const [editedTitle, setEditedTitle] = useState(recordingTitle);
  const [isEditDialogOpen, setIsEditDialogOpen] = useState(false);
  const [isSaveSuccess, setIsSaveSuccess] = useState(false);
  const [isCopySuccess, setIsCopySuccess] = useState(false);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [category, setCategory] = useState("General");
  const [summary, setSummary] = useState("");
  const [isGeneratingSummary, setIsGeneratingSummary] = useState(false);

  useEffect(() => {
    if (audioBlob) {
      const url = URL.createObjectURL(audioBlob);
      setAudioUrl(url);
      return () => URL.revokeObjectURL(url);
    } else {
      setAudioUrl(null);
    }
  }, [audioBlob]);

  const handleCopy = () => {
    if (transcriptionText) {
      navigator.clipboard.writeText(transcriptionText);
      setIsCopySuccess(true);
      setTimeout(() => setIsCopySuccess(false), 2000);
      onCopy();
    }
  };

  const handleShare = () => {
    if (navigator.share && transcriptionText) {
      navigator
        .share({
          title: recordingTitle || "Transkripsi Suara",
          text: transcriptionText,
        })
        .catch((err) => {
          console.error("Error sharing:", err);
          navigator.clipboard.writeText(transcriptionText);
          alert(
            "Fitur berbagi tidak didukung di browser ini. Teks telah disalin ke clipboard.",
          );
        });
    } else {
      navigator.clipboard.writeText(transcriptionText);
      alert(
        "Fitur berbagi tidak didukung di browser ini. Teks telah disalin ke clipboard.",
      );
    }
    onShare();
  };

  const handleExportTXT = () => {
    const element = document.createElement("a");
    const file = new Blob([transcriptionText], { type: "text/plain" });
    element.href = URL.createObjectURL(file);
    element.download = `${recordingTitle || "transcription"}.txt`;
    document.body.appendChild(element);
    element.click();
    document.body.removeChild(element);
  };

  const handleExportPDF = async () => {
    // Create a temporary container for the PDF content
    const element = document.createElement("div");
    element.style.width = "595px"; // A4 width in px (approx)
    element.style.padding = "40px";
    element.style.fontFamily = "Arial, sans-serif";
    element.style.color = "#000";
    element.style.background = "#fff";
    element.style.position = "absolute";
    element.style.left = "-9999px"; // Hide it from view
    element.style.top = "0";
    
    // Check for Arabic characters to set direction
    const hasArabic = /[\u0600-\u06FF]/.test(transcriptionText || "");
    const direction = hasArabic ? "rtl" : "ltr";
    const textAlign = hasArabic ? "right" : "left";
    
    // Add content with proper styling for Arabic support
    element.innerHTML = `
      <div style="direction: ${direction}; text-align: ${textAlign};">
        <h1 style="font-size: 24px; margin-bottom: 20px; font-weight: bold;">${recordingTitle || "Transkripsi"}</h1>
        <div style="font-size: 14px; line-height: 1.6; white-space: pre-wrap; margin-bottom: 20px;">${transcriptionText}</div>
        ${summary ? `
          <div style="margin-top: 30px; padding: 15px; background-color: #f3f4f6; border-radius: 8px; border: 1px solid #e5e7eb;">
            <h2 style="font-size: 18px; margin-bottom: 10px; font-weight: bold;">Ringkasan</h2>
            <p style="font-size: 14px; line-height: 1.6;">${summary}</p>
          </div>
        ` : ""}
        <div style="margin-top: 40px; font-size: 10px; color: #666; border-top: 1px solid #eee; padding-top: 10px; text-align: center; direction: ltr;">
          Dibuat oleh Aplikasi Voice Transcription pada ${new Date().toLocaleDateString("id-ID")}
        </div>
      </div>
    `;

    document.body.appendChild(element);

    // Ensure html2canvas is available for jsPDF
    if (typeof window !== "undefined" && !(window as any).html2canvas) {
      (window as any).html2canvas = html2canvas;
    }

    try {
      const doc = new jsPDF({
        unit: "px",
        format: "a4",
        hotfixes: ["px_scaling"]
      });

      await doc.html(element, {
        callback: function(doc) {
          doc.save(`${recordingTitle || "transcription"}.pdf`);
          document.body.removeChild(element);
        },
        x: 0,
        y: 0,
        width: 595,
        windowWidth: 595,
        autoPaging: 'text'
      });
    } catch (error) {
      console.error("Error generating PDF:", error);
      if (document.body.contains(element)) {
        document.body.removeChild(element);
      }
      alert("Error generating PDF. Please try again.");
    }
  };

  const handleGenerateSummary = () => {
    setIsGeneratingSummary(true);
    // Simulate AI summary generation
    setTimeout(() => {
      const words = transcriptionText.split(" ");
      const summaryText = words.length > 20 
        ? "Ringkasan: " + words.slice(0, 20).join(" ") + "... (Poin-poin penting diekstrak)"
        : "Ringkasan: " + transcriptionText;
      setSummary(summaryText);
      setIsGeneratingSummary(false);
    }, 1500);
  };

  // Function to save transcription to localStorage
  const handleSave = () => {
    if (transcriptionText && transcriptionText.trim() !== "") {
      const savedTranscriptions = JSON.parse(
        localStorage.getItem("savedTranscriptions") || "[]",
      );
      const newTranscription = {
        id: Date.now().toString(),
        text: transcriptionText,
        title: recordingTitle || `Rekaman ${new Date().toLocaleString("id-ID")}`,
        date: new Date().toISOString().split("T")[0],
        language: navigator.language || "id-ID",
        duration: "N/A",
        category: category,
        summary: summary,
        // Note: We don't save audio blob to localStorage due to size limits
      };

      savedTranscriptions.push(newTranscription);
      localStorage.setItem(
        "savedTranscriptions",
        JSON.stringify(savedTranscriptions),
      );

      setIsSaveSuccess(true);
      setTimeout(() => setIsSaveSuccess(false), 2000);
      onSave();
    } else {
      alert("Tidak dapat menyimpan transkripsi kosong");
    }
  };

  const handleEditSubmit = () => {
    onEdit(editedText);
    setIsEditDialogOpen(false);
  };

  const handleEditOpen = () => {
    setEditedText(transcriptionText);
    setEditedTitle(recordingTitle);
    setIsEditDialogOpen(true);
  };

  return (
    <div className="w-full max-w-[400px] bg-background rounded-xl p-4 shadow-lg space-y-4">
      {/* Audio Player */}
      {audioUrl && (
        <div className="w-full bg-secondary/20 p-3 rounded-lg border border-border">
          <p className="text-xs text-muted-foreground mb-2">Audio Asli</p>
          <audio controls src={audioUrl} className="w-full h-8" />
        </div>
      )}

      {/* AI Summary Section */}
      <div className="w-full">
        {!summary ? (
          <Button 
            onClick={handleGenerateSummary} 
            disabled={isGeneratingSummary || !transcriptionText}
            variant="ghost" 
            className="w-full border border-dashed border-purple-500/30 text-purple-500 hover:bg-purple-500/10"
          >
            <Sparkles className="h-4 w-4 mr-2" />
            {isGeneratingSummary ? "Membuat Ringkasan..." : "Buat Ringkasan AI"}
          </Button>
        ) : (
          <div className="bg-purple-500/10 p-3 rounded-lg border border-purple-500/20">
            <div className="flex justify-between items-center mb-1">
              <h4 className="text-xs font-bold text-purple-600 dark:text-purple-400 flex items-center">
                <Sparkles className="h-3 w-3 mr-1" /> Ringkasan AI
              </h4>
            </div>
            <p className="text-sm text-foreground/80 italic">{summary}</p>
          </div>
        )}
      </div>

      {/* Category Selection */}
      <div className="flex items-center gap-2">
        <span className="text-sm text-muted-foreground whitespace-nowrap">Kategori:</span>
        <Select value={category} onValueChange={setCategory}>
          <SelectTrigger className="h-8">
            <SelectValue placeholder="Pilih kategori" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="General">Umum</SelectItem>
            <SelectItem value="Work">Pekerjaan</SelectItem>
            <SelectItem value="Personal">Pribadi</SelectItem>
            <SelectItem value="Ideas">Ide</SelectItem>
            <SelectItem value="Meeting">Rapat</SelectItem>
          </SelectContent>
        </Select>
      </div>

      <div className="grid grid-cols-4 gap-2">
        <TooltipProvider>
          <Tooltip open={isCopySuccess ? true : undefined}>
            <TooltipTrigger asChild>
              <Button
                onClick={handleCopy}
                disabled={!transcriptionText}
                variant="outline"
                size="sm"
                className="bg-gradient-to-br from-purple-500/10 to-blue-500/10 border-purple-500/20 hover:bg-gradient-to-br hover:from-purple-500/20 hover:to-blue-500/20"
              >
                <Copy className="h-4 w-4" />
              </Button>
            </TooltipTrigger>
            <TooltipContent><p>Salin</p></TooltipContent>
          </Tooltip>
        </TooltipProvider>

        <TooltipProvider>
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                onClick={handleShare}
                disabled={!transcriptionText}
                variant="outline"
                size="sm"
                className="bg-gradient-to-br from-blue-500/10 to-cyan-500/10 border-blue-500/20 hover:bg-gradient-to-br hover:from-blue-500/20 hover:to-cyan-500/20"
              >
                <Share2 className="h-4 w-4" />
              </Button>
            </TooltipTrigger>
            <TooltipContent><p>Bagikan</p></TooltipContent>
          </Tooltip>
        </TooltipProvider>

        <TooltipProvider>
          <Tooltip open={isSaveSuccess ? true : undefined}>
            <TooltipTrigger asChild>
              <Button
                onClick={handleSave}
                disabled={!transcriptionText}
                variant="outline"
                size="sm"
                className="bg-gradient-to-br from-green-500/10 to-emerald-500/10 border-green-500/20 hover:bg-gradient-to-br hover:from-green-500/20 hover:to-emerald-500/20"
              >
                <Save className="h-4 w-4" />
              </Button>
            </TooltipTrigger>
            <TooltipContent><p>Simpan</p></TooltipContent>
          </Tooltip>
        </TooltipProvider>

        <Dialog open={isEditDialogOpen} onOpenChange={setIsEditDialogOpen}>
          <DialogTrigger asChild>
            <Button
              onClick={handleEditOpen}
              disabled={!transcriptionText}
              variant="outline"
              size="sm"
              className="bg-gradient-to-br from-amber-500/10 to-yellow-500/10 border-amber-500/20 hover:bg-gradient-to-br hover:from-amber-500/20 hover:to-yellow-500/20"
            >
              <Edit className="h-4 w-4" />
            </Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Edit Transkripsi</DialogTitle>
              <DialogDescription>
                Ubah teks transkripsi Anda di bawah ini.
              </DialogDescription>
            </DialogHeader>
            <div className="mb-4">
              <label htmlFor="title" className="text-sm font-medium block mb-2">
                Judul
              </label>
              <input
                id="title"
                type="text"
                value={editedTitle}
                onChange={(e) => setEditedTitle(e.target.value)}
                placeholder="Masukkan judul rekaman"
                className="w-full p-2 rounded-md border border-input bg-background text-sm focus:outline-none focus:ring-2 focus:ring-primary"
              />
            </div>
            <Textarea
              value={editedText}
              onChange={(e) => setEditedText(e.target.value)}
              className="min-h-[200px]"
            />
            <DialogFooter>
              <Button
                onClick={() => setIsEditDialogOpen(false)}
                variant="outline"
              >
                Batal
              </Button>
              <Button onClick={handleEditSubmit}>Simpan Perubahan</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <Button
          onClick={handleExportTXT}
          disabled={!transcriptionText}
          variant="outline"
          size="sm"
          className="w-full"
        >
          <FileText className="h-4 w-4 mr-2" />
          Ekspor TXT
        </Button>
        <Button
          onClick={handleExportPDF}
          disabled={!transcriptionText}
          variant="outline"
          size="sm"
          className="w-full"
        >
          <FileDown className="h-4 w-4 mr-2" />
          Ekspor PDF
        </Button>
      </div>

      <Button
        onClick={onNewRecording}
        variant="outline"
        className="w-full bg-gradient-to-br from-pink-500/10 to-rose-500/10 border-pink-500/20 hover:bg-gradient-to-br hover:from-pink-500/20 hover:to-rose-500/20"
      >
        <Mic className="h-4 w-4 mr-2" />
        Mulai Rekaman Baru
      </Button>
    </div>
  );
};

export default TranscriptionActions;
