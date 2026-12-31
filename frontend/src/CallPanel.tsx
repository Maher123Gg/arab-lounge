import { useCallback, useEffect, useRef, useState } from 'react';
import type { Socket } from 'socket.io-client';

type CallPeer = { id: string; name: string };
type CallMode = 'audio' | 'video';
type IceResponse = { ok?: boolean; iceServers?: RTCIceServer[] };
type CallSignal = { id: string; data: { description?: RTCSessionDescriptionInit; candidate?: RTCIceCandidateInit } };
type CallSession = {
  id?: string;
  peer: CallPeer;
  mode: CallMode;
  incoming: boolean;
  pc?: RTCPeerConnection;
  stream?: MediaStream;
  candidates: RTCIceCandidateInit[];
  outgoing: RTCIceCandidateInit[];
  ready: boolean;
  chain: Promise<void>;
  connected: boolean;
  deadline?: number;
  clock?: number;
  startedAt?: number;
};
type CallView = {
  mode: CallMode;
  peerName: string;
  incoming: boolean;
  status: string;
  elapsed: number;
  error?: string;
};

export default function CallPanel({ peer, socket }: { peer: CallPeer | null; socket: Socket | null }) {
  const [call, setCall] = useState<CallView | null>(null);
  const session = useRef<CallSession | null>(null);
  const remoteVideo = useRef<HTMLVideoElement>(null);
  const localVideo = useRef<HTMLVideoElement>(null);
  const remoteAudio = useRef<HTMLAudioElement>(null);
  const [muted, setMuted] = useState(false);
  const [cameraOff, setCameraOff] = useState(false);

  const clear = useCallback((notify = true) => {
    const current = session.current;
    session.current = null;
    if (current) {
      if (notify && current.id) socket?.emit('call:end', { id: current.id });
      if (current.deadline) window.clearTimeout(current.deadline);
      if (current.clock) window.clearInterval(current.clock);
      current.pc?.close();
      current.stream?.getTracks().forEach(track => track.stop());
    }
    if (remoteVideo.current) remoteVideo.current.srcObject = null;
    if (localVideo.current) localVideo.current.srcObject = null;
    if (remoteAudio.current) remoteAudio.current.srcObject = null;
    setCall(null);
    setMuted(false);
    setCameraOff(false);
  }, [socket]);

  const fail = useCallback((reason: string) => {
    clear();
    setCall({ mode: 'audio', peerName: '', incoming: false, status: 'انتهت المكالمة', elapsed: 0, error: reason });
  }, [clear]);

  const setStatus = (current: CallSession, status: string) => {
    setCall(view => view ? { ...view, status } : view);
    if (current.mode === 'video' && localVideo.current && current.stream) {
      localVideo.current.srcObject = current.stream;
    }
  };

  const startDeadline = (current: CallSession) => {
    if (current.deadline) window.clearTimeout(current.deadline);
    current.deadline = window.setTimeout(() => {
      if (session.current === current && !current.connected) fail('لم يتم الاتصال خلال المهلة المحددة');
    }, 35000);
  };

  const flushCandidates = (current: CallSession) => {
    if (!current.id || !socket) return;
    current.ready = true;
    for (const candidate of current.outgoing.splice(0)) {
      socket.emit('call:signal', { id: current.id, data: { candidate } });
    }
  };

  const prepare = async (current: CallSession) => {
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: true,
      video: current.mode === 'video' ? { facingMode: 'user' } : false,
    });
    if (session.current !== current) {
      stream.getTracks().forEach(track => track.stop());
      throw new Error('تم إلغاء الاتصال');
    }
    current.stream = stream;
    if (current.mode === 'video' && localVideo.current) localVideo.current.srcObject = stream;
    const iceServers = await new Promise<RTCIceServer[]>(resolve => {
      socket?.timeout(9000).emit('call:ice', (timeout: Error | null, response: IceResponse) => {
        resolve(!timeout && response?.ok && Array.isArray(response.iceServers)
          ? response.iceServers
          : [{ urls: 'stun:stun.l.google.com:19302' }]);
      });
      if (!socket) resolve([{ urls: 'stun:stun.l.google.com:19302' }]);
    });
    if (session.current !== current) throw new Error('تم إلغاء الاتصال');
    const connection = new RTCPeerConnection({ iceServers });
    current.pc = connection;
    stream.getTracks().forEach(track => connection.addTrack(track, stream));
    connection.onicecandidate = event => {
      if (!event.candidate || session.current !== current || !current.id || !socket) return;
      const candidate = event.candidate.toJSON();
      if (current.ready) socket.emit('call:signal', { id: current.id, data: { candidate } });
      else current.outgoing.push(candidate);
    };
    connection.ontrack = event => {
      const remote = event.streams[0];
      if (!remote) return;
      if (current.mode === 'video' && remoteVideo.current) {
        remoteVideo.current.srcObject = remote;
        void remoteVideo.current.play().catch(() => undefined);
      } else if (remoteAudio.current) {
        remoteAudio.current.srcObject = remote;
        void remoteAudio.current.play().catch(() => undefined);
      }
    };
    const onConnectionChange = () => {
      if (session.current !== current) return;
      if (connection.connectionState === 'connected' || ['connected', 'completed'].includes(connection.iceConnectionState)) {
        current.connected = true;
        if (current.deadline) window.clearTimeout(current.deadline);
        if (!current.clock) {
          current.startedAt = Date.now();
          current.clock = window.setInterval(() => {
            if (session.current !== current || !current.startedAt) return;
            setCall(view => view ? { ...view, elapsed: Math.floor((Date.now() - current.startedAt!) / 1000), status: 'متصل' } : view);
          }, 1000);
        }
        setStatus(current, 'متصل');
      } else if (connection.connectionState === 'failed' || connection.iceConnectionState === 'failed') {
        fail('تعذر إنشاء الاتصال؛ جرّب شبكة أخرى');
      }
    };
    connection.onconnectionstatechange = onConnectionChange;
    connection.oniceconnectionstatechange = onConnectionChange;
  };

  const start = async (mode: CallMode) => {
    if (!peer || !socket?.connected || session.current) return;
    const current: CallSession = {
      peer: { id: peer.id, name: peer.name },
      mode,
      incoming: false,
      candidates: [],
      outgoing: [],
      ready: false,
      chain: Promise.resolve(),
      connected: false,
    };
    session.current = current;
    setCall({ mode, peerName: peer.name, incoming: false, status: 'جارٍ طلب الاتصال…', elapsed: 0 });
    try {
      await prepare(current);
      socket.timeout(8000).emit('call:start', { to: current.peer.id, mode }, (timeout: Error | null, response: { ok?: boolean; id?: string }) => {
        if (session.current !== current) {
          if (response?.id) socket.emit('call:end', { id: response.id });
          return;
        }
        if (timeout || !response?.ok || !response.id) {
          clear(false);
          setCall({ mode, peerName: current.peer.name, incoming: false, status: 'تعذر بدء المكالمة', elapsed: 0, error: 'العضو غير متاح أو مشغول' });
          return;
        }
        current.id = response.id;
        setStatus(current, 'بانتظار الرد…');
      });
    } catch (reason) {
      fail(reason instanceof Error ? reason.message : 'تعذر الوصول إلى الميكروفون أو الكاميرا');
    }
  };

  const accept = async () => {
    const current = session.current;
    if (!current || !socket || !current.id) return;
    setCall(view => view ? { ...view, status: 'جارٍ تجهيز الاتصال…' } : view);
    try {
      await prepare(current);
      if (session.current !== current) return;
      socket.emit('call:accept', { id: current.id });
      flushCandidates(current);
      startDeadline(current);
      setStatus(current, 'جارٍ الاتصال…');
    } catch (reason) {
      fail(reason instanceof Error ? reason.message : 'تعذر الوصول إلى الميكروفون أو الكاميرا');
    }
  };

  useEffect(() => {
    if (!socket) return;
    const onIncoming = (item: { id: string; from: string; name: string; mode: CallMode }) => {
      if (session.current) {
        socket.emit('call:end', { id: item.id });
        return;
      }
      const current: CallSession = {
        id: item.id,
        peer: { id: item.from, name: item.name },
        mode: item.mode,
        incoming: true,
        candidates: [],
        outgoing: [],
        ready: false,
        chain: Promise.resolve(),
        connected: false,
      };
      session.current = current;
      setCall({ mode: current.mode, peerName: current.peer.name, incoming: true, status: 'مكالمة واردة', elapsed: 0 });
    };
    const onAccepted = async (item: { id: string }) => {
      const current = session.current;
      if (!current || current.id !== item.id || !current.pc) return;
      startDeadline(current);
      flushCandidates(current);
      try {
        const offer = await current.pc.createOffer();
        await current.pc.setLocalDescription(offer);
        socket.emit('call:signal', { id: item.id, data: { description: current.pc.localDescription } });
        setStatus(current, 'جارٍ الاتصال…');
      } catch {
        fail('تعذر تجهيز المكالمة');
      }
    };
    const onSignal = (item: CallSignal) => {
      const current = session.current;
      if (!current || current.id !== item.id || !current.pc) return;
      current.chain = current.chain.then(async () => {
        if (session.current !== current) return;
        if (item.data.description) {
          await current.pc!.setRemoteDescription(item.data.description);
          for (const candidate of current.candidates.splice(0)) await current.pc!.addIceCandidate(candidate);
          if (item.data.description.type === 'offer') {
            const answer = await current.pc!.createAnswer();
            await current.pc!.setLocalDescription(answer);
            socket.emit('call:signal', { id: item.id, data: { description: current.pc!.localDescription } });
          }
        } else if (item.data.candidate) {
          if (current.pc!.remoteDescription) await current.pc!.addIceCandidate(item.data.candidate);
          else current.candidates.push(item.data.candidate);
        }
      }).catch(() => fail('تعذر تبادل بيانات الاتصال'));
    };
    const onEnded = (item: { id: string }) => {
      if (session.current?.id === item.id) clear(false);
    };
    const onDisconnect = () => clear(false);
    socket.on('call:incoming', onIncoming);
    socket.on('call:accepted', onAccepted);
    socket.on('call:signal', onSignal);
    socket.on('call:end', onEnded);
    socket.on('disconnect', onDisconnect);
    return () => {
      socket.off('call:incoming', onIncoming);
      socket.off('call:accepted', onAccepted);
      socket.off('call:signal', onSignal);
      socket.off('call:end', onEnded);
      socket.off('disconnect', onDisconnect);
      clear(false);
    };
  }, [socket, clear, fail]);

  const toggleMute = () => {
    const current = session.current;
    if (!current?.stream) return;
    const next = !muted;
    current.stream.getAudioTracks().forEach(track => { track.enabled = !next; });
    setMuted(next);
  };
  const toggleCamera = () => {
    const current = session.current;
    if (!current?.stream) return;
    const next = !cameraOff;
    current.stream.getVideoTracks().forEach(track => { track.enabled = !next; });
    setCameraOff(next);
  };
  const elapsed = call?.elapsed || 0;

  return <>
    {peer && <div className="call-shortcuts">
      <button onClick={() => void start('audio')} disabled={!socket?.connected || !peer.id}>☎ اتصال صوتي</button>
      <button onClick={() => void start('video')} disabled={!socket?.connected || !peer.id}>▣ اتصال مرئي</button>
    </div>}
    {call && <div className="call-backdrop" role="presentation">
      <section className="call-dialog" role="dialog" aria-modal="true" aria-label="المكالمة">
        <div className="call-dialog-heading"><span className="eyebrow">{call.mode === 'video' ? 'مكالمة مرئية' : 'مكالمة صوتية'}</span><button className="icon-button" onClick={() => clear()}>×</button></div>
        <div className="call-person"><span className="call-avatar">{call.peerName.slice(0, 1) || '☎'}</span><h2>{call.peerName || 'المكالمة'}</h2><p>{call.error || (call.status === 'متصل' ? `متصل · ${Math.floor(elapsed / 60)}:${String(elapsed % 60).padStart(2, '0')}` : call.status)}</p></div>
        {call.mode === 'video' ? <div className="call-videos"><video ref={remoteVideo} autoPlay playsInline /><video ref={localVideo} autoPlay playsInline muted /></div> : <audio ref={remoteAudio} autoPlay />}
        {call.incoming && !session.current?.pc ? <div className="call-actions"><button className="call-accept" onClick={() => void accept()}>قبول</button><button className="call-reject" onClick={() => clear()}>رفض</button></div> : <div className="call-actions">
          <button className={muted ? 'call-toggled' : ''} onClick={toggleMute}>{muted ? 'تشغيل الميكروفون' : 'كتم الميكروفون'}</button>
          {call.mode === 'video' && <button className={cameraOff ? 'call-toggled' : ''} onClick={toggleCamera}>{cameraOff ? 'تشغيل الكاميرا' : 'إيقاف الكاميرا'}</button>}
          <button className="call-reject" onClick={() => clear()}>إنهاء</button>
        </div>}
      </section>
    </div>}
  </>;
}
