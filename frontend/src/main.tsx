import React, { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { createRoot } from 'react-dom/client';
import { io, type Socket } from 'socket.io-client';
import CallPanel from './CallPanel';
import './styles.css';

type Page = 'chat' | 'rooms' | 'members' | 'friends' | 'inbox' | 'profile' | 'terms' | 'privacy' | 'about';
type User = {
  id: string;
  name: string;
  room: string;
  userId?: number | null;
  account?: boolean;
  is_vip?: boolean;
  status?: string;
};
type ChatMessage = {
  from: string | null;
  name: string;
  text: string;
  time: number;
  mine: boolean;
  private?: boolean;
  room?: string;
  to?: string;
};
type Ack = { ok?: boolean; error?: string };
type Profile = { id: number; username: string; age: number | null; avatar?: string; status?: string; bio?: string; theme?: string; xp?: number };
type DiaryPost = { id: number; body: string; username: string; created_at: string; likes_count: number; liked_by_me: boolean };

const ROOM_NAMES = [
  'العامة', 'سوريا', 'لبنان', 'العراق', 'مصر', 'الخليج', 'المغرب العربي', 'السعودية', 'الأردن',
  'فلسطين', 'اليمن', 'الإمارات', 'الكويت', 'قطر', 'البحرين', 'عمان', 'السودان', 'الصومال',
  'موريتانيا', 'جيبوتي', 'جزر القمر', 'الجزائر', 'تونس', 'ليبيا', 'المغرب', 'القاهرة', 'الرياض',
  'جدة', 'بغداد', 'دمشق', 'بيروت', 'المغتربون', 'الموسيقى', 'الألعاب', 'التعارف',
];
const PAGE_INFO: Record<Page, { title: string; label: string; icon: string }> = {
  chat: { title: 'المحادثة', label: 'الدردشة', icon: '◌' },
  rooms: { title: 'مساحات الدردشة', label: 'الغرف', icon: '▦' },
  members: { title: 'أعضاء المجتمع', label: 'الأعضاء', icon: '◎' },
  friends: { title: 'الأصدقاء والمفضلة', label: 'الأصدقاء', icon: '♡' },
  inbox: { title: 'رسائلك الخاصة', label: 'الرسائل', icon: '✉' },
  profile: { title: 'حسابك', label: 'حسابي', icon: '◉' },
  terms: { title: 'شروط الاستخدام', label: 'الشروط', icon: '§' },
  privacy: { title: 'سياسة الخصوصية', label: 'الخصوصية', icon: '◇' },
  about: { title: 'عن لمة العرب', label: 'عن الموقع', icon: '✳' },
};
const NAV_ITEMS: Page[] = ['chat', 'rooms', 'members', 'friends', 'inbox', 'profile'];
const getToken = () => localStorage.getItem('loungeToken') || '';
const getPage = (): Page => {
  const key = location.hash.replace(/^#\/?/, '').split('/')[0] as Page;
  return key in PAGE_INFO ? key : 'chat';
};
async function api<T>(path: string, method = 'GET', body?: unknown): Promise<T> {
  const token = getToken();
  const response = await fetch(`/api/${path}`, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
    cache: 'no-store',
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || 'تعذر إكمال الطلب');
  return data as T;
}
function readMessageKey(peer: User | null, room: string) {
  return peer ? `p:${peer.id}` : `r:${room}`;
}

function App() {
  const [page, setPage] = useState<Page>(getPage);
  const [room, setRoom] = useState('العامة');
  const [peer, setPeer] = useState<User | null>(null);
  const [users, setUsers] = useState<User[]>([]);
  const [messages, setMessages] = useState<Record<string, ChatMessage[]>>({});
  const [status, setStatus] = useState('جارٍ الاتصال');
  const [connected, setConnected] = useState(false);
  const [joined, setJoined] = useState(false);
  const [identity, setIdentity] = useState('');
  const [profile, setProfile] = useState<Profile | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [loading, setLoading] = useState(false);
  const [favoriteRooms, setFavoriteRooms] = useState<string[]>([]);
  const [friendRows, setFriendRows] = useState<Array<{ id: number; status: string; incoming: boolean; user_id: number; username: string; online: boolean }>>([]);
  const [authMode, setAuthMode] = useState<'guest' | 'login' | 'register'>('guest');
  const [emailMode, setEmailMode] = useState(false);
  const [emailSent, setEmailSent] = useState(false);
  const [messageText, setMessageText] = useState('');
  const [emojiPickerOpen, setEmojiPickerOpen] = useState(false);
  const [roomSearch, setRoomSearch] = useState('');
  const [memberSearch, setMemberSearch] = useState('');
  const [theme, setTheme] = useState(() => {
    const savedTheme = localStorage.getItem('look');
    return !savedTheme || savedTheme === 'gold' ? 'messenger' : savedTheme;
  });
  const [xp, setXp] = useState(0);
  const [activeSocket, setActiveSocket] = useState<Socket | null>(null);
  const socketRef = useRef<Socket | null>(null);
  const identityRef = useRef('');
  const roomRef = useRef(room);
  const peerRef = useRef<User | null>(null);
  const joinedRef = useRef(false);
  const messageEnd = useRef<HTMLDivElement>(null);

  roomRef.current = room;
  peerRef.current = peer;

  const navigate = useCallback((next: Page) => {
    if (getPage() !== next) location.hash = `/${next}`;
    setPage(next);
  }, []);

  const join = useCallback((name: string) => {
    identityRef.current = name;
    setIdentity(name);
    const socket = socketRef.current;
    if (!socket?.connected) {
      setNotice('جارٍ الاتصال بالخادم؛ سيتم دخولك تلقائياً');
      return;
    }
    socket.timeout(10000).emit('join', { name, adult: true, consent: true }, (timeout: Error | null, result: Ack) => {
      if (timeout || !result?.ok) {
        setError(result?.error || 'تعذر الانضمام؛ تحقق من الاسم والاتصال');
        return;
      }
      joinedRef.current = true;
      setJoined(true);
      setNotice('');
      socket.emit('room', roomRef.current);
      navigate('chat');
    });
  }, [navigate]);

  useEffect(() => {
    let active = true;
    const boot = async () => {
      const token = getToken();
      if (token) {
        try {
          const member = await api<Profile>('me');
          if (!active) return;
          setProfile(member);
          identityRef.current = member.username;
          setIdentity(member.username);
          setXp(member.xp || 0);
        } catch {
          localStorage.removeItem('loungeToken');
          localStorage.removeItem('loungeNick');
        }
      } else {
        const guestName = localStorage.getItem('loungeNick') || '';
        setIdentity(guestName);
        if (guestName && localStorage.getItem('guestProfile') && localStorage.getItem('loungeConsent') === 'yes') {
          identityRef.current = guestName;
        }
      }
      const socket = io({ autoConnect: false, auth: { token: getToken() } });
      socketRef.current = socket;
      setActiveSocket(socket);
      if (!getToken()) setXp(Number(localStorage.getItem('xp') || 0));
      socket.on('connect', () => {
        setConnected(true);
        setStatus('متصل');
        const name = identityRef.current;
        if (name) {
          socket.timeout(10000).emit('join', { name, adult: true, consent: true }, (timeout: Error | null, result: Ack) => {
            if (timeout || !result?.ok) {
              setStatus(result?.error || 'تعذر استعادة الجلسة');
              return;
            }
            joinedRef.current = true;
            setJoined(true);
            socket.emit('room', roomRef.current);
          });
        }
      });
      socket.on('connect_error', () => setStatus('تعذر الاتصال؛ تحقق من الشبكة'));
      socket.on('disconnect', () => {
        joinedRef.current = false;
        setJoined(false);
        setConnected(false);
        setStatus('انقطع الاتصال؛ جارٍ إعادة المحاولة');
      });
      socket.on('roster', (items: User[]) => setUsers(items));
      socket.on('roomHistory', (items: Array<Omit<ChatMessage, 'mine'>>, target?: string) => {
        if (!Array.isArray(items)) return;
        const historyRoom = target || items[0]?.room || roomRef.current;
        setMessages(current => ({ ...current, [`r:${historyRoom}`]: items.map(item => ({ ...item, mine: item.from === socket.id })) }));
      });
      socket.on('message', (item: Omit<ChatMessage, 'mine'> & { to?: string; room?: string }) => {
        const mine = item.from === socket.id;
        if (mine && !getToken()) {
          setXp(current => {
            const next = current + 1;
            localStorage.setItem('xp', String(next));
            return next;
          });
        }
        const key = item.private ? `p:${mine ? item.to : item.from}` : `r:${item.room || roomRef.current}`;
        setMessages(current => {
          const items = current[key] || [];
          if (items.some(message => message.from === item.from && message.time === item.time && message.text === item.text)) return current;
          return { ...current, [key]: [...items, { ...item, mine }].slice(-150) };
        });
      });
      socket.on('typing', (item: { name: string; room: string }) => {
        if (item.room === roomRef.current) {
          setNotice(`${item.name} يكتب الآن…`);
          window.setTimeout(() => setNotice(value => value === `${item.name} يكتب الآن…` ? '' : value), 2200);
        }
      });
      socket.on('xp', (item: { xp: number }) => setXp(item.xp));
      socket.on('chatError', (message: string) => setError(message));
      socket.connect();
    };
    void boot();
    if ('serviceWorker' in navigator && window.isSecureContext) {
      void navigator.serviceWorker.register('/sw.js').catch(reason => {
        console.warn('Service worker registration failed', reason);
      });
    }
    return () => {
      active = false;
      socketRef.current?.disconnect();
      socketRef.current = null;
    };
  }, []);

  useEffect(() => {
    const onHash = () => setPage(getPage());
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);
  useEffect(() => {
    document.title = `${PAGE_INFO[page].title} — لمة العرب`;
  }, [page]);
  useEffect(() => {
    document.body.dataset.theme = theme;
    localStorage.setItem('look', theme);
  }, [theme]);
  useEffect(() => {
    messageEnd.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages, page]);
  useEffect(() => {
    if (!getToken() || !['friends', 'profile'].includes(page)) return;
    void api<string[]>('favorites').then(setFavoriteRooms).catch(() => setFavoriteRooms([]));
    void api<typeof friendRows>('friends').then(setFriendRows).catch(() => setFriendRows([]));
  }, [page, profile]);

  const currentMessages = messages[readMessageKey(peer, room)] || [];
  const onlinePeople = useMemo(() => users.filter(user => user.id !== socketRef.current?.id), [users]);
  const roomPeople = onlinePeople.filter(user => user.room === room);
  const pageTitle = peer ? `محادثة ${peer.name}` : page === 'chat' ? room : PAGE_INFO[page].title;

  const chooseRoom = (nextRoom: string) => {
    setRoom(nextRoom);
    roomRef.current = nextRoom;
    peerRef.current = null;
    setPeer(null);
    if (joinedRef.current) socketRef.current?.emit('room', nextRoom);
    navigate('chat');
  };
  const choosePeer = (user: User) => {
    peerRef.current = user;
    setPeer(user);
    navigate('chat');
  };

  const sendMessage = (event: FormEvent) => {
    event.preventDefault();
    const text = messageText.trim();
    if (!text || !joinedRef.current || !socketRef.current?.connected) return;
    socketRef.current.emit('message', { text, to: peer?.id });
    setMessageText('');
  };

  const submitAuth = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError('');
    setLoading(true);
    const data = new FormData(event.currentTarget);
    const name = String(data.get('username') || '').trim();
    const password = String(data.get('password') || '');
    const age = Number(data.get('age'));
    const consent = data.get('consent') === 'on';
    try {
      if (!consent) throw new Error('أكد بلوغ 18 سنة والموافقة على الشروط');
      if (!Number.isInteger(age) || age < 18 || age > 100) throw new Error('حدد عمرك (18 سنة فأكثر)');
      if (authMode === 'guest') {
        if (name.length < 2) throw new Error('اكتب اسماً من حرفين على الأقل');
        localStorage.setItem('loungeNick', name);
        localStorage.setItem('guestProfile', JSON.stringify({ age, gender: data.get('gender') || '' }));
        localStorage.setItem('loungeConsent', 'yes');
        join(name);
      } else if (emailMode && authMode === 'register') {
        if (!emailSent) throw new Error('أرسل رمز التأكيد إلى بريدك أولاً');
        const result = await api<{ token: string; user: Profile }>('auth/email/register', 'POST', {
          username: name, password, age, email: data.get('email'), code: data.get('code'), adult: true, consent: true,
        });
        localStorage.setItem('loungeToken', result.token);
        localStorage.setItem('loungeNick', result.user.username);
        localStorage.setItem('loungeConsent', 'yes');
        location.reload();
      } else {
        if (!name || password.length < (authMode === 'register' ? 8 : 1)) {
          throw new Error(authMode === 'register' ? 'أدخل الاسم وكلمة مرور من 8 أحرف' : 'أدخل الاسم وكلمة المرور');
        }
        const result = await api<{ token: string; user: Profile }>(`auth/${authMode}`, 'POST', {
          username: name, password, age: Number.isInteger(age) && age > 0 ? age : undefined, adult: true, consent: true,
        });
        localStorage.setItem('loungeToken', result.token);
        localStorage.setItem('loungeNick', result.user.username);
        localStorage.setItem('loungeConsent', 'yes');
        location.reload();
      }
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'تعذر تسجيل الدخول');
    } finally {
      setLoading(false);
    }
  };

  const sendVerificationCode = async (form: HTMLFormElement) => {
    const data = new FormData(form);
    const email = String(data.get('email') || '').trim();
    if (!email) {
      setError('أدخل البريد الإلكتروني');
      return;
    }
    setLoading(true);
    try {
      await api('auth/email/send', 'POST', { email });
      setEmailSent(true);
      setError('');
      setNotice('تم إرسال الرمز؛ تحقق من بريدك');
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'تعذر إرسال الرمز');
    } finally {
      setLoading(false);
    }
  };

  const logout = () => {
    localStorage.removeItem('loungeToken');
    localStorage.removeItem('loungeNick');
    localStorage.removeItem('loungeConsent');
    localStorage.removeItem('guestProfile');
    location.reload();
  };

  const toggleFavorite = async (favorite: string) => {
    const enabled = !favoriteRooms.includes(favorite);
    try {
      await api('favorites', 'PUT', { room: favorite, enabled });
      setFavoriteRooms(current => enabled ? [...current, favorite] : current.filter(item => item !== favorite));
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'تعذر حفظ المفضلة');
    }
  };

  const addFriend = async (userId: number) => {
    try {
      await api(`friends/${userId}`, 'POST', {});
      setNotice('تم إرسال طلب الصداقة');
      const rows = await api<typeof friendRows>('friends');
      setFriendRows(rows);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'تعذر إرسال الطلب');
    }
  };

  const acceptFriend = async (userId: number) => {
    try {
      await api(`friends/${userId}/accept`, 'POST', {});
      setFriendRows(await api<typeof friendRows>('friends'));
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'تعذر قبول الطلب');
    }
  };

  const reportUser = async (user: User) => {
    const reason = window.prompt(`سبب الإبلاغ عن ${user.name}`);
    if (!reason?.trim()) return;
    try {
      await api('reports', 'POST', { target: user.name, reason });
      setNotice('تم إرسال البلاغ للمراجعة');
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'تعذر إرسال البلاغ');
    }
  };

  const blockUser = async (user: User) => {
    if (!user.userId) return;
    try {
      await api(`blocks/${user.userId}`, 'POST', {});
      setNotice(`تم حظر ${user.name}`);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'تعذر حظر العضو');
    }
  };

  if (['terms', 'privacy', 'about'].includes(page)) {
    return (
      <LegalPage page={page} onBack={() => navigate(joined ? 'chat' : 'about')} onEnter={() => navigate('chat')} />
    );
  }

  if (!joined) {
    return (
      <EntryPage
        mode={authMode}
        setMode={mode => { setAuthMode(mode); setError(''); setEmailMode(false); setEmailSent(false); }}
        emailMode={emailMode}
        setEmailMode={setEmailMode}
        submitAuth={submitAuth}
        sendCode={sendVerificationCode}
        error={error}
        notice={notice}
        loading={loading}
        connected={connected}
        onLegal={navigate}
      />
    );
  }

  const filteredRooms = ROOM_NAMES.filter(name => name.includes(roomSearch.trim()));
  const filteredPeople = (page === 'inbox' ? users.filter(user => user.id !== socketRef.current?.id) : onlinePeople)
    .filter(user => user.name.includes(memberSearch.trim()) && (page !== 'members' || user.room === room));

  return (
    <div className="app-shell">
      <header className="topbar">
        <a className="brand" href="#/chat" onClick={event => { event.preventDefault(); navigate('chat'); }}>
          <span className="brand-mark">ل</span><span>لَمّة <b>العرب</b></span>
        </a>
        <div className="topbar-status"><span className={`status-dot ${connected ? 'online' : ''}`} />{status}</div>
        <button className="user-chip" onClick={() => navigate('profile')}>
          <span className="avatar">{identity.slice(0, 1) || 'ض'}</span>
          <span>{identity}</span>
          <small>{profile ? 'عضو' : 'ضيف'}</small>
        </button>
      </header>

      <div className={`workspace page-${page}`}>
        <aside className="sidebar">
          <div className="sidebar-intro"><span className="eyebrow">{page === 'inbox' ? 'محادثاتك' : page === 'friends' ? 'دائرة المقربين' : 'مساحات عربية'}</span><h1>{page === 'inbox' ? 'الخاص' : page === 'friends' ? 'الأصدقاء' : `أهلاً بك، ${identity}`}</h1><p>{page === 'inbox' ? 'اختر محادثة خاصة واستمر من حيث توقفت.' : page === 'friends' ? 'طلباتك وأصدقاؤك والغرف المفضلة.' : 'اختر مجلساً وابدأ الحديث.'}</p></div>
          {page === 'inbox' ? (
            <button className="section-link" onClick={() => navigate('members')}><span>＋</span> محادثة جديدة <small>{onlinePeople.length}</small></button>
          ) : page === 'friends' ? (
            <button className="section-link" onClick={() => navigate('members')}><span>♡</span> اكتشف أعضاء <small>{onlinePeople.length}</small></button>
          ) : (
            <button className="section-link" onClick={() => navigate('rooms')}><span>▦</span> استكشف الغرف <small>35</small></button>
          )}
          <div className="sidebar-heading"><span>{page === 'inbox' ? 'المحادثات النشطة' : page === 'friends' ? 'الغرف المفضلة' : 'المجالس النشطة'}</span><button onClick={() => navigate(page === 'inbox' ? 'members' : page === 'friends' ? 'rooms' : 'rooms')}>{page === 'inbox' ? 'جديد' : 'الكل'}</button></div>
          <div className="side-rooms">
            {page === 'inbox' ? (
              onlinePeople.slice(0, 9).map(user => (
                <button key={user.id} className={peer?.id === user.id ? 'selected' : ''} onClick={() => choosePeer(user)}>
                  <span className="room-symbol"><b>{user.name.slice(0, 1)}</b></span>
                  <span>{user.name}</span><small>●</small>
                </button>
              ))
            ) : page === 'friends' ? (
              favoriteRooms.slice(0, 9).map(name => (
                <button key={name} className={name === room ? 'selected' : ''} onClick={() => chooseRoom(name)}>
                  <span className="room-symbol">★</span><span>{name}</span><small>{users.filter(user => user.room === name).length}</small>
                </button>
              ))
            ) : (
              ROOM_NAMES.slice(0, 7).map(name => (
                <button key={name} className={name === room && !peer ? 'selected' : ''} onClick={() => chooseRoom(name)}>
                  <span className="room-symbol">{name === 'الموسيقى' ? '♫' : name === 'الألعاب' ? '⌘' : '✳'}</span>
                  <span>{name}</span><small>{users.filter(user => user.room === name).length}</small>
                </button>
              ))
            )}
          </div>
          <div className="sidebar-bottom">
            <button onClick={() => navigate('terms')}>شروط الاستخدام</button><button onClick={() => navigate('privacy')}>الخصوصية</button>
          </div>
        </aside>

        <main className="main-panel">
          <div className="page-heading">
            <div><span className="eyebrow">{page === 'chat' ? (peer ? 'محادثة خاصة' : 'مجلس مفتوح') : 'لمة العرب'}</span><h2>{pageTitle}</h2></div>
            <div className="heading-actions">
              <span className="online-count"><i />{page === 'chat' ? (peer ? (users.some(user => user.id === peer.id) ? 'متصل الآن' : 'غير متصل') : `${users.filter(user => user.room === room).length} متصل`) : `${onlinePeople.length} عضو متصل`}</span>
              {page === 'chat' && !peer && <button className="icon-button" title="إضافة للمفضلة" onClick={() => profile ? void toggleFavorite(room) : setNotice('سجّل الدخول لحفظ الغرف المفضلة')}>{favoriteRooms.includes(room) ? '★' : '☆'}</button>}
              {peer && <button className="icon-button" onClick={() => { setPeer(null); peerRef.current = null; navigate('inbox'); }}>←</button>}
            </div>
          </div>

          {page === 'chat' && (
            <section className="chat-view">
              <div className="messages" aria-live="polite">
                {!currentMessages.length && <div className="empty-chat"><span>✳</span><h3>{peer ? 'ابدأ محادثة خاصة' : 'المجلس بانتظارك'}</h3><p>ابدأ الحديث بكلمة طيبة.</p></div>}
                {currentMessages.map((item, index) => <MessageBubble key={`${item.time}-${index}`} message={item} />)}
                <div ref={messageEnd} />
              </div>
              {notice && <p className="inline-notice">{notice}</p>}
              {error && <p className="inline-error" role="alert">{error}<button onClick={() => setError('')}>إغلاق</button></p>}
              {emojiPickerOpen && <div className="quick-emoji" aria-label="رموز تعبيرية">{Array.from('😀😂😍🥰😎😭🔥💜❤️🌹👑🎉✨👍👋').map(emoji => <button type="button" key={emoji} onClick={() => setMessageText(value => value + emoji)}>{emoji}</button>)}</div>}
              <form className="composer" onSubmit={sendMessage}>
                {peer && <MediaButton peer={peer} connected={connected} socket={socketRef.current} />}
                <button type="button" className="icon-button emoji-toggle" title="رموز تعبيرية" onClick={() => setEmojiPickerOpen(open => !open)}>☺</button>
                <input value={messageText} onChange={event => setMessageText(event.target.value)} onKeyDown={event => {
                  if (event.key === 'Enter' && !event.shiftKey) {
                    event.preventDefault();
                    event.currentTarget.form?.requestSubmit();
                  }
                  if (!peer && joinedRef.current && event.currentTarget.value.length === 0) socketRef.current?.emit('typing');
                }} placeholder={peer ? `راسل ${peer.name}...` : 'اكتب رسالة للمجلس...'} maxLength={1000} aria-label="نص الرسالة" />
                <button className="send-button" disabled={!messageText.trim() || !connected} aria-label="إرسال الرسالة">↑</button>
              </form>
            </section>
          )}

          {page === 'rooms' && (
            <section className="directory-page">
              <div className="directory-toolbar"><p>اختر مساحة تناسب اهتمامك.</p><input value={roomSearch} onChange={event => setRoomSearch(event.target.value)} placeholder="ابحث عن مجلس" /></div>
              <div className="room-grid">{filteredRooms.map((name, index) => (
                <button key={name} className="room-card" onClick={() => chooseRoom(name)}>
                  <span className={`room-art art-${index % 5}`}>{['✳', '◈', '☾', '⌘', '♫'][index % 5]}</span>
                  <span><b>{name}</b><small>{users.filter(user => user.room === name).length} متصل الآن</small></span><span className="card-arrow">←</span>
                </button>
              ))}</div>
            </section>
          )}

          {(page === 'members' || page === 'inbox') && (
            <section className="directory-page">
              <div className="directory-toolbar"><p>{page === 'inbox' ? 'تابع المحادثات الخاصة مع الأعضاء المتصلين.' : `أعضاء ${room} الموجودون الآن.`}</p><input value={memberSearch} onChange={event => setMemberSearch(event.target.value)} placeholder="ابحث عن عضو" /></div>
              {page === 'inbox' ? (
                <div className="private-layout">
                  <div className="private-thread-list">
                    {filteredPeople.map(user => (
                      <button key={user.id} className={peer?.id === user.id ? 'active' : ''} onClick={() => choosePeer(user)}>
                        <span className="avatar">{user.name.slice(0, 1)}</span>
                        <span><b>{user.name}</b><small>{user.status || 'محادثة خاصة متاحة'}</small></span>
                        <i />
                      </button>
                    ))}
                    {!filteredPeople.length && <div className="empty-state">لا توجد محادثات خاصة حالياً.</div>}
                  </div>
                  <div className="private-thread-preview">
                    {peer ? <><span className="avatar large">{peer.name.slice(0, 1)}</span><h3>{peer.name}</h3><p>{users.some(user => user.id === peer.id) ? 'متصل الآن' : 'غير متصل حالياً'}</p><button className="primary-button" onClick={() => navigate('chat')}>فتح المحادثة</button></> : <><span className="preview-orb">✉</span><h3>اختر محادثة</h3><p>ستظهر المحادثة المحددة هنا مع أزرار المكالمة والمرفقات.</p></>}
                  </div>
                </div>
              ) : (
                <PeopleList users={filteredPeople} onSelect={choosePeer} onAdd={profile ? addFriend : undefined} onReport={reportUser} onBlock={profile ? blockUser : undefined} />
              )}
              {page === 'members' && !filteredPeople.length && <div className="empty-state">لا يوجد أعضاء مطابقون حالياً.</div>}
            </section>
          )}

          {page === 'friends' && (
            <section className="friends-layout">
              <div className="friends-column">
                <div className="friends-column-head"><span>الأصدقاء والطلبات</span><button className="subtle-button" onClick={() => navigate('members')}>إضافة صديق</button></div>
                {friendRows.length ? friendRows.map(row => (
                  <div className="friend-row card-row" key={row.id}>
                    <span className="avatar">{row.username.slice(0, 1)}<i className={row.online ? 'online' : ''} /></span>
                    <span><b>{row.username}</b><small>{row.online ? 'متصل الآن' : row.status === 'pending' ? 'بانتظار القبول' : 'غير متصل'}</small></span>
                    {row.status === 'pending' && row.incoming ? <button className="subtle-button" onClick={() => void acceptFriend(row.user_id)}>قبول</button> : <button className="icon-button" title="عرض الملف" onClick={() => navigate('profile')}>›</button>}
                  </div>
                )) : <div className="empty-state">لا توجد طلبات أو أصدقاء بعد.</div>}
              </div>
              <aside className="favorites-column">
                <div className="friends-column-head"><span>الغرف المفضلة</span><button onClick={() => navigate('rooms')}>عرض الكل</button></div>
                {favoriteRooms.length ? favoriteRooms.map(name => (
                  <button className="favorite-room-row" key={name} onClick={() => chooseRoom(name)}>
                    <span className="room-symbol">★</span><span><b>{name}</b><small>{users.filter(user => user.room === name).length} متصل</small></span><span>‹</span>
                  </button>
                )) : <div className="favorites-empty"><span>☆</span><p>أضف الغرف إلى المفضلة لتظهر هنا.</p><button className="subtle-button" onClick={() => navigate('rooms')}>استكشف الغرف</button></div>}
              </aside>
            </section>
          )}

          {page === 'profile' && (
            <ProfilePage profile={profile} xp={xp} theme={theme} setTheme={setTheme} onLogout={logout} onProfile={setProfile} />
          )}

          {error && page !== 'chat' && <p className="inline-error" role="alert">{error}<button onClick={() => setError('')}>إغلاق</button></p>}
        </main>

        <aside className="right-rail">
          <div className="rail-card welcome-card"><span className="orb">✳</span><span className="eyebrow">مجتمع يجمعنا</span><h2>مساحتك العربية</h2><p>تعارف، حديث، ولحظات جميلة بين المجالس.</p><button onClick={() => navigate('about')}>اكتشف لمة العرب <span>←</span></button></div>
          <div className="rail-card"><div className="rail-title"><h3>في المجلس</h3><button onClick={() => navigate('members')}>عرض</button></div>{roomPeople.slice(0, 5).map(user => <button className="mini-person" key={user.id} onClick={() => choosePeer(user)}><span className="avatar">{user.name.slice(0, 1)}</span><span><b>{user.name}</b><small>{user.is_vip ? 'عضو مميز' : 'متاح للدردشة'}</small></span><i /> </button>)}{!roomPeople.length && <p className="quiet">ستظهر هنا قائمة المتصلين.</p>}</div>
          <div className="rail-footer"><button onClick={() => navigate('terms')}>الشروط</button><button onClick={() => navigate('privacy')}>الخصوصية</button><span>© لمة العرب</span></div>
        </aside>
      </div>

      <CallPanel peer={page === 'chat' ? peer : null} socket={activeSocket} />
      <nav className="bottom-nav" aria-label="التنقل الرئيسي">
        {NAV_ITEMS.map(item => <button key={item} className={page === item ? 'active' : ''} onClick={() => navigate(item)}><span>{PAGE_INFO[item].icon}</span>{PAGE_INFO[item].label}</button>)}
      </nav>
    </div>
  );
}

