'use client';

import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Mic, MicOff, Video, VideoOff, Flag, Volume2, VolumeX } from 'lucide-react';
import { io, Socket } from 'socket.io-client';

const playSound = (type: 'match' | 'message', isEnabled: boolean) => {
  if (!isEnabled) return;
  try {
    const AudioContext = window.AudioContext || (window as any).webkitAudioContext;
    if (!AudioContext) return;
    const ctx = new AudioContext();
    const osc = ctx.createOscillator();
    const gainNode = ctx.createGain();

    if (type === 'match') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(440, ctx.currentTime);
      osc.frequency.setValueAtTime(554.37, ctx.currentTime + 0.1);
      osc.frequency.setValueAtTime(659.25, ctx.currentTime + 0.2);

      gainNode.gain.setValueAtTime(0, ctx.currentTime);
      gainNode.gain.linearRampToValueAtTime(0.3, ctx.currentTime + 0.05);
      gainNode.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.6);
      
      osc.connect(gainNode);
      gainNode.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.6);
    } else {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(800, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(1200, ctx.currentTime + 0.1);

      gainNode.gain.setValueAtTime(0, ctx.currentTime);
      gainNode.gain.linearRampToValueAtTime(0.2, ctx.currentTime + 0.02);
      gainNode.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.3);

      osc.connect(gainNode);
      gainNode.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.3);
    }
  } catch (e) {
    console.error('Audio playback failed', e);
  }
};

