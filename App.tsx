import React, { useState, useRef, useEffect } from 'react';
import { ChatMessage, Project } from './types';
import { editThumbnail } from './services/geminiService';

// --- IndexedDB Persistence Layer ---
const DB_NAME = "ThumbCraftStudioDB_V2";
const STORE_NAME = "history";

const initDB = (): Promise<IDBDatabase> => {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = (e: any) => {
      const db = e.target.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: "id" });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
};

const getAllProjects = async (): Promise<Project[]> => {
  const db = await initDB();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(STORE_NAME, "readonly");
    const store = transaction.objectStore(STORE_NAME);
    const request = store.getAll();
    request.onsuccess = () => {
      const results = request.result as Project[];
      resolve(results.sort((a, b) => b.timestamp - a.timestamp));
    };
    request.onerror = () => reject(request.error);
  });
};

const saveToArchive = async (project: Project) => {
  const db = await initDB();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(STORE_NAME, "readwrite");
    const store = transaction.objectStore(STORE_NAME);
    const request = store.put(project);
    request.onsuccess = () => resolve(true);
    request.onerror = () => reject(request.error);
  });
};

const deleteFromArchive = async (id: string) => {
  const db = await initDB();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(STORE_NAME, "readwrite");
    const store = transaction.objectStore(STORE_NAME);
    const request = store.delete(id);
    request.onsuccess = () => resolve(true);
    request.onerror = () => reject(request.error);
  });
};

// --- Components ---

const LandingPage: React.FC<{ onEnter: () => void }> = ({ onEnter }) => {
  return (
    <div className="max-w-[1200px] w-full mx-auto min-h-screen bg-[#1c1c1e] text-white flex flex-col border-x border-white/10 selection:bg-white/10">
      {/* Top Fold */}
      <section className="flex-none p-12 lg:p-24 flex flex-col items-center justify-center border-b border-white/10 bg-white/[0.01]">
        <div className="w-16 h-16 rounded-2xl bg-gradient-to-tr from-white to-gray-400 flex items-center justify-center mb-10 shadow-[0_0_50px_rgba(255,255,255,0.1)]">
          <i className="fa-solid fa-wand-magic-sparkles text-[#1c1c1e] text-3xl"></i>
        </div>
        <h1 className="text-6xl md:text-8xl font-bold tracking-tighter font-display mb-6 bg-clip-text text-transparent bg-gradient-to-b from-white to-white/30 leading-none text-center">
          ThumbCraft
        </h1>
        <p className="text-lg md:text-xl text-white/40 font-editorial italic max-w-xl text-center leading-relaxed tracking-tight px-4 font-grotesk">
          The industry standard for high-performance visual engineering. Synthesize your next viral thumbnail in seconds.
        </p>
      </section>

      {/* Content */}
      <section className="flex-1 flex flex-col items-center justify-center p-12 md:p-20 bg-[#121214]">
        <div className="max-w-2xl text-center space-y-12">
          <div className="space-y-4">
            <h2 className="text-3xl md:text-4xl font-bold font-display tracking-tight">Deploy Professional Assets</h2>
            <p className="text-white/20 text-base md:text-lg font-grotesk leading-relaxed">
              Remove backgrounds, inject subjects into cinematic environments, and apply studio-grade lighting using natural language directives.
            </p>
          </div>
          <button 
            onClick={onEnter}
            className="group relative px-10 py-5 md:px-12 md:py-6 bg-white text-black text-lg md:text-xl font-bold tracking-[0.2em] rounded-none hover:bg-gray-200 transition-all shadow-[0_30px_60px_rgba(255,255,255,0.1)] flex items-center gap-6 mx-auto font-grotesk"
          >
            ENTER STUDIO
            <i className="fa-solid fa-arrow-right-long text-lg group-hover:translate-x-2 transition-transform"></i>
          </button>
        </div>
      </section>

      {/* Footer */}
      <footer className="flex-none p-12 border-t border-white/10 bg-[#1c1c1e] flex flex-col items-center gap-10">
        <div className="flex flex-wrap justify-center gap-10 md:gap-16 text-[12px] font-bold tracking-[0.4em] text-white/20 uppercase font-grotesk">
          <a href="#" className="hover:text-white transition-colors">ToS</a>
          <a href="#" className="hover:text-white transition-colors">Privacy</a>
          <a href="#" className="hover:text-white transition-colors">Cookies</a>
        </div>
        <p className="text-[10px] text-white/5 font-bold uppercase tracking-[1em] font-grotesk">© 2024 SYNTHETIC STUDIO V7.0</p>
      </footer>
    </div>
  );
};

