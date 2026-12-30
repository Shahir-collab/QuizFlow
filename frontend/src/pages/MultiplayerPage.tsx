import React, { useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  ArrowRight,
  Crown,
  Play,
  Plus,
  Radio,
  Trophy,
  UserX,
  Users,
} from 'lucide-react';
import { apiFetch, getToken } from '../lib/api';
import { useApp } from '../context/AppContext';

export function MultiplayerPage() {
  const { roomCode: routeCode } = useParams();
  const { user, notify } = useApp();
  const navigate = useNavigate();

  const [quizzes, setQuizzes] = useState<any[]>([]);
  const [activeRooms, setActiveRooms] = useState<any[]>([]);
  const [selectedQuizId, setSelectedQuizId] = useState('');
  const [joinCode, setJoinCode] = useState(routeCode || '');

  const [room, setRoom] = useState<any>(null);
  const [answerFeedback, setAnswerFeedback] = useState<any>(null);
  const [submittedQId, setSubmittedQId] = useState<number | null>(null);
  const [qTimer, setQTimer] = useState(25);
  const wsRef = useRef<WebSocket | null>(null);

  useEffect(() => {
    apiFetch<any[]>('/api/quizzes').then((list) => {
      setQuizzes(list);
      if (list.length > 0) setSelectedQuizId(String(list[0].id));
    });
    apiFetch<any[]>('/api/multiplayer/rooms').then(setActiveRooms).catch(() => {});
  }, []);

  const connectRoomWs = (code: string) => {
    if (wsRef.current) wsRef.current.close();
    const proto = window.location.protocol === 'https:' ? 'wss' : 'ws';
    const wsUrl = `${proto}://${window.location.host}/ws/multiplayer/${code}?token=${encodeURIComponent(
      getToken() || ''
    )}`;
    const ws = new WebSocket(wsUrl);
    ws.onmessage = (ev) => {
      try {
        const msg = JSON.parse(ev.data);
        if (msg.type === 'room_state') {
          setRoom(msg.data);
        } else if (msg.type === 'answer_feedback') {
          setAnswerFeedback(msg);
        }
      } catch {
        // ignore
      }
    };
    wsRef.current = ws;
  };

  useEffect(() => {
    if (routeCode) {
      handleJoinRoom(routeCode);
    }
    return () => {
      if (wsRef.current) wsRef.current.close();
    };
  }, [routeCode]);

  useEffect(() => {
    if (room?.current_question?.id) {
      setSubmittedQId(null);
      setAnswerFeedback(null);
      setQTimer(room.settings?.seconds_per_question || 25);
    }
  }, [room?.current_question?.id]);

  useEffect(() => {
    if (room?.room_status !== 'in_progress') return;
    const t = setInterval(() => setQTimer((s) => Math.max(0, s - 1)), 1000);
    return () => clearInterval(t);
  }, [room?.room_status, room?.current_question?.id]);

  const handleCreateRoom = async () => {
    if (!selectedQuizId) return;
    try {
      const created = await apiFetch<any>('/api/multiplayer/rooms', {
        method: 'POST',
        body: JSON.stringify({ quiz_id: Number(selectedQuizId), max_players: 15 }),
      });
      setRoom(created);
      connectRoomWs(created.room_code);
      navigate(`/multiplayer/${created.room_code}`, { replace: true });
      notify(`Room ${created.room_code} created!`, 'success');
    } catch (err: any) {
      notify(err.message, 'error');
    }
  };

  const handleJoinRoom = async (codeOverride?: string) => {
    const code = (codeOverride || joinCode).trim().toUpperCase();
    if (!code) return;
    try {
      const joined = await apiFetch<any>(`/api/multiplayer/rooms/${code}/join`, {
        method: 'POST',
        body: JSON.stringify({}),
      });
      setRoom(joined);
      connectRoomWs(joined.room_code);
      notify(`Joined room ${joined.room_code}!`, 'success');
    } catch (err: any) {
      notify(err.message, 'error');
    }
  };

  const submitLiveAnswer = (optId: number) => {
    if (!wsRef.current || !room?.current_question || submittedQId === room.current_question.id) return;
    setSubmittedQId(room.current_question.id);
    wsRef.current.send(
      JSON.stringify({
        type: 'submit_answer',
        question_id: room.current_question.id,
        answer: optId,
        time_left: qTimer,
      })
    );
  };

  const hostAction = async (action: 'start' | 'next' | 'end') => {
    if (!room) return;
    try {
      const updated = await apiFetch<any>(`/api/multiplayer/rooms/${room.room_code}/${action}`, {
        method: 'POST',
      });
      setRoom(updated);
    } catch (err: any) {
      notify(err.message, 'error');
    }
  };

  const kickPlayer = async (uid: number) => {
    if (!room) return;
    await apiFetch(`/api/multiplayer/rooms/${room.room_code}/kick/${uid}`, { method: 'DELETE' });
  };

  // Lobby & Arena View when inside a room (Quizzy split-screen inspired!)
  if (room) {
    const isHost = user && room.host_id === user.id;

    if (room.room_status === 'waiting') {
      return (
        <div className="rounded-3xl overflow-hidden border border-midnight-border bg-[#0B1020] shadow-2xl grid lg:grid-cols-12 min-h-[540px]">
          {/* Left Panel: Game Code + QR Code */}
          <div className="lg:col-span-4 p-7 bg-[#090D1A] border-r border-slate-800 flex flex-col justify-between space-y-6">
            <div className="space-y-2">
              <p className="text-[11px] uppercase tracking-widest text-slate-400 font-semibold">
                GAME CODE
              </p>
              <div className="font-display font-extrabold text-4xl sm:text-5xl tracking-wider text-amber-300 drop-shadow">
                {room.room_code}
              </div>
              <p className="text-xs text-slate-400">{room.quiz_title}</p>
            </div>

            <div className="space-y-2">
              <p className="text-[11px] uppercase tracking-widest text-slate-400 font-semibold">
                SCAN TO JOIN
              </p>
              <div className="w-44 h-44 bg-white rounded-2xl p-2.5 shadow-xl">
                <img src={room.qr_code_uri} alt="Room QR Code" className="w-full h-full" />
              </div>
              <p className="text-xs text-slate-500 pt-1">
                or join at{' '}
                <span className="text-emerald-400 font-mono">
                  /multiplayer/{room.room_code}
                </span>
              </p>
            </div>

            {isHost ? (
              <button
                onClick={() => hostAction('start')}
                className="w-full py-3.5 rounded-2xl bg-gradient-to-r from-accent-purple to-indigo-600 text-white font-bold text-sm shadow-glow flex items-center justify-center gap-2"
              >
                <Play className="w-4 h-4 fill-current" /> Start Competition
              </button>
            ) : (
              <div className="p-3 rounded-xl bg-slate-900 border border-slate-800 text-xs text-slate-300">
                Waiting for host to start the quiz...
              </div>
            )}
          </div>

          {/* Right Panel: Waiting for Players Grid */}
          <div className="lg:col-span-8 p-7 bg-grid-pattern space-y-6">
            <div className="flex items-center justify-between">
              <h2 className="font-display font-extrabold text-xl sm:text-2xl tracking-wide flex items-center gap-3">
                WAITING FOR PLAYERS
                <span className="w-8 h-8 rounded-full bg-amber-300 text-slate-950 text-sm font-extrabold flex items-center justify-center">
                  {room.participants.length}
                </span>
                <span className="text-sm text-slate-400 font-normal">/ {room.max_players}</span>
              </h2>
              <button
                onClick={() => {
                  setRoom(null);
                  navigate('/multiplayer');
                }}
                className="px-3 py-1.5 rounded-xl bg-slate-900 border border-slate-700 text-xs"
              >
                Leave Lobby
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4">
              {room.participants.map((p: any) => (
                <div
                  key={p.id}
                  className="relative p-5 rounded-2xl bg-[#151D32]/90 border border-slate-700/80 text-center space-y-2.5 shadow-lg"
                >
                  {isHost && p.user_id !== room.host_id && (
                    <button
                      onClick={() => kickPlayer(p.user_id)}
                      className="absolute top-2 right-2 p-1 rounded-lg text-slate-400 hover:text-rose-400"
                      title="Remove participant"
                    >
                      <UserX className="w-3.5 h-3.5" />
                    </button>
                  )}
                  <div className="text-4xl">{p.avatar_emoji}</div>
                  <p className="font-semibold text-sm text-white truncate">{p.display_name}</p>
                  <p className="text-[11px] font-bold text-emerald-400 flex items-center justify-center gap-1.5">
                    <span className={`w-2 h-2 rounded-full ${p.is_connected ? 'bg-emerald-400' : 'bg-slate-500'}`} />
                    {p.is_connected ? 'JOINED' : 'RECONNECTING'}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </div>
      );
    }

    if (room.room_status === 'in_progress' && room.current_question) {
      const cq = room.current_question;
      return (
        <div className="grid lg:grid-cols-12 gap-6">
          <div className="lg:col-span-8 p-6 rounded-3xl bg-midnight-card border border-midnight-border space-y-5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-accent-cyan uppercase">
                Question {cq.index + 1} of {cq.total} · Room {room.room_code}
              </span>
              <span className="px-3 py-1 rounded-xl bg-amber-500/15 border border-amber-500/40 text-amber-300 font-mono font-bold text-sm">
                {qTimer}s
              </span>
            </div>

            <h2 className="font-display font-bold text-xl sm:text-2xl">{cq.question_text}</h2>

            <div className="grid sm:grid-cols-2 gap-3">
              {cq.options.map((o: any) => (
                <button
                  key={o.id}
                  disabled={submittedQId === cq.id}
                  onClick={() => submitLiveAnswer(o.id)}
                  className="p-4 rounded-2xl bg-midnight-bg border border-midnight-border hover:border-accent-purple text-left text-sm font-medium transition disabled:opacity-70"
                >
                  {o.option_text}
                </button>
              ))}
            </div>

            {answerFeedback && (
              <div
                className={`p-4 rounded-2xl border text-xs ${
                  answerFeedback.is_correct
                    ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                    : 'bg-rose-500/15 border-rose-500/40 text-rose-300'
                }`}
              >
                <p className="font-bold text-sm">
                  {answerFeedback.is_correct
                    ? `Correct! +${answerFeedback.points_gained} points`
                    : 'Incorrect answer'}
                </p>
                {answerFeedback.explanation && <p className="mt-1">{answerFeedback.explanation}</p>}
              </div>
            )}

            {isHost && (
              <div className="flex justify-end gap-2 pt-3 border-t border-midnight-border">
                <button
                  onClick={() => hostAction('end')}
                  className="px-4 py-2 rounded-xl border border-rose-500/40 text-rose-400 text-xs font-semibold"
                >
                  End Session
                </button>
                <button
                  onClick={() => hostAction('next')}
                  className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-accent-purple text-white text-xs font-bold shadow-glow"
                >
                  {cq.index + 1 >= cq.total ? 'Finish & Show Podium' : 'Next Question'}
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            )}
          </div>

          {/* Live Leaderboard */}
          <div className="lg:col-span-4 p-5 rounded-3xl bg-midnight-card border border-midnight-border space-y-3">
            <h3 className="font-display font-bold text-base flex items-center gap-2">
              <Trophy className="w-4 h-4 text-amber-400" /> Live Standings
            </h3>
            <div className="space-y-2">
              {room.participants.map((p: any) => (
                <div
                  key={p.id}
                  className="p-3 rounded-xl bg-midnight-bg/70 border border-midnight-border flex items-center justify-between text-xs"
                >
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-accent-cyan">#{p.rank}</span>
                    <span>{p.avatar_emoji}</span>
                    <span className="font-semibold">{p.display_name}</span>
                  </div>
                  <span className="font-bold text-amber-300">{p.score} pts</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      );
    }

    // Finished Podium
    return (
      <div className="max-w-2xl mx-auto p-8 rounded-3xl bg-midnight-card border border-accent-purple/40 text-center space-y-6 shadow-2xl">
        <Crown className="w-12 h-12 text-amber-400 mx-auto" />
        <h2 className="font-display font-extrabold text-3xl">Competition Results</h2>
        <div className="space-y-3 text-left">
          {room.participants.map((p: any) => (
            <div
              key={p.id}
              className="p-4 rounded-2xl bg-midnight-bg border border-midnight-border flex items-center justify-between"
            >
              <div className="flex items-center gap-3">
                <span className="font-display font-bold text-lg text-amber-400">#{p.rank}</span>
                <span className="text-2xl">{p.avatar_emoji}</span>
                <div>
                  <p className="font-semibold">{p.display_name}</p>
                  <p className="text-xs text-midnight-muted">{p.correct_count} correct answers</p>
                </div>
              </div>
              <span className="font-display font-bold text-xl text-accent-cyan">{p.score} pts</span>
            </div>
          ))}
        </div>
        <button
          onClick={() => {
            setRoom(null);
            navigate('/multiplayer');
          }}
          className="px-6 py-3 rounded-xl bg-accent-purple text-white text-sm font-semibold"
        >
          Back to Multiplayer Hub
        </button>
      </div>
    );
  }

  // Multiplayer Hub (Create or Join)
  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display font-bold text-2xl sm:text-3xl flex items-center gap-2.5">
          <Radio className="w-7 h-7 text-emerald-400" /> Live Multiplayer Arena
        </h1>
        <p className="text-sm text-midnight-muted">
          Host real-time quiz rooms with QR code joining or enter a 6-character code
        </p>
      </div>

      <div className="grid md:grid-cols-2 gap-6">
        <div className="p-6 rounded-2xl bg-midnight-card border border-midnight-border space-y-4">
          <h2 className="font-display font-bold text-lg flex items-center gap-2">
            <Plus className="w-5 h-5 text-accent-purple" /> Host a New Room
          </h2>
          <div>
            <label className="block text-xs text-midnight-muted mb-1">Select Quiz</label>
            <select
              value={selectedQuizId}
              onChange={(e) => setSelectedQuizId(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-midnight-bg border border-midnight-border text-sm"
            >
              {quizzes.map((qz) => (
                <option key={qz.id} value={qz.id}>
                  {qz.title} ({qz.question_count} Qs)
                </option>
              ))}
            </select>
          </div>
          <button
            onClick={handleCreateRoom}
            className="w-full py-3 rounded-xl bg-gradient-to-r from-accent-purple to-indigo-600 text-white font-semibold text-sm shadow-glow"
          >
            Create Multiplayer Room
          </button>
        </div>

        <div className="p-6 rounded-2xl bg-midnight-card border border-midnight-border space-y-4">
          <h2 className="font-display font-bold text-lg flex items-center gap-2">
            <Users className="w-5 h-5 text-accent-cyan" /> Join with Room Code
          </h2>
          <input
            type="text"
            value={joinCode}
            onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
            placeholder="Enter 6-character code (e.g. AQGVNL)"
            className="w-full px-4 py-3 rounded-xl bg-midnight-bg border border-midnight-border font-mono uppercase tracking-widest text-center text-lg"
          />
          <button
            onClick={() => handleJoinRoom()}
            className="w-full py-3 rounded-xl bg-emerald-500 text-slate-950 font-bold text-sm hover:bg-emerald-400"
          >
            Join Room
          </button>
        </div>
      </div>

      {activeRooms.length > 0 && (
        <div className="p-5 rounded-2xl bg-midnight-card border border-midnight-border space-y-3">
          <h3 className="font-display font-bold text-base">Open Public Rooms</h3>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {activeRooms.map((r) => (
              <div
                key={r.room_id}
                className="p-4 rounded-xl bg-midnight-bg/70 border border-midnight-border flex items-center justify-between"
              >
                <div>
                  <p className="font-mono font-bold text-amber-300">{r.room_code}</p>
                  <p className="text-xs font-semibold">{r.quiz_title}</p>
                  <p className="text-[11px] text-midnight-muted">
                    {r.participants.length} / {r.max_players} players
                  </p>
                </div>
                <button
                  onClick={() => handleJoinRoom(r.room_code)}
                  className="px-3 py-1.5 rounded-lg bg-accent-purple text-white text-xs font-semibold"
                >
                  Join
                </button>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