export default function Home() {
  const [messages, setMessages] = useState<{ id: string; sender: 'me' | 'stranger'; text: string }[]>([]);
  const [inputText, setInputText] = useState('');
  const [tagInput, setTagInput] = useState('');
  const [tags, setTags] = useState<string[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [isConnected, setIsConnected] = useState(false);
  const [isReconnecting, setIsReconnecting] = useState(false);
  const [isTyping, setIsTyping] = useState(false);
  const [copiedMessageId, setCopiedMessageId] = useState<string | null>(null);
  const [onlineUsers, setOnlineUsers] = useState(38492);
  const [isVideoEnabled, setIsVideoEnabled] = useState(true);
  const [isAudioEnabled, setIsAudioEnabled] = useState(true);
  const [isSoundEnabled, setIsSoundEnabled] = useState(true);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [isReportModalOpen, setIsReportModalOpen] = useState(false);
  const [reportingMessageId, setReportingMessageId] = useState<string | null>(null);
  const [reportedMessages, setReportedMessages] = useState<Set<string>>(new Set());
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const localVideoRef = useRef<HTMLVideoElement>(null);
  const socketRef = useRef<Socket | null>(null);

  useEffect(() => {
    socketRef.current = io();

    socketRef.current.on('online_count', (count: number) => {
      setOnlineUsers(count);
    });

    socketRef.current.on('match_found', () => {
      setIsSearching(false);
      setIsConnected(true);
      setIsReconnecting(false);
      setMessages([{ id: Date.now().toString(), sender: 'stranger', text: 'Stranger connected. Say hi!' }]);
      playSound('match', isSoundEnabled);
    });

    socketRef.current.on('receive_message', (text: string) => {
      setMessages((prev) => [...prev, { id: Date.now().toString(), sender: 'stranger', text }]);
      playSound('message', isSoundEnabled);
    });

    socketRef.current.on('typing', (typing: boolean) => {
      setIsTyping(typing);
    });

    socketRef.current.on('partner_disconnected', () => {
      setIsConnected(false);
      setIsReconnecting(true);
      setMessages((prev) => [...prev, { id: Date.now().toString(), sender: 'stranger', text: 'Stranger disconnected. Searching for new partner...' }]);
      
      // Auto search for new partner
      setIsReconnecting(false);
      setIsSearching(true);
      socketRef.current?.emit('start_search');
    });

    return () => {
      socketRef.current?.disconnect();
    };
  }, [isSoundEnabled]);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages, isTyping]);

  useEffect(() => {
    if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia) {
      navigator.mediaDevices.getUserMedia({ video: true, audio: true })
        .then((stream) => {
          if (localVideoRef.current) {
            localVideoRef.current.srcObject = stream;
          }
        })
        .catch((err) => {
          console.warn("Error accessing camera:", err);
          setCameraError("Camera permission denied");
          setIsVideoEnabled(false);
          setIsAudioEnabled(false);
        });
    } else {
      let isMounted = true;
      requestAnimationFrame(() => {
        if (isMounted) {
          setCameraError("Camera not supported");
          setIsVideoEnabled(false);
          setIsAudioEnabled(false);
        }
      });
      return () => { isMounted = false; };
    }
  }, []);

  const toggleVideo = () => {
    if (localVideoRef.current?.srcObject) {
      const stream = localVideoRef.current.srcObject as MediaStream;
      stream.getVideoTracks().forEach(track => {
        track.enabled = !isVideoEnabled;
      });
      setIsVideoEnabled(!isVideoEnabled);
    }
  };

  const toggleAudio = () => {
    if (localVideoRef.current?.srcObject) {
      const stream = localVideoRef.current.srcObject as MediaStream;
      stream.getAudioTracks().forEach(track => {
        track.enabled = !isAudioEnabled;
      });
      setIsAudioEnabled(!isAudioEnabled);
    }
  };

  const handleCopyMessage = (id: string, text: string) => {
    navigator.clipboard.writeText(text).then(() => {
      setCopiedMessageId(id);
      setTimeout(() => setCopiedMessageId(null), 2000);
    }).catch(err => console.error('Failed to copy text: ', err));
  };

  const handleAddTag = (e?: React.KeyboardEvent | React.FocusEvent) => {
    if (e && 'key' in e && e.key !== 'Enter') return;
    const newTag = tagInput.trim().toLowerCase();
    if (newTag && !tags.includes(newTag)) {
      setTags([...tags, newTag]);
    }
    setTagInput('');
  };

  const removeTag = (tagToRemove: string) => {
    setTags(tags.filter(t => t !== tagToRemove));
  };

  const handleNext = () => {
    socketRef.current?.emit('disconnect_chat');
    setMessages([]);
    setIsConnected(false);
    setIsSearching(true);
    socketRef.current?.emit('start_search');
  };

  const handleDisconnectChat = () => {
    if (!isConnected) return;
    socketRef.current?.emit('disconnect_chat');
    setIsConnected(false);
    setMessages((prev) => [...prev, { id: Date.now().toString(), sender: 'stranger', text: 'You disconnected.' }]);
  };

  const sendMessage = useCallback(() => {
    if (!inputText.trim()) return;

    const text = inputText;
    const newMessage = { id: Date.now().toString(), sender: 'me' as const, text };
    setMessages((prev) => [...prev, newMessage]);
    setInputText('');
    socketRef.current?.emit('typing', false);
    
    socketRef.current?.emit('send_message', text);
  }, [inputText]);

  // Handle typing indicator
  useEffect(() => {
    if (isConnected) {
      if (inputText.trim().length > 0) {
        socketRef.current?.emit('typing', true);
      } else {
        socketRef.current?.emit('typing', false);
      }
    }
  }, [inputText, isConnected]);

  useEffect(() => {
    const handleGlobalKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        handleDisconnectChat();
      }
      if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
        if (isConnected) {
          sendMessage();
        }
      }
    };

    window.addEventListener('keydown', handleGlobalKeyDown);
    return () => window.removeEventListener('keydown', handleGlobalKeyDown);
  }, [isConnected, inputText, sendMessage]);

  return (
    <div className="h-screen w-full bg-neutral-950 flex flex-col overflow-hidden text-neutral-200 font-sans">
      {/* Header Section */}
      <header className="h-16 flex items-center justify-between px-4 sm:px-8 bg-black/40 border-b border-white/5 backdrop-blur-md shrink-0">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 bg-orange-600 rounded-lg flex items-center justify-center shadow-[0_0_15px_rgba(234,88,12,0.4)]">
            <div className="w-4 h-4 border-2 border-white rounded-full"></div>
          </div>
          <span className="text-xl font-bold tracking-tighter text-white">OMEGA<span className="text-orange-500">CHAT</span></span>
        </div>
        <div className="flex items-center gap-6">
          <button 
            onClick={() => setIsSoundEnabled(!isSoundEnabled)} 
            className="p-1.5 text-neutral-400 hover:text-white transition-colors rounded-full hover:bg-white/5"
            title={isSoundEnabled ? "Mute sounds" : "Enable sounds"}
          >
            {isSoundEnabled ? <Volume2 className="w-5 h-5" /> : <VolumeX className="w-5 h-5" />}
          </button>
          <div className="hidden sm:flex flex-col items-end">
            <div className="flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-green-500 shadow-[0_0_8px_#22c55e]"></span>
              <span className="text-sm font-medium">{onlineUsers.toLocaleString('en-US')} Online</span>
            </div>
          </div>
        </div>
      </header>

      {/* Main Content Layout */}
      <main className="flex-1 flex flex-col md:flex-row overflow-hidden p-4 sm:p-6 gap-6 relative">
        {/* Left Side (Video / Tags) */}
        <div className="flex-1 flex flex-col gap-4 min-h-0">
          
          {/* Tags Input Area */}
          <div className="bg-neutral-900 p-4 rounded-2xl border border-white/10 shrink-0">
             <label className="text-xs font-bold text-neutral-500 uppercase tracking-widest block mb-2">Interests (Optional)</label>
             <div className="flex gap-2">
               <input 
                 type="text" 
                 placeholder="e.g. anime, tech..." 
                 className="flex-1 bg-neutral-800 border border-white/10 rounded-xl px-4 py-2 text-sm focus:outline-none focus:border-orange-500 transition-colors"
                 value={tagInput}
                 onChange={(e) => setTagInput(e.target.value)}
                 onKeyDown={handleAddTag}
                 onBlur={handleAddTag}
               />
             </div>
             {tags.length > 0 && (
               <div className="flex flex-wrap gap-2 mt-3">
                 {tags.map((tag) => (
                   <span key={tag} className="inline-flex items-center gap-1 px-2 py-1 bg-orange-600/10 border border-orange-500/20 text-orange-500 rounded-md text-xs font-bold uppercase tracking-wider">
                     {tag}
                     <button onClick={() => removeTag(tag)} className="hover:text-white transition-colors ml-1">&times;</button>
                   </span>
                 ))}
               </div>
             )}
          </div>

          {/* Status Panel / Video Placeholder */}
          <div className="flex-1 bg-neutral-900 rounded-2xl relative border border-white/10 overflow-hidden shadow-2xl min-h-[200px]">
            <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-transparent z-10"></div>
            <div className="absolute inset-0 flex items-center justify-center">
              {isSearching ? (
                <div className="text-center">
                  <div className="w-16 h-16 border-4 border-orange-500/20 border-t-orange-500 rounded-full animate-spin mx-auto mb-4"></div>
                  <p className="text-neutral-400 font-medium">Searching for match...</p>
                </div>
              ) : isReconnecting ? (
                <div className="text-center">
                  <div className="w-16 h-16 border-4 border-yellow-500/20 border-t-yellow-500 rounded-full animate-spin mx-auto mb-4"></div>
                  <p className="text-yellow-400 font-medium">Restoring connection...</p>
                </div>
              ) : isConnected ? (
                <div className="text-center">
                  <div className="w-16 h-16 bg-green-500/10 rounded-full flex items-center justify-center mx-auto mb-4 border border-green-500/30">
                    <svg className="w-8 h-8 text-green-500" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M5 13l4 4L19 7"></path></svg>
                  </div>
                  <p className="text-green-400 font-medium tracking-wide">Connected</p>
                </div>
              ) : (
                <div className="text-center">
                   <p className="text-neutral-500 font-medium mb-4">Ready to chat?</p>
                   <button onClick={handleNext} className="px-6 py-3 bg-orange-600 hover:bg-orange-500 text-white rounded-xl font-bold uppercase tracking-widest transition-all shadow-[0_0_20px_rgba(234,88,12,0.3)]">
                     Start Chat
                   </button>
                </div>
              )}
            </div>
            
            {isConnected && (
              <div className="absolute bottom-6 left-6 z-20 flex items-center gap-3">
                <div className="px-3 py-1 bg-black/60 rounded-md backdrop-blur-sm border border-white/5 text-xs font-mono">STRANGER</div>
                <div className="px-3 py-1 bg-green-500/20 rounded-md backdrop-blur-sm border border-green-500/30 text-xs font-mono text-green-400">ONLINE</div>
              </div>
            )}
            
            {/* PiP Local Video Preview */}
            <div className="absolute top-4 right-4 w-24 h-32 sm:w-32 sm:h-40 bg-neutral-800 rounded-xl overflow-hidden border border-white/20 shadow-lg z-20 group">
              <video 
                ref={localVideoRef} 
                autoPlay 
                playsInline 
                muted 
                className={`w-full h-full object-cover -scale-x-100 transition-opacity ${isVideoEnabled ? 'opacity-100' : 'opacity-0'}`}
              />
              {!isVideoEnabled && (
                <div className="absolute inset-0 flex items-center justify-center bg-neutral-900">
                  <VideoOff className="w-8 h-8 text-neutral-600" />
                </div>
              )}
              <div className="absolute bottom-2 left-2 px-1.5 py-0.5 bg-black/60 rounded text-[9px] font-bold tracking-widest text-white">YOU</div>
              
              {/* Controls overlay */}
              <div className="absolute top-2 right-2 flex flex-col gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                <button 
                  onClick={toggleAudio}
                  className="p-1.5 bg-black/60 hover:bg-black/80 rounded-full text-white backdrop-blur-sm transition-colors"
                >
                  {isAudioEnabled ? <Mic className="w-3.5 h-3.5" /> : <MicOff className="w-3.5 h-3.5 text-red-400" />}
                </button>
                <button 
                  onClick={toggleVideo}
                  className="p-1.5 bg-black/60 hover:bg-black/80 rounded-full text-white backdrop-blur-sm transition-colors"
                >
                  {isVideoEnabled ? <Video className="w-3.5 h-3.5" /> : <VideoOff className="w-3.5 h-3.5 text-red-400" />}
                </button>
              </div>
            </div>
          </div>

          {/* Action Buttons */}
          <div className="h-20 flex gap-4 shrink-0">
            <button onClick={handleDisconnectChat} className="flex-1 bg-neutral-900 hover:bg-neutral-800 border border-white/10 rounded-2xl flex items-center justify-center gap-2 group transition-colors">
              <div className="w-8 h-8 rounded-full bg-red-500/10 flex items-center justify-center group-hover:bg-red-500/20">
                <svg className="w-4 h-4 text-red-500" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12"/></svg>
              </div>
              <span className="text-xs font-bold uppercase tracking-widest text-neutral-300">Stop</span>
            </button>
            <button onClick={handleNext} className="flex-[2] bg-orange-600 hover:bg-orange-500 border border-orange-400/30 rounded-2xl flex items-center justify-center gap-2 group transition-all shadow-[0_5px_15px_rgba(234,88,12,0.2)]">
              <div className="w-8 h-8 rounded-full bg-white/20 flex items-center justify-center">
                <svg className="w-5 h-5 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M13 5l7 7-7 7M5 5l7 7-7 7"/></svg>
              </div>
              <span className="text-sm font-black uppercase tracking-widest text-white">Next Match</span>
            </button>
          </div>
        </div>

        {/* Chat Sidebar (Right Side) */}
        <aside className="w-full md:w-96 flex flex-col bg-neutral-900 rounded-2xl border border-white/10 overflow-hidden shadow-2xl shrink-0 min-h-[300px] md:min-h-0">
          <div className="p-4 border-b border-white/5 bg-black/20 flex items-center justify-between shrink-0">
            <h3 className="text-xs font-black uppercase tracking-widest text-neutral-400">Live Text Chat</h3>
            <span className="px-2 py-0.5 bg-green-500/10 text-green-500 rounded text-[9px] font-bold uppercase">Encrypted</span>
          </div>
          
          <div className="flex-1 p-4 flex flex-col gap-4 overflow-y-auto">
            {messages.length === 0 && !isSearching && !isConnected && (
              <div className="flex-1 flex items-center justify-center">
                 <p className="text-sm text-neutral-600 italic">No active chat</p>
              </div>
            )}
            
            {messages.map((msg, idx) => {
              if (msg.sender === 'stranger' && (msg.text.includes('Stranger connected') || msg.text.includes('Connection dropped'))) {
                 return (
                   <div key={msg.id} className="flex flex-col gap-1">
                    <span className="text-[10px] font-bold text-neutral-500">System</span>
                    <p className={`text-xs leading-relaxed p-2 rounded-lg border ${msg.text.includes('Connection dropped') ? 'text-yellow-400 bg-yellow-500/5 border-yellow-500/10' : 'text-blue-400 bg-blue-500/5 border-blue-500/10'}`}>{msg.text}</p>
                   </div>
                 );
              }
              
              const isMe = msg.sender === 'me';
              return (
                <div key={msg.id} className={`flex flex-col gap-1 ${isMe ? 'items-end' : 'items-start'} group/msg`}>
                  <div className="flex items-center gap-2">
                    <span className={`text-[10px] font-bold ${isMe ? 'text-neutral-500 text-right' : 'text-orange-500'}`}>
                      {isMe ? 'You' : 'Stranger'}
                    </span>
                    {!isMe && !reportedMessages.has(msg.id) && (
                      <button 
                        onClick={() => {
                          setReportingMessageId(msg.id);
                          setIsReportModalOpen(true);
                        }}
                        className="p-1 text-red-500 bg-white/5 hover:bg-white/10 rounded transition-colors flex items-center justify-center"
                        title="Report this message"
                      >
                        <Flag className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                  <div 
                    onClick={() => {
                      if (!reportedMessages.has(msg.id)) {
                        handleCopyMessage(msg.id, msg.text);
                      }
                    }}
                    onContextMenu={(e) => { 
                      e.preventDefault(); 
                      if (!reportedMessages.has(msg.id)) {
                        handleCopyMessage(msg.id, msg.text);
                      } 
                    }}
                    className={`relative p-3 rounded-2xl text-sm border cursor-pointer select-none transition-colors ${isMe ? 'bg-white/10 rounded-tr-none text-white border-white/10 hover:bg-white/20' : 'bg-neutral-800 rounded-tl-none text-neutral-200 border-white/5 hover:bg-neutral-700'}`}
                    title={reportedMessages.has(msg.id) ? "Message reported" : "Click or long-press to copy"}
                  >
                    {reportedMessages.has(msg.id) ? (
                      <span className="italic text-neutral-500">Message hidden (reported)</span>
                    ) : (
                      msg.text
                    )}
                    {copiedMessageId === msg.id && !reportedMessages.has(msg.id) && (
                      <div className={`absolute top-1/2 -translate-y-1/2 ${isMe ? 'right-[calc(100%+8px)]' : 'left-[calc(100%+8px)]'} text-[10px] font-bold text-green-400 bg-green-500/10 px-2 py-1 rounded-md border border-green-500/20 whitespace-nowrap`}>
                        Copied!
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
            
            {isTyping && (
              <div className="flex items-center gap-2 mt-2">
                <div className="w-2 h-2 rounded-full bg-neutral-600 animate-pulse"></div>
                <span className="text-[10px] italic text-neutral-600">Stranger is typing...</span>
              </div>
            )}
            
            <div ref={messagesEndRef} />
          </div>

          <div className="p-4 border-t border-white/5 bg-black/20 shrink-0">
            <div className="relative flex items-center">
              <input 
                type="text" 
                placeholder="Write a message..." 
                className="w-full bg-neutral-800 border border-white/10 rounded-xl px-4 py-3 text-sm focus:outline-none focus:border-orange-500 transition-colors pr-12 disabled:opacity-50"
                value={inputText}
                onChange={(e) => setInputText(e.target.value)}
                onKeyDown={(e) => { if(e.key === 'Enter') sendMessage(); }}
                disabled={!isConnected}
              />
              <button 
                className="absolute right-2 p-2 text-orange-500 disabled:opacity-50 hover:bg-orange-500/10 rounded-lg transition-colors"
                onClick={sendMessage}
                disabled={!isConnected || !inputText.trim()}
              >
                <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 20 20"><path d="M10.894 2.553a1 1 0 00-1.788 0l-7 14a1 1 0 001.169 1.409l5-1.429A1 1 0 009 15.571V11a1 1 0 112 0v4.571a1 1 0 00.725.962l5 1.428a1 1 0 001.17-1.408l-7-14z"/></svg>
              </button>
            </div>
          </div>
        </aside>
      </main>

      {/* Report Modal */}
      {isReportModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
          <div className="bg-neutral-900 border border-white/10 rounded-2xl p-6 max-w-sm w-full shadow-2xl">
            <h3 className="text-lg font-bold text-white mb-2 flex items-center gap-2">
              <Flag className="w-5 h-5 text-red-500" />
              Report Message
            </h3>
            <p className="text-sm text-neutral-400 mb-6">
              Are you sure you want to report this message? It will be flagged for review and hidden from your chat.
            </p>
            <div className="flex gap-3 justify-end">
              <button 
                onClick={() => {
                  setIsReportModalOpen(false);
                  setReportingMessageId(null);
                }}
                className="px-4 py-2 text-sm font-bold text-neutral-300 hover:text-white transition-colors"
              >
                Cancel
              </button>
              <button 
                onClick={() => {
                  if (reportingMessageId) {
                    setReportedMessages(prev => new Set(prev).add(reportingMessageId));
                  }
                  setIsReportModalOpen(false);
                  setReportingMessageId(null);
                }}
                className="px-4 py-2 bg-red-600 hover:bg-red-500 text-white text-sm font-bold rounded-lg transition-colors shadow-[0_4px_12px_rgba(220,38,38,0.3)]"
              >
                Report
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