function EntryPage(props: {
  mode: 'guest' | 'login' | 'register';
  setMode: (mode: 'guest' | 'login' | 'register') => void;
  emailMode: boolean;
  setEmailMode: (value: boolean) => void;
  submitAuth: (event: FormEvent<HTMLFormElement>) => void;
  sendCode: (form: HTMLFormElement) => void;
  error: string;
  notice: string;
  loading: boolean;
  connected: boolean;
  onLegal: (page: Page) => void;
}) {
  return (
    <main className="entry-screen">
      <header className="entry-top"><a className="brand" href="#/about"><span className="brand-mark">ل</span><span>لَمّة <b>العرب</b></span></a><span className="topbar-status"><i className={`status-dot ${props.connected ? 'online' : ''}`} />{props.connected ? 'الخدمة متصلة' : 'جارٍ الاتصال'}</span></header>
      <div className="entry-layout">
        <section className="entry-story"><span className="eyebrow">مجالس عربية • تواصل إنساني</span><h1>مكانك بين<br /><em>أهلك.</em></h1><p>مساحات حية للحديث والتعارف، صُممت لتجمع الأصوات العربية في مكان واحد.</p><div className="entry-pills"><span>٣٥ مجلساً</span><span>مجتمع للبالغين</span><span>خصوصية واحترام</span></div><div className="entry-decoration"><span>✳</span><span>☾</span><span>◈</span></div></section>
        <section className="auth-card">
          <div className="auth-tabs">
            <button className={props.mode === 'guest' ? 'active' : ''} onClick={() => props.setMode('guest')}>ضيف</button>
            <button className={props.mode === 'login' ? 'active' : ''} onClick={() => props.setMode('login')}>دخول الأعضاء</button>
            <button className={props.mode === 'register' ? 'active' : ''} onClick={() => props.setMode('register')}>حساب جديد</button>
          </div>
          <h2>{props.mode === 'guest' ? 'ابدأ كضيف' : props.mode === 'login' ? 'مرحباً بعودتك' : 'أنشئ حسابك'}</h2>
          <p className="auth-caption">{props.mode === 'guest' ? 'اختر اسماً ومجلساً للانضمام.' : 'بياناتك تبقى خاصة وآمنة.'}</p>
          <form onSubmit={props.submitAuth}>
            <label>الاسم
              <input name="username" defaultValue={localStorage.getItem('loungeNick') || ''} placeholder="اسمك في المجالس" autoComplete="username" maxLength={24} required />
            </label>
            {props.mode !== 'guest' && <label>كلمة المرور
              <input name="password" type="password" placeholder="٨ أحرف على الأقل" autoComplete={props.mode === 'login' ? 'current-password' : 'new-password'} minLength={props.mode === 'register' ? 8 : undefined} required />
            </label>}
            <label>العمر
              <select name="age" defaultValue="" required><option value="" disabled>اختر العمر</option>{Array.from({ length: 83 }, (_, index) => index + 18).map(age => <option key={age} value={age}>{age}</option>)}</select>
            </label>
            {props.mode === 'guest' && <label>الجنس <select name="gender" defaultValue=""><option value="">أفضل عدم الإفصاح</option><option>ذكر</option><option>أنثى</option></select></label>}
            {props.emailMode && props.mode === 'register' && <>
              <label>البريد الإلكتروني<input type="email" name="email" autoComplete="email" placeholder="name@example.com" required /></label>
              <div className="verify-row"><label>رمز التحقق<input name="code" inputMode="numeric" maxLength={6} placeholder="٦ أرقام" /></label><button type="button" className="subtle-button" disabled={props.loading} onClick={event => {
                const form = event.currentTarget.form;
                if (form) props.sendCode(form);
              }}>إرسال الرمز</button></div>
            </>}
            <label className="consent"><input type="checkbox" name="consent" required /> أقر بأن عمري 18 سنة فأكثر وأوافق على <button type="button" onClick={() => props.onLegal('terms')}>الشروط</button> و<button type="button" onClick={() => props.onLegal('privacy')}>الخصوصية</button>.</label>
            {props.error && <p className="auth-error" role="alert">{props.error}</p>}
            {props.notice && <p className="auth-notice" role="status">{props.notice}</p>}
            <button className="primary-button" disabled={props.loading}>{props.loading ? 'جارٍ المعالجة…' : props.mode === 'guest' ? 'ادخل إلى المجالس' : props.mode === 'login' ? 'تسجيل الدخول' : 'إنشاء الحساب'}</button>
          </form>
          {props.mode === 'register' && <button className="text-button" onClick={() => props.setEmailMode(!props.emailMode)}>{props.emailMode ? 'التسجيل بكلمة المرور فقط' : 'التسجيل بالبريد الإلكتروني'}</button>}
          <p className="entry-foot">بدخولك، توافق على معاملة الجميع باحترام.</p>
        </section>
      </div>
      <footer className="entry-footer"><button onClick={() => props.onLegal('terms')}>الشروط</button><button onClick={() => props.onLegal('privacy')}>الخصوصية</button><button onClick={() => props.onLegal('about')}>عن الموقع</button><span>لَمّة العرب ©</span></footer>
    </main>
  );
}

