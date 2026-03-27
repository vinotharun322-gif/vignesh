import React, { useState, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Mic, Square, Copy, Trash2, Check, History, Volume2, Loader2, AlertCircle } from 'lucide-react';
import { transcribeAudio } from './services/gemini';

interface Transcript {
  id: string;
  text: string;
  timestamp: number;
}

export default function App() {
  const [isRecording, setIsRecording] = useState(false);
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [transcripts, setTranscripts] = useState<Transcript[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [recordingTime, setRecordingTime] = useState(0);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<NodeJS.Timeout | null>(null);

  useEffect(() => {
    const saved = localStorage.getItem('echoscribe_transcripts');
    if (saved) {
      try {
        setTranscripts(JSON.parse(saved));
      } catch (e) {
        console.error('Failed to load transcripts', e);
      }
    }
  }, []);

  useEffect(() => {
    localStorage.setItem('echoscribe_transcripts', JSON.stringify(transcripts));
  }, [transcripts]);

  const startRecording = async () => {
    setError(null);
    audioChunksRef.current = [];
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mediaRecorder = new MediaRecorder(stream);
      mediaRecorderRef.current = mediaRecorder;

      mediaRecorder.ondataavailable = (event) => {
        if (event.data.size > 0) {
          audioChunksRef.current.push(event.data);
        }
      };

      mediaRecorder.onstop = async () => {
        const audioBlob = new Blob(audioChunksRef.current, { type: 'audio/webm' });
        await handleTranscription(audioBlob);
        stream.getTracks().forEach(track => track.stop());
      };

      mediaRecorder.start();
      setIsRecording(true);
      setRecordingTime(0);
      timerRef.current = setInterval(() => {
        setRecordingTime(prev => prev + 1);
      }, 1000);
    } catch (err) {
      console.error('Error accessing microphone:', err);
      setError('Could not access microphone. Please check permissions.');
    }
  };

  const stopRecording = () => {
    if (mediaRecorderRef.current && isRecording) {
      mediaRecorderRef.current.stop();
      setIsRecording(false);
      if (timerRef.current) clearInterval(timerRef.current);
    }
  };

  const handleTranscription = async (blob: Blob) => {
    setIsTranscribing(true);
    try {
      const reader = new FileReader();
      reader.readAsDataURL(blob);
      reader.onloadend = async () => {
        const base64data = (reader.result as string).split(',')[1];
        const text = await transcribeAudio(base64data, 'audio/webm');
        
        if (text.trim()) {
          const newTranscript: Transcript = {
            id: Date.now().toString(),
            text: text.trim(),
            timestamp: Date.now(),
          };
          setTranscripts(prev => [newTranscript, ...prev]);
        } else {
          setError('No speech detected in the recording.');
        }
      };
    } catch (err) {
      console.error('Transcription failed:', err);
      setError('Transcription failed. Please try again.');
    } finally {
      setIsTranscribing(false);
    }
  };

  const copyToClipboard = (text: string, id: string) => {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const deleteTranscript = (id: string) => {
    setTranscripts(prev => prev.filter(t => t.id !== id));
  };

  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  };

  return (
    <div className="min-h-screen bg-[#0A0A0A] text-white font-sans selection:bg-orange-500/30">
      {/* Header */}
      <header className="fixed top-0 left-0 right-0 z-50 bg-[#0A0A0A]/80 backdrop-blur-md border-b border-white/10">
        <div className="max-w-4xl mx-auto px-6 h-16 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 bg-orange-500 rounded-lg flex items-center justify-center">
              <Volume2 className="w-5 h-5 text-black" />
            </div>
            <h1 className="text-xl font-semibold tracking-tight">EchoScribe</h1>
          </div>
          <div className="flex items-center gap-4 text-sm text-white/50">
            <span className="hidden sm:inline">Powered by Gemini AI</span>
          </div>
        </div>
      </header>

      <main className="max-w-4xl mx-auto px-6 pt-32 pb-20">
        {/* Recording Section */}
        <section className="flex flex-col items-center justify-center mb-16">
          <div className="relative mb-8">
            <AnimatePresence>
              {isRecording && (
                <motion.div
                  initial={{ scale: 0.8, opacity: 0 }}
                  animate={{ scale: 1.5, opacity: 0.2 }}
                  exit={{ scale: 0.8, opacity: 0 }}
                  transition={{ repeat: Infinity, duration: 1.5, ease: "easeOut" }}
                  className="absolute inset-0 bg-orange-500 rounded-full"
                />
              )}
            </AnimatePresence>
            
            <button
              onClick={isRecording ? stopRecording : startRecording}
              disabled={isTranscribing}
              className={`relative z-10 w-24 h-24 rounded-full flex items-center justify-center transition-all duration-300 ${
                isRecording 
                  ? 'bg-red-500 hover:bg-red-600' 
                  : 'bg-orange-500 hover:bg-orange-600 disabled:opacity-50'
              }`}
            >
              {isRecording ? (
                <Square className="w-8 h-8 text-black fill-black" />
              ) : (
                <Mic className="w-10 h-10 text-black" />
              )}
            </button>
          </div>

          <div className="text-center">
            <h2 className="text-2xl font-medium mb-2">
              {isRecording ? 'Listening...' : isTranscribing ? 'Transcribing...' : 'Ready to Record'}
            </h2>
            <p className="text-white/50 mb-4">
              {isRecording 
                ? `Recording duration: ${formatTime(recordingTime)}` 
                : 'Tap the microphone to start speaking'}
            </p>
            
            {isTranscribing && (
              <div className="flex items-center justify-center gap-2 text-orange-500">
                <Loader2 className="w-4 h-4 animate-spin" />
                <span className="text-sm font-medium">Processing audio...</span>
              </div>
            )}

            {error && (
              <motion.div 
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                className="mt-4 p-3 bg-red-500/10 border border-red-500/20 rounded-xl flex items-center gap-2 text-red-400 text-sm"
              >
                <AlertCircle className="w-4 h-4" />
                {error}
              </motion.div>
            )}
          </div>
        </section>

        {/* Transcripts List */}
        <section>
          <div className="flex items-center gap-2 mb-6 text-white/70">
            <History className="w-5 h-5" />
            <h3 className="text-lg font-medium">Recent Transcripts</h3>
          </div>

          <div className="space-y-4">
            <AnimatePresence initial={false}>
              {transcripts.length === 0 ? (
                <motion.div 
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  className="text-center py-12 border-2 border-dashed border-white/5 rounded-3xl text-white/30"
                >
                  No transcripts yet. Start recording to see them here.
                </motion.div>
              ) : (
                transcripts.map((transcript) => (
                  <motion.div
                    key={transcript.id}
                    initial={{ opacity: 0, x: -20 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, scale: 0.95 }}
                    className="group relative bg-white/5 border border-white/10 rounded-2xl p-6 hover:bg-white/[0.07] transition-colors"
                  >
                    <div className="flex justify-between items-start mb-4">
                      <span className="text-xs font-mono text-white/30 uppercase tracking-widest">
                        {new Date(transcript.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      </span>
                      <div className="flex items-center gap-2 opacity-0 group-hover:opacity-100 transition-opacity">
                        <button
                          onClick={() => copyToClipboard(transcript.text, transcript.id)}
                          className="p-2 hover:bg-white/10 rounded-lg transition-colors text-white/50 hover:text-white"
                          title="Copy to clipboard"
                        >
                          {copiedId === transcript.id ? <Check className="w-4 h-4 text-green-500" /> : <Copy className="w-4 h-4" />}
                        </button>
                        <button
                          onClick={() => deleteTranscript(transcript.id)}
                          className="p-2 hover:bg-red-500/20 rounded-lg transition-colors text-white/50 hover:text-red-400"
                          title="Delete"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                    <p className="text-lg leading-relaxed text-white/90 whitespace-pre-wrap">
                      {transcript.text}
                    </p>
                  </motion.div>
                ))
              )}
            </AnimatePresence>
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="fixed bottom-0 left-0 right-0 py-4 text-center text-[10px] text-white/20 uppercase tracking-[0.2em] pointer-events-none">
        EchoScribe &copy; 2026 &bull; Real-time Transcription
      </footer>
    </div>
  );
}

