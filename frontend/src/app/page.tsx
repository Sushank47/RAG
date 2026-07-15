"use client";

import { useState, useEffect, useRef } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  UploadCloud,
  FileText,
  Trash2,
  Plus,
  Search,
  Send,
  Copy,
  Check,
  Square,
  Moon,
  Sun,
  Loader2,
  Sparkles,
  BookOpen,
  Lightbulb,
  CheckCircle,
  AlertTriangle,
  X,
  Keyboard,
  Compass,
  LayoutGrid,
  Settings,
  FolderOpen,
  Image as ImageIcon,
  PenTool,
  Globe,
  PanelLeftClose,
  PanelLeft,
  Brain,
  RefreshCw,
  History,
  Volume2,
  VolumeX
} from "lucide-react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";

import DocumentViewer from "../components/DocumentViewer";
import CommandPalette from "../components/CommandPalette";

interface UploadedFile {
  id: string;
  name: string;
  size: number;
  type: string;
  pages: number;
  preview: string;
  chunks_count: number;
  source_type?: string;
}

interface Message {
  id: string;
  role: "user" | "assistant";
  content: string;
}

interface ChatSession {
  id: string;
  title: string;
  messages: Message[];
  fileNames?: string[];
}

const promptCards = [
  {
    title: "Cognitive Synthesis",
    desc: "Summarize and map structural patterns inside your PDFs.",
    prompt: "Analyze the uploaded document and summarize its core concepts, methodology, and key takeaways.",
    color: "from-blue-600 to-indigo-500",
    glow: "rgba(59, 130, 246, 0.15)",
    iconName: "BookOpen"
  },
  {
    title: "Contrast Analyst",
    desc: "Compare files dynamically to audit alignment & changes.",
    prompt: "Compare the documents in this session and highlight the main differences, agreements, and key details.",
    color: "from-violet-600 to-fuchsia-500",
    glow: "rgba(139, 92, 246, 0.15)",
    iconName: "RefreshCw"
  },
  {
    title: "Exploratory QA",
    desc: "Detailed document walk-throughs with visual citations.",
    prompt: "Give me an in-depth walkthrough of the primary formulas, statistics, and references cited in this file.",
    color: "from-teal-500 to-cyan-400",
    glow: "rgba(20, 184, 166, 0.15)",
    iconName: "Search"
  }
];

const getCardIcon = (name: string) => {
  switch (name) {
    case "BookOpen": return <BookOpen className="w-5 h-5 text-blue-400" />;
    case "RefreshCw": return <RefreshCw className="w-5 h-5 text-purple-400" />;
    case "Search": return <Search className="w-5 h-5 text-teal-400" />;
    default: return <Sparkles className="w-5 h-5 text-indigo-400" />;
  }
};

const API_BASE = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";

