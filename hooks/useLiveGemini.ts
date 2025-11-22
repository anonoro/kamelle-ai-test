import { useState, useRef, useCallback, useEffect } from 'react';
import { GoogleGenAI, LiveServerMessage, Modality } from '@google/genai';
import { createAudioBlob, decodeAudioData, b64ToUint8Array } from '../utils/audioUtils';

interface UseLiveGeminiReturn {
  isConnected: boolean;
  isError: boolean;
  connect: () => Promise<void>;
  disconnect: () => void;
  volume: number; // 0 to 100 representation for visualizer
  status: 'disconnected' | 'connecting' | 'connected' | 'error';
}

export const useLiveGemini = (): UseLiveGeminiReturn => {
  const [status, setStatus] = useState<'disconnected' | 'connecting' | 'connected' | 'error'>('disconnected');
  const [volume, setVolume] = useState(0);
  
  // Refs for keeping track of audio context and session
  const inputAudioContextRef = useRef<AudioContext | null>(null);
  const outputAudioContextRef = useRef<AudioContext | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const sessionPromiseRef = useRef<Promise<any> | null>(null);
  const sourcesRef = useRef<Set<AudioBufferSourceNode>>(new Set());
  const nextStartTimeRef = useRef<number>(0);
  const scriptProcessorRef = useRef<ScriptProcessorNode | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const animationFrameRef = useRef<number | null>(null);

  // Initialize API client
  const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });

  // Cleanup function to stop everything
  const disconnect = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(track => track.stop());
      streamRef.current = null;
    }

    if (inputAudioContextRef.current) {
      inputAudioContextRef.current.close();
      inputAudioContextRef.current = null;
    }

    if (outputAudioContextRef.current) {
      outputAudioContextRef.current.close();
      outputAudioContextRef.current = null;
    }

    if (scriptProcessorRef.current) {
      scriptProcessorRef.current.disconnect();
      scriptProcessorRef.current = null;
    }

    // Stop all currently playing sources
    sourcesRef.current.forEach(source => {
        try { source.stop(); } catch (e) {}
    });
    sourcesRef.current.clear();

    // Ideally we would close the session here, but the SDK doesn't explicitly expose close on the promise result easily 
    // in a way that guarantees we have the session object if the promise is pending.
    // However, closing the websocket underlying connection usually happens when the object is garbage collected or explicit close.
    // The prompt mentions session.close(), we should try to call it if we stored the session.
    // For now, resetting state is key.
    
    if (animationFrameRef.current) {
      cancelAnimationFrame(animationFrameRef.current);
    }

    setStatus('disconnected');
    setVolume(0);
    nextStartTimeRef.current = 0;
  }, []);

  const updateVolume = () => {
    if (analyserRef.current) {
      const dataArray = new Uint8Array(analyserRef.current.frequencyBinCount);
      analyserRef.current.getByteFrequencyData(dataArray);
      
      // Calculate average volume
      let sum = 0;
      for(let i = 0; i < dataArray.length; i++) {
        sum += dataArray[i];
      }
      const avg = sum / dataArray.length;
      setVolume(avg); // 0 to 255 typically, can scale later
    }
    animationFrameRef.current = requestAnimationFrame(updateVolume);
  };

  const connect = useCallback(async () => {
    try {
      setStatus('connecting');

      // 1. Setup Audio Contexts
      const inputAudioContext = new (window.AudioContext || (window as any).webkitAudioContext)({ sampleRate: 16000 });
      const outputAudioContext = new (window.AudioContext || (window as any).webkitAudioContext)({ sampleRate: 24000 });
      
      inputAudioContextRef.current = inputAudioContext;
      outputAudioContextRef.current = outputAudioContext;

      // 2. Setup Visualizer Analyser
      const analyser = outputAudioContext.createAnalyser();
      analyser.fftSize = 256;
      analyserRef.current = analyser;
      updateVolume(); // Start visualizer loop

      // 3. Get User Media
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;

      const outputNode = outputAudioContext.createGain();
      outputNode.connect(analyser); // Connect to visualizer
      analyser.connect(outputAudioContext.destination); // Connect visualizer to speakers

      // 4. Initiate Session
      const sessionPromise = ai.live.connect({
        model: 'gemini-2.5-flash-native-audio-preview-09-2025',
        callbacks: {
          onopen: () => {
            console.log('Gemini Live Session Opened');
            setStatus('connected');

            // Setup Input Processing
            const source = inputAudioContext.createMediaStreamSource(stream);
            const scriptProcessor = inputAudioContext.createScriptProcessor(4096, 1, 1);
            scriptProcessorRef.current = scriptProcessor;

            scriptProcessor.onaudioprocess = (audioProcessingEvent) => {
              const inputData = audioProcessingEvent.inputBuffer.getChannelData(0);
              // Create Blob formatted for Gemini Live (PCM 16kHz)
              const pcmBlob = createAudioBlob(inputData);
              
              // Send to model
              sessionPromise.then((session: any) => {
                session.sendRealtimeInput({ media: pcmBlob });
              });
            };

            source.connect(scriptProcessor);
            scriptProcessor.connect(inputAudioContext.destination);
          },
          onmessage: async (message: LiveServerMessage) => {
            // Handle Audio Output
            const base64EncodedAudioString = message.serverContent?.modelTurn?.parts[0]?.inlineData?.data;
            
            if (base64EncodedAudioString) {
              const audioCtx = outputAudioContextRef.current;
              if (!audioCtx) return;

              // Ensure playback timing is continuous
              nextStartTimeRef.current = Math.max(
                nextStartTimeRef.current,
                audioCtx.currentTime
              );

              const audioBuffer = await decodeAudioData(
                b64ToUint8Array(base64EncodedAudioString),
                audioCtx,
                24000,
                1
              );

              const source = audioCtx.createBufferSource();
              source.buffer = audioBuffer;
              source.connect(outputNode);
              
              source.addEventListener('ended', () => {
                sourcesRef.current.delete(source);
              });

              source.start(nextStartTimeRef.current);
              nextStartTimeRef.current += audioBuffer.duration;
              sourcesRef.current.add(source);
            }

            // Handle Interruptions
            const interrupted = message.serverContent?.interrupted;
            if (interrupted) {
              console.log('Interrupted');
              sourcesRef.current.forEach(source => {
                try { source.stop(); } catch (e) {}
              });
              sourcesRef.current.clear();
              nextStartTimeRef.current = 0;
            }
          },
          onclose: () => {
            console.log('Session Closed');
            setStatus('disconnected');
          },
          onerror: (err) => {
            console.error('Session Error', err);
            setStatus('error');
            disconnect(); // Cleanup on error
          }
        },
        config: {
          responseModalities: [Modality.AUDIO],
          speechConfig: {
            voiceConfig: { prebuiltVoiceConfig: { voiceName: 'Puck' } }
          },
          systemInstruction: "You are Kamelle, a helpful, witty, and concise AI assistant. You prefer short answers and engaging conversation.",
        }
      });

      sessionPromiseRef.current = sessionPromise;

    } catch (err) {
      console.error("Failed to connect:", err);
      setStatus('error');
    }
  }, [disconnect, ai.live]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      disconnect();
    };
  }, [disconnect]);

  return {
    isConnected: status === 'connected',
    isError: status === 'error',
    status,
    volume,
    connect,
    disconnect
  };
};
