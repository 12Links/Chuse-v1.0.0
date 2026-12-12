import React, { useEffect, useState } from 'react';
import {
  X,
  LifeBuoy,
  Send,
  CheckCircle2,
  AlertCircle,
  MessageSquare,
  Clock,
  Loader2,
} from 'lucide-react';
import { fetchApi } from '../lib/api';
import { supabase } from '../lib/supabase';

const CATEGORIES = [
  { value: 'login_help', label: "Can't sign in / didn't receive code" },
  { value: 'password_reset', label: 'Password reset help' },
  { value: 'personal_details', label: 'Change email or personal details' },
  { value: 'loyalty_card', label: 'Loyalty card issue' },
  { value: 'price_issue', label: 'Wrong store price / bug' },
  { value: 'other', label: 'Other question' },
];

interface TicketRecord {
  id: string;
  ticket_number: string;
  category: string;
  subject: string;
  status: string;
  created_at: string;
  messages: Array<{
    id: string;
    sender_type: 'customer' | 'admin' | 'system';
    body: string;
    created_at: string;
  }>;
}

interface HelpSupportModalProps {
  open: boolean;
  onClose: () => void;
  defaultEmail?: string;
  defaultName?: string;
  defaultCategory?: string;
  isSignedIn?: boolean;
}

