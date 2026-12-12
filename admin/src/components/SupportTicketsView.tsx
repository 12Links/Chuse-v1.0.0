import React, { useCallback, useEffect, useState } from 'react';
import {
  Search,
  RefreshCw,
  Send,
  Mail,
  UserCog,
  CheckCircle2,
  AlertCircle,
  MessageSquare,
} from 'lucide-react';
import type { SupportTicket, SupportTicketMessage } from '../types';
import {
  fetchSupportTicketDetail,
  fetchSupportTickets,
  replyToSupportTicket,
  updateSupportTicket,
} from '../lib/adminApi';

const CATEGORY_LABELS: Record<string, string> = {
  login_help: 'Login Help',
  password_reset: 'Password Reset',
  personal_details: 'Personal Details',
  loyalty_card: 'Loyalty Card',
  price_issue: 'Price / Bug',
  other: 'Other',
};

interface SupportTicketsViewProps {
  onOpenCustomerDrawer: (customerId: string) => void;
  onOpenCountChange?: (openCount: number) => void;
}

export function SupportTicketsView({
  onOpenCustomerDrawer,
  onOpenCountChange,
}: SupportTicketsViewProps) {
  const [statusFilter, setStatusFilter] = useState<'open' | 'in_progress' | 'resolved' | 'all'>('open');
  const [search, setSearch] = useState('');
  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [counts, setCounts] = useState({ total: 0, open: 0, in_progress: 0, resolved: 0, closed: 0 });
  const [resendConfigured, setResendConfigured] = useState(false);
  const [loading, setLoading] = useState(false);

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [activeTicket, setActiveTicket] = useState<SupportTicket | null>(null);
  const [messages, setMessages] = useState<SupportTicketMessage[]>([]);
  const [linkedCustomerId, setLinkedCustomerId] = useState<string | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);

  const [replyBody, setReplyBody] = useState('');
  const [sendViaEmail, setSendViaEmail] = useState(true);
  const [nextStatus, setNextStatus] = useState<SupportTicket['status']>('in_progress');
  const [sendingReply, setSendingReply] = useState(false);
  const [notice, setNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const loadList = useCallback(async () => {
    setLoading(true);
    try {
      const data = await fetchSupportTickets(statusFilter, search);
      setTickets(data.tickets);
      setCounts(data.counts);
      setResendConfigured(data.resendConfigured);
      onOpenCountChange?.(data.counts.open);
    } catch (err: any) {
      setNotice({ type: 'err', text: err?.message || 'Failed to load support tickets.' });
    } finally {
      setLoading(false);
    }
  }, [statusFilter, search, onOpenCountChange]);

  const loadDetail = useCallback(async (ticketId: string) => {
    setLoadingDetail(true);
    try {
      const data = await fetchSupportTicketDetail(ticketId);
      setActiveTicket(data.ticket);
      setMessages(data.messages);
      setLinkedCustomerId(data.linkedCustomerId);
      setResendConfigured(data.resendConfigured);
      setNextStatus(data.ticket.status === 'open' ? 'in_progress' : data.ticket.status);
    } catch (err: any) {
      setNotice({ type: 'err', text: err?.message || 'Failed to load ticket thread.' });
    } finally {
      setLoadingDetail(false);
    }
  }, []);

  useEffect(() => {
    void loadList();
  }, [loadList]);

  useEffect(() => {
    if (selectedId) {
      setNotice(null);
      void loadDetail(selectedId);
    }
  }, [selectedId, loadDetail]);

  const handleSendReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedId || !replyBody.trim()) return;
    setSendingReply(true);
    setNotice(null);
    try {
      const res = await replyToSupportTicket(selectedId, {
        body: replyBody.trim(),
        sendEmail: sendViaEmail && resendConfigured,
        nextStatus,
      });
      setReplyBody('');
      setNotice({
        type: 'ok',
        text: res.emailError ? `${res.message} (Email notice: ${res.emailError})` : res.message,
      });
      await Promise.all([loadDetail(selectedId), loadList()]);
    } catch (err: any) {
      setNotice({ type: 'err', text: err?.message || 'Failed to send reply.' });
    } finally {
      setSendingReply(false);
    }
  };

  const handleStatusChange = async (status: SupportTicket['status']) => {
    if (!selectedId) return;
    setNotice(null);
    try {
      await updateSupportTicket(selectedId, { status });
      setNotice({ type: 'ok', text: `Ticket marked as ${status.replace('_', ' ')}.` });
      await Promise.all([loadDetail(selectedId), loadList()]);
    } catch (err: any) {
      setNotice({ type: 'err', text: err?.message || 'Failed to update status.' });
    }
  };

  return (
    <div className="space-y-4">
      {notice && (
        <div
          className={`rounded-xl p-3 text-xs flex items-center gap-2 border ${
            notice.type === 'ok'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-red-50 border-red-200 text-red-700'
          }`}
        >
          {notice.type === 'ok' ? <CheckCircle2 className="w-4 h-4" /> : <AlertCircle className="w-4 h-4" />}
          <span>{notice.text}</span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* Left: Ticket Inbox */}
        <div className="lg:col-span-5 rounded-2xl border border-slate-200 bg-white overflow-hidden">
          <div className="p-4 border-b border-slate-200 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-bold text-slate-900">Support Inbox</h2>
              <button
                type="button"
                onClick={() => void loadList()}
                disabled={loading}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
                Refresh
              </button>
            </div>

            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search ticket #, email, or subject..."
                className="w-full pl-8 pr-3 py-2 text-xs rounded-xl border border-slate-200 bg-slate-50 focus:bg-white"
              />
            </div>

            <div className="flex items-center gap-1.5 flex-wrap">
              {(
                [
                  { id: 'open', label: `Open (${counts.open})` },
                  { id: 'in_progress', label: `In Progress (${counts.in_progress})` },
                  { id: 'resolved', label: `Resolved (${counts.resolved})` },
                  { id: 'all', label: `All (${counts.total})` },
                ] as const
              ).map((pill) => (
                <button
                  key={pill.id}
                  type="button"
                  onClick={() => setStatusFilter(pill.id)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold cursor-pointer ${
                    statusFilter === pill.id
                      ? 'bg-[#0A0A0A] text-white'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  {pill.label}
                </button>
              ))}
            </div>
          </div>

          <div className="divide-y divide-slate-100 max-h-[620px] overflow-y-auto">
            {tickets.length === 0 ? (
              <div className="py-12 text-center text-xs text-slate-400">
                {loading ? 'Loading tickets...' : 'No support tickets in this queue.'}
              </div>
            ) : (
              tickets.map((t) => {
                const selected = selectedId === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setSelectedId(t.id)}
                    className={`w-full text-left p-4 transition-colors cursor-pointer ${
                      selected ? 'bg-slate-100/90' : 'hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <span className="font-mono text-[11px] font-bold text-slate-500">
                        {t.ticket_number}
                      </span>
                      <span
                        className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-full ${
                          t.status === 'open'
                            ? 'bg-amber-50 text-amber-800'
                            : t.status === 'in_progress'
                              ? 'bg-blue-50 text-blue-700'
                              : 'bg-emerald-50 text-emerald-700'
                        }`}
                      >
                        {t.status.replace('_', ' ')}
                      </span>
                    </div>
                    <p className="text-xs font-bold text-slate-900 truncate">{t.subject}</p>
                    <p className="text-[11px] text-slate-500 truncate mt-0.5">{t.customer_email}</p>
                    <div className="mt-1.5 flex items-center justify-between text-[10px] text-slate-400">
                      <span>{CATEGORY_LABELS[t.category] || t.category}</span>
                      <span>{new Date(t.created_at).toLocaleDateString()}</span>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* Right: Ticket Thread & Reply Composer */}
        <div className="lg:col-span-7 rounded-2xl border border-slate-200 bg-white overflow-hidden">
          {!selectedId || !activeTicket ? (
            <div className="py-24 px-6 text-center text-xs text-slate-400 space-y-2">
              <MessageSquare className="w-7 h-7 mx-auto text-slate-300" />
              <p>Select a support ticket from the inbox to inspect details and reply.</p>
            </div>
          ) : loadingDetail ? (
            <div className="py-24 text-center text-xs text-slate-400">Loading conversation...</div>
          ) : (
            <>
              <div className="p-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-mono text-xs font-bold text-slate-500">
                      {activeTicket.ticket_number}
                    </span>
                    <span className="text-[11px] px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 font-semibold">
                      {CATEGORY_LABELS[activeTicket.category] || activeTicket.category}
                    </span>
                  </div>
                  <h3 className="text-sm font-bold text-slate-900 mt-1">{activeTicket.subject}</h3>
                  <p className="text-xs text-slate-500">
                    {activeTicket.customer_name ? `${activeTicket.customer_name} · ` : ''}
                    {activeTicket.customer_email}
                  </p>
                </div>

                <div className="flex items-center gap-2 shrink-0 flex-wrap">
                  {linkedCustomerId && (
                    <button
                      type="button"
                      onClick={() => onOpenCustomerDrawer(linkedCustomerId)}
                      className="px-3 py-1.5 rounded-xl bg-[#FFE600] hover:bg-[#F2DA00] text-[#0A0A0A] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <UserCog className="w-3.5 h-3.5" />
                      Open Customer Account
                    </button>
                  )}
                  <select
                    value={activeTicket.status}
                    onChange={(e) => void handleStatusChange(e.target.value as SupportTicket['status'])}
                    className="px-2.5 py-1.5 rounded-xl border border-slate-200 bg-white text-xs font-semibold"
                  >
                    <option value="open">Open</option>
                    <option value="in_progress">In Progress</option>
                    <option value="resolved">Resolved</option>
                    <option value="closed">Closed</option>
                  </select>
                </div>
              </div>

              {/* Messages */}
              <div className="p-4 space-y-3 max-h-[340px] overflow-y-auto bg-slate-50/50">
                {messages.map((m) => (
                  <div
                    key={m.id}
                    className={`rounded-2xl p-3.5 text-xs border ${
                      m.sender_type === 'admin'
                        ? 'bg-emerald-50/60 border-emerald-200 ml-6'
                        : 'bg-white border-slate-200 mr-6'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500 mb-1.5">
                      <span className="font-semibold text-slate-800">
                        {m.sender_type === 'admin' ? `Support (${m.sender_email})` : m.sender_email}
                      </span>
                      <div className="flex items-center gap-2">
                        {m.sent_via_email && (
                          <span className="inline-flex items-center gap-1 text-emerald-700 font-medium">
                            <Mail className="w-3 h-3" /> Emailed
                          </span>
                        )}
                        <span>{new Date(m.created_at).toLocaleString()}</span>
                      </div>
                    </div>
                    <p className="text-slate-800 whitespace-pre-line leading-relaxed">{m.body}</p>
                  </div>
                ))}
              </div>

              {/* Reply Composer */}
              <form onSubmit={handleSendReply} className="p-4 border-t border-slate-200 space-y-3">
                <textarea
                  rows={3}
                  required
                  value={replyBody}
                  onChange={(e) => setReplyBody(e.target.value)}
                  placeholder={`Write a reply to ${activeTicket.customer_email}...`}
                  className="w-full px-3 py-2.5 text-xs rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0A0A0A]/15 resize-none"
                />
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                  <div className="flex items-center gap-3 flex-wrap text-xs">
                    <label className="inline-flex items-center gap-1.5 cursor-pointer text-slate-700">
                      <input
                        type="checkbox"
                        disabled={!resendConfigured}
                        checked={sendViaEmail && resendConfigured}
                        onChange={(e) => setSendViaEmail(e.target.checked)}
                      />
                      <span>Email reply via Resend</span>
                    </label>
                    <select
                      value={nextStatus}
                      onChange={(e) => setNextStatus(e.target.value as SupportTicket['status'])}
                      className="px-2.5 py-1 rounded-lg border border-slate-200 bg-white text-xs"
                    >
                      <option value="in_progress">Keep In Progress</option>
                      <option value="resolved">Mark Resolved</option>
                      <option value="closed">Mark Closed</option>
                    </select>
                  </div>

                  <button
                    type="submit"
                    disabled={sendingReply || !replyBody.trim()}
                    className="px-4 py-2 rounded-xl bg-[#0A0A0A] hover:bg-slate-800 disabled:opacity-40 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Send className="w-3.5 h-3.5" />
                    {sendingReply ? 'Sending...' : 'Send Reply'}
                  </button>
                </div>
              </form>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