function PeopleList({ users, onSelect, onAdd, onReport, onBlock }: {
  users: User[];
  onSelect: (user: User) => void;
  onAdd?: (id: number) => void;
  onReport?: (user: User) => void;
  onBlock?: (user: User) => void;
}) {
  return <div className="people-grid">{users.map(user => <article className="person-card" key={user.id}>
    <span className="avatar large">{user.name.slice(0, 1)}</span><span className="person-presence"><i /> متصل</span>
    <h3>{user.name}{user.is_vip && <small className="vip-tag">مميز</small>}</h3><p>{user.status || `في ${user.room}`}</p>
    <div><button className="primary-button small" onClick={() => onSelect(user)}>محادثة خاصة</button>{onAdd && user.userId && <button className="icon-button" aria-label="إضافة صديق" onClick={() => onAdd(user.userId!)}>＋</button>}</div>
    {(onReport || onBlock) && <div className="person-moderation">{onReport && <button onClick={() => onReport(user)}>إبلاغ</button>}{onBlock && user.userId && <button onClick={() => onBlock(user)}>حظر</button>}</div>}
  </article>)}</div>;
}

function ProfilePage({ profile, xp, theme, setTheme, onLogout, onProfile }: {
  profile: Profile | null;
  xp: number;
  theme: string;
  setTheme: (value: string) => void;
  onLogout: () => void;
  onProfile: (profile: Profile) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [diary, setDiary] = useState<DiaryPost[]>([]);
  const [draft, setDraft] = useState('');
  const [avatarBusy, setAvatarBusy] = useState(false);
  const [musicUrl, setMusicUrl] = useState('');
  const [musicName, setMusicName] = useState('');
  const musicInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!profile) return;
    void api<DiaryPost[]>('diary').then(setDiary).catch(reason => setMessage(reason.message));
  }, [profile]);
  useEffect(() => () => { if (musicUrl) URL.revokeObjectURL(musicUrl); }, [musicUrl]);

  const saveProfile = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setBusy(true);
    const form = new FormData(event.currentTarget);
    try {
      await api('me', 'PATCH', { status: form.get('status'), bio: form.get('bio'), age: Number(form.get('age')) });
      const member = await api<Profile>('me');
      onProfile(member);
      setMessage('تم حفظ التغييرات');
    } catch (reason) {
      setMessage(reason instanceof Error ? reason.message : 'تعذر الحفظ');
    } finally {
      setBusy(false);
    }
  };

  const uploadAvatar = async (file?: File) => {
    if (!file || !profile) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 8 * 1024 * 1024) {
      setMessage('اختر صورة JPG أو PNG أو WEBP أصغر من 8 ميغابايت');
      return;
    }
    setAvatarBusy(true);
    try {
      const source = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onerror = () => reject(new Error('تعذرت قراءة الصورة'));
        reader.onload = () => resolve(String(reader.result));
        reader.readAsDataURL(file);
      });
      const image = await new Promise<HTMLImageElement>((resolve, reject) => {
        const item = new Image();
        item.onload = () => resolve(item);
        item.onerror = () => reject(new Error('ملف الصورة غير صالح'));
        item.src = source;
      });
      const scale = Math.min(1, 512 / Math.max(image.width, image.height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(image.width * scale));
      canvas.height = Math.max(1, Math.round(image.height * scale));
      const context = canvas.getContext('2d');
      if (!context) throw new Error('تعذر تجهيز الصورة');
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      const avatar = canvas.toDataURL('image/jpeg', .78);
      if (avatar.length > 850000) throw new Error('الصورة الناتجة كبيرة؛ اختر صورة أصغر');
      await api('me/avatar', 'PATCH', { avatar });
      onProfile({ ...profile, avatar });
      setMessage('تم تحديث الصورة الشخصية');
    } catch (reason) {
      setMessage(reason instanceof Error ? reason.message : 'تعذر تحديث الصورة');
    } finally {
      setAvatarBusy(false);
    }
  };

  const publishDiary = async (event: FormEvent) => {
    event.preventDefault();
    if (!draft.trim()) return;
    try {
      await api('diary', 'POST', { body: draft.trim() });
      setDraft('');
      setDiary(await api<DiaryPost[]>('diary'));
    } catch (reason) {
      setMessage(reason instanceof Error ? reason.message : 'تعذر نشر اليومية');
    }
  };

  const likePost = async (post: DiaryPost) => {
    try {
      const result = await api<{ liked: boolean; likes_count: number }>(`diary/${post.id}/like`, 'POST', {});
      setDiary(posts => posts.map(item => item.id === post.id ? { ...item, liked_by_me: result.liked, likes_count: result.likes_count } : item));
    } catch (reason) {
      setMessage(reason instanceof Error ? reason.message : 'تعذر التفاعل مع اليومية');
    }
  };

  return <section className="profile-page">
    <div className="profile-hero">{profile?.avatar ? <img className="avatar profile-avatar" src={profile.avatar} alt="" /> : <span className="avatar profile-avatar">{profile?.username.slice(0, 1) || 'ض'}</span>}<div><span className="eyebrow">{profile ? 'عضو مسجل' : 'ضيف'}</span><h2>{profile?.username || localStorage.getItem('loungeNick') || 'ضيف'}</h2><p>المستوى {1 + Math.floor(xp / 10)} · {xp % 10}/10 XP</p></div></div>
    <div className="profile-columns">
      <form className="settings-card" onSubmit={saveProfile}><h3>ملفك الشخصي</h3>
        <label className="avatar-picker">{avatarBusy ? 'جارٍ تحديث الصورة…' : 'تغيير الصورة الشخصية'}<input type="file" accept="image/jpeg,image/png,image/webp" disabled={!profile || avatarBusy} onChange={event => void uploadAvatar(event.target.files?.[0])} /></label>
        <label>حالتك<input name="status" defaultValue={profile?.status || ''} maxLength={80} placeholder="متاح للدردشة" /></label>
        <label>نبذة قصيرة<textarea name="bio" defaultValue={profile?.bio || ''} maxLength={240} rows={4} placeholder="اكتب نبذة عنك" /></label>
        <label>العمر<select name="age" defaultValue={profile?.age || ''} required>{Array.from({ length: 83 }, (_, index) => index + 18).map(age => <option key={age} value={age}>{age}</option>)}</select></label>
        {message && <p className="inline-notice">{message}</p>}<button className="primary-button" disabled={!profile || busy}>{busy ? 'جارٍ الحفظ…' : 'حفظ التغييرات'}</button>
      </form>
      <div className="settings-card"><h3>مظهر التطبيق</h3><p>اختر اللون الذي يناسبك.</p><div className="theme-options">{[['messenger','مراسلة حديثة'],['gold','ذهبي'],['dark','ليلي'],['light','فاتح']].map(([key,label]) => <button key={key} className={theme === key ? 'selected' : ''} onClick={() => setTheme(key)}>{label}</button>)}</div><h3>مشغل الموسيقى المحلي</h3><input ref={musicInput} type="file" accept="audio/*" hidden onChange={event => { const file = event.target.files?.[0]; if (!file) return; setMusicUrl(current => { if (current) URL.revokeObjectURL(current); return URL.createObjectURL(file); }); setMusicName(file.name); }} />{musicUrl ? <><small>{musicName}</small><audio className="profile-audio" controls src={musicUrl} /><button className="subtle-button" onClick={() => { setMusicUrl(''); setMusicName(''); }}>إيقاف وإزالة المقطع</button></> : <button className="subtle-button" onClick={() => musicInput.current?.click()}>اختيار ملف صوتي من الجهاز</button>}<button className="logout-button" onClick={onLogout}>تسجيل الخروج</button></div>
    </div>
    {profile && <section className="diary-section"><div className="diary-heading"><div><span className="eyebrow">مساحة شخصية</span><h3>يومياتي</h3></div><span>{diary.length} منشورات</span></div><form className="diary-composer" onSubmit={publishDiary}><textarea value={draft} onChange={event => setDraft(event.target.value)} maxLength={1200} rows={3} placeholder="شارك لحظة أو فكرة مع المجتمع…" /><button className="primary-button" disabled={!draft.trim()}>نشر</button></form><div className="diary-feed">{diary.map(post => <article className="diary-card" key={post.id}><div><b>{post.username}</b><time>{new Date(post.created_at).toLocaleDateString('ar')}</time></div><p>{post.body}</p><button className={post.liked_by_me ? 'liked' : ''} onClick={() => void likePost(post)}>{post.liked_by_me ? '♥' : '♡'} {post.likes_count} إعجاب</button></article>)}{!diary.length && <p className="quiet">لم تنشر يوميات بعد.</p>}</div></section>}
  </section>;
}

