import React, { useState, useRef, useEffect } from 'react';
import { MessageCircle, Send, ArrowRight, Sparkles, Zap, BrainCircuit, User, Bot } from 'lucide-react';
import { GoogleGenAI, Chat, GenerateContentResponse } from "@google/genai";

// --- Types ---
interface Message {
  id: string;
  role: 'user' | 'model';
  text: string;
}

const App: React.FC = () => {
  // --- State ---
  const [hasOnboarded, setHasOnboarded] = useState(false);
  const [onboardingStep, setOnboardingStep] = useState(0);
  const [messages, setMessages] = useState<Message[]>([]);
  const [inputValue, setInputValue] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  
  // --- Refs ---
  const chatSessionRef = useRef<Chat | null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  // --- Initialization ---
  useEffect(() => {
    // Initialize GenAI client
    const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
    
    // Create chat session
    chatSessionRef.current = ai.chats.create({
      model: 'gemini-2.5-flash',
      config: {
        systemInstruction: 'You are Kamelle, a helpful, witty, and concise AI assistant. You prefer clear, direct answers and engaging conversation. Your tone is friendly and modern.',
      },
    });
  }, []);

  // Auto-scroll to bottom of chat
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isLoading]);

  // --- Handlers ---
  
  const nextOnboardingStep = () => {
    if (onboardingStep < 2) {
      setOnboardingStep(prev => prev + 1);
    } else {
      setHasOnboarded(true);
    }
  };

  const handleSendMessage = async (e?: React.FormEvent) => {
    e?.preventDefault();
    
    if (!inputValue.trim() || !chatSessionRef.current || isLoading) return;

    const userText = inputValue.trim();
    setInputValue('');
    setIsLoading(true);

    // Add user message
    const userMsg: Message = {
      id: Date.now().toString(),
      role: 'user',
      text: userText
    };
    setMessages(prev => [...prev, userMsg]);

    try {
      // Create placeholder for AI response
      const aiMsgId = (Date.now() + 1).toString();
      setMessages(prev => [...prev, { id: aiMsgId, role: 'model', text: '' }]);

      // Stream response
      const result = await chatSessionRef.current.sendMessageStream({ message: userText });
      
      let fullText = '';
      for await (const chunk of result) {
        const c = chunk as GenerateContentResponse;
        const chunkText = c.text || '';
        fullText += chunkText;
        
        setMessages(prev => prev.map(msg => 
          msg.id === aiMsgId ? { ...msg, text: fullText } : msg
        ));
      }
    } catch (error) {
      console.error("Error sending message:", error);
      setMessages(prev => [...prev, { 
        id: Date.now().toString(), 
        role: 'model', 
        text: "I'm sorry, I encountered an error processing your request. Please try again." 
      }]);
    } finally {
      setIsLoading(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSendMessage();
    }
  };

  // --- Render Onboarding ---
  if (!hasOnboarded) {
    return (
      <div className="min-h-screen bg-white text-slate-900 flex flex-col items-center justify-center p-6 relative overflow-hidden font-sans">
        <div className="max-w-md w-full space-y-8 relative z-10">
          
          <div className="min-h-[360px] flex flex-col justify-center">
            {onboardingStep === 0 && (
              <div className="space-y-6 animate-[fadeIn_0.5s_ease-out]">
                <div className="w-16 h-16 bg-orange-50 rounded-2xl flex items-center justify-center mb-6 shadow-sm">
                  <MessageCircle className="text-orange-500 fill-orange-500" size={32} />
                </div>
                <h1 className="text-4xl font-bold tracking-tight text-slate-900">
                  Welcome to <br/>
                  <span className="orange-gradient-text">Kamelle AI</span>
                </h1>
                <p className="text-lg text-slate-500 leading-relaxed">
                  Your intelligent companion for ideas, answers, and conversation. Minimalist design, maximum power.
                </p>
              </div>
            )}

            {onboardingStep === 1 && (
              <div className="space-y-6 animate-[fadeIn_0.5s_ease-out]">
                <div className="grid grid-cols-1 gap-4">
                  <div className="p-5 bg-white rounded-2xl border border-slate-100 shadow-sm flex items-start gap-4">
                    <div className="p-2 bg-orange-50 rounded-lg">
                      <Zap className="text-orange-500" size={20} />
                    </div>
                    <div>
                      <h3 className="font-semibold text-slate-900">Lightning Fast</h3>
                      <p className="text-sm text-slate-500 mt-1">Instant responses powered by Gemini 2.5 Flash.</p>
                    </div>
                  </div>
                  <div className="p-5 bg-white rounded-2xl border border-slate-100 shadow-sm flex items-start gap-4">
                    <div className="p-2 bg-blue-50 rounded-lg">
                      <BrainCircuit className="text-blue-500" size={20} />
                    </div>
                    <div>
                      <h3 className="font-semibold text-slate-900">Deep Understanding</h3>
                      <p className="text-sm text-slate-500 mt-1">Context-aware conversations that flow naturally.</p>
                    </div>
                  </div>
                </div>
                <div className="pt-2">
                  <h2 className="text-xl font-bold text-slate-900 mb-2">
                    Designed for Focus
                  </h2>
                  <p className="text-slate-500 text-sm">
                    A clean interface that gets out of your way, letting you focus on what matters: the conversation.
                  </p>
                </div>
              </div>
            )}

            {onboardingStep === 2 && (
              <div className="space-y-8 animate-[fadeIn_0.5s_ease-out] text-center">
                <div className="w-24 h-24 bg-gradient-to-tr from-orange-500 to-orange-400 rounded-3xl flex items-center justify-center shadow-xl shadow-orange-500/20 mx-auto rotate-3">
                  <Sparkles className="text-white" size={40} />
                </div>
                <div className="space-y-3">
                  <h2 className="text-3xl font-bold text-slate-900">You're All Set</h2>
                  <p className="text-slate-500 max-w-xs mx-auto">
                    Start chatting with Kamelle to explore the possibilities.
                  </p>
                </div>
              </div>
            )}
          </div>

          {/* Onboarding Footer */}
          <div className="flex items-center justify-between pt-4">
            <div className="flex gap-2">
              {[0, 1, 2].map(i => (
                <div 
                  key={i} 
                  className={`h-2 rounded-full transition-all duration-500 ease-out ${
                    i === onboardingStep ? 'w-8 bg-orange-500' : 'w-2 bg-slate-200'
                  }`}
                />
              ))}
            </div>
            <button
              onClick={nextOnboardingStep}
              className="group flex items-center gap-2 px-6 py-3 bg-slate-900 text-white rounded-full font-medium hover:bg-orange-500 transition-colors duration-300 shadow-lg shadow-slate-900/10 hover:shadow-orange-500/20"
            >
              {onboardingStep === 2 ? "Start Chatting" : "Continue"}
              <ArrowRight size={18} className="group-hover:translate-x-1 transition-transform" />
            </button>
          </div>
        </div>
        
        {/* Background Elements */}
        <div className="absolute top-[-20%] right-[-10%] w-[600px] h-[600px] bg-orange-50/60 rounded-full blur-3xl -z-10" />
        <div className="absolute bottom-[-10%] left-[-10%] w-[400px] h-[400px] bg-slate-50/80 rounded-full blur-3xl -z-10" />
      </div>
    );
  }

  // --- Main Chat Interface ---
  return (
    <div className="flex flex-col h-screen bg-white text-slate-900 font-sans overflow-hidden">
      
      {/* Header */}
      <header className="flex-none h-16 px-4 md:px-6 border-b border-slate-50 bg-white/80 backdrop-blur-md flex items-center justify-between z-10 sticky top-0">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 bg-orange-500 rounded-lg flex items-center justify-center shadow-md shadow-orange-500/20">
            <MessageCircle size={18} className="text-white fill-white" />
          </div>
          <span className="font-bold text-lg tracking-tight text-slate-900">Kamelle</span>
        </div>
        <button 
          onClick={() => setMessages([])}
          className="text-xs font-medium text-slate-400 hover:text-orange-500 transition-colors px-3 py-1.5 rounded-full hover:bg-orange-50"
        >
          Clear Chat
        </button>
      </header>

      {/* Chat Area */}
      <main className="flex-1 overflow-y-auto p-4 md:p-6 scroll-smooth">
        <div className="max-w-3xl mx-auto space-y-6 pb-4">
          
          {messages.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center pt-20 opacity-50 space-y-4">
               <div className="w-16 h-16 bg-slate-50 rounded-full flex items-center justify-center">
                 <Bot className="text-slate-300" size={32} />
               </div>
               <p className="text-slate-400 text-sm">Send a message to start the conversation</p>
            </div>
          ) : (
            messages.map((msg) => (
              <div 
                key={msg.id} 
                className={`flex w-full ${msg.role === 'user' ? 'justify-end' : 'justify-start'} animate-[fadeIn_0.3s_ease-out]`}
              >
                <div className={`flex max-w-[85%] md:max-w-[75%] gap-3 ${msg.role === 'user' ? 'flex-row-reverse' : 'flex-row'}`}>
                  
                  {/* Avatar */}
                  <div className={`flex-none w-8 h-8 rounded-full flex items-center justify-center mt-auto shadow-sm ${
                    msg.role === 'user' 
                      ? 'bg-orange-100 text-orange-600' 
                      : 'bg-slate-100 text-slate-600'
                  }`}>
                    {msg.role === 'user' ? <User size={14} /> : <MessageCircle size={14} className="fill-current" />}
                  </div>

                  {/* Bubble */}
                  <div className={`px-5 py-3.5 text-[15px] leading-relaxed shadow-sm break-words ${
                    msg.role === 'user' 
                      ? 'bg-orange-500 text-white rounded-2xl rounded-br-sm' 
                      : 'bg-white border border-slate-100 text-slate-800 rounded-2xl rounded-bl-sm'
                  }`}>
                    {msg.text}
                  </div>
                </div>
              </div>
            ))
          )}
          
          {isLoading && (
            <div className="flex w-full justify-start animate-[fadeIn_0.3s_ease-out]">
               <div className="flex max-w-[75%] gap-3">
                 <div className="flex-none w-8 h-8 rounded-full bg-slate-100 text-slate-600 flex items-center justify-center mt-auto">
                    <MessageCircle size={14} className="fill-current" />
                 </div>
                 <div className="px-5 py-4 bg-white border border-slate-100 rounded-2xl rounded-bl-sm flex gap-1 items-center h-[52px]">
                    <div className="w-1.5 h-1.5 bg-slate-400 rounded-full animate-bounce" style={{ animationDelay: '0ms' }} />
                    <div className="w-1.5 h-1.5 bg-slate-400 rounded-full animate-bounce" style={{ animationDelay: '150ms' }} />
                    <div className="w-1.5 h-1.5 bg-slate-400 rounded-full animate-bounce" style={{ animationDelay: '300ms' }} />
                 </div>
               </div>
            </div>
          )}
          
          <div ref={messagesEndRef} />
        </div>
      </main>

      {/* Input Area */}
      <div className="flex-none p-4 md:p-6 bg-white border-t border-slate-50 relative z-20">
        <div className="max-w-3xl mx-auto">
          <form 
            onSubmit={handleSendMessage}
            className="relative group"
          >
            <textarea
              value={inputValue}
              onChange={(e) => setInputValue(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder="Ask anything..."
              className="w-full bg-slate-50 text-slate-900 placeholder:text-slate-400 rounded-3xl py-4 pl-6 pr-14 resize-none border border-transparent focus:border-orange-200 focus:bg-white focus:ring-4 focus:ring-orange-500/10 outline-none transition-all shadow-sm min-h-[60px] max-h-[120px] flex items-center"
              style={{ fieldSizing: 'content' } as any}
            />
            <button 
              type="submit"
              disabled={!inputValue.trim() || isLoading}
              className="absolute right-2 top-1/2 -translate-y-1/2 p-2.5 bg-orange-500 text-white rounded-full shadow-lg shadow-orange-500/20 hover:bg-orange-600 disabled:opacity-50 disabled:shadow-none disabled:bg-slate-300 disabled:cursor-not-allowed transition-all active:scale-95"
            >
              <Send size={18} className={inputValue.trim() && !isLoading ? "ml-0.5" : ""} />
            </button>
          </form>
          <div className="text-center mt-2">
             <p className="text-[10px] text-slate-400">Kamelle AI can make mistakes. Check important info.</p>
          </div>
        </div>
      </div>

    </div>
  );
};

export default App;