export function HelpSupportModal({
  open,
  onClose,
  defaultEmail = '',
  defaultName = '',
  defaultCategory = 'login_help',
  isSignedIn = false,
}: HelpSupportModalProps) {
  const [tab, setTab] = useState<'new' | 'mine'>('new');
  const [email, setEmail] = useState(defaultEmail);
  const [name, setName] = useState(defaultName);
  const [category, setCategory] = useState(defaultCategory);
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [createdTicket, setCreatedTicket] = useState<{ ticketNumber: string; message: string } | null>(null);

  const [myTickets, setMyTickets] = useState<TicketRecord[]>([]);
  const [loadingTickets, setLoadingTickets] = useState(false);

  useEffect(() => {
    if (!open) return;
    setEmail(defaultEmail || '');
    setName(defaultName || '');
    setCategory(defaultCategory || 'login_help');
    setError(null);
    setCreatedTicket(null);
  }, [open, defaultEmail, defaultName, defaultCategory]);

  const loadMyTickets = async () => {
    if (!isSignedIn) return;
    setLoadingTickets(true);
    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (!session?.access_token) return;
      const res = await fetchApi('/api/support/tickets/mine', {
        headers: { Authorization: `Bearer ${session.access_token}` },
      });
      if (res.ok) {
        const data = await res.json();
        setMyTickets(Array.isArray(data?.tickets) ? data.tickets : []);
      }
    } catch {
      // Non-blocking
    } finally {
      setLoadingTickets(false);
    }
  };

  useEffect(() => {
    if (open && isSignedIn && tab === 'mine') {
      void loadMyTickets();
    }
  }, [open, isSignedIn, tab]);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();

      const res = await fetchApi('/api/support/tickets', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(session?.access_token ? { Authorization: `Bearer ${session.access_token}` } : {}),
        },
        body: JSON.stringify({
          email: email.trim(),
          name: name.trim(),
          category,
          subject: subject.trim(),
          message: message.trim(),
        }),
      });

      const payload = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(payload?.error || 'Could not send support request.');
      }

      setCreatedTicket({
        ticketNumber: payload.ticketNumber,
        message: payload.message,
      });
      setSubject('');
      setMessage('');
      if (isSignedIn) void loadMyTickets();
    } catch (err: any) {
      setError(err?.message || 'Could not reach Chuse Support right now.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-xs p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-lg max-h-[90vh] flex flex-col rounded-t-3xl sm:rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] text-[var(--text-primary)] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-[var(--border-subtle)] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[#FFE600] text-[#0A0A0A] flex items-center justify-center shrink-0">
              <LifeBuoy className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-sm font-bold font-display">Chuse Help &amp; Support</h2>
              <p className="text-[11px] text-[var(--text-secondary)]">
                We&apos;ll help with sign-in issues, password resets, or account details.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close support dialog"
            className="w-8 h-8 rounded-lg flex items-center justify-center text-[var(--text-secondary)] hover:bg-[var(--surface-muted)] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Tabs for signed-in users */}
        {isSignedIn && (
          <div className="px-5 pt-3 flex gap-1.5 border-b border-[var(--border-subtle)] pb-3">
            <button
              type="button"
              onClick={() => setTab('new')}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold cursor-pointer ${
                tab === 'new'
                  ? 'bg-[#111827] dark:bg-white text-white dark:text-[#0A0A0A]'
                  : 'bg-[var(--surface-muted)] text-[var(--text-secondary)]'
              }`}
            >
              New Request
            </button>
            <button
              type="button"
              onClick={() => setTab('mine')}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer ${
                tab === 'mine'
                  ? 'bg-[#111827] dark:bg-white text-white dark:text-[#0A0A0A]'
                  : 'bg-[var(--surface-muted)] text-[var(--text-secondary)]'
              }`}
            >
              <MessageSquare className="w-3.5 h-3.5" />
              My Requests
            </button>
          </div>
        )}

        {/* Body */}
        <div className="p-5 overflow-y-auto space-y-4">
          {tab === 'new' ? (
            createdTicket ? (
              <div className="rounded-2xl border border-emerald-200 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/40 p-5 text-center space-y-2.5">
                <CheckCircle2 className="w-9 h-9 text-emerald-600 mx-auto" />
                <p className="text-sm font-bold text-[var(--text-primary)]">
                  Ticket {createdTicket.ticketNumber} Sent
                </p>
                <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                  {createdTicket.message}
                </p>
                <div className="pt-2 flex justify-center gap-2">
                  {isSignedIn && (
                    <button
                      type="button"
                      onClick={() => {
                        setCreatedTicket(null);
                        setTab('mine');
                      }}
                      className="px-4 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] text-xs font-semibold cursor-pointer"
                    >
                      View My Requests
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={onClose}
                    className="px-4 py-2 rounded-xl bg-[#FFE600] text-[#0A0A0A] text-xs font-bold cursor-pointer"
                  >
                    Done
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-3.5">
                {error && (
                  <div className="rounded-xl border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/50 p-3 text-xs text-red-700 dark:text-red-300 flex items-start gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{error}</span>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold mb-1">Your Email</label>
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@example.com"
                      className="w-full px-3 py-2 text-xs rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)] text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-[#FFE600]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold mb-1">Your Name</label>
                    <input
                      type="text"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="Optional"
                      className="w-full px-3 py-2 text-xs rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)] text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-[#FFE600]"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold mb-1">What do you need help with?</label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="w-full px-3 py-2 text-xs rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)] text-[var(--text-primary)]"
                  >
                    {CATEGORIES.map((c) => (
                      <option key={c.value} value={c.value}>
                        {c.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold mb-1">Subject</label>
                  <input
                    type="text"
                    required
                    minLength={3}
                    maxLength={140}
                    value={subject}
                    onChange={(e) => setSubject(e.target.value)}
                    placeholder="e.g. Cannot receive sign-in code on my email"
                    className="w-full px-3 py-2 text-xs rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)] text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-[#FFE600]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold mb-1">Details</label>
                  <textarea
                    required
                    minLength={8}
                    maxLength={2500}
                    rows={4}
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                    placeholder="Tell us what happened and any new email/phone detail you need updated."
                    className="w-full px-3 py-2 text-xs rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)] text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-[#FFE600] resize-none"
                  />
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="ux-btn-accent w-full min-h-[44px] text-xs font-bold cursor-pointer disabled:opacity-50"
                >
                  {submitting ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Sending to Support...</span>
                    </>
                  ) : (
                    <>
                      <Send className="w-3.5 h-3.5" />
                      <span>Send Support Request</span>
                    </>
                  )}
                </button>
              </form>
            )
          ) : (
            <div className="space-y-3">
              {loadingTickets ? (
                <p className="text-xs text-[var(--text-secondary)] text-center py-8">
                  Loading your support requests...
                </p>
              ) : myTickets.length === 0 ? (
                <p className="text-xs text-[var(--text-secondary)] text-center py-8">
                  You haven&apos;t submitted any support requests yet.
                </p>
              ) : (
                myTickets.map((t) => (
                  <div
                    key={t.id}
                    className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface)] p-3.5 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-[11px] font-bold text-[var(--text-secondary)]">
                        {t.ticket_number}
                      </span>
                      <span
                        className={`text-[11px] font-semibold px-2 py-0.5 rounded-full capitalize ${
                          t.status === 'resolved' || t.status === 'closed'
                            ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400'
                            : 'bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300'
                        }`}
                      >
                        {t.status.replace('_', ' ')}
                      </span>
                    </div>
                    <p className="text-xs font-bold">{t.subject}</p>
                    <div className="space-y-1.5 pt-1">
                      {t.messages.map((m) => (
                        <div
                          key={m.id}
                          className={`rounded-xl p-2.5 text-xs ${
                            m.sender_type === 'admin'
                              ? 'bg-emerald-50/70 dark:bg-emerald-950/40 border border-emerald-200/70 dark:border-emerald-800/60'
                              : 'bg-[var(--surface-elevated)] border border-[var(--border-subtle)]'
                          }`}
                        >
                          <div className="flex items-center justify-between text-[10px] text-[var(--text-secondary)] mb-1">
                            <span className="font-semibold">
                              {m.sender_type === 'admin' ? 'Chuse Support' : 'You'}
                            </span>
                            <span className="inline-flex items-center gap-1">
                              <Clock className="w-2.5 h-2.5" />
                              {new Date(m.created_at).toLocaleDateString()}
                            </span>
                          </div>
                          <p className="whitespace-pre-line leading-relaxed">{m.body}</p>
                        </div>
                      ))}
                    </div>
                  </div>
                ))
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