function MessageBubble({ message }: { message: ChatMessage }) {
  const media = /^\[media\](data:(image\/(?:png|jpeg|webp|gif)|audio\/(?:mpeg|ogg|webm|wav|mp4)|video\/(?:mp4|webm|quicktime));base64,[A-Za-z0-9+/]+={0,2})$/.exec(message.text);
  const mediaType = media?.[1].match(/^data:(image|audio|video)\//)?.[1];
  return <article className={`message ${message.mine ? 'mine' : ''}`}>
    {!message.mine && <b className="message-author">{message.name}</b>}
    {media && mediaType === 'image' ? <img className="message-media" src={media[1]} alt="مرفق خاص" loading="lazy" /> : null}
    {media && mediaType === 'audio' ? <audio className="message-media" src={media[1]} controls preload="metadata" /> : null}
    {media && mediaType === 'video' ? <video className="message-media" src={media[1]} controls preload="metadata" /> : null}
    {!media && <p>{message.text}</p>}
    <time>{new Date(message.time).toLocaleTimeString('ar', { hour: '2-digit', minute: '2-digit' })}</time>
  </article>;
}

function MediaButton({ peer, connected, socket }: { peer: User; connected: boolean; socket: Socket | null }) {
  const fileInput = useRef<HTMLInputElement>(null);
  const [error, setError] = useState('');
  const sendFile = async (file?: File) => {
    setError('');
    if (!file || !socket?.connected || !connected) return;
    if (file.size > 1_000_000) {
      setError('الحد الأقصى للمرفق 1 ميغابايت');
      return;
    }
    if (!/^(image\/(jpeg|png|webp|gif)|video\/(mp4|webm|quicktime)|audio\/(mpeg|ogg|webm|wav|mp4))$/.test(file.type)) {
      setError('صيغة الملف غير مدعومة');
      return;
    }
    const data = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('تعذرت قراءة الملف'));
      reader.onload = () => resolve(String(reader.result));
      reader.readAsDataURL(file);
    });
    socket.emit('message', { to: peer.id, text: `[media]${data}` });
  };
  return <span className="media-control"><button type="button" className="icon-button" title="إرفاق صورة أو فيديو أو صوت" onClick={() => fileInput.current?.click()}>＋</button><input ref={fileInput} type="file" hidden accept="image/jpeg,image/png,image/webp,image/gif,video/mp4,video/webm,video/quicktime,audio/mpeg,audio/ogg,audio/webm,audio/wav,audio/mp4" onChange={event => void sendFile(event.target.files?.[0]).catch(reason => setError(reason.message))} />{error && <small>{error}</small>}</span>;
}

