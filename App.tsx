
import React, { useState, useEffect, useRef, useCallback } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { GoogleGenAI, Modality, LiveServerMessage } from '@google/genai';
import { SYSTEM_INSTRUCTION, ROLES, ROLE_CATEGORIES, SUBMIT_SCORE_TOOL } from './constants';
import { SCENARIO_LIBRARY, GRCScenario } from './scenarios';
import { encode, decode, decodeAudioData, createBlob } from './utils';
import { TranscriptionEntry } from './types';

const MODEL = 'gemini-2.5-flash-native-audio-preview-09-2025';

interface Assessment {
  controlIdentification: number;
  riskPrioritization: number;
  documentationAccuracy: number;
  clarityOfActionPlan: number;
  summaryFeedback: string;
}

export default function App() {
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [loginLoading, setLoginLoading] = useState(false);

  const [isCoachingMode, setIsCoachingMode] = useState(false);
  const [currentScenario, setCurrentScenario] = useState<GRCScenario | null>(null);
  const [isActive, setIsActive] = useState(false);
  const [isConnecting, setIsConnecting] = useState(false);
  const [selectedRole, setSelectedRole] = useState<string | null>(null);
  const [transcriptions, setTranscriptions] = useState<TranscriptionEntry[]>([]);
  const [isModelSpeaking, setIsModelSpeaking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [assessment, setAssessment] = useState<Assessment | null>(null);
  const [scenariosPlayed, setScenariosPlayed] = useState(0);
  const MAX_SCENARIOS = 3;

  const audioContextInRef = useRef<AudioContext | null>(null);
  const audioContextOutRef = useRef<AudioContext | null>(null);
  const nextStartTimeRef = useRef<number>(0);
  const sourcesRef = useRef<Set<AudioBufferSourceNode>>(new Set());
  const sessionRef = useRef<any>(null);
  const scrollRef = useRef<HTMLDivElement>(null);

  const currentInputTranscriptionRef = useRef('');
  const currentOutputTranscriptionRef = useRef('');

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [transcriptions]);

  const handleLogin = (e: React.FormEvent) => {
    e.preventDefault();
    if (!loginEmail || !loginPassword) return;
    setLoginLoading(true);
    setTimeout(() => {
      setIsLoggedIn(true);
      setLoginLoading(false);
    }, 1200);
  };

  const handleLogout = () => {
    stopSession();
    setIsLoggedIn(false);
    setLoginEmail('');
    setLoginPassword('');
  };

  const toggleCoachingMode = useCallback(() => {
    const newMode = !isCoachingMode;
    setIsCoachingMode(newMode);
    if (sessionRef.current) {
      sessionRef.current.sendRealtimeInput({ 
        text: `[SYSTEM NOTIFICATION: User has ${newMode ? 'ENABLED' : 'DISABLED'} Coaching Mode. Please adjust your responses to be more guided and educational.]` 
      });
    }
  }, [isCoachingMode]);

  const stopSession = useCallback(() => {
    if (sessionRef.current) {
      sessionRef.current.close();
      sessionRef.current = null;
    }
    if (audioContextInRef.current) {
      audioContextInRef.current.close();
      audioContextInRef.current = null;
    }
    if (audioContextOutRef.current) {
      audioContextOutRef.current.close();
      audioContextOutRef.current = null;
    }
    sourcesRef.current.forEach(source => {
      try { source.stop(); } catch (e) {}
    });
    sourcesRef.current.clear();
    nextStartTimeRef.current = 0;
    setIsActive(false);
    setIsModelSpeaking(false);
    setSelectedRole(null);
    setCurrentScenario(null);
    setAssessment(null);
    setTranscriptions([]);
    currentInputTranscriptionRef.current = '';
    currentOutputTranscriptionRef.current = '';
  }, []);

  const handleRoleSelect = (role: string) => {
    if (isActive || isConnecting) return;
    setSelectedRole(role);
    setTranscriptions([]); // Clear previous transcriptions
    // Pick a fresh scenario for this role
    const scenario = SCENARIO_LIBRARY[Math.floor(Math.random() * SCENARIO_LIBRARY.length)];
    setCurrentScenario(scenario);
    setError(null);
  };

  const startSession = async () => {
    if (!selectedRole || !currentScenario) return;
    
    setScenariosPlayed(prev => prev + 1);
    
    try {
      setIsConnecting(true);
      setError(null);
      setAssessment(null);
      nextStartTimeRef.current = 0;
      currentInputTranscriptionRef.current = '';
      currentOutputTranscriptionRef.current = '';
      
      const role = selectedRole;
      const scenario = currentScenario;

      const apiKey = process.env.GEMINI_API_KEY || (process.env as any).API_KEY || (import.meta as any).env?.VITE_GEMINI_API_KEY;
      const ai = new GoogleGenAI({ apiKey });
      
      audioContextInRef.current = new (window.AudioContext || (window as any).webkitAudioContext)({ sampleRate: 16000 });
      audioContextOutRef.current = new (window.AudioContext || (window as any).webkitAudioContext)({ sampleRate: 24000 });
      
      await audioContextInRef.current.resume();
      await audioContextOutRef.current.resume();
      
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });

      const sessionPromise = ai.live.connect({
        model: MODEL,
        config: {
          systemInstruction: SYSTEM_INSTRUCTION,
          responseModalities: [Modality.AUDIO],
          tools: [{ functionDeclarations: [SUBMIT_SCORE_TOOL] }],
          speechConfig: {
            voiceConfig: { prebuiltVoiceConfig: { voiceName: 'Zephyr' } },
          },
          inputAudioTranscription: {},
          outputAudioTranscription: {},
        },
        callbacks: {
          onopen: () => {
            console.log('Live API Connection Opened');
            setIsActive(true);
            setIsConnecting(false);
            
            const source = audioContextInRef.current!.createMediaStreamSource(stream);
            const scriptProcessor = audioContextInRef.current!.createScriptProcessor(4096, 1, 1);
            
            scriptProcessor.onaudioprocess = (e) => {
              const inputData = e.inputBuffer.getChannelData(0);
              const pcmBlob = createBlob(inputData);
              sessionPromise.then((session) => {
                session.sendRealtimeInput({ media: pcmBlob });
              });
            };
            
            source.connect(scriptProcessor);
            scriptProcessor.connect(audioContextInRef.current!.destination);

            sessionPromise.then(session => {
              const scenarioContext = `
                SCENARIO: ${scenario.title} (${scenario.framework})
                Difficulty: ${scenario.difficulty}
                Context: ${scenario.hook}
                Key Controls: ${scenario.keyControls.join(', ')}
              `;
              session.sendRealtimeInput({ 
                text: `Role: ${role}. ${isCoachingMode ? 'Coaching Mode: ON.' : ''} 
                Scenario Context: ${scenarioContext}
                Please start the scenario briefing immediately.` 
              });
            });
          },
          onmessage: async (message: LiveServerMessage) => {
            console.log('Live API Message:', message);
            // Handle Tool Calls (Scoring)
            if (message.toolCall) {
              for (const fc of message.toolCall.functionCalls) {
                if (fc.name === 'submitScore') {
                  const args = fc.args as any;
                  setAssessment({
                    controlIdentification: args.controlIdentification,
                    riskPrioritization: args.riskPrioritization,
                    documentationAccuracy: args.documentationAccuracy,
                    clarityOfActionPlan: args.clarityOfActionPlan,
                    summaryFeedback: args.summaryFeedback,
                  });
                  sessionPromise.then(session => {
                    session.sendToolResponse({
                      functionResponses: { id: fc.id, name: fc.name, response: { result: "Score recorded successfully." } }
                    });
                  });
                }
              }
            }

            // Handle Transcriptions
            if (message.serverContent?.outputTranscription) {
              currentOutputTranscriptionRef.current += message.serverContent.outputTranscription.text;
            } else if (message.serverContent?.inputTranscription) {
              currentInputTranscriptionRef.current += message.serverContent.inputTranscription.text;
            }

            if (message.serverContent?.turnComplete) {
              const userText = currentInputTranscriptionRef.current.trim();
              const modelText = currentOutputTranscriptionRef.current.trim();
              if (userText) setTranscriptions(prev => [...prev, { role: 'user', text: userText, timestamp: Date.now() }]);
              if (modelText) setTranscriptions(prev => [...prev, { role: 'model', text: modelText, timestamp: Date.now() }]);
              currentInputTranscriptionRef.current = '';
              currentOutputTranscriptionRef.current = '';
            }

            // Handle Audio
            const modelTurn = message.serverContent?.modelTurn;
            if (modelTurn && audioContextOutRef.current) {
              for (const part of modelTurn.parts) {
                if (part.inlineData?.data) {
                  const base64Audio = part.inlineData.data;
                  const ctx = audioContextOutRef.current;
                  if (ctx.state === 'suspended') {
                    await ctx.resume();
                  }
                  setIsModelSpeaking(true);
                  nextStartTimeRef.current = Math.max(nextStartTimeRef.current, ctx.currentTime);
                  try {
                    const audioBuffer = await decodeAudioData(decode(base64Audio), ctx, 24000, 1);
                    const source = ctx.createBufferSource();
                    source.buffer = audioBuffer;
                    source.connect(ctx.destination);
                    source.onended = () => {
                      sourcesRef.current.delete(source);
                      if (sourcesRef.current.size === 0) setIsModelSpeaking(false);
                    };
                    source.start(nextStartTimeRef.current);
                    nextStartTimeRef.current += audioBuffer.duration;
                    sourcesRef.current.add(source);
                  } catch (decodeError) {
                    console.error('Error decoding audio data:', decodeError);
                  }
                }
              }
            }

            if (message.serverContent?.interrupted) {
              sourcesRef.current.forEach(s => s.stop());
              sourcesRef.current.clear();
              nextStartTimeRef.current = 0;
              setIsModelSpeaking(false);
            }
          },
          onerror: (e) => {
            console.error('Live API Error:', e);
            setError('Connection error. Please try again.');
            stopSession();
          },
          onclose: () => {
            setIsActive(false);
            setIsConnecting(false);
          },
        }
      });
      sessionRef.current = await sessionPromise;
    } catch (err) {
      setError('Could not access microphone or connect to the server.');
      setIsActive(false);
      setIsConnecting(false);
    }
  };

  if (!isLoggedIn) {
    return (
      <div className="min-h-screen bg-slate-950 text-slate-100 flex items-center justify-center p-4">
        <div className="max-w-md w-full animate-in fade-in zoom-in duration-500">
          <div className="text-center mb-8">
            <div className="inline-flex items-center justify-center w-16 h-16 rounded-2xl bg-blue-600/10 border border-blue-500/20 mb-4 shadow-[0_0_30px_-5px_rgba(37,99,235,0.3)]">
              <span className="text-3xl">🛡️</span>
            </div>
            <h1 className="text-3xl font-bold text-white tracking-tight">Secure Access Portal</h1>
            <p className="text-slate-400 mt-2 font-medium">GRC Interactive Training Environment</p>
          </div>
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-8 shadow-2xl relative overflow-hidden">
            <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-transparent via-blue-500 to-transparent opacity-50"></div>
            <form onSubmit={handleLogin} className="space-y-5 relative z-10">
              <div>
                <label className="block text-xs font-bold text-slate-500 uppercase tracking-widest mb-2 ml-1">Email</label>
                <input type="email" required placeholder="analyst@agency.gov" className="w-full bg-slate-950 border border-slate-700 rounded-xl px-4 py-3 text-white placeholder:text-slate-600 focus:outline-none focus:ring-2 focus:ring-blue-500/50 transition-all" value={loginEmail} onChange={(e) => setLoginEmail(e.target.value)} />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-500 uppercase tracking-widest mb-2 ml-1">Password</label>
                <input type="password" required placeholder="••••••••" className="w-full bg-slate-950 border border-slate-700 rounded-xl px-4 py-3 text-white placeholder:text-slate-600 focus:outline-none focus:ring-2 focus:ring-blue-500/50 transition-all" value={loginPassword} onChange={(e) => setLoginPassword(e.target.value)} />
              </div>
              <button type="submit" disabled={loginLoading} className={`w-full py-4 rounded-xl font-bold uppercase tracking-widest text-sm transition-all flex items-center justify-center gap-2 ${loginLoading ? 'bg-slate-800 text-slate-500 cursor-not-allowed' : 'bg-blue-600 hover:bg-blue-500 text-white shadow-[0_4px_20px_-5px_rgba(37,99,235,0.5)]'}`}>
                {loginLoading ? <><div className="w-4 h-4 border-2 border-slate-500 border-t-white rounded-full animate-spin"></div>Authenticating...</> : 'Authorize Session'}
              </button>
            </form>
            <div className="mt-8 pt-6 border-t border-slate-800 text-center text-[10px] uppercase tracking-widest font-bold">
              <div className="text-red-500 flex items-center justify-center gap-2 mb-2"><span className="w-1.5 h-1.5 bg-red-500 rounded-full animate-pulse"></span>Authorized Personnel Only</div>
              <p className="text-slate-500 font-normal normal-case opacity-60">Authorized use only. Unauthorized access is prohibited.</p>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-900 text-slate-100 flex flex-col p-4 md:p-8">
      <header className="max-w-6xl mx-auto w-full mb-8 flex items-center justify-between border-b border-slate-700 pb-4">
        <div className="flex items-center gap-4">
          <div className="w-10 h-10 rounded-lg bg-blue-600/10 border border-blue-500/20 flex items-center justify-center">
            <span className="text-xl">🛡️</span>
          </div>
          <div>
            <h1 className="text-xl font-bold tracking-tight text-white">GRC Compliance Agent</h1>
            <p className="text-slate-400 text-xs flex items-center gap-2">
              <span className="w-1.5 h-1.5 bg-green-500 rounded-full"></span>
              Identity Verified: {loginEmail.split('@')[0]}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <div className="hidden md:flex flex-col items-end mr-2">
            <div className="text-[9px] font-black text-blue-400 uppercase tracking-widest">Demo Version</div>
            <div className="text-[8px] text-slate-500 uppercase tracking-tighter">{Math.max(0, MAX_SCENARIOS - scenariosPlayed)} Scenarios Remaining</div>
          </div>
          <button className="px-4 py-2 bg-blue-600 hover:bg-blue-500 text-white text-[10px] font-black uppercase tracking-widest rounded-lg shadow-lg shadow-blue-900/20 transition-all">
            Upgrade to Pro
          </button>
          
          {isActive && (
            <button 
              onClick={toggleCoachingMode} 
              className={`px-4 py-2 rounded-lg text-[10px] font-black uppercase tracking-widest transition-all border ${isCoachingMode ? 'bg-amber-500/20 text-amber-400 border-amber-500/40 shadow-[0_0_15px_-5px_rgba(245,158,11,0.3)]' : 'bg-slate-800/50 text-slate-500 border-slate-700/50 hover:text-slate-300'}`}
            >
              {isCoachingMode ? 'Coaching Active' : 'Enable Coaching'}
            </button>
          )}
          {isActive ? (
            <button onClick={stopSession} className="px-4 py-2 bg-red-500/10 text-red-400 border border-red-500/30 rounded-lg hover:bg-red-500 hover:text-white transition-all text-xs font-bold uppercase tracking-widest">Terminate</button>
          ) : (
            <button onClick={handleLogout} className="px-4 py-2 bg-slate-800 text-slate-400 border border-slate-700 rounded-lg hover:bg-slate-700 hover:text-white transition-all text-xs font-bold uppercase tracking-widest">Sign Out</button>
          )}
        </div>
      </header>

      <main className="max-w-6xl mx-auto w-full flex-1 flex flex-col gap-6 overflow-hidden">
        {!isActive ? (
          <div className="flex-1 flex flex-col items-center justify-center animate-in fade-in slide-in-from-bottom-4 duration-700">
            <div className="max-w-2xl text-center mb-10">
              <h2 className="text-4xl font-extrabold text-white mb-4 tracking-tight">Training Simulation Control</h2>
              <p className="text-slate-400 text-lg mb-8">Select your designated professional role to initiate a high-pressure compliance scenario simulation.</p>
              
              <div className="inline-flex items-center gap-4 p-4 bg-slate-800/50 border border-slate-700/50 rounded-2xl backdrop-blur-sm">
                <div className="text-left">
                  <div className="text-[10px] font-black uppercase tracking-widest text-amber-500 mb-0.5">Simulation Parameter</div>
                  <div className="text-sm font-bold text-white">Coaching Mode</div>
                </div>
                <button 
                  onClick={() => setIsCoachingMode(!isCoachingMode)}
                  className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors focus:outline-none ${isCoachingMode ? 'bg-amber-500' : 'bg-slate-700'}`}
                >
                  <span className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${isCoachingMode ? 'translate-x-6' : 'translate-x-1'}`} />
                </button>
                <div className="text-xs text-slate-500 max-w-[200px] text-left leading-tight">
                  {isCoachingMode ? 'AI will provide guided explanations and educational feedback.' : 'AI will simulate high-pressure, realistic professional scenarios.'}
                </div>
              </div>
            </div>
            <div className="w-full max-w-5xl space-y-12 pb-32">
              {ROLE_CATEGORIES.map((category) => (
                <div key={category.name} className="space-y-6">
                  <div className="flex items-center gap-4">
                    <h3 className="text-xs font-black uppercase tracking-[0.3em] text-blue-500/80 whitespace-nowrap">{category.name}</h3>
                    <div className="h-px w-full bg-gradient-to-r from-blue-500/20 to-transparent"></div>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                    {category.roles.map((role) => (
                      <motion.button 
                        key={role} 
                        whileHover={{ scale: 1.02, translateY: -2 }}
                        whileTap={{ scale: 0.98 }}
                        onClick={() => handleRoleSelect(role)} 
                        className={`group p-6 bg-slate-800/40 border rounded-xl text-left transition-all duration-300 relative overflow-hidden ${selectedRole === role ? 'border-blue-500 bg-slate-800 shadow-[0_0_30px_-5px_rgba(59,130,246,0.3)]' : 'border-slate-700/50 hover:border-blue-500/30 hover:bg-slate-800/60'}`}
                      >
                        {selectedRole === role && (
                          <motion.div 
                            layoutId="active-glow"
                            className="absolute inset-0 bg-blue-500/5 pointer-events-none"
                            initial={{ opacity: 0 }}
                            animate={{ opacity: 1 }}
                          />
                        )}
                        <div className={`mb-2 transition-all duration-300 ${selectedRole === role ? 'text-blue-400 scale-110' : 'text-blue-400 opacity-50 group-hover:opacity-100'}`}>
                          <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" />
                          </svg>
                        </div>
                        <h3 className={`font-bold text-lg transition-colors ${selectedRole === role ? 'text-blue-400' : 'text-white group-hover:text-blue-400'}`}>{role}</h3>
                        <p className="text-sm text-slate-500 mt-1">Standard operating procedures for {role} personnel.</p>
                      </motion.button>
                    ))}
                  </div>
                </div>
              ))}
            </div>

            <AnimatePresence>
              {selectedRole && !isActive && (
                <motion.div 
                  initial={{ opacity: 0, y: 50 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: 50 }}
                  className="fixed bottom-8 left-1/2 -translate-x-1/2 w-full max-w-md px-4 z-50"
                >
                  <div className="bg-slate-900/80 backdrop-blur-xl border border-slate-700/50 p-6 rounded-3xl shadow-[0_20px_50px_-10px_rgba(0,0,0,0.5)] flex flex-col gap-4">
                    <div className="flex items-center justify-between">
                      <div>
                        <div className="text-[10px] font-black uppercase tracking-widest text-blue-400">Selected Role</div>
                        <div className="text-lg font-bold text-white">{selectedRole}</div>
                      </div>
                      <div className="text-right">
                        <div className="text-[10px] font-black uppercase tracking-widest text-slate-500">Scenario</div>
                        <div className="text-xs font-medium text-slate-300">{currentScenario?.title}</div>
                      </div>
                    </div>
                    
                    <button 
                      disabled={isConnecting}
                      onClick={startSession}
                      className={`w-full py-4 rounded-2xl font-black uppercase tracking-[0.2em] text-sm transition-all flex items-center justify-center gap-3 ${isConnecting ? 'bg-slate-800 text-slate-500 cursor-not-allowed' : 'bg-blue-600 hover:bg-blue-500 text-white shadow-[0_10px_20px_-5px_rgba(37,99,235,0.4)] active:scale-95'}`}
                    >
                      {isConnecting ? (
                        <>
                          <div className="w-4 h-4 border-2 border-slate-500 border-t-white rounded-full animate-spin" />
                          Establishing Link...
                        </>
                      ) : (
                        <>
                          <span className="text-xl">⚡</span>
                          Initiate Simulation
                        </>
                      )}
                    </button>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
            {error && <div className="mt-8 p-4 bg-red-500/20 border border-red-500/40 rounded-lg text-red-200 text-sm">{error}</div>}
          </div>
        ) : (
          <div className="flex-1 flex flex-col md:flex-row gap-6 h-[calc(100vh-220px)] animate-in fade-in duration-500">
            <div className="w-full md:w-1/3 flex flex-col gap-4 overflow-hidden">
              {assessment ? (
                <div className="bg-blue-600/10 border border-blue-500/30 rounded-2xl p-6 flex flex-col animate-in zoom-in duration-500">
                  <div className="text-[10px] font-black uppercase tracking-widest text-blue-400 mb-4 flex items-center gap-2">
                    <span className="w-2 h-2 bg-blue-500 rounded-full animate-pulse"></span> Assessment Complete
                  </div>
                  <h3 className="text-xl font-bold text-white mb-6">Performance Evaluation</h3>
                  <div className="space-y-4 flex-1">
                    {[
                      { label: 'Control ID', score: assessment.controlIdentification },
                      { label: 'Risk Prioritization', score: assessment.riskPrioritization },
                      { label: 'Doc Accuracy', score: assessment.documentationAccuracy },
                      { label: 'Action Clarity', score: assessment.clarityOfActionPlan },
                    ].map((metric) => (
                      <div key={metric.label}>
                        <div className="flex justify-between text-[11px] font-bold uppercase tracking-widest text-slate-400 mb-1.5">
                          <span>{metric.label}</span>
                          <span className="text-blue-400">{metric.score}/5</span>
                        </div>
                        <div className="h-1.5 w-full bg-slate-800 rounded-full overflow-hidden">
                          <div className="h-full bg-blue-500 transition-all duration-1000" style={{ width: `${(metric.score / 5) * 100}%` }}></div>
                        </div>
                      </div>
                    ))}
                  </div>
                  <div className="mt-8 pt-6 border-t border-blue-500/20">
                    <p className="text-xs text-slate-400 leading-relaxed italic">"{assessment.summaryFeedback}"</p>
                  </div>
                  <button onClick={stopSession} className="mt-6 w-full py-3 bg-blue-600 hover:bg-blue-500 text-white rounded-xl text-xs font-bold uppercase tracking-widest shadow-lg transition-all">Select New Role</button>
                </div>
              ) : (
                <div className="bg-slate-800/30 border border-slate-700 rounded-2xl p-8 flex flex-col items-center justify-center relative overflow-hidden flex-1 min-h-[300px] backdrop-blur-sm">
                  <div className={`w-36 h-36 rounded-full border-2 border-blue-500/30 flex items-center justify-center relative z-10 transition-all duration-500 ${isModelSpeaking ? 'scale-110 shadow-[0_0_40px_-10px_rgba(59,130,246,0.3)]' : 'scale-100 opacity-60'}`}>
                    <div className={`absolute inset-0 rounded-full border border-blue-400/20 ${isModelSpeaking ? 'animate-ping' : ''}`}></div>
                    <div className={`w-28 h-28 rounded-full bg-blue-600/5 flex items-center justify-center transition-colors ${isModelSpeaking ? 'bg-blue-600/10' : ''}`}>
                       <svg className={`w-14 h-14 transition-all ${isModelSpeaking ? 'text-blue-400' : 'text-slate-600'}`} fill="none" viewBox="0 0 24 24" stroke="currentColor">
                         <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M19 11a7 7 0 01-7 7m0 0a7 7 0 01-7-7m7 7v4m0 0H8m4 0h4m-4-8a3 3 0 01-3-3V5a3 3 0 116 0v6a3 3 0 01-3 3z" />
                       </svg>
                    </div>
                  </div>
                  <div className="mt-8 text-center z-10">
                    <div className="text-xs uppercase tracking-widest text-slate-500 font-black mb-1">Current Assignment</div>
                    <div className="text-2xl font-black text-white">{selectedRole}</div>
                    
                    {currentScenario && (
                      <div className="mt-4 p-3 bg-blue-600/5 border border-blue-500/20 rounded-xl animate-in fade-in duration-700">
                        <div className="text-[9px] uppercase tracking-[0.2em] text-blue-400 font-black mb-1">Active Scenario</div>
                        <div className="text-sm font-bold text-slate-200">{currentScenario.title}</div>
                        <div className="flex items-center justify-center gap-3 mt-2">
                          <span className="text-[9px] px-2 py-0.5 bg-slate-800 text-slate-400 rounded-full border border-slate-700">{currentScenario.framework}</span>
                          <span className={`text-[9px] px-2 py-0.5 rounded-full border ${
                            currentScenario.difficulty === 'Beginner' ? 'bg-green-500/10 text-green-400 border-green-500/20' :
                            currentScenario.difficulty === 'Intermediate' ? 'bg-amber-500/10 text-amber-400 border-amber-500/20' :
                            'bg-red-500/10 text-red-400 border-red-500/20'
                          }`}>{currentScenario.difficulty}</span>
                        </div>
                      </div>
                    )}

                    <div className="flex items-center justify-center gap-2 mt-6">
                      <div className={`w-2 h-2 rounded-full ${isConnecting ? 'bg-amber-500 animate-pulse' : isModelSpeaking ? 'bg-blue-500 animate-pulse' : 'bg-slate-700'}`}></div>
                      <span className="text-xs font-bold text-slate-400 uppercase tracking-tighter">
                        {isConnecting ? 'Establishing Link...' : isModelSpeaking ? 'Voice Link Established' : 'System Standby'}
                      </span>
                    </div>
                  </div>
                  <div className="absolute inset-0 opacity-5 pointer-events-none" style={{ backgroundImage: 'radial-gradient(circle at 2px 2px, #3b82f6 1px, transparent 0)', backgroundSize: '32px 32px' }}></div>
                </div>
              )}
              <div className="bg-slate-950/40 border border-slate-700/50 rounded-xl p-5 text-[11px] text-slate-400 leading-relaxed shadow-lg">
                <p className="font-black mb-2 uppercase tracking-widest text-blue-500/80">Mission Directives:</p>
                <ul className="space-y-2">
                  <li className="flex gap-2"><span className="text-blue-600 font-bold">01.</span><span>Provide actionable, specific remediation steps based on NIST standards.</span></li>
                  <li className="flex gap-2"><span className="text-blue-600 font-bold">02.</span><span>Identify applicable control families (AC, CM, IR, etc.).</span></li>
                  <li className="flex gap-2"><span className="text-blue-600 font-bold">03.</span><span>Voice "Coaching Mode" for granular procedural guidance if needed.</span></li>
                </ul>
              </div>
            </div>

            <div className="flex-1 flex flex-col bg-slate-950/50 border border-slate-700/50 rounded-2xl overflow-hidden backdrop-blur-xl shadow-2xl">
              <div className="p-4 border-b border-slate-700/50 flex items-center justify-between bg-slate-900/50">
                <div className="flex items-center gap-2">
                  <div className="w-2 h-2 rounded-full bg-blue-500 animate-pulse"></div>
                  <span className="text-[10px] font-black uppercase tracking-[0.2em] text-slate-400">Communication Log</span>
                </div>
                <div className="text-[10px] text-slate-600 font-mono flex items-center gap-2">
                  <span className="opacity-50">AES-256</span> <span>●</span> <span>S_ID: {Math.random().toString(36).substring(7).toUpperCase()}</span>
                </div>
              </div>
              <div ref={scrollRef} className="flex-1 overflow-y-auto p-6 space-y-6 mono text-[13px] scroll-smooth">
                {transcriptions.length === 0 ? (
                  <div className="h-full flex flex-col items-center justify-center text-center opacity-30 select-none">
                    <div className="w-8 h-8 border border-slate-700 rounded-lg flex items-center justify-center mb-3 animate-spin">
                      <div className="w-1 h-1 bg-blue-500 rounded-full"></div>
                    </div>
                    <div className="text-xs font-black uppercase tracking-widest">Awaiting Transmission</div>
                  </div>
                ) : (
                  transcriptions.map((entry, idx) => (
                    <div key={idx} className={`flex flex-col ${entry.role === 'user' ? 'items-end' : 'items-start'} group animate-in slide-in-from-bottom-2`}>
                      <div className={`max-w-[85%] rounded-2xl px-5 py-4 ${entry.role === 'user' ? 'bg-blue-600/10 text-blue-50 border border-blue-500/20 rounded-tr-none' : 'bg-slate-800/40 text-slate-200 border border-slate-700/50 rounded-tl-none'}`}>
                        <div className="flex items-center justify-between gap-4 mb-2">
                          <span className={`text-[10px] font-black uppercase tracking-widest ${entry.role === 'user' ? 'text-blue-400' : 'text-slate-500'}`}>{entry.role === 'user' ? 'Subject' : 'Training AI'}</span>
                          <span className="text-[9px] text-slate-600 font-mono">{new Date(entry.timestamp).toLocaleTimeString([], { hour12: false, hour: '2-digit', minute: '2-digit', second: '2-digit' })}</span>
                        </div>
                        <p className="leading-6 whitespace-pre-wrap">{entry.text}</p>
                      </div>
                    </div>
                  ))
                )}
                {(currentInputTranscriptionRef.current || currentOutputTranscriptionRef.current) && (
                  <div className={`flex flex-col ${currentInputTranscriptionRef.current ? 'items-end' : 'items-start'} opacity-40`}>
                    <div className="max-w-[80%] italic px-5 py-3 text-slate-500 border-l border-slate-800 text-xs">{currentInputTranscriptionRef.current || currentOutputTranscriptionRef.current}...</div>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </main>

      <footer className="max-w-6xl mx-auto w-full mt-6 py-4 flex justify-between items-center text-[9px] text-slate-600 uppercase tracking-widest font-black border-t border-slate-800/30">
        <div className="flex gap-4"><span>SEC_ALPHA_V1</span><span className="text-slate-800">|</span><span>NIST_800-53_REV5</span></div>
        <div className="flex gap-4 items-center">
          <span className="flex items-center gap-1.5"><span className="w-1 h-1 bg-blue-500 rounded-full animate-pulse"></span> SYSTEM_LIVE</span>
          <span className="w-1 h-1 bg-slate-800 rounded-full"></span>
          <span>© {new Date().getFullYear()} CYBER_TRAIN_SEC</span>
        </div>
      </footer>
    </div>
  );
}
