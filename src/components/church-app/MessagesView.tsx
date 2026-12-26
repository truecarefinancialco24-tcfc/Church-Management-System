"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  Check,
  Copy,
  ImagePlus,
  Loader2,
  MessageCircle,
  Phone,
  Reply,
  Send,
  ShieldAlert,
  ShieldCheck,
  Smile,
  Trash2,
  UserPlus,
  Users,
  Video,
  X,
} from "lucide-react";
import { formatDateTime } from "@/lib/format";
import { moderatePostText } from "@/lib/content-moderation";
import { scanImageForSafety } from "@/lib/image-safety";
import { compressImageFile } from "@/lib/image-compress";
import { PhotoLightbox } from "./PhotoLightbox";
import { ActiveOutgoingCall } from "./IncomingCallOverlay";
import { ChatMessageItem, ChatRoomItem, MemberItem } from "./types";

interface MessagesViewProps {
  churchSlug: string;
  primaryColor: string;
  currentUserId: string | null;
  canModerate?: boolean;
  members: MemberItem[];
  initialRooms: ChatRoomItem[];
  initialTargetUserId?: string | null;
  onClearTargetUser?: () => void;
  onStartRingingCall?: (
    call: ActiveOutgoingCall,
    room: { roomCode: string; title: string; audioOnly?: boolean }
  ) => void;
}

const CHAT_EMOJIS = ["👍", "❤️", "😂", "😮", "🙏"] as const;