const StudioPage: React.FC<{ onBack: () => void }> = ({ onBack }) => {
  const [messages, setMessages] = useState<ChatMessage[]>([{
    id: 'system-start',
    role: 'assistant',
    text: "Studio online. Ready for asset generation. Import a subject or describe your scene to begin.",
    timestamp: new Date(),
  }]);
  const [currentImage, setCurrentImage] = useState<string | null>(null);
  const [history, setHistory] = useState<string[]>([]);
  const [pointer, setPointer] = useState(-1);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [projects, setProjects] = useState<Project[]>([]);
  const [editId, setEditId] = useState<string | null>(null);

  const endRef = useRef<HTMLDivElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const QUICK_ACTIONS = [
    { label: 'REMOVE BACKGROUND', icon: 'fa-user-slash' },
    { label: 'VIBRANT GLOW', icon: 'fa-sun' },
    { label: 'CINEMATIC DEPTH', icon: 'fa-camera' },
  ];

  useEffect(() => {
    const load = async () => {
      const p = await getAllProjects();
      setProjects(p);
    };
    load();
  }, []);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const addToHistory = (img: string) => {
    const newHist = history.slice(0, pointer + 1);
    newHist.push(img);
    setHistory(newHist);
    setPointer(newHist.length - 1);
    setCurrentImage(img);
  };

  const handleArchiveAuto = async (img: string, name?: string) => {
    const proj: Project = {
      id: Date.now().toString(),
      name: name || `Deployment ${projects.length + 1}`,
      imageUrl: img,
      timestamp: Date.now(),
    };
    await saveToArchive(proj);
    const updated = await getAllProjects();
    setProjects(updated);
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = async (event) => {
        const base64 = event.target?.result as string;
        setCurrentImage(base64);
        addToHistory(base64);
        setMessages(prev => [...prev, {
          id: Date.now().toString(),
          role: 'user',
          text: 'Uploaded source asset.',
          timestamp: new Date(),
        }]);
        await handleArchiveAuto(base64, "Imported Subject");
      };
      reader.readAsDataURL(file);
    }
    e.target.value = '';
  };

  const handleAction = async (txt?: string) => {
    const prompt = txt || input.trim();
    if (!prompt && !currentImage) return;

    const userMsg: ChatMessage = {
      id: Date.now().toString(),
      role: 'user',
      text: prompt || "Synthesize visual",
      timestamp: new Date(),
    };

    setMessages(prev => [...prev, userMsg]);
    setInput('');
    setLoading(true);

    try {
      const result = await editThumbnail(prompt, currentImage || undefined);
      addToHistory(result.imageUrl);
      await handleArchiveAuto(result.imageUrl, prompt.substring(0, 20) || "Generated Output");

      setMessages(prev => [...prev, {
        id: (Date.now() + 1).toString(),
        role: 'assistant',
        text: result.message,
        timestamp: new Date(),
      }]);
    } catch (err: any) {
      setMessages(prev => [...prev, {
        id: Date.now().toString(),
        role: 'assistant',
        text: `Error: ${err.message}. Please refine directive.`,
        timestamp: new Date(),
      }]);
    } finally {
      setLoading(false);
    }
  };

  const download = () => {
    if (!currentImage) return;
    const link = document.createElement('a');
    link.href = currentImage;
    link.download = `thumbcraft-${Date.now()}.png`;
    link.click();
  };

  const restoreProject = (p: Project) => {
    setCurrentImage(p.imageUrl);
    addToHistory(p.imageUrl);
    setMessages(prev => [...prev, {
      id: Date.now().toString(),
      role: 'assistant',
      text: `Restored archived asset: ${p.name}`,
      timestamp: new Date(),
    }]);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <div className="max-w-[1200px] w-full mx-auto bg-[#1c1c1e] text-white flex flex-col min-h-screen border-x border-white/10 selection:bg-white/10 font-grotesk">
      {/* Navigation Bar */}
      <header className="h-20 px-4 md:px-8 flex justify-between items-center bg-[#1c1c1e] border-b border-white/10 z-50">
        <div className="flex items-center gap-2 md:gap-3 cursor-pointer shrink-0" onClick={onBack}>
          <div className="w-8 h-8 md:w-10 md:h-10 rounded-xl bg-gradient-to-tr from-white to-gray-400 flex items-center justify-center shrink-0">
            <i className="fa-solid fa-wand-magic-sparkles text-[#1c1c1e] text-xs md:text-base"></i>
          </div>
          <div className="flex flex-col overflow-hidden">
            <span className="text-sm md:text-lg font-bold tracking-tight text-white font-display leading-none whitespace-nowrap uppercase">THUMBCRAFT</span>
            <span className="text-[8px] md:text-[10px] font-bold tracking-[0.2em] text-white/20 uppercase mt-1 font-grotesk">STUDIO</span>
          </div>
        </div>
        
        <div className="flex items-center gap-4 md:gap-10 min-w-0">
          <nav className="flex items-center gap-2 md:gap-4 shrink-0">
            <button onClick={onBack} className="text-[10px] md:text-[12px] font-bold text-white/30 hover:text-white uppercase tracking-[0.2em] transition-all font-grotesk bg-transparent hover:bg-white/5 px-4 py-2 rounded-md">HOME</button>
            <button className="text-[10px] md:text-[12px] font-bold text-white uppercase tracking-[0.2em] font-grotesk bg-transparent hover:bg-white/5 px-4 py-2 rounded-md">LIBRARY</button>
          </nav>
          
          {/* Reverted to a single avatar as requested */}
          <div className="flex items-center shrink-0">
            <div className="relative size-8 md:size-10 rounded-full border-2 border-white/10 bg-white/5 overflow-hidden transition-all cursor-pointer hover:border-white/20">
              <img 
                src={`https://api.dicebear.com/7.x/avataaars/svg?seed=ThumbCraftAdmin&backgroundColor=1c1c1e`} 
                alt="Studio User" 
                className="w-full h-full object-cover" 
              />
            </div>
          </div>
        </div>
      </header>

      {/* Main Studio Area */}
      <div className="flex flex-col md:flex-row flex-1 min-h-0">
        <main className="flex-1 flex flex-col relative bg-[#121214] min-h-[400px] md:min-h-[600px]">
          <div className="h-14 px-4 md:px-8 flex justify-between items-center z-20">
            <div className="flex bg-[#242426]/40 p-1 border border-white/5 shrink-0 backdrop-blur-sm">
              <button onClick={() => { setPointer(p => Math.max(0, p-1)); setCurrentImage(history[pointer-1]); }} disabled={pointer <= 0} className="w-8 h-8 flex items-center justify-center text-white/30 hover:text-white disabled:opacity-5 transition-all"><i className="fa-solid fa-chevron-left text-xs"></i></button>
              <button onClick={() => { setPointer(p => Math.min(history.length-1, p+1)); setCurrentImage(history[pointer+1]); }} disabled={pointer >= history.length - 1} className="w-8 h-8 flex items-center justify-center text-white/30 hover:text-white disabled:opacity-5 transition-all border-l border-white/5"><i className="fa-solid fa-chevron-right text-xs"></i></button>
            </div>
            {currentImage && <button onClick={download} className="px-4 md:px-6 py-2 bg-white text-black rounded-none text-[10px] md:text-[11px] font-bold uppercase tracking-[0.2em] hover:bg-gray-200 transition-all ml-4 font-grotesk">Export 16:9</button>}
          </div>
          
          <div className="flex-1 flex items-center justify-center p-4 md:p-12 relative overflow-hidden">
             <div className="absolute inset-0 bg-white/[0.005] pointer-events-none"></div>
             <div className="relative w-full aspect-video bg-[#1c1c1e] border border-white/5 shadow-2xl flex items-center justify-center overflow-hidden">
                {loading && (
                  <div className="absolute inset-0 bg-[#121214]/90 backdrop-blur-3xl z-50 flex flex-col items-center justify-center">
                    <div className="w-10 h-10 md:w-12 md:h-12 border-4 border-white/5 border-t-white animate-spin mb-6 rounded-full"></div>
                    <span className="text-[10px] md:text-[11px] font-bold uppercase tracking-[0.3em] md:tracking-[0.5em] text-white/30 font-grotesk">Synthesizing Visuals</span>
                  </div>
                )}
                {!currentImage ? (
                  <div onClick={() => fileRef.current?.click()} className="cursor-pointer flex flex-col items-center group">
                    <div className="w-14 h-14 md:w-20 md:h-20 bg-white/[0.02] border border-white/5 flex items-center justify-center mb-6 md:mb-8 group-hover:bg-white/[0.05] transition-all"><i className="fa-solid fa-plus text-xl md:text-3xl text-white/10 group-hover:text-white/40"></i></div>
                    <h3 className="text-lg md:text-2xl font-bold font-display tracking-tight mb-2 uppercase">Initialize Session</h3>
                    <p className="text-white/20 text-[11px] md:text-[13px] font-editorial italic text-center px-4">Import source or describe your vision</p>
                  </div>
                ) : <img src={currentImage} className="w-full h-full object-contain select-none animate-in fade-in" alt="Canvas" />}
             </div>
          </div>
        </main>

        <aside className="w-full md:w-[420px] flex flex-col bg-[#1c1c1e] border-l border-white/10 overflow-hidden">
          {/* Header - Ghost Reset Button */}
          <div className="px-6 pt-6 pb-2 flex justify-between items-center shrink-0">
            <span className="text-[10px] md:text-[11px] font-bold tracking-[0.2em] md:tracking-[0.3em] text-white/20 uppercase font-grotesk">Instruction Studio</span>
            <button onClick={() => { setMessages([{id: 'reset', role:'assistant', text: "Studio reset. Import to start.", timestamp: new Date()}]); setCurrentImage(null); }} className="text-[9px] font-bold text-white/30 hover:text-white uppercase tracking-widest transition-all font-grotesk bg-transparent hover:bg-white/5 px-3 py-1.5 rounded-sm">RESET</button>
          </div>
          
          <div className="flex-1 overflow-y-auto p-4 md:p-6 space-y-6 md:space-y-8 no-scrollbar bg-[#1c1c1e]">
            {messages.map(m => (
              <div key={m.id} className={`flex flex-col ${m.role === 'user' ? 'items-end' : 'items-start'}`}>
                <div className={`max-w-[90%] px-4 md:px-5 py-3 md:py-4 text-[12px] md:text-[13px] leading-relaxed shadow-sm transition-all font-grotesk ${m.role === 'user' ? 'bg-white text-black font-medium' : 'bg-[#242426] text-white/70 border border-white/10'}`}>{m.text}</div>
                <span className="text-[8px] md:text-[9px] font-bold text-white/10 uppercase tracking-widest mt-2 px-1 font-grotesk">{m.timestamp.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
              </div>
            ))}
            <div ref={endRef} />
          </div>

          {/* Interaction Area - Ghost Style Quick Actions */}
          <div className="p-4 bg-transparent space-y-4 pb-8 md:pb-10 shrink-0">
            <div className="flex overflow-x-auto gap-2 no-scrollbar pb-1">
              {QUICK_ACTIONS.map(a => (
                <button 
                  key={a.label} 
                  onClick={() => handleAction(a.label)} 
                  disabled={loading} 
                  className="flex-shrink-0 text-[8px] font-bold tracking-[0.1em] uppercase py-2.5 px-3 bg-transparent hover:bg-white/5 text-white/40 hover:text-white border border-white/5 transition-all disabled:opacity-10 flex items-center gap-2 font-grotesk rounded-md"
                >
                  <i className={`fa-solid ${a.icon} text-[10px]`}></i> {a.label}
                </button>
              ))}
            </div>
            
            <div className="flex gap-2 items-stretch">
              <button 
                onClick={() => fileRef.current?.click()} 
                className="w-10 h-10 md:w-12 md:h-12 flex-shrink-0 flex items-center justify-center bg-transparent border border-white/5 text-white/20 hover:text-white hover:bg-white/5 transition-all rounded-md"
              >
                <i className="fa-solid fa-cloud-arrow-up text-base md:text-lg"></i>
              </button>
              <div className="relative flex-1">
                <input 
                  type="text" 
                  value={input} 
                  onChange={e => setInput(e.target.value)} 
                  onKeyDown={e => e.key === 'Enter' && handleAction()} 
                  placeholder="Issue design directive..." 
                  className="w-full h-10 md:h-12 bg-transparent border border-white/5 px-4 text-[12px] md:text-[13px] focus:outline-none focus:border-white/20 transition-all placeholder:text-white/10 font-medium font-grotesk rounded-md" 
                />
                <button 
                  onClick={() => handleAction()} 
                  disabled={loading || (!input.trim() && !currentImage)} 
                  className="absolute right-1 top-1 w-8 h-8 md:w-10 md:h-10 flex items-center justify-center bg-transparent hover:bg-white/5 text-white/20 hover:text-white transition-all disabled:opacity-10 rounded-md"
                >
                  {loading ? <i className="fa-solid fa-spinner fa-spin text-xs"></i> : <i className="fa-solid fa-arrow-up text-xs md:text-base"></i>}
                </button>
              </div>
            </div>
            <input type="file" ref={fileRef} onChange={handleFileUpload} accept="image/*" className="hidden" />
          </div>
        </aside>
      </div>

      {/* Archive Gallery */}
      <section className="w-full p-6 md:p-12 lg:p-16 border-t border-white/10 bg-[#1c1c1e]">
        <div className="flex justify-between items-center mb-10 md:mb-12 border-b border-white/5 pb-6 md:pb-8">
          <div className="text-[12px] md:text-[16px] tracking-[0.3em] md:tracking-[0.5em] text-white/40 font-bold uppercase font-display flex items-center gap-3 md:gap-4 shrink-0"><span className="w-2 h-2 md:w-2.5 md:h-2.5 bg-white/40"></span>STUDIO ARCHIVE</div>
          <span className="text-[9px] md:text-[11px] font-bold text-white/10 uppercase tracking-[0.2em] truncate ml-4 font-grotesk">{projects.length} SAVED ASSETS</span>
        </div>
        
        {projects.length === 0 ? (
          <div className="py-20 md:py-24 flex flex-col items-center justify-center opacity-10">
            <i className="fa-solid fa-box-archive text-5xl md:text-6xl mb-6 md:mb-8"></i>
            <span className="text-[12px] md:text-[14px] uppercase font-bold tracking-[0.5em] text-center px-4 font-grotesk">Empty Archive</span>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6 md:gap-10">
            {projects.map(p => (
              <div key={p.id} onClick={() => restoreProject(p)} className="group relative bg-[#242426] border border-white/5 p-4 hover:border-white/20 transition-all cursor-pointer">
                <div className="relative aspect-video overflow-hidden border border-white/5 mb-5 md:mb-6 bg-[#121214]">
                  <img src={p.imageUrl} className="w-full h-full object-cover transition-transform duration-700 group-hover:scale-105" alt={p.name} />
                  <div className="absolute inset-0 bg-[#1c1c1e]/85 opacity-0 group-hover:opacity-100 transition-all flex items-center justify-center backdrop-blur-sm">
                    <span className="px-4 md:px-6 py-2 bg-white text-black text-[9px] md:text-[10px] font-bold uppercase tracking-[0.2em] font-grotesk">Load Deployment</span>
                  </div>
                </div>
                <div className="flex justify-between items-start gap-3">
                  <div className="flex-1 min-w-0">
                    {editId === p.id ? (
                      <input 
                        autoFocus 
                        className="bg-black border border-white/20 px-2 py-1 text-[12px] md:text-[13px] w-full text-white font-grotesk" 
                        defaultValue={p.name} 
                        onBlur={async (e) => { const updated = { ...p, name: e.target.value }; await saveToArchive(updated); setProjects(await getAllProjects()); setEditId(null); }} 
                        onClick={e => e.stopPropagation()} 
                      />
                    ) : (
                      <h4 className="text-[12px] md:text-[14px] font-bold truncate text-white/60 group-hover:text-white transition-colors uppercase font-grotesk">{p.name}</h4>
                    )}
                    <p className="text-[8px] md:text-[10px] text-white/10 mt-1 md:mt-2 font-bold uppercase tracking-widest font-grotesk">{new Date(p.timestamp).toLocaleDateString()}</p>
                  </div>
                  <div className="flex gap-2 opacity-0 group-hover:opacity-100 transition-all shrink-0">
                    <button onClick={(e) => { e.stopPropagation(); setEditId(p.id); }} className="text-white/20 hover:text-white transition-colors p-1"><i className="fa-solid fa-pen text-[9px] md:text-[10px]"></i></button>
                    <button onClick={async (e) => { e.stopPropagation(); if(confirm('Delete from archive?')) { await deleteFromArchive(p.id); setProjects(await getAllProjects()); } }} className="text-white/20 hover:text-red-500 transition-colors p-1"><i className="fa-solid fa-trash text-[9px] md:text-[10px]"></i></button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};

const App: React.FC = () => {
  const [view, setView] = useState<'landing' | 'studio'>('landing');

  return (
    <>
      {view === 'landing' ? (
        <LandingPage onEnter={() => setView('studio')} />
      ) : (
        <StudioPage onBack={() => setView('landing')} />
      )}
    </>
  );
};

export default App;