import { useState, useEffect, useRef, useMemo } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import DashboardLayout from '../components/DashboardLayout';
import { useAuth } from '../contexts/AuthContext';
import { supabase } from '../lib/supabase';
import { fetchUserChats, fetchChatMessages, sendMessage, markChatAsRead, chatErrorMessage, MESSAGE_MAX_LENGTH } from '../lib/queries/index';
import Icon from '../components/Icon';
import PageLoading from '../components/ui/PageLoading';
import LoadError from '../components/ui/LoadError';
import { H1, H2 } from '../components/ui/styles';

export default function MessagesPage() {
  const { user } = useAuth();
  const [chats, setChats] = useState<any[]>([]);
  const [searchParams, setSearchParams] = useSearchParams();
  const activeChatId = searchParams.get('chat');
  const activeChat = useMemo(() => chats.find(c => c.id === activeChatId) ?? null, [chats, activeChatId]);
  const [search, setSearch] = useState('');
  const [sendError, setSendError] = useState<string | null>(null);
  const [messages, setMessages] = useState<any[]>([]);
  const [newMessage, setNewMessage] = useState('');
  const [loadingChats, setLoadingChats] = useState(true);
  const [chatsError, setChatsError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  // The open chat lives in the URL (?chat=id): links from the car page and notifications open it directly
  const setActiveChat = (chat: { id: string } | null) => {
    setSendError(null);
    setSearchParams(chat ? { chat: chat.id } : {}, { replace: !!activeChatId && !!chat });
  };

  const visibleChats = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return chats;
    return chats.filter(c =>
      (c.other_user?.name ?? '').toLowerCase().includes(q) || (c.listing_title ?? '').toLowerCase().includes(q));
  }, [chats, search]);

  // Scroll to bottom
  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  // Load Chats
  useEffect(() => {
    if (!user) return;
    const loadChats = async () => {
      try {
        const data = await fetchUserChats(user.id);
        setChats(data);
        setChatsError(false);
      } catch (err) {
        console.error('Error fetching chats:', err);
        setChatsError(true);
      } finally {
        setLoadingChats(false);
      }
    };
    loadChats();

    // Subscribe to new chats/messages to refresh list
    const subscription = supabase
      .channel(`chats:${user.id}:${Math.random().toString(36).slice(2)}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'chats' }, () => {
        loadChats();
      })
      .subscribe();

    return () => {
      supabase.removeChannel(subscription);
    };
  }, [user, attempt]);

  // Load Messages for Active Chat
  useEffect(() => {
    if (!activeChatId || !user) return;

    let isMounted = true;
    const loadMessages = async () => {
      setLoadingMessages(true);
      try {
        const data = await fetchChatMessages(activeChatId);
        if (!isMounted) return;
        setMessages(data);
        if (data.some(m => !m.is_read && m.sender_id !== user.id)) {
          try {
            await markChatAsRead(activeChatId, user.id);
            if (isMounted) {
              setChats(prev => prev.map(c => c.id === activeChatId ? { ...c, unread_count: 0 } : c));
            }
          } catch (markErr) {
            console.error('Error marking chat as read:', markErr);
          }
        }
      } catch (err) {
        console.error('Error fetching messages:', err);
      } finally {
        if (isMounted) setLoadingMessages(false);
      }
    };

    loadMessages();

    // Subscribe to new messages for this chat
    const subscription = supabase
      .channel(`chat_${activeChatId}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages', filter: `chat_id=eq.${activeChatId}` }, (payload) => {
        if (isMounted) {
          // our own message may already be here (send result replaced the optimistic one)
          setMessages(prev => prev.some(m => m.id === payload.new.id) ? prev : [...prev, payload.new]);
        }
        if (payload.new.sender_id !== user.id) {
          markChatAsRead(activeChatId, user.id).catch(err => {
            console.error('Error marking as read on new message:', err);
          });
        }
      })
      .subscribe();

    return () => {
      isMounted = false;
      supabase.removeChannel(subscription);
    };
  }, [activeChatId, user]);

  const handleSendMessage = async () => {
    if (!newMessage.trim() || !activeChat || !user) return;
    
    const content = newMessage.trim();
    if (content.length > MESSAGE_MAX_LENGTH) {
      setSendError(chatErrorMessage({ message: 'MESSAGE_TOO_LONG' }));
      return;
    }
    setNewMessage('');
    setSendError(null);
    
    // Optimistic UI
    const tempMsg = {
      id: 'temp-' + Date.now(),
      chat_id: activeChat.id,
      sender_id: user.id,
      content,
      is_read: false,
      created_at: new Date().toISOString()
    };
    setMessages(prev => [...prev, tempMsg]);

    try {
      const saved = await sendMessage(activeChat.id, user.id, content);
      setMessages(prev => {
        const withoutTemp = prev.filter(m => m.id !== tempMsg.id);
        return withoutTemp.some(m => m.id === saved.id) ? withoutTemp : [...withoutTemp, saved];
      });
    } catch (err) {
      console.error('Error sending message:', err);
      // Revert on error and give the text back
      setMessages(prev => prev.filter(m => m.id !== tempMsg.id));
      setNewMessage(content);
      setSendError(chatErrorMessage(err));
    }
  };

  const formatTime = (isoString: string) => {
    return new Date(isoString).toLocaleTimeString('ar-SY-u-nu-latn', { hour: '2-digit', minute: '2-digit' });
  };

  return (
    <DashboardLayout>
      {/* Main Content: Messages Interface */}
      <main className="flex-grow flex flex-row overflow-hidden h-[calc(100dvh-125px)] md:h-[calc(100dvh-64px)] min-h-[420px] w-full bg-surface-container-lowest">
        
        {/* Conversation List (Sidebar) */}
        <section className={`w-full md:w-1/3 md:min-w-[340px] md:max-w-[400px] border-l border-border-light bg-surface-white flex-col h-full ${activeChat ? 'hidden md:flex' : 'flex'}`}>
          <div className="p-md border-b border-border-light shrink-0">
            <h1 className={`${H1} mb-sm`}>الرسائل</h1>
            <div className="relative group">
              <input 
                className="w-full min-h-12 bg-surface-white border border-border-light rounded-lg px-12 text-body-md focus:border-accent-yellow focus:ring-accent-yellow" 
                placeholder="البحث في المحادثات..." 
                type="search" 
                aria-label="البحث في المحادثات"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
              <Icon name="search" className="absolute right-4 top-3.5 text-tertiary group-focus-within:text-primary transition-colors" />
            </div>
          </div>
          
          <div className="flex-grow overflow-y-auto message-scrollbar">
            {loadingChats ? (
              <PageLoading className="py-xl" label="جاري تحميل المحادثات" />
            ) : chatsError && chats.length === 0 ? (
              <div className="p-md"><LoadError onRetry={() => { setLoadingChats(true); setAttempt(n => n + 1); }} /></div>
            ) : chats.length === 0 ? (
              <div className="flex flex-col items-center justify-center p-lg text-center h-full">
                <Icon name="forum" className="text-[40px] text-on-surface-variant mb-sm" />
                <h2 className={`${H2} mb-xs`}>لا توجد رسائل بعد</h2>
                <p className="text-body-md text-tertiary max-w-[250px]">تظهر هنا محادثاتك مع البائعين ومن يسأل عن إعلاناتك.</p>
              </div>
            ) : visibleChats.length === 0 ? (
              <p className="p-xl text-center text-body-md text-tertiary">لا توجد محادثات مطابقة.</p>
            ) : (
              visibleChats.map(chat => (
                <button
                  type="button"
                  key={chat.id}
                  aria-current={activeChat?.id === chat.id ? 'true' : undefined}
                  className={`block w-full text-start p-md border-b border-border-light ${
                    activeChat?.id === chat.id 
                      ? 'bg-primary-container/10 border-r-4 border-r-accent-yellow' 
                      : 'hover:bg-surface-container-low border-r-4 border-r-transparent'
                  }`}
                  onClick={() => setActiveChat(chat)}
                >
                  <div className="flex justify-between items-start mb-2">
                    <div className="flex items-center gap-sm">
                      <div className="w-12 h-12 rounded-full bg-surface-container-high overflow-hidden shrink-0 flex items-center justify-center text-primary font-bold border border-border-light">
                        {chat.other_user?.avatar_url ? (
                           <img alt="Avatar" className="w-full h-full object-cover" src={chat.other_user.avatar_url} />
                        ) : (
                           <span className="text-xl">{chat.other_user?.name?.charAt(0) || 'م'}</span>
                        )}
                      </div>
                      <div>
                        <h4 className="font-bold text-label-lg text-on-surface">{chat.other_user?.name || 'مستخدم'}</h4>
                        <div className="flex items-center gap-xs mt-1 text-[13px]">
                          <Icon name="directions_car" className="text-[14px] text-tertiary" />
                          <span className="text-tertiary truncate max-w-[160px] font-medium">{chat.listing_title}</span>
                        </div>
                      </div>
                    </div>
                    <div className="text-left shrink-0 flex flex-col items-end">
                      <span className="text-[13px] text-tertiary">{chat.latest_message ? formatTime(chat.latest_message.created_at) : ''}</span>
                      {chat.unread_count > 0 && (
                        <div className="w-6 h-6 bg-error text-white rounded-full flex items-center justify-center text-[13px] font-bold mt-2">
                          {chat.unread_count}
                        </div>
                      )}
                    </div>
                  </div>
                  <p className={`text-body-sm truncate mt-2 pl-4 ${chat.unread_count > 0 ? 'text-on-surface font-bold' : 'text-tertiary'}`}>
                    {chat.latest_message ? chat.latest_message.content : 'بدأت المحادثة'}
                  </p>
                </button>
              ))
            )}
          </div>
        </section>

        {/* Chat Window */}
        <section className={`flex-grow flex-col h-full bg-surface-container-lowest relative ${!activeChat ? 'hidden md:flex items-center justify-center' : 'flex'}`}>
          {!activeChat ? (
            <div className="text-center p-lg">
               <p className="text-body-lg text-on-surface-variant">اختر محادثة من القائمة لعرض رسائلها.</p>
            </div>
          ) : (
            <>
              {/* Chat Header */}
              <header className="px-md py-sm bg-surface-white border-b border-border-light flex justify-between items-center shrink-0">
                <div className="flex items-center gap-sm">
                  <button className="md:hidden w-11 h-11 -ms-2 flex items-center justify-center text-on-surface rounded-lg" aria-label="رجوع إلى المحادثات" onClick={() => setActiveChat(null)}>
                    <Icon name="arrow_forward" />
                  </button>
                  <div className="w-12 h-12 rounded-full bg-surface-container-high overflow-hidden shrink-0 flex items-center justify-center text-primary font-bold border border-border-light">
                     {activeChat.other_user?.avatar_url ? (
                        <img alt="Avatar" className="w-full h-full object-cover" src={activeChat.other_user.avatar_url} />
                     ) : (
                        <span className="text-lg">{activeChat.other_user?.name?.charAt(0) || 'م'}</span>
                     )}
                  </div>
                  <div>
                    <h2 className="font-bold text-body-lg text-on-surface">{activeChat.other_user?.name || 'مستخدم'}</h2>
                    <div className="flex items-center gap-1 mt-0.5">
                      <span className="text-[13px] text-tertiary">{activeChat.is_seller ? 'مهتم بإعلانك:' : 'بخصوص:'}</span>
                      {activeChat.listing_available ? (
                        <Link to={`/car/${activeChat.listing_id}`} className="text-[13px] font-bold text-primary truncate max-w-[180px] hover:underline">
                          {activeChat.listing_title}
                        </Link>
                      ) : (
                        <span className="text-[13px] font-bold text-tertiary truncate max-w-[180px]">{activeChat.listing_title}</span>
                      )}
                    </div>
                  </div>
                </div>
              </header>

              {/* Disclaimer Banner */}
              <div className="bg-primary-container/20 border-b border-primary/10 px-md py-sm flex items-center justify-center gap-xs shrink-0">
                <Icon name="security" className="text-primary text-[16px]" />
                <p className="text-[13px] leading-5 text-on-surface">افحص السيارة بنفسك قبل الدفع. كارنا لا تشارك في عملية البيع.</p>
              </div>

              {/* Messages Area */}
              <div className="flex-grow overflow-y-auto p-4 md:p-6 space-y-4 message-scrollbar flex flex-col z-10">
                {loadingMessages ? (
                  <div className="flex justify-center my-8"><Icon name="progress_activity" className="animate-spin text-primary text-3xl" /></div>
                ) : (
                  messages.map((msg, idx) => {
                    const isSent = msg.sender_id === user?.id;
                    const showAvatar = !isSent && (idx === messages.length - 1 || messages[idx + 1]?.sender_id === user?.id);
                    
                    return (
                      <div key={msg.id} className={`flex max-w-[85%] md:max-w-[70%] gap-2 ${isSent ? 'self-end flex-row-reverse' : 'self-start'}`}>
                        {!isSent && (
                          <div className="w-8 h-8 rounded-full overflow-hidden shrink-0 mt-auto opacity-80">
                            {showAvatar && (
                              activeChat.other_user?.avatar_url ? (
                                <img src={activeChat.other_user.avatar_url} alt="avatar" className="w-full h-full object-cover" />
                              ) : (
                                <div className="w-full h-full bg-surface-container flex items-center justify-center text-[10px] font-bold text-primary">
                                  {activeChat.other_user?.name?.charAt(0)}
                                </div>
                              )
                            )}
                          </div>
                        )}
                        <div className={`flex flex-col ${isSent ? 'items-end' : 'items-start'}`}>
                          <div className={`px-3.5 py-2.5 rounded-xl ${
                            isSent 
                              ? 'bg-primary-container text-on-primary-container rounded-br-sm' 
                              : 'bg-surface-white border border-border-light text-on-surface rounded-bl-sm'
                          }`}>
                            <p className="text-body-md whitespace-pre-wrap break-words leading-relaxed">{msg.content}</p>
                          </div>
                          <div className="flex items-center gap-1 mt-1 px-1 text-on-surface-variant">
                            <span className="text-[13px]">{formatTime(msg.created_at)}</span>
                            {isSent && (
                              <Icon name={msg.is_read ? 'done_all' : 'check'} className={`text-[14px] ${msg.is_read ? 'text-verification-blue' : ''}`} />
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })
                )}
                <div ref={messagesEndRef} />
              </div>

              {/* Message Input */}
              <footer className="p-sm md:p-md bg-surface-white border-t border-border-light shrink-0">
                {sendError && (
                  <p role="alert" className="max-w-4xl mx-auto mb-sm text-body-sm text-error">{sendError}</p>
                )}
                <div className="flex items-end gap-3 max-w-4xl mx-auto">
                  <div className="flex-grow relative bg-surface-white rounded-lg border border-border-light focus-within:border-accent-yellow focus-within:ring-1 focus-within:ring-accent-yellow">
                    <textarea 
                      className="w-full bg-transparent border-none py-3.5 px-4 text-body-md resize-none outline-none overflow-y-auto max-h-[120px] message-scrollbar" 
                      placeholder="اكتب رسالتك هنا..." 
                      aria-label="نص الرسالة"
                      maxLength={MESSAGE_MAX_LENGTH}
                      value={newMessage}
                      onChange={(e) => setNewMessage(e.target.value)}
                      onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); handleSendMessage(); } }}
                      rows={1}
                      style={{ minHeight: '52px' }}
                    ></textarea>
                  </div>
                  <button 
                    onClick={handleSendMessage} 
                    aria-label="إرسال"
                    disabled={!newMessage.trim()}
                    className="w-12 h-12 flex items-center justify-center bg-primary-container text-on-primary-container rounded-lg shrink-0 hover:opacity-90 disabled:opacity-50"
                  >
                    <Icon name="send" className="transform rtl:-scale-x-100" fill />
                  </button>
                </div>
              </footer>
            </>
          )}
        </section>
      </main>
    </DashboardLayout>
  );
}