export function MessagesView({
  churchSlug,
  primaryColor,
  currentUserId,
  canModerate = false,
  members,
  initialRooms,
  initialTargetUserId = null,
  onClearTargetUser,
  onStartRingingCall,
}: MessagesViewProps) {
  const [rooms, setRooms] = useState<ChatRoomItem[]>(initialRooms);
  const [filter, setFilter] = useState<"ALL" | "DIRECT" | "GROUP">("ALL");
  const [activeRoomId, setActiveRoomId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessageItem[]>([]);
  const [loadingMsgs, setLoadingMsgs] = useState(false);
  const [draft, setDraft] = useState("");
  const [photoDraft, setPhotoDraft] = useState<string | null>(null);
  const [scanningPhoto, setScanningPhoto] = useState(false);
  const [sending, setSending] = useState(false);
  const [callingType, setCallingType] = useState<"VIDEO" | "AUDIO" | null>(
    null
  );
  const [chatError, setChatError] = useState<string | null>(null);

  // Messenger message actions (tap a bubble to react / reply / copy / unsend!)
  const [selectedMsgId, setSelectedMsgId] = useState<string | null>(null);
  const [replyTo, setReplyTo] = useState<{
    id: string;
    senderName: string;
    snippet: string;
  } | null>(null);
  const [copiedMsgId, setCopiedMsgId] = useState<string | null>(null);
  const [lightboxImg, setLightboxImg] = useState<string | null>(null);
  const [deletingRoomId, setDeletingRoomId] = useState<string | null>(null);

  // Modals: New Direct Message / Create Group Chat
  const [showNewDm, setShowNewDm] = useState(false);
  const [showNewGroup, setShowNewGroup] = useState(false);
  const [groupName, setGroupName] = useState("");
  const [selectedUserIds, setSelectedUserIds] = useState<string[]>([]);
  const [creatingRoom, setCreatingRoom] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);

  const bottomRef = useRef<HTMLDivElement | null>(null);

  const approvedOtherMembers = members.filter(
    (m) =>
      m.memberStatus !== "PENDING_APPROVAL" && m.userId !== currentUserId
  );

  const activeRoom = rooms.find((r) => r.id === activeRoomId) || null;

  const getRoomDisplay = useCallback(
    (room: ChatRoomItem) => {
      if (room.kind === "GROUP") {
        return {
          title: room.name || "Group Chat",
          subtitle: `${room.members.length} members`,
          avatarUrl: null as string | null,
          isGroup: true,
        };
      }
      const other =
        room.members.find((m) => m.userId !== currentUserId) || room.members[0];
      return {
        title: other?.fullName || "Direct Message",
        subtitle: "Personal Message",
        avatarUrl: other?.avatarUrl || null,
        isGroup: false,
      };
    },
    [currentUserId]
  );

  const fetchRooms = useCallback(async () => {
    try {
      const res = await fetch(`/api/churches/${churchSlug}/chat`, {
        cache: "no-store",
      });
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data.rooms)) setRooms(data.rooms);
      }
    } catch {
      // ignore offline poll
    }
  }, [churchSlug]);

  const fetchMessages = useCallback(
    async (roomId: string, silent = false) => {
      if (!silent) setLoadingMsgs(true);
      try {
        const res = await fetch(
          `/api/churches/${churchSlug}/chat/${roomId}/messages`,
          { cache: "no-store" }
        );
        if (res.ok) {
          const data = await res.json();
          if (Array.isArray(data.messages)) {
            setMessages(data.messages);
          }
        }
      } finally {
        if (!silent) setLoadingMsgs(false);
      }
    },
    [churchSlug]
  );

  const openDirectChatWithUser = useCallback(
    async (targetUserId: string) => {
      setCreatingRoom(true);
      setModalError(null);
      try {
        const res = await fetch(`/api/churches/${churchSlug}/chat`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            kind: "DIRECT",
            memberUserIds: [targetUserId],
          }),
        });
        const data = await res.json();
        if (res.ok && data.room) {
          setRooms((prev) => {
            const exists = prev.some((r) => r.id === data.room.id);
            return exists ? prev : [data.room, ...prev];
          });
          setActiveRoomId(data.room.id);
          setShowNewDm(false);
        } else {
          setModalError(data.error || "Could not open chat.");
        }
      } finally {
        setCreatingRoom(false);
      }
    },
    [churchSlug]
  );

  // Auto-open DM when launched from a Member Profile ("Message" button)
  useEffect(() => {
    if (initialTargetUserId) {
      openDirectChatWithUser(initialTargetUserId);
      onClearTargetUser?.();
    }
  }, [initialTargetUserId, openDirectChatWithUser, onClearTargetUser]);

  // Poll chat list every 6s when viewing inbox
  useEffect(() => {
    if (activeRoomId) return;
    fetchRooms();
    const interval = setInterval(fetchRooms, 6000);
    return () => clearInterval(interval);
  }, [activeRoomId, fetchRooms]);

  // Load & poll messages every 4s when inside an active conversation
  useEffect(() => {
    if (!activeRoomId) return;
    fetchMessages(activeRoomId, false);
    const interval = setInterval(() => {
      fetchMessages(activeRoomId, true);
    }, 4000);
    return () => clearInterval(interval);
  }, [activeRoomId, fetchMessages]);

  useEffect(() => {
    if (activeRoomId && messages.length > 0) {
      bottomRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [activeRoomId, messages.length]);

  async function handleStartCall(callType: "VIDEO" | "AUDIO") {
    if (!activeRoom || !onStartRingingCall) return;
    setCallingType(callType);
    setChatError(null);
    try {
      const res = await fetch(`/api/churches/${churchSlug}/calls`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          chatRoomId: activeRoom.id,
          callType,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.call) {
        setChatError(data.error || "Could not start call.");
      } else {
        onStartRingingCall(
          {
            id: data.call.id,
            calleeName: data.call.calleeName || getRoomDisplay(activeRoom).title,
            roomTitle: data.call.roomTitle,
            videoRoomCode: data.call.videoRoomCode,
            callType,
            status: "RINGING",
          },
          {
            roomCode: data.call.videoRoomCode,
            title: data.call.roomTitle,
            audioOnly: callType === "AUDIO",
          }
        );
      }
    } finally {
      setCallingType(null);
    }
  }

  async function handleSelectChatPhoto(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setChatError(null);
    setScanningPhoto(true);
    try {
      const safety = await scanImageForSafety(file);
      if (!safety.safe) {
        setChatError(
          safety.reason ||
            "Photo blocked by Church Anti-Nude Safety Filter. Please send wholesome photos only."
        );
        e.target.value = "";
        return;
      }
      const compressed = await compressImageFile(file, {
        maxWidth: 720,
        maxHeight: 720,
        quality: 0.72,
      });
      setPhotoDraft(compressed);
    } catch {
      setChatError("Could not process photo. Choose JPG or PNG.");
    } finally {
      setScanningPhoto(false);
      e.target.value = "";
    }
  }

  async function handleCreateGroupChat(e: React.FormEvent) {
    e.preventDefault();
    setModalError(null);
    if (groupName.trim().length < 2) {
      setModalError("Please enter a group chat name.");
      return;
    }
    if (selectedUserIds.length === 0) {
      setModalError("Please select at least 1 member to add to the group.");
      return;
    }
    setCreatingRoom(true);
    try {
      const res = await fetch(`/api/churches/${churchSlug}/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          kind: "GROUP",
          name: groupName.trim(),
          memberUserIds: selectedUserIds,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setModalError(data.error || "Could not create group chat.");
      } else if (data.room) {
        setRooms((prev) => [data.room, ...prev]);
        setGroupName("");
        setSelectedUserIds([]);
        setShowNewGroup(false);
        setActiveRoomId(data.room.id);
      }
    } finally {
      setCreatingRoom(false);
    }
  }

  async function handleSendMessage(e: React.FormEvent) {
    e.preventDefault();
    if (!activeRoomId) return;
    const text = draft.trim();
    if (!text && !photoDraft) return;

    setChatError(null);
    if (text) {
      const mod = moderatePostText(text);
      if (!mod.allowed) {
        setChatError(
          mod.reason ||
            "Bad words or inappropriate language are not allowed in church messages."
        );
        return;
      }
    }

    setSending(true);
    try {
      const res = await fetch(
        `/api/churches/${churchSlug}/chat/${activeRoomId}/messages`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            content: text || undefined,
            imageUrl: photoDraft || undefined,
            replyToId: replyTo?.id || undefined,
            replyToSnippet: replyTo
              ? `${replyTo.senderName}: ${replyTo.snippet}`
              : undefined,
          }),
        }
      );
      const data = await res.json();
      if (!res.ok) {
        setChatError(data.error || "Could not send message.");
      } else if (data.message) {
        setMessages((prev) => [...prev, data.message]);
        setRooms((prev) =>
          prev
            .map((r) =>
              r.id === activeRoomId
                ? {
                    ...r,
                    updatedAt: data.message.createdAt,
                    lastMessage: {
                      id: data.message.id,
                      senderId: data.message.senderId,
                      senderName: data.message.senderName,
                      content: data.message.content,
                      createdAt: data.message.createdAt,
                    },
                  }
                : r
            )
            .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
        );
        setDraft("");
        setPhotoDraft(null);
        setReplyTo(null);
      }
    } finally {
      setSending(false);
    }
  }

  async function handleReactMessage(
    messageId: string,
    emoji: (typeof CHAT_EMOJIS)[number]
  ) {
    if (!activeRoomId) return;
    setSelectedMsgId(null);
    const res = await fetch(
      `/api/churches/${churchSlug}/chat/${activeRoomId}/messages`,
      {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messageId, emoji }),
      }
    );
    if (res.ok) {
      const data = await res.json();
      setMessages((prev) =>
        prev.map((m) =>
          m.id === messageId ? { ...m, reactions: data.reactions || {} } : m
        )
      );
    }
  }

  async function handleDeleteMessage(messageId: string) {
    if (!activeRoomId) return;
    setSelectedMsgId(null);
    const res = await fetch(
      `/api/churches/${churchSlug}/chat/${activeRoomId}/messages?messageId=${encodeURIComponent(
        messageId
      )}`,
      { method: "DELETE" }
    );
    if (res.ok) {
      setMessages((prev) =>
        prev.map((m) =>
          m.id === messageId
            ? {
                ...m,
                isDeleted: true,
                content: "Message unsent",
                imageUrl: null,
                reactions: {},
              }
            : m
        )
      );
    }
  }

  async function handleDeleteRoom(roomId: string) {
    setDeletingRoomId(roomId);
    try {
      const res = await fetch(
        `/api/churches/${churchSlug}/chat?roomId=${encodeURIComponent(roomId)}`,
        { method: "DELETE" }
      );
      if (res.ok) {
        setRooms((prev) => prev.filter((r) => r.id !== roomId));
        if (activeRoomId === roomId) {
          setActiveRoomId(null);
          setMessages([]);
        }
      }
    } finally {
      setDeletingRoomId(null);
    }
  }

  // =========================================================================
  // ACTIVE MESSENGER THREAD SCREEN
  // =========================================================================
  if (activeRoom) {
    const info = getRoomDisplay(activeRoom);
    return (
      <div className="flex h-[76vh] flex-col overflow-hidden rounded-3xl border border-white/10 bg-[#141821]">
        {/* Messenger Header (Back | Avatar & Name | Ringing Voice Call | Ringing Video Call | Delete Chat) */}
        <div className="flex items-center justify-between gap-2 border-b border-white/10 bg-[#0f131b] px-3.5 py-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              onClick={() => {
                setActiveRoomId(null);
                setMessages([]);
                setChatError(null);
                setReplyTo(null);
                setSelectedMsgId(null);
              }}
              className="rounded-xl p-1.5 text-slate-300 hover:bg-white/10"
            >
              <ArrowLeft className="h-4 w-4 text-[#e5b454]" />
            </button>
            {info.avatarUrl ? (
              <img
                src={info.avatarUrl}
                alt={info.title}
                className="h-9 w-9 shrink-0 rounded-full border border-white/15 object-cover"
              />
            ) : (
              <div
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-extrabold text-[#090b10]"
                style={{
                  backgroundColor: info.isGroup ? "#10b981" : primaryColor,
                }}
              >
                {info.isGroup ? (
                  <Users className="h-4 w-4" />
                ) : (
                  info.title.slice(0, 2).toUpperCase()
                )}
              </div>
            )}
            <div className="min-w-0">
              <p className="truncate text-sm font-extrabold text-white">
                {info.title}
              </p>
              <p className="truncate text-[10px] text-slate-400">
                {info.isGroup
                  ? activeRoom.members
                      .map((m) => m.fullName.split(" ")[0])
                      .join(", ")
                  : "Tap any message to react, reply, or unsend"}
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            {onStartRingingCall && (
              <>
                <button
                  type="button"
                  disabled={Boolean(callingType)}
                  onClick={() => handleStartCall("AUDIO")}
                  className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-emerald-500/40 bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500 hover:text-[#090b10] disabled:opacity-50"
                  title="Voice Call (Rings their phone)"
                >
                  {callingType === "AUDIO" ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Phone className="h-4 w-4" />
                  )}
                </button>
                <button
                  type="button"
                  disabled={Boolean(callingType)}
                  onClick={() => handleStartCall("VIDEO")}
                  className="inline-flex items-center gap-1 rounded-full bg-emerald-500 px-3 py-2 text-[11px] font-extrabold text-[#090b10] hover:bg-emerald-400 disabled:opacity-50"
                  title="Video Call (Rings their phone)"
                >
                  {callingType === "VIDEO" ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Video className="h-3.5 w-3.5" />
                  )}
                  <span className="hidden sm:inline">Call</span>
                </button>
              </>
            )}
            <button
              type="button"
              disabled={deletingRoomId === activeRoom.id}
              onClick={() => handleDeleteRoom(activeRoom.id)}
              className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-white/10 text-slate-400 hover:border-rose-500/40 hover:bg-rose-500/10 hover:text-rose-400"
              title={
                info.isGroup ? "Leave / Delete Group Chat" : "Delete Conversation"
              }
            >
              <Trash2 className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Messages Feed */}
        <div
          className="flex-1 space-y-3 overflow-y-auto p-4"
          onClick={() => setSelectedMsgId(null)}
        >
          {loadingMsgs ? (
            <div className="flex h-full items-center justify-center text-xs text-slate-400">
              <Loader2 className="mr-2 h-4 w-4 animate-spin text-[#e5b454]" />
              Loading messages...
            </div>
          ) : messages.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center text-center text-xs text-slate-400">
              <MessageCircle className="mb-2 h-8 w-8 text-[#e5b454]/50" />
              <p className="font-bold text-white">Start the conversation!</p>
              <p className="mt-0.5 text-[11px] text-slate-400">
                Send a message, photo, or tap the Video Call button to ring{" "}
                {info.title}.
              </p>
            </div>
          ) : (
            messages.map((msg) => {
              const isMe = msg.senderId === currentUserId;
              const isSelected = selectedMsgId === msg.id;
              const canUnsend = (isMe || canModerate) && !msg.isDeleted;
              const reactionEntries = Object.values(msg.reactions || {});

              return (
                <div
                  key={msg.id}
                  className={`flex flex-col ${
                    isMe ? "items-end" : "items-start"
                  }`}
                >
                  {/* Floating Messenger Action Bar (React | Reply | Copy | Unsend) */}
                  {isSelected && !msg.isDeleted && (
                    <div
                      onClick={(e) => e.stopPropagation()}
                      className="mb-1.5 flex flex-wrap items-center gap-1 rounded-2xl border border-[#e5b454]/40 bg-[#0d111a] px-2 py-1.5 shadow-xl"
                    >
                      {CHAT_EMOJIS.map((em) => (
                        <button
                          key={em}
                          type="button"
                          onClick={() => handleReactMessage(msg.id, em)}
                          className="rounded-full px-1.5 py-0.5 text-base transition hover:scale-125"
                        >
                          {em}
                        </button>
                      ))}
                      <span className="mx-0.5 h-4 w-px bg-white/15" />
                      <button
                        type="button"
                        onClick={() => {
                          setReplyTo({
                            id: msg.id,
                            senderName: msg.senderName,
                            snippet: msg.content.slice(0, 80),
                          });
                          setSelectedMsgId(null);
                        }}
                        className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[10px] font-bold text-slate-200 hover:bg-white/10"
                      >
                        <Reply className="h-3 w-3 text-[#e5b454]" />
                        Reply
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          navigator.clipboard
                            .writeText(msg.content)
                            .catch(() => {});
                          setCopiedMsgId(msg.id);
                          setSelectedMsgId(null);
                          setTimeout(() => setCopiedMsgId(null), 1500);
                        }}
                        className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[10px] font-bold text-slate-200 hover:bg-white/10"
                      >
                        <Copy className="h-3 w-3 text-sky-400" />
                        Copy
                      </button>
                      {canUnsend && (
                        <button
                          type="button"
                          onClick={() => handleDeleteMessage(msg.id)}
                          className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[10px] font-bold text-rose-400 hover:bg-rose-500/15"
                        >
                          <Trash2 className="h-3 w-3" />
                          Unsend
                        </button>
                      )}
                    </div>
                  )}

                  <div
                    className={`flex items-end gap-2 ${
                      isMe ? "justify-end" : "justify-start"
                    } w-full`}
                  >
                    {!isMe &&
                      (msg.senderAvatarUrl ? (
                        <img
                          src={msg.senderAvatarUrl}
                          alt={msg.senderName}
                          className="h-7 w-7 shrink-0 rounded-full object-cover"
                        />
                      ) : (
                        <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-white/10 text-[10px] font-bold text-[#e5b454]">
                          {msg.senderName.slice(0, 2).toUpperCase()}
                        </div>
                      ))}

                    <div
                      onClick={(e) => {
                        e.stopPropagation();
                        if (!msg.isDeleted) {
                          setSelectedMsgId(isSelected ? null : msg.id);
                        }
                      }}
                      className={`relative max-w-[78%] cursor-pointer rounded-2xl px-3.5 py-2.5 text-xs transition ${
                        msg.isDeleted
                          ? "border border-dashed border-white/15 bg-transparent italic text-slate-500"
                          : isMe
                            ? "rounded-br-sm bg-gradient-to-r from-[#f0c76e] to-[#d49a35] font-medium text-[#090b10]"
                            : "rounded-bl-sm border border-white/10 bg-[#0b0e15] text-slate-100"
                      }`}
                    >
                      {!isMe && info.isGroup && !msg.isDeleted && (
                        <p className="mb-0.5 text-[10px] font-extrabold text-[#e5b454]">
                          {msg.senderName}
                        </p>
                      )}

                      {msg.replyToSnippet && !msg.isDeleted && (
                        <div
                          className={`mb-1.5 rounded-lg border-l-2 px-2 py-1 text-[10px] ${
                            isMe
                              ? "border-[#090b10]/50 bg-[#090b10]/10 text-[#090b10]/80"
                              : "border-[#e5b454] bg-white/5 text-slate-400"
                          }`}
                        >
                          {msg.replyToSnippet}
                        </div>
                      )}

                      {msg.imageUrl && !msg.isDeleted && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setLightboxImg(msg.imageUrl!);
                          }}
                          className="mb-1.5 block overflow-hidden rounded-xl border border-black/20"
                        >
                          <img
                            src={msg.imageUrl}
                            alt="Chat attachment"
                            className="max-h-56 w-full object-cover"
                          />
                        </button>
                      )}

                      <p className="whitespace-pre-wrap leading-relaxed">
                        {msg.content}
                      </p>

                      <div
                        className={`mt-1 flex items-center justify-between gap-2 text-[9px] ${
                          msg.isDeleted
                            ? "text-slate-600"
                            : isMe
                              ? "text-[#090b10]/70"
                              : "text-slate-500"
                        }`}
                      >
                        <span>
                          {copiedMsgId === msg.id
                            ? "Copied!"
                            : formatDateTime(msg.createdAt)}
                        </span>
                        {!msg.isDeleted && (
                          <Smile className="h-3 w-3 opacity-50" />
                        )}
                      </div>

                      {/* Reaction Pill Badge */}
                      {reactionEntries.length > 0 && !msg.isDeleted && (
                        <div
                          className={`absolute -bottom-2.5 ${
                            isMe ? "left-2" : "right-2"
                          } flex items-center gap-0.5 rounded-full border border-white/15 bg-[#141821] px-1.5 py-0.5 text-[11px] shadow`}
                        >
                          {Array.from(new Set(reactionEntries))
                            .slice(0, 3)
                            .map((em) => (
                              <span key={em}>{em}</span>
                            ))}
                          {reactionEntries.length > 1 && (
                            <span className="ml-0.5 text-[9px] font-bold text-slate-300">
                              {reactionEntries.length}
                            </span>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              );
            })
          )}
          <div ref={bottomRef} />
        </div>

        {/* Moderation Error */}
        {chatError && (
          <div className="mx-3 mb-2 flex items-start gap-2 rounded-xl border border-rose-500/40 bg-rose-500/15 px-3 py-2 text-[11px] text-rose-200">
            <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-400" />
            <span>{chatError}</span>
          </div>
        )}

        {/* Reply Preview Strip */}
        {replyTo && (
          <div className="mx-3 mb-1.5 flex items-center justify-between gap-2 rounded-xl border border-[#e5b454]/30 bg-[#0b0e15] px-3 py-1.5 text-[11px]">
            <div className="min-w-0">
              <p className="font-bold text-[#e5b454]">
                Replying to {replyTo.senderName}
              </p>
              <p className="truncate text-slate-400">{replyTo.snippet}</p>
            </div>
            <button
              type="button"
              onClick={() => setReplyTo(null)}
              className="rounded-lg p-1 text-slate-400 hover:bg-white/10"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {/* Photo Attachment Preview */}
        {photoDraft && (
          <div className="mx-3 mb-1.5 flex items-center gap-2 rounded-xl border border-emerald-500/30 bg-[#0b0e15] p-2">
            <img
              src={photoDraft}
              alt="Preview"
              className="h-12 w-12 rounded-lg object-cover"
            />
            <span className="flex-1 text-[11px] font-semibold text-emerald-300">
              Photo ready (Anti-Nude Shield passed ✓)
            </span>
            <button
              type="button"
              onClick={() => setPhotoDraft(null)}
              className="rounded-lg p-1 text-slate-400 hover:bg-rose-500/15 hover:text-rose-300"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {/* Messenger Composer (Photo | Text | Send) */}
        <form
          onSubmit={handleSendMessage}
          className="flex items-center gap-2 border-t border-white/10 bg-[#0f131b] p-3"
        >
          <label
            className="inline-flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-2xl border border-white/10 bg-[#141821] text-emerald-400 hover:border-[#e5b454]"
            title="Send photo (with Anti-Nude Safety Shield)"
          >
            {scanningPhoto ? (
              <Loader2 className="h-4 w-4 animate-spin text-[#e5b454]" />
            ) : (
              <ImagePlus className="h-4 w-4" />
            )}
            <input
              type="file"
              accept="image/*"
              onChange={handleSelectChatPhoto}
              className="hidden"
            />
          </label>
          <input
            type="text"
            value={draft}
            onChange={(e) => {
              setDraft(e.target.value);
              if (chatError) setChatError(null);
            }}
            placeholder="Message..."
            className="flex-1 rounded-2xl border border-white/10 bg-[#141821] px-4 py-2.5 text-xs text-white placeholder:text-slate-500 outline-none focus:border-[#e5b454]"
          />
          <button
            type="submit"
            disabled={sending || scanningPhoto || (!draft.trim() && !photoDraft)}
            className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[#e5b454] text-[#090b10] disabled:opacity-50"
          >
            {sending ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Send className="h-4 w-4" />
            )}
          </button>
        </form>

        {lightboxImg && (
          <PhotoLightbox
            images={[lightboxImg]}
            caption={info.title}
            onClose={() => setLightboxImg(null)}
          />
        )}
      </div>
    );
  }

  // =========================================================================
  // CONVERSATION LIST (DIRECT MESSAGES + GROUP CHATS)
  // =========================================================================
  const visibleRooms = rooms.filter((r) =>
    filter === "ALL" ? true : r.kind === filter
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-xl font-extrabold text-white">Church Messenger</h2>
          <p className="text-[11px] text-slate-400">
            Personal DM, Group Chats, Photos &amp; Ringing Video/Voice Calls
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => {
              setModalError(null);
              setShowNewDm(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-[#141821] px-3 py-2 text-xs font-bold text-white hover:border-[#e5b454]"
          >
            <UserPlus className="h-3.5 w-3.5 text-[#e5b454]" />
            Personal DM
          </button>
          <button
            onClick={() => {
              setModalError(null);
              setSelectedUserIds([]);
              setGroupName("");
              setShowNewGroup(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#e5b454] px-3 py-2 text-xs font-extrabold text-[#090b10]"
          >
            <Users className="h-3.5 w-3.5" />
            Create Group
          </button>
        </div>
      </div>

      {/* Filter Tabs */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex gap-2">
          {(
            [
              { id: "ALL", label: `All (${rooms.length})` },
              {
                id: "DIRECT",
                label: `Personal (${rooms.filter((r) => r.kind === "DIRECT").length})`,
              },
              {
                id: "GROUP",
                label: `Groups (${rooms.filter((r) => r.kind === "GROUP").length})`,
              },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              onClick={() => setFilter(tab.id)}
              className={`rounded-full px-3.5 py-1.5 text-xs font-bold transition ${
                filter === tab.id
                  ? "bg-[#e5b454] text-[#090b10]"
                  : "border border-white/10 bg-[#141821] text-slate-300 hover:border-white/25"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
        <span className="hidden items-center gap-1 text-[10px] font-bold text-emerald-400 sm:inline-flex">
          <ShieldCheck className="h-3.5 w-3.5" /> Safe Messenger
        </span>
      </div>

      {/* Chat List */}
      {visibleRooms.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-white/15 bg-[#141821] p-8 text-center">
          <MessageCircle className="mx-auto h-9 w-9 text-[#e5b454]/70" />
          <p className="mt-2 text-sm font-bold text-white">No conversations yet</p>
          <p className="mt-1 text-xs text-slate-400">
            Tap <strong>Personal DM</strong> to chat or video call 1-on-1, or{" "}
            <strong>Create Group</strong> to start a Ministry / Life Group chat!
          </p>
        </div>
      ) : (
        <div className="space-y-2">
          {visibleRooms.map((room) => {
            const info = getRoomDisplay(room);
            return (
              <div
                key={room.id}
                className="flex items-center gap-2 rounded-2xl border border-white/10 bg-[#141821] p-3 transition hover:border-[#e5b454]/45"
              >
                <button
                  onClick={() => setActiveRoomId(room.id)}
                  className="flex flex-1 items-center gap-3 text-left min-w-0"
                >
                  {info.avatarUrl ? (
                    <img
                      src={info.avatarUrl}
                      alt={info.title}
                      className="h-11 w-11 shrink-0 rounded-full border border-white/15 object-cover"
                    />
                  ) : (
                    <div
                      className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-xs font-extrabold text-[#090b10]"
                      style={{
                        backgroundColor: info.isGroup ? "#10b981" : primaryColor,
                      }}
                    >
                      {info.isGroup ? (
                        <Users className="h-5 w-5" />
                      ) : (
                        info.title.slice(0, 2).toUpperCase()
                      )}
                    </div>
                  )}

                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <p className="truncate text-sm font-extrabold text-white">
                        {info.title}
                      </p>
                      <span className="shrink-0 text-[10px] text-slate-500">
                        {formatDateTime(
                          room.lastMessage?.createdAt || room.updatedAt
                        )}
                      </span>
                    </div>
                    <p className="mt-0.5 truncate text-xs text-slate-400">
                      {room.lastMessage
                        ? `${
                            room.lastMessage.senderId === currentUserId
                              ? "You: "
                              : info.isGroup
                                ? `${room.lastMessage.senderName.split(" ")[0]}: `
                                : ""
                          }${room.lastMessage.content}`
                        : info.subtitle}
                    </p>
                  </div>
                </button>
                <button
                  type="button"
                  disabled={deletingRoomId === room.id}
                  onClick={() => handleDeleteRoom(room.id)}
                  className="shrink-0 rounded-xl p-2 text-slate-500 hover:bg-rose-500/15 hover:text-rose-400"
                  title="Delete conversation"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            );
          })}
        </div>
      )}

      {/* NEW DIRECT MESSAGE MODAL */}
      {showNewDm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
          <div className="max-h-[85vh] w-full max-w-md overflow-y-auto rounded-3xl border border-white/10 bg-[#121620] p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-white">
                Start Personal Message (1-on-1)
              </h3>
              <button
                onClick={() => setShowNewDm(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-white/10"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            {modalError && (
              <p className="rounded-xl bg-rose-500/15 p-2.5 text-xs text-rose-300">
                {modalError}
              </p>
            )}
            {approvedOtherMembers.length === 0 ? (
              <p className="py-6 text-center text-xs text-slate-400">
                No other approved church members available to message yet.
              </p>
            ) : (
              <div className="space-y-2">
                {approvedOtherMembers.map((m) => (
                  <button
                    key={m.id}
                    disabled={creatingRoom}
                    onClick={() => openDirectChatWithUser(m.userId)}
                    className="flex w-full items-center gap-3 rounded-2xl border border-white/10 bg-[#0b0e15] p-3 text-left hover:border-[#e5b454]/50"
                  >
                    {m.avatarUrl ? (
                      <img
                        src={m.avatarUrl}
                        alt={m.fullName}
                        className="h-9 w-9 rounded-full object-cover"
                      />
                    ) : (
                      <div
                        className="flex h-9 w-9 items-center justify-center rounded-full text-xs font-extrabold text-[#090b10]"
                        style={{ backgroundColor: primaryColor }}
                      >
                        {m.fullName.slice(0, 2).toUpperCase()}
                      </div>
                    )}
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-bold text-white">
                        {m.fullName}
                      </p>
                      <p className="truncate text-[10px] text-[#e5b454]">
                        {m.ministryTitle || m.role}
                      </p>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* CREATE GROUP CHAT MODAL */}
      {showNewGroup && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
          <form
            onSubmit={handleCreateGroupChat}
            className="max-h-[88vh] w-full max-w-md overflow-y-auto rounded-3xl border border-white/10 bg-[#121620] p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-white">
                Create Church Group Chat
              </h3>
              <button
                type="button"
                onClick={() => setShowNewGroup(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-white/10"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            {modalError && (
              <p className="rounded-xl bg-rose-500/15 p-2.5 text-xs text-rose-300">
                {modalError}
              </p>
            )}
            <input
              type="text"
              required
              value={groupName}
              onChange={(e) => setGroupName(e.target.value)}
              placeholder="Group Chat Name (e.g., Worship Team, Youth Leaders) *"
              className="w-full rounded-xl border border-white/10 bg-[#0b0e15] px-3.5 py-2.5 text-xs text-white outline-none focus:border-[#e5b454]"
            />

            <div className="space-y-1.5">
              <p className="text-[10px] font-bold uppercase text-slate-400">
                Select Members ({selectedUserIds.length} selected)
              </p>
              <div className="max-h-56 space-y-1.5 overflow-y-auto pr-1">
                {approvedOtherMembers.map((m) => {
                  const picked = selectedUserIds.includes(m.userId);
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() =>
                        setSelectedUserIds((prev) =>
                          picked
                            ? prev.filter((id) => id !== m.userId)
                            : [...prev, m.userId]
                        )
                      }
                      className={`flex w-full items-center justify-between rounded-xl border px-3 py-2 text-left text-xs transition ${
                        picked
                          ? "border-[#e5b454] bg-[#e5b454]/15 text-white"
                          : "border-white/10 bg-[#0b0e15] text-slate-300"
                      }`}
                    >
                      <span className="truncate font-bold">{m.fullName}</span>
                      <span
                        className={`flex h-5 w-5 items-center justify-center rounded-full border ${
                          picked
                            ? "border-[#e5b454] bg-[#e5b454] text-[#090b10]"
                            : "border-white/20"
                        }`}
                      >
                        {picked && <Check className="h-3 w-3" />}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <button
              type="submit"
              disabled={creatingRoom}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#e5b454] py-3 text-sm font-extrabold text-[#090b10] disabled:opacity-60"
            >
              {creatingRoom && <Loader2 className="h-4 w-4 animate-spin" />}
              Create Group Chat
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