export default function Home() {
  // Theme state
  const [isDarkMode, setIsDarkMode] = useState(true);
  const [isSidebarOpen, setIsSidebarOpen] = useState(true);
  const [currentView, setCurrentView] = useState<"home" | "chat">("home");
  const [isHistoryOpen, setIsHistoryOpen] = useState(true);
  const [playingMessageId, setPlayingMessageId] = useState<string | null>(null);

  const toggleMessageSpeech = (msgId: string, text: string) => {
    if (playingMessageId === msgId) {
      window.speechSynthesis.cancel();
      setPlayingMessageId(null);
    } else {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(text);

      // Select English female voice profile based on client platform
      if (typeof window !== "undefined" && window.speechSynthesis) {
        const voices = window.speechSynthesis.getVoices();
        const femaleVoice = voices.find(v => {
          const nameLower = v.name.toLowerCase();
          const isEnglish = v.lang.toLowerCase().startsWith("en");
          return isEnglish && (
            nameLower.includes("samantha") || 
            nameLower.includes("zira") || 
            nameLower.includes("google us english") || 
            nameLower.includes("female") || 
            nameLower.includes("karen") || 
            nameLower.includes("tessa") || 
            nameLower.includes("moira") ||
            nameLower.includes("hazel") ||
            nameLower.includes("susan")
          );
        }) || voices.find(v => v.lang.toLowerCase().startsWith("en"));

        if (femaleVoice) {
          utterance.voice = femaleVoice;
        }
      }

      // Set reading pace to standard normal speed (1.05x)
      utterance.rate = 1.05;

      utterance.onend = () => {
        setPlayingMessageId(null);
      };
      utterance.onerror = () => {
        setPlayingMessageId(null);
      };
      setPlayingMessageId(msgId);
      window.speechSynthesis.speak(utterance);
    }
  };

  const handleQuizAnswerSelect = (qIdx: number, oIdx: number) => {
    setSelectedAnswers(prev => ({ ...prev, [qIdx]: oIdx }));
  };

  const submitQuiz = (questions: any[]) => {
    let score = 0;
    if (Array.isArray(questions)) {
      questions.forEach((q, idx) => {
        if (selectedAnswers[idx] === q.correct_answer) {
          score += 1;
        }
      });
    }
    setQuizScore(score);
    setShowQuizCorrection(true);
  };

  // Files state
  const [files, setFiles] = useState<UploadedFile[]>([]);
  const [isDragging, setIsDragging] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<{ [key: string]: number }>({});
  const [isUploading, setIsUploading] = useState(false);
  const [selectedFile, setSelectedFile] = useState<UploadedFile | null>(null);

  // Split-Screen Viewer state
  const [activeViewerFile, setActiveViewerFile] = useState<{
    id: string;
    name: string;
    page: number;
    highlightText: string;
  } | null>(null);

  // Command Palette state
  const [isCommandPaletteOpen, setIsCommandPaletteOpen] = useState(false);

  // ML Model Metrics state
  const [modelMetrics, setModelMetrics] = useState<{
    accuracy?: number;
    precision?: number;
    recall?: number;
    f1?: number;
    training_time?: number;
    status: string;
    timestamp?: string;
  } | null>(null);
  const [isTraining, setIsTraining] = useState(false);

  // Sessions state (ChatGPT Recents style)
  const [sessions, setSessions] = useState<ChatSession[]>([]);
  const [currentSessionId, setCurrentSessionId] = useState<string | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);

  // Chat inputs
  const [inputValue, setInputValue] = useState("");
  const [isStreaming, setIsStreaming] = useState(false);
  const [temperature, setTemperature] = useState(0.3);

  // Quick features views in right sidebar
  const [quickFeatureResult, setQuickFeatureResult] = useState<{ result: any; format: string } | null>(null);
  const [isGeneratingFeature, setIsGeneratingFeature] = useState(false);

  // Copy helper indicators
  const [copiedMessageId, setCopiedMessageId] = useState<string | null>(null);

  // Quizzes & Flashcards
  const [flashcardIndex, setFlashcardIndex] = useState(0);
  const [showFlashcardAnswer, setShowFlashcardAnswer] = useState(false);
  const [quizScore, setQuizScore] = useState<number | null>(null);
  const [selectedAnswers, setSelectedAnswers] = useState<{ [key: number]: number }>({});
  const [showQuizCorrection, setShowQuizCorrection] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);
  const chatEndRef = useRef<HTMLDivElement | null>(null);

  // Theme setup
  useEffect(() => {
    if (isDarkMode) {
      document.documentElement.classList.add("dark");
    } else {
      document.documentElement.classList.remove("dark");
    }

    // Hide Next.js dev indicator portal dynamically
    const hideDevBadges = () => {
      const portals = document.querySelectorAll("nextjs-portal");
      portals.forEach(el => {
        (el as HTMLElement).style.display = "none";
        (el as HTMLElement).style.opacity = "0";
        (el as HTMLElement).style.pointerEvents = "none";
      });
    };
    hideDevBadges();
    const interval = setInterval(hideDevBadges, 800);
    return () => clearInterval(interval);
  }, [isDarkMode]);

  // Load files and sessions
  useEffect(() => {
    fetchFiles();
    loadSessionsFromStorage();
    fetchMetrics();
  }, []);

  const fetchMetrics = async () => {
    try {
      const res = await fetch(`${API_BASE}/api/model-metrics`);
      if (res.ok) {
        const data = await res.json();
        setModelMetrics(data);
        if (data.status === "training") {
          setIsTraining(true);
          setTimeout(fetchMetrics, 2000);
        } else {
          setIsTraining(false);
        }
      }
    } catch (e) {
      console.error("Error fetching model metrics:", e);
    }
  };

  const trainModel = async () => {
    setIsTraining(true);
    setModelMetrics(prev => prev ? { ...prev, status: "training" } : { status: "training" });
    try {
      const res = await fetch(`${API_BASE}/api/train-model`, {
        method: "POST"
      });
      if (res.ok) {
        setTimeout(fetchMetrics, 1500);
      } else {
        setIsTraining(false);
        alert("Failed to start training.");
      }
    } catch (e) {
      setIsTraining(false);
      console.error(e);
      alert("Error connecting to training endpoint.");
    }
  };

  const loadSessionsFromStorage = () => {
    const savedSessions = localStorage.getItem("chatgpt_sessions");
    if (savedSessions) {
      try {
        const parsed = JSON.parse(savedSessions);
        setSessions(parsed);
        // Spin up a fresh new convo at start while keeping history in sidebar
        const newId = `session-${Date.now()}`;
        const newSess: ChatSession = {
          id: newId,
          title: "New chat",
          messages: [],
          fileNames: []
        };
        const updated = [newSess, ...parsed];
        setSessions(updated);
        setCurrentSessionId(newId);
        setMessages([]);
        localStorage.setItem("chatgpt_sessions", JSON.stringify(updated));
      } catch (e) {
        createNewSession();
      }
    } else {
      // Seed initial dummy recents list to match screenshot
      const seedSessions: ChatSession[] = [
        { id: "s1", title: "Real-Time Speech Transcription", messages: [] },
        { id: "s2", title: "Run JS in VS Code", messages: [] },
        { id: "s3", title: "Correct Answers Provided", messages: [] },
        { id: "s4", title: "Azure OpenAI Bot Assignment", messages: [] },
        { id: "s5", title: "Permission letter for bootcamp", messages: [] },
        { id: "s6", title: "Fake News Detection Project", messages: [] }
      ];
      // Spin up active convo on top of seeded list
      const newId = `session-${Date.now()}`;
      const newSess: ChatSession = {
        id: newId,
        title: "New chat",
        messages: [],
        fileNames: []
      };
      const updated = [newSess, ...seedSessions];
      setSessions(updated);
      localStorage.setItem("chatgpt_sessions", JSON.stringify(updated));
      setCurrentSessionId(newId);
      setMessages([]);
    }
  };

  const createNewSession = () => {
    const newId = `session-${Date.now()}`;
    const newSess: ChatSession = {
      id: newId,
      title: "New chat",
      messages: [],
      fileNames: []
    };
    const updated = [newSess, ...sessions.filter(s => s.id !== "new")];
    setSessions(updated);
    setCurrentSessionId(newId);
    setMessages([]);
    localStorage.setItem("chatgpt_sessions", JSON.stringify(updated));
  };

  const selectSession = (sessId: string) => {
    const sess = sessions.find(s => s.id === sessId);
    if (sess) {
      setCurrentSessionId(sessId);
      setMessages(sess.messages);
    }
  };

  const updateCurrentSessionMessages = (updatedMsgs: Message[]) => {
    setMessages(updatedMsgs);
    const updatedSessions = sessions.map(s => {
      if (s.id === currentSessionId) {
        // Auto-generate title from first message content if it was "New chat"
        let title = s.title;
        if (title === "New chat" && updatedMsgs.length > 0) {
          title = updatedMsgs[0].content.substring(0, 30);
          if (updatedMsgs[0].content.length > 30) title += "...";
        }
        return { ...s, title, messages: updatedMsgs };
      }
      return s;
    });
    setSessions(updatedSessions);
    localStorage.setItem("chatgpt_sessions", JSON.stringify(updatedSessions));
  };

  const clearAllSessions = () => {
    localStorage.removeItem("chatgpt_sessions");
    const newId = `session-${Date.now()}`;
    const newSess: ChatSession = {
      id: newId,
      title: "New chat",
      messages: [],
      fileNames: []
    };
    setSessions([newSess]);
    setCurrentSessionId(newId);
    setMessages([]);
    localStorage.setItem("chatgpt_sessions", JSON.stringify([newSess]));
  };

  // Keyboard shortcut settings
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setIsCommandPaletteOpen(prev => !prev);
      } else if (e.key === "Escape") {
        setIsCommandPaletteOpen(false);
        setActiveViewerFile(null);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  const fetchFiles = async () => {
    try {
      const res = await fetch(`${API_BASE}/api/health`);
      if (res.ok) {
        const filesRes = await fetch(`${API_BASE}/api/files`);
        if (filesRes.ok) {
          const filesData = await filesRes.json();
          setFiles(filesData);
        }
      }
    } catch (e) {
      console.error("Backend not running:", e);
    }
  };

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, isStreaming]);

  // Drag & drop handlers
  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = () => {
    setIsDragging(false);
  };

  const handleDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      await uploadFileList(Array.from(e.dataTransfer.files));
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      await uploadFileList(Array.from(e.target.files));
      e.target.value = "";
    }
  };

  const uploadFileList = async (filesToUpload: File[]) => {
    setIsUploading(true);
    const formData = new FormData();
    
    filesToUpload.forEach(f => {
      formData.append("files", f);
      setUploadProgress(prev => ({ ...prev, [f.name]: 10 }));
    });

    const interval = setInterval(() => {
      setUploadProgress(prev => {
        const next = { ...prev };
        Object.keys(next).forEach(k => {
          if (next[k] < 90) next[k] += 15;
        });
        return next;
      });
    }, 150);

    try {
      const res = await fetch(`${API_BASE}/api/upload`, {
        method: "POST",
        body: formData,
      });

      clearInterval(interval);

      if (res.ok) {
        setUploadProgress({});
        try {
          const uploadedMetas = await res.json();
          const uploadedNames = uploadedMetas.map((m: any) => m.name);
          
          setSessions(prev => {
            const updated = prev.map(s => {
              if (s.id === currentSessionId) {
                const existing = s.fileNames || [];
                const merged = [...existing];
                uploadedNames.forEach((n: string) => {
                  if (!merged.includes(n)) merged.push(n);
                });
                return { ...s, fileNames: merged };
              }
              return s;
            });
            localStorage.setItem("chatgpt_sessions", JSON.stringify(updated));
            return updated;
          });
        } catch (err) {
          console.error("Failed to update session files:", err);
        }
        fetchFiles();
      } else {
        alert("Failed to process file.");
      }
    } catch (e) {
      clearInterval(interval);
      alert("Error connecting to backend API.");
      console.error(e);
    } finally {
      setIsUploading(false);
      setUploadProgress({});
    }
  };

  const deleteFile = async (fileId: string) => {
    try {
      const res = await fetch(`${API_BASE}/api/files/${fileId}`, {
        method: "DELETE",
      });
      if (res.ok) {
        setFiles(prev => prev.filter(f => f.id !== fileId));
        if (selectedFile?.id === fileId) {
          setSelectedFile(null);
          setQuickFeatureResult(null);
        }
        if (activeViewerFile?.id === fileId) {
          setActiveViewerFile(null);
        }
      }
    } catch (e) {
      console.error("Failed to delete file:", e);
    }
  };

  const detachFileFromSession = (fileName: string) => {
    setSessions(prev => {
      const updated = prev.map(s => {
        if (s.id === currentSessionId) {
          const existing = s.fileNames || [];
          return {
            ...s,
            fileNames: existing.filter(n => n !== fileName)
          };
        }
        return s;
      });
      localStorage.setItem("chatgpt_sessions", JSON.stringify(updated));
      return updated;
    });
  };

  const handleSendMessage = async (textToSend?: string) => {
    const queryText = textToSend || inputValue;
    if (!queryText.trim() || isStreaming) return;

    setInputValue("");
    const userMsgId = `user-${Date.now()}`;
    const assistantMsgId = `assistant-${Date.now()}`;
    
    const newUserMsg: Message = { id: userMsgId, role: "user", content: queryText };
    const updatedMessages = [...messages, newUserMsg];
    updateCurrentSessionMessages(updatedMessages);

    setIsStreaming(true);
    abortControllerRef.current = new AbortController();

    setMessages(prev => [...prev, { id: assistantMsgId, role: "assistant", content: "" }]);

    // Retrieve active session files to pass as dynamic RAG context scope
    const activeSess = sessions.find(s => s.id === currentSessionId);
    const sessionFileNames = activeSess?.fileNames || [];

    try {
      const response = await fetch(`${API_BASE}/api/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          messages: updatedMessages.map(m => ({ role: m.role, content: m.content })),
          temperature: temperature,
          file_names: sessionFileNames
        }),
        signal: abortControllerRef.current.signal
      });

      if (!response.body) throw new Error("No response body");

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let assistantText = "";
      let streamBuffer = "";

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;

        // Accumulate raw payload chunk & split safely by line feed
        streamBuffer += decoder.decode(value, { stream: true });
        const lines = streamBuffer.split("\n");
        // Save the last incomplete line back into the accumulator buffer
        streamBuffer = lines.pop() || "";

        let hasNewContent = false;
        for (const line of lines) {
          if (line.startsWith("data: ")) {
            const dataStr = line.slice(6).trim();
            if (dataStr === "[DONE]") continue;

            try {
              const dataObj = JSON.parse(dataStr);
              if (dataObj.content) {
                assistantText += dataObj.content;
                hasNewContent = true;
              }
            } catch (jsonErr) {
              // Ignore parse failure on incomplete SSE lines
            }
          }
        }

        // Trigger single batched DOM re-render per stream read packet
        if (hasNewContent) {
          setMessages(prev =>
            prev.map(m => (m.id === assistantMsgId ? { ...m, content: assistantText } : m))
          );
        }
      }

      const finalMsgs: Message[] = [...updatedMessages, { id: assistantMsgId, role: "assistant", content: assistantText }];
      updateCurrentSessionMessages(finalMsgs);

    } catch (err: any) {
      if (err.name === "AbortError") {
        console.log("Stream stopped.");
      } else {
        console.error(err);
      }
    } finally {
      setIsStreaming(false);
      abortControllerRef.current = null;
    }
  };

  const stopGeneration = () => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }
  };

  const triggerQuickFeature = async (feature: string) => {
    if (!selectedFile) return;
    setIsGeneratingFeature(true);
    setQuickFeatureResult(null);
    setQuizScore(null);
    setSelectedAnswers({});
    setShowQuizCorrection(false);
    setFlashcardIndex(0);
    setShowFlashcardAnswer(false);

    try {
      const res = await fetch(`${API_BASE}/api/doc-feature`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ file_id: selectedFile.id, feature })
      });

      if (res.ok) {
        const data = await res.json();
        setQuickFeatureResult(data);
      }
    } catch (e) {
      console.error(e);
    } finally {
      setIsGeneratingFeature(false);
    }
  };

  const copyMessage = (id: string, text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedMessageId(id);
    setTimeout(() => setCopiedMessageId(null), 1500);
  };

  const openCitationInSplitScreen = (docName: string, pageNumStr: string, messageContent: string, matchIndex: number) => {
    const file = files.find(f => f.name.toLowerCase() === docName.toLowerCase());
    if (!file) return;
    
    const pageMatch = pageNumStr.match(/\d+/);
    const pageNum = pageMatch ? parseInt(pageMatch[0], 10) : 1;
    
    const precedingText = messageContent.substring(Math.max(0, matchIndex - 60), matchIndex).trim();
    const cleanHighlight = precedingText.replace(/[^\w\s]/g, "").split(" ").slice(-5).join(" ");
    
    setActiveViewerFile({
      id: file.id,
      name: file.name,
      page: pageNum,
      highlightText: cleanHighlight
    });
  };

  const renderMessageContent = (msg: Message) => {
    const text = msg.content;
    const parts = [];
    const citationRegex = /\[([^,\]]+),\s*(Page\s*\d+|Section\s*[^\]]+)\]/g;
    
    let lastIndex = 0;
    let match;

    while ((match = citationRegex.exec(text)) !== null) {
      const matchIndex = match.index;
      if (matchIndex > lastIndex) {
        parts.push(<span key={lastIndex}>{text.substring(lastIndex, matchIndex)}</span>);
      }

      const docName = match[1];
      const pageNum = match[2];

      parts.push(
        <button
          key={matchIndex}
          onClick={() => openCitationInSplitScreen(docName, pageNum, text, matchIndex)}
          className="mx-1 inline-flex items-center px-1.5 py-0.5 rounded bg-indigo-950/40 border border-indigo-900/60 text-indigo-300 hover:bg-indigo-900/30 text-xs font-semibold cursor-pointer transition-colors shadow-sm"
        >
          <BookOpen className="w-3.5 h-3.5 mr-1" />
          {docName} ({pageNum})
        </button>
      );

      lastIndex = citationRegex.lastIndex;
    }

    if (lastIndex < text.length) {
      parts.push(<span key={lastIndex}>{text.substring(lastIndex)}</span>);
    }

    if (msg.role === "user") {
      return <p className="whitespace-pre-wrap">{text}</p>;
    }

    return (
      <div className="prose dark:prose-invert max-w-none text-sm leading-relaxed">
        <ReactMarkdown remarkPlugins={[remarkGfm]}>
          {msg.content}
        </ReactMarkdown>
      </div>
    );
  };

  const triggerFileInput = () => {
    fileInputRef.current?.click();
  };

  const activeSession = sessions.find(s => s.id === currentSessionId);
  const sessionFiles = files.filter(f => activeSession?.fileNames?.includes(f.name));

  if (currentView === "home") {
    return (
      <div className="flex flex-col items-center justify-center min-h-screen w-full relative overflow-hidden bg-[#070a14] text-[#f1f5f9] p-6 select-none animate-fade-in">
        {/* Abstract Glowing Background Orbs */}
        <div className="absolute top-[-25%] right-[-15%] w-[600px] h-[600px] rounded-full bg-blue-600/10 blur-[130px] pointer-events-none animate-pulse duration-[12000ms]" />
        <div className="absolute bottom-[-20%] left-[-15%] w-[600px] h-[600px] rounded-full bg-indigo-600/10 blur-[130px] pointer-events-none animate-pulse duration-[9000ms]" />

        <div className="max-w-4xl text-center space-y-12 z-10 flex flex-col items-center">
          {/* Brand Header */}
          <motion.div 
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.4 }}
            className="flex items-center space-x-3.5 bg-card/60 backdrop-blur-md px-6 py-3 rounded-full border border-card-border/80 shadow-lg shadow-indigo-950/10 hover:border-indigo-500/30 transition-colors"
          >
            <div className="w-8 h-8 rounded-lg bg-indigo-600 flex items-center justify-center text-white text-xs font-extrabold font-mono shadow-md animate-pulse">
              R
            </div>
            <span className="text-sm font-black tracking-wider text-gray-300">RAG PLATFORM</span>
          </motion.div>

          {/* Value Proposition Hero */}
          <div className="space-y-4 max-w-2xl">
            <motion.h1 
              initial={{ opacity: 0, y: 15 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5, delay: 0.1 }}
              className="text-4xl md:text-6xl font-black tracking-tight text-white leading-[1.1] bg-clip-text bg-gradient-to-r from-white via-gray-100 to-indigo-200"
            >
              Synthesize Knowledge from Your Documents, Instantly.
            </motion.h1>
            <motion.p 
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5, delay: 0.2 }}
              className="text-sm md:text-base text-gray-400 font-bold max-w-lg mx-auto leading-relaxed"
            >
              Upload PDF context, compare structures, explore databases, and generate comparative research in a single secure environment with interactive page citations.
            </motion.p>
          </div>

          {/* Action CTA Button */}
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, delay: 0.3 }}
          >
            <button
              onClick={() => {
                createNewSession();
                setCurrentView("chat");
              }}
              className="px-8 py-4 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white rounded-2xl font-extrabold text-sm transition-all duration-300 flex items-center space-x-2.5 cursor-pointer shadow-lg shadow-indigo-500/20 hover:-translate-y-0.5 border border-indigo-400/20 group hover:shadow-indigo-500/35"
            >
              <span>Start Conversation</span>
              <span className="text-base transition-transform duration-300 group-hover:translate-x-1">→</span>
            </button>
          </motion.div>

          {/* Capabilities Grid */}
          <motion.div 
            initial={{ opacity: 0, y: 15 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, delay: 0.4 }}
            className="grid grid-cols-1 md:grid-cols-3 gap-6 w-full max-w-3xl pt-8"
          >
            {[
              {
                title: "Multi-Document Ingestion",
                desc: "Upload files directly into active chat sessions. The RAG router dynamically isolates context or performs multi-source comparisons.",
                icon: <FolderOpen className="w-5 h-5 text-blue-400" />
              },
              {
                title: "Interactive Citations",
                desc: "Responses cite source pages. Click any citation indicator to open a split-screen layout-preserving document viewer.",
                icon: <BookOpen className="w-5 h-5 text-purple-400" />
              },
              {
                title: "Adaptive Chat Modes",
                desc: "Seamlessly transition between general conversational models and document-grounded context modes based on query intent.",
                icon: <Brain className="w-5 h-5 text-teal-400" />
              }
            ].map((feature, idx) => (
              <div
                key={idx}
                className="p-5 bg-card/45 backdrop-blur-sm border border-card-border/60 hover:border-indigo-500/30 rounded-2xl text-left space-y-3.5 transition-all duration-300 hover:bg-card-border/10 shadow-sm"
              >
                <div className="p-2.5 rounded-xl bg-card-border/40 w-fit">
                  {feature.icon}
                </div>
                <h3 className="text-xs font-extrabold text-white">{feature.title}</h3>
                <p className="text-[10px] text-gray-400 font-bold leading-relaxed">{feature.desc}</p>
              </div>
            ))}
          </motion.div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-screen w-full overflow-hidden bg-background text-foreground transition-colors duration-300">
      
      {/* HIDDEN INPUT FOR TRIGGER BUTTON */}
      <input
        ref={fileInputRef}
        type="file"
        multiple
        onChange={handleFileChange}
        className="hidden"
      />

      {/* 1. LEFT SIDEBAR: ChatGPT style */}
      <AnimatePresence>
        {isSidebarOpen && (
          <motion.aside
            initial={{ width: 0, opacity: 0 }}
            animate={{ width: 256, opacity: 1 }}
            exit={{ width: 0, opacity: 0 }}
            transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
            className="w-64 bg-sidebar border-r border-card-border flex flex-col z-20 select-none text-gray-300 overflow-hidden"
          >
          
          {/* Header options */}
          <div className="p-3.5 flex items-center justify-between">
            <button
              onClick={createNewSession}
              className="flex-1 flex items-center justify-between p-2.5 rounded-lg hover:bg-card-border text-sm font-semibold transition-colors cursor-pointer text-[#ececec]"
            >
              <div className="flex items-center space-x-2.5">
                <div className="w-6 h-6 rounded-md bg-indigo-600 flex items-center justify-center text-white text-[10px] font-extrabold font-mono shadow-sm">
                  R
                </div>
                <span>New chat</span>
              </div>
              <Plus className="w-4 h-4 text-gray-400" />
            </button>
            
            <button
              onClick={() => setIsSidebarOpen(false)}
              className="p-2 ml-1 rounded-lg hover:bg-card-border text-gray-400 hover:text-white transition-colors cursor-pointer"
            >
              <PanelLeftClose className="w-4 h-4" />
            </button>
          </div>

          {/* Quick links */}
          <div className="px-3 py-1 space-y-0.5 text-xs font-bold text-gray-400">
            <button
              onClick={() => setCurrentView("home")}
              className="w-full flex items-center space-x-2.5 p-2 rounded-lg hover:bg-card-border text-left text-indigo-400 hover:text-indigo-300 transition-colors"
            >
              <LayoutGrid className="w-4 h-4" />
              <span className="font-extrabold">Home Dashboard</span>
            </button>
            <button
              onClick={() => setIsCommandPaletteOpen(true)}
              className="w-full flex items-center space-x-2.5 p-2 rounded-lg hover:bg-card-border text-left"
            >
              <Search className="w-4 h-4" />
              <span>Search</span>
            </button>
            <button className="w-full flex items-center space-x-2.5 p-2 rounded-lg hover:bg-card-border text-left">
              <BookOpen className="w-4 h-4" />
              <span>Library</span>
            </button>
            <button className="w-full flex items-center space-x-2.5 p-2 rounded-lg hover:bg-card-border text-left">
              <FolderOpen className="w-4 h-4" />
              <span>Projects</span>
            </button>
          </div>

          {/* Recents list (ChatGPT style) */}
          <div className="flex-1 overflow-y-auto px-3 py-4 select-none text-left space-y-6">
            
            {/* System Datasets Section */}
            <div>
              <h4 className="px-2 text-[10px] font-bold text-gray-500 uppercase tracking-widest mb-2">Base Datasets</h4>
              <div className="space-y-1">
                {files.filter(f => f.source_type === "dataset").map(f => (
                  <div
                    key={f.id}
                    onClick={() => setSelectedFile(f)}
                    className={`flex items-center space-x-2 px-2.5 py-1.5 rounded-lg text-xs font-bold truncate border transition-colors cursor-pointer ${
                      selectedFile?.id === f.id
                        ? "bg-indigo-500/10 border-indigo-500/30 text-indigo-400"
                        : "bg-transparent border-transparent hover:bg-card-border/30 text-gray-400 hover:text-gray-200"
                    }`}
                  >
                    <FileText className="w-3.5 h-3.5 text-indigo-500 flex-shrink-0" />
                    <span className="truncate">{f.name}</span>
                  </div>
                ))}
                {files.filter(f => f.source_type === "dataset").length === 0 && (
                  <p className="px-2 text-[10px] text-gray-600 italic">No base dataset found.</p>
                )}
              </div>
            </div>

            </div>

          {/* Bottom user settings */}
          <div className="p-3 border-t border-card-border space-y-2.5">
            <div className="flex items-center justify-between text-xs text-gray-400 px-1">
              <span>Dark Mode:</span>
              <button
                onClick={() => setIsDarkMode(!isDarkMode)}
                className="p-1 rounded hover:bg-card-border"
              >
                {isDarkMode ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4" />}
              </button>
            </div>
          </div>
        </motion.aside>
      )}
    </AnimatePresence>

      {/* Sidebar closed indicator */}
      {!isSidebarOpen && (
        <button
          onClick={() => setIsSidebarOpen(true)}
          className="fixed top-4 left-4 p-2.5 rounded-lg bg-sidebar border border-card-border text-gray-400 hover:text-white z-30 transition-colors shadow-lg cursor-pointer"
        >
          <PanelLeft className="w-4.5 h-4.5" />
        </button>
      )}

      {/* History closed indicator */}
      {!isHistoryOpen && (
        <button
          onClick={() => setIsHistoryOpen(true)}
          className="fixed top-4 right-4 p-2.5 rounded-lg bg-sidebar border border-card-border text-indigo-400 hover:text-white z-30 transition-colors shadow-lg cursor-pointer animate-fade-in"
        >
          <History className="w-4.5 h-4.5" />
        </button>
      )}

      {/* 2. CHAT PANEL & RETRIEVAL WORKSPACE */}
      <div className="flex-1 flex overflow-hidden bg-background">
        
        <main className="flex-1 flex flex-col relative border-r border-card-border h-full overflow-hidden">
          {/* Ambient Glowing Background Orbs */}
          <div className="absolute top-[-20%] right-[-10%] w-[450px] h-[450px] rounded-full bg-indigo-600/5 blur-[120px] pointer-events-none animate-pulse duration-[12000ms] z-0" />
          <div className="absolute bottom-[-15%] left-[-10%] w-[450px] h-[450px] rounded-full bg-violet-600/5 blur-[120px] pointer-events-none animate-pulse duration-[9000ms] z-0" />

          {messages.length === 0 ? (
            /* Onboarding Screen (ChatGPT style layout) */
            <motion.div 
              initial={{ opacity: 0, y: 15 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
              className="flex-1 flex flex-col items-center justify-center p-8 select-none z-10"
            >
              <div className="max-w-xl text-center flex flex-col items-center space-y-6">
                
                {/* Animated AI Core Orb */}
                <div className="relative w-20 h-20 flex items-center justify-center">
                  <div className="absolute inset-0 rounded-full bg-gradient-to-tr from-blue-600 to-indigo-500 blur-md opacity-40 animate-pulse duration-[3000ms]" />
                  <div className="absolute w-full h-full border border-dashed border-indigo-400/30 rounded-full animate-spin duration-[20s]" />
                  <div className="relative w-12 h-12 rounded-full bg-gradient-to-br from-indigo-500 via-blue-600 to-sky-400 flex items-center justify-center shadow-lg shadow-indigo-500/25 border border-indigo-300/30 transition-transform duration-300 hover:scale-110 cursor-pointer">
                    <Brain className="w-6 h-6 text-white" />
                  </div>
                </div>

                <div className="space-y-2">
                  <h2 className="text-3xl font-extrabold text-[#ececec] tracking-tight">Ready when you are.</h2>
                  <p className="text-xs text-gray-400 font-bold max-w-sm mx-auto leading-relaxed">
                    Upload documents to activate context-grounded AI research, or ask a general query directly.
                  </p>
                </div>

                {/* Grounded File Ingestion container */}
                <div
                  onDragOver={handleDragOver}
                  onDragLeave={handleDragLeave}
                  onDrop={handleDrop}
                  className={`w-full max-w-xl border border-card-border bg-card rounded-3xl p-3 flex flex-col transition-all duration-200 ${
                    isDragging ? "border-indigo-500 scale-[1.01]" : ""
                  }`}
                >
                  
                  {/* File Chips row inside input box */}
                  <div className="flex flex-wrap gap-2.5 max-h-36 overflow-y-auto pr-1">
                    {sessionFiles.map(f => (
                      <div
                        key={f.id}
                        onClick={() => setSelectedFile(f)}
                        className={`relative flex items-center bg-card-border/40 border border-card-border hover:border-indigo-500/50 rounded-xl px-3 py-2 space-x-2.5 cursor-pointer max-w-[210px] transition-all`}
                      >
                        <div className="p-1 rounded bg-red-500/20 text-red-500">
                          <FileText className="w-5 h-5" />
                        </div>
                        <div className="text-left min-w-0 flex-1">
                          <p className="text-xs font-bold text-white truncate">{f.name}</p>
                          <p className="text-[9px] text-gray-400 font-bold uppercase">{f.type}</p>
                        </div>
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            detachFileFromSession(f.name);
                          }}
                          className="absolute -top-1.5 -right-1.5 p-0.5 rounded-full bg-background text-gray-400 hover:text-white border border-card-border cursor-pointer"
                        >
                          <X className="w-2.5 h-2.5" />
                        </button>
                      </div>
                    ))}
                    
                    {/* Indexing loader indicator */}
                    {isUploading && (
                      <div className="flex items-center space-x-2 bg-card-border/20 border border-dashed border-card-border rounded-xl px-3 py-2">
                        <Loader2 className="w-4 h-4 text-indigo-500 animate-spin" />
                        <span className="text-xs text-gray-400 font-medium">Indexing new file...</span>
                      </div>
                    )}
                  </div>

                  {/* Input TextArea & send triggers */}
                  <div className="flex items-center space-x-3 mt-3 border-t border-card-border/60 pt-3">
                    <button
                      onClick={triggerFileInput}
                      className="p-2.5 rounded-full bg-card-border/50 hover:bg-card-border text-gray-400 hover:text-white transition-colors cursor-pointer"
                      title="Upload more files"
                    >
                      <Plus className="w-4 h-4" />
                    </button>
                    
                    <textarea
                      rows={1}
                      value={inputValue}
                      onChange={(e) => setInputValue(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" && !e.shiftKey) {
                          e.preventDefault();
                          handleSendMessage();
                        }
                      }}
                      placeholder="Ask anything..."
                      className="flex-1 resize-none bg-transparent outline-none text-sm placeholder-gray-500 text-foreground"
                    />
                    
                    <button
                      onClick={() => handleSendMessage()}
                      disabled={!inputValue.trim()}
                      className="p-2.5 rounded-full bg-white hover:bg-gray-200 text-black disabled:opacity-30 disabled:hover:bg-white transition-all cursor-pointer"
                    >
                      <Send className="w-4 h-4 rotate-90" />
                    </button>
                  </div>
                </div>

                {/* Options cards below input box */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mt-4 w-full max-w-xl">
                  {promptCards.map((card, idx) => (
                    <div
                      key={idx}
                      onClick={() => {
                        setInputValue(card.prompt);
                      }}
                      className="relative p-4 bg-card hover:bg-card-border/40 border border-card-border hover:border-indigo-500/40 rounded-2xl cursor-pointer transition-all duration-300 hover:-translate-y-1 hover:shadow-lg select-none text-left flex flex-col justify-between group overflow-hidden"
                    >
                      <div className="space-y-2">
                        <div className="p-2 rounded-xl bg-card-border/50 w-fit">
                          {getCardIcon(card.iconName)}
                        </div>
                        <h4 className="text-xs font-extrabold text-white">{card.title}</h4>
                        <p className="text-[10px] text-gray-400 leading-relaxed font-bold">{card.desc}</p>
                      </div>
                      
                      <span className="text-[9px] text-indigo-400 font-bold mt-4 flex items-center space-x-1 opacity-0 group-hover:opacity-100 transition-opacity duration-300">
                        <span>Load Prompt</span>
                        <span className="text-xs">→</span>
                      </span>
                    </div>
                  ))}
                </div>
                
              </div>
            </motion.div>
          ) : (
            /* Chat window message list */
            <div className="flex-1 overflow-y-auto px-6 py-8 flex flex-col">
              <div className="max-w-3xl mx-auto w-full space-y-6 flex flex-col my-auto justify-start">
                {messages.map((msg) => (
                  <motion.div
                    key={msg.id}
                    initial={{ opacity: 0, y: 12 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
                    className={`flex w-full ${msg.role === "user" ? "justify-end" : "justify-start"}`}
                  >
                    <div
                      className={`relative max-w-3xl p-4.5 rounded-2xl shadow-sm border transition-all duration-200 ${
                        msg.role === "user"
                          ? "bg-card-border/40 border-card-border text-[#ececec] rounded-br-none"
                          : "bg-card border-card-border text-foreground rounded-bl-none"
                      }`}
                    >
                      {renderMessageContent(msg)}

                      {msg.role === "assistant" && !isStreaming && (
                        <div className="flex justify-end space-x-2 mt-4 pt-2 border-t border-card-border">
                          {/* Audio Speech Synthesis Button */}
                          <button
                            onClick={() => toggleMessageSpeech(msg.id, msg.content)}
                            className={`p-1.5 rounded-md transition-all cursor-pointer ${
                              playingMessageId === msg.id 
                                ? "bg-indigo-600 text-white animate-pulse" 
                                : "hover:bg-card-border text-gray-400 hover:text-foreground"
                            }`}
                            title={playingMessageId === msg.id ? "Stop Listening" : "Listen to Agent"}
                          >
                            {playingMessageId === msg.id ? (
                              <VolumeX className="w-3.5 h-3.5" />
                            ) : (
                              <Volume2 className="w-3.5 h-3.5" />
                            )}
                          </button>

                          <button
                            onClick={() => copyMessage(msg.id, msg.content)}
                            className="p-1.5 rounded-md hover:bg-card-border text-gray-400 hover:text-foreground transition-all cursor-pointer"
                            title="Copy Answer"
                          >
                            {copiedMessageId === msg.id ? (
                              <Check className="w-3.5 h-3.5 text-green-500" />
                            ) : (
                              <Copy className="w-3.5 h-3.5" />
                            )}
                          </button>
                        </div>
                      )}
                    </div>
                  </motion.div>
                ))}
                
                {/* Typing dot loaders */}
                {isStreaming && messages[messages.length - 1]?.role === "user" && (
                  <div className="flex justify-start">
                    <div className="bg-card border border-card-border p-4 rounded-2xl rounded-bl-none flex items-center space-x-1.5 w-fit">
                      <div className="w-2 h-2 bg-indigo-500 rounded-full typing-dot"></div>
                      <div className="w-2 h-2 bg-indigo-500 rounded-full typing-dot"></div>
                      <div className="w-2 h-2 bg-indigo-500 rounded-full typing-dot"></div>
                    </div>
                  </div>
                )}
                
                <div ref={chatEndRef} />
              </div>
            </div>
          )}

          {/* Active Chat bottom prompt bar */}
          {messages.length > 0 && (
            <div className="p-4 border-t border-card-border bg-background">
              <div className="max-w-3xl mx-auto border border-card-border bg-card rounded-3xl p-3 flex flex-col">
                
                {/* Uploaded chips row */}
                <div className="flex flex-wrap gap-2 mb-2">
                  {sessionFiles.map(f => (
                    <div
                      key={f.id}
                      className="relative flex items-center bg-card-border/40 border border-card-border rounded-xl px-2.5 py-1.5 space-x-2 max-w-[190px]"
                    >
                      <FileText className="w-4 h-4 text-red-500" />
                      <span className="text-[11px] text-white font-semibold truncate">{f.name}</span>
                      <button
                        onClick={() => detachFileFromSession(f.name)}
                        className="p-0.5 rounded-full hover:bg-card-border text-gray-400 hover:text-white"
                      >
                        <X className="w-2 h-2" />
                      </button>
                    </div>
                  ))}
                  {isUploading && (
                    <div className="flex items-center space-x-2 bg-indigo-500/10 border border-dashed border-indigo-500/30 rounded-xl px-2.5 py-1.5 animate-pulse">
                      <Loader2 className="w-3.5 h-3.5 text-indigo-500 animate-spin" />
                      <span className="text-[11px] text-gray-400 font-bold">Indexing file...</span>
                    </div>
                  )}
                </div>

                <div className="flex items-center space-x-2">
                  <button
                    onClick={triggerFileInput}
                    className="p-2 rounded-full hover:bg-card-border text-gray-400 hover:text-white transition-colors"
                  >
                    <Plus className="w-4.5 h-4.5" />
                  </button>
                  <textarea
                    rows={1}
                    value={inputValue}
                    onChange={(e) => setInputValue(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && !e.shiftKey) {
                        e.preventDefault();
                        handleSendMessage();
                      }
                    }}
                    placeholder="Ask anything..."
                    className="flex-1 resize-none bg-transparent outline-none text-sm placeholder-gray-500 text-foreground"
                  />
                  {isStreaming ? (
                    <button
                      onClick={stopGeneration}
                      className="p-2.5 rounded-full bg-red-500 hover:bg-red-600 text-white"
                    >
                      <Square className="w-3.5 h-3.5 fill-white" />
                    </button>
                  ) : (
                    <button
                      onClick={() => handleSendMessage()}
                      disabled={files.length === 0 || !inputValue.trim()}
                      className="p-2.5 rounded-full bg-white text-black disabled:opacity-30"
                    >
                      <Send className="w-3.5 h-3.5 rotate-90" />
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}
        </main>

        {/* Split Screen Document Viewer Drawer */}
        {activeViewerFile && (
          <div className="w-1/2 h-full flex flex-col">
            <DocumentViewer
              fileId={activeViewerFile.id}
              fileName={activeViewerFile.name}
              initialPage={activeViewerFile.page}
              highlightText={activeViewerFile.highlightText}
              onClose={() => setActiveViewerFile(null)}
            />
          </div>
        )}
      </div>

      {/* 3. RIGHT SIDEBAR: Document Feature Tooling */}
      {selectedFile && !activeViewerFile && (
        <aside className="w-96 flex flex-col border-l border-card-border bg-sidebar overflow-y-auto select-none">
          <div className="p-4 border-b border-card-border flex items-center justify-between">
            <div className="flex items-center space-x-2 truncate">
              <FileText className="w-4.5 h-4.5 text-indigo-500 flex-shrink-0" />
              <p className="text-xs font-bold truncate max-w-[180px]">{selectedFile.name}</p>
            </div>
            <button
              onClick={() => {
                const docFile = files.find(f => f.id === selectedFile.id);
                if (docFile) {
                  setActiveViewerFile({
                    id: docFile.id,
                    name: docFile.name,
                    page: 1,
                    highlightText: ""
                  });
                }
              }}
              className="text-[10px] bg-indigo-500/10 text-indigo-500 border border-indigo-500/20 px-2 py-1 rounded-lg font-bold hover:bg-indigo-500/20 transition-all flex items-center space-x-1 cursor-pointer"
            >
              <Compass className="w-3 h-3" />
              <span>Split Screen</span>
            </button>
          </div>

          <div className="p-4 space-y-4">
            <h3 className="text-xs font-bold text-gray-400 uppercase tracking-widest">Document Tooling</h3>
            
            {/* Quick Actions grid */}
            <div className="grid grid-cols-2 gap-2">
              {[
                { key: "summarize", name: "Summarize" },
                { key: "simplify", name: "Simplify" },
                { key: "explain", name: "Explain Concepts" },
                { key: "action_items", name: "Action Items" },
                { key: "flashcards", name: "Flashcards" },
                { key: "quizzes", name: "Quizzes" },
                { key: "extract_tables", name: "Extract Tables" }
              ].map(action => (
                <button
                  key={action.key}
                  onClick={() => triggerQuickFeature(action.key)}
                  disabled={isGeneratingFeature}
                  className="py-2 px-3 rounded-xl border border-card-border bg-card hover:border-indigo-500/40 hover:bg-indigo-500/5 transition-all text-xs font-bold flex items-center justify-center space-x-1 cursor-pointer disabled:opacity-40"
                >
                  <span>{action.name}</span>
                </button>
              ))}
            </div>

            {/* Feature Output */}
            <div className="mt-4 border-t border-card-border pt-4">
              {isGeneratingFeature ? (
                <div className="flex flex-col items-center py-12">
                  <Loader2 className="w-6 h-6 text-indigo-500 animate-spin mb-2" />
                  <p className="text-xs text-gray-400">Processing Document Feature...</p>
                </div>
              ) : quickFeatureResult ? (
                <div className="space-y-4 animate-fade-in">
                  <div className="flex justify-between items-center">
                    <h4 className="text-xs font-bold text-indigo-500 uppercase tracking-wider">Analysis Result</h4>
                    <button
                      onClick={() => setQuickFeatureResult(null)}
                      className="text-gray-400 hover:text-foreground text-xs"
                    >
                      Clear
                    </button>
                  </div>

                  {/* Render flashcards */}
                  {quickFeatureResult.format === "json" && Array.isArray(quickFeatureResult.result) && quickFeatureResult.result[0]?.front !== undefined ? (
                    <div className="space-y-3">
                      <p className="text-xs text-gray-400 font-bold">Interactive Flashcards ({flashcardIndex + 1}/{quickFeatureResult.result.length})</p>
                      
                      <div
                        onClick={() => setShowFlashcardAnswer(!showFlashcardAnswer)}
                        className="h-44 rounded-2xl bg-gradient-to-tr from-indigo-50 to-indigo-100/50 border border-indigo-200 dark:from-indigo-950/20 dark:to-indigo-900/10 dark:border-indigo-800 flex flex-col items-center justify-center p-4 cursor-pointer hover:shadow-md transition-all select-none text-center relative"
                      >
                        {showFlashcardAnswer ? (
                          <div>
                            <p className="text-[10px] text-indigo-500 font-bold tracking-wider uppercase mb-1">Answer / Definition</p>
                            <p className="text-sm font-semibold">{quickFeatureResult.result[flashcardIndex].back}</p>
                          </div>
                        ) : (
                          <div>
                            <p className="text-[10px] text-gray-400 font-bold tracking-wider uppercase mb-1">Concept / Term</p>
                            <p className="text-base font-bold text-indigo-600 dark:text-indigo-400">{quickFeatureResult.result[flashcardIndex].front}</p>
                          </div>
                        )}
                        <span className="text-[9px] text-gray-400 absolute bottom-3 uppercase font-semibold">Click to Flip</span>
                      </div>

                      <div className="flex justify-between space-x-2">
                        <button
                          disabled={flashcardIndex === 0}
                          onClick={() => {
                            setFlashcardIndex(prev => prev - 1);
                            setShowFlashcardAnswer(false);
                          }}
                          className="text-xs font-bold py-1 px-3 rounded-lg border border-card-border bg-card disabled:opacity-40 cursor-pointer"
                        >
                          Prev
                        </button>
                        <button
                          disabled={flashcardIndex === quickFeatureResult.result.length - 1}
                          onClick={() => {
                            setFlashcardIndex(prev => prev + 1);
                            setShowFlashcardAnswer(false);
                          }}
                          className="text-xs font-bold py-1 px-3 rounded-lg border border-card-border bg-card disabled:opacity-40 cursor-pointer"
                        >
                          Next
                        </button>
                      </div>
                    </div>
                  ) : 
                  /* Render quizzes */
                  quickFeatureResult.format === "json" && Array.isArray(quickFeatureResult.result) && quickFeatureResult.result[0]?.question !== undefined ? (
                    <div className="space-y-4 text-left">
                      <div className="flex justify-between items-center">
                        <p className="text-xs text-gray-400 font-bold">Interactive Document Quiz</p>
                        {quizScore !== null && (
                          <span className="text-xs font-bold text-green-500">Score: {quizScore}/{quickFeatureResult.result.length}</span>
                        )}
                      </div>

                      <div className="space-y-4 max-h-[300px] overflow-y-auto pr-1">
                        {quickFeatureResult.result.map((item, qIdx) => (
                          <div key={qIdx} className="p-3 bg-card border border-card-border rounded-xl">
                            <p className="text-xs font-bold mb-2">{qIdx + 1}. {item.question}</p>
                            <div className="space-y-1.5">
                              {item.options.map((opt: string, oIdx: number) => {
                                const isSelected = selectedAnswers[qIdx] === oIdx;
                                const isCorrect = item.correct_answer === oIdx;
                                let optClass = "border-card-border bg-card hover:bg-card-border";
                                
                                if (showQuizCorrection) {
                                  if (isCorrect) optClass = "border-green-500/50 bg-green-500/10 text-green-600 dark:text-green-400";
                                  else if (isSelected) optClass = "border-red-500/50 bg-red-500/10 text-red-600 dark:text-red-400";
                                } else if (isSelected) {
                                  optClass = "border-indigo-500 bg-indigo-500/10 text-indigo-600 dark:text-indigo-400";
                                }

                                return (
                                  <button
                                    key={oIdx}
                                    onClick={() => !showQuizCorrection && handleQuizAnswerSelect(qIdx, oIdx)}
                                    className={`w-full text-left p-2 rounded-lg border text-xs font-medium transition-all cursor-pointer ${optClass}`}
                                  >
                                    {opt}
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        ))}
                      </div>

                      {!showQuizCorrection ? (
                        <button
                          onClick={() => submitQuiz(quickFeatureResult.result)}
                          className="w-full py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-bold text-xs cursor-pointer shadow-md shadow-indigo-500/20"
                        >
                          Submit Quiz
                        </button>
                      ) : (
                        <button
                          onClick={() => {
                            setQuizScore(null);
                            setSelectedAnswers({});
                            setShowQuizCorrection(false);
                          }}
                          className="w-full py-2 bg-card hover:bg-card-border rounded-xl font-bold text-xs border border-[#3e3e3e] cursor-pointer"
                        >
                          Retry Quiz
                        </button>
                      )}
                    </div>
                  ) : (
                    /* General markdown text result */
                    <div className="p-3 bg-card border border-card-border rounded-xl text-left prose dark:prose-invert max-w-none text-xs leading-relaxed max-h-[360px] overflow-y-auto pr-1">
                      <ReactMarkdown remarkPlugins={[remarkGfm]}>
                        {quickFeatureResult.result}
                      </ReactMarkdown>
                    </div>
                  )}
                </div>
              ) : (
                <div className="text-center py-16 text-gray-400">
                  <Sparkles className="w-8 h-8 mx-auto mb-2 opacity-20" />
                  <p className="text-xs">Select a tool action above to process the file context.</p>
                </div>
              )}
            </div>
          </div>
        </aside>
      )}

      {/* 3. RIGHT HISTORY SIDEBAR */}
      <AnimatePresence>
        {isHistoryOpen && (
          <motion.aside
            initial={{ width: 0, opacity: 0 }}
            animate={{ width: 256, opacity: 1 }}
            exit={{ width: 0, opacity: 0 }}
            transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
            className="w-64 bg-sidebar border-l border-card-border flex flex-col z-20 select-none text-gray-300 overflow-hidden"
          >
            {/* Header */}
            <div className="p-3.5 flex items-center justify-between border-b border-card-border">
              <span className="text-xs font-black tracking-wider text-gray-300">CHAT HISTORY</span>
              <button
                onClick={() => setIsHistoryOpen(false)}
                className="p-1.5 rounded-lg hover:bg-card-border text-gray-400 hover:text-white transition-colors cursor-pointer"
              >
                <PanelLeftClose className="w-4 h-4 rotate-180" />
              </button>
            </div>

            {/* Recents list */}
            <div className="flex-grow overflow-y-auto px-3 py-4 space-y-4">
              <div className="space-y-0.5">
                {sessions.map(sess => (
                  <button
                    key={sess.id}
                    onClick={() => selectSession(sess.id)}
                    className={`w-full text-left px-2.5 py-1.5 rounded-lg text-xs font-semibold truncate transition-all cursor-pointer ${
                      currentSessionId === sess.id
                        ? "bg-indigo-600 text-white font-bold"
                        : "hover:bg-card-border/50 text-gray-400 hover:text-gray-200"
                    }`}
                  >
                    {sess.title}
                  </button>
                ))}
              </div>
            </div>

            {/* Clear History Footer */}
            <div className="p-3.5 border-t border-card-border">
              <button
                onClick={clearAllSessions}
                className="w-full flex items-center justify-center space-x-2 py-2 px-3 bg-red-950/20 hover:bg-red-900/30 text-red-400 border border-red-500/20 rounded-xl text-xs font-bold transition-all cursor-pointer shadow-sm animate-pulse-subtle"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Clear History</span>
              </button>
            </div>
          </motion.aside>
        )}
      </AnimatePresence>

      {/* FLOATING COMMAND PALETTE */}
      <CommandPalette
        isOpen={isCommandPaletteOpen}
        onClose={() => setIsCommandPaletteOpen(false)}
        files={files.map(f => ({ id: f.id, name: f.name }))}
        onSelectFile={(fId) => {
          const docFile = files.find(f => f.id === fId);
          if (docFile) {
            setActiveViewerFile({
              id: docFile.id,
              name: docFile.name,
              page: 1,
              highlightText: ""
            });
          }
        }}
        onClearChat={clearAllSessions}
        onToggleTheme={() => setIsDarkMode(!isDarkMode)}
      />

    </div>
  );
}