function LegalPage({ page, onBack, onEnter }: { page: string; onBack: () => void; onEnter: () => void }) {
  const data = page === 'terms'
    ? { kicker: 'قواعد المجتمع', title: 'شروط الاستخدام', lead: 'لمة العرب مساحة للبالغين فقط. باستخدام الموقع، توافق على احترام الأعضاء والقواعد التالية.', sections: [['الأهلية', 'يجب أن يكون عمرك 18 سنة فأكثر. لا يسمح للقاصرين باستخدام الموقع.'], ['السلوك', 'يُمنع التحرش والتهديد والإساءة وانتحال الشخصية والإعلانات والروابط الضارة.'], ['الإبلاغ', 'استخدم خيار الإبلاغ عن الإساءة، ويمكن للمشرفين إزالة المحتوى المخالف أو تقييد الحسابات.']] }
    : page === 'privacy'
      ? { kicker: 'البيانات والخصوصية', title: 'سياسة الخصوصية', lead: 'نجمع الحد الأدنى اللازم لتشغيل الدردشة وحماية المجتمع، ولا نحفظ كلمات المرور كنص مقروء.', sections: [['ما الذي نخزنه', 'اسم المستخدم والبريد عند التسجيل والملف الشخصي والرسائل وطلبات الصداقة والإبلاغات.'], ['التخزين المحلي', 'قد تُحفظ تفضيلات الواجهة والاسم على جهازك. تسجيل الخروج يزيل رمز الدخول من هذا المتصفح.'], ['حماية معلوماتك', 'لا تشارك رقمك أو عنوانك أو وسائطك الخاصة مع أشخاص لا تعرفهم.']] }
      : { kicker: 'مجتمع رقمي عربي', title: 'عن لمة العرب', lead: 'مكان يجمع المجالس المفتوحة والمحادثات الخاصة في تجربة واحدة مصممة للغة العربية.', sections: [['مجالس متنوعة', 'اختر الغرفة التي تناسب اهتماماتك أو منطقتك.'], ['تواصل باحترام', 'نسعى لتوفير مجتمع آمن ومريح للبالغين.'], ['ابدأ الآن', 'ادخل كضيف أو أنشئ حساباً لحفظ ملفك وتفضيلاتك.']] };
  return <main className="legal-screen">
    <header className="entry-top"><a className="brand" href="#/chat" onClick={event => { event.preventDefault(); onBack(); }}><span className="brand-mark">ل</span><span>لَمّة <b>العرب</b></span></a><button className="subtle-button" onClick={onEnter}>العودة للدخول <span>←</span></button></header>
    <article className="legal-card"><span className="eyebrow">{data.kicker}</span><h1>{data.title}</h1><p className="legal-lead">{data.lead}</p>{data.sections.map(([title,body]) => <section key={title}><h2>{title}</h2><p>{body}</p></section>)}<p className="legal-updated">آخر تحديث: ديسمبر 2026</p></article>
    <footer className="entry-footer"><button onClick={() => location.hash = '/terms'}>الشروط</button><button onClick={() => location.hash = '/privacy'}>الخصوصية</button><button onClick={() => location.hash = '/about'}>عن الموقع</button></footer>
  </main>;
}

createRoot(document.getElementById('root')!).render(<React.StrictMode><App /></React.StrictMode>);
